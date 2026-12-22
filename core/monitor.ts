// Unattended monitoring engine. It turns a stream of device messages into Stage 2 records (colour changes
// and staff actions) by running the same traffic-light rules the dashboard uses. It is pure: time comes
// from the messages themselves, so a replayed day and the live feed go through identical logic, and
// nothing here touches the database, the network or the real clock.
import { RESIDENTS, RULES, areaOf, type AreaId } from "./config";
import type { FallMessage, FeedMessage, SnapshotMessage, StateChangeMessage } from "./messages";
import { LOCATION_IDS, isLocationId, toUtc, type ActionName, type LocationId, type ReportRecord } from "./report";
import { evaluate } from "./rules";
import { HOUR_MS, londonMidnight } from "./time";
import type { FallView, Level, Reason, ResidentView, State } from "./types";

const TICK_MS = 15_000;               // when the feed goes quiet we still re-check every 15 s (the feed normally sends every 5 s)
const QUIET_GAP_MS = 10_000;          // a gap longer than this between messages needs those re-checks
const CHANGE_RETENTION_MS = 2 * HOUR_MS;
const FALL_RETENTION_MS = (RULES.fallReviewHours + 1) * HOUR_MS;
const PILLBOX_LOOKBACK_MS = HOUR_MS;  // today's openings, plus an hour so a dose just after midnight still sees them

const LEVEL_RANK: Record<Level, number> = { green: 0, amber: 1, red: 2 };

export interface MonitorState {
  now: number | null;                          // simulated time: the latest message time seen
  coverageStart: number | null;                // first message time; before this we cannot know what happened
  snapshot: SnapshotMessage | null;
  changes: StateChangeMessage[];
  falls: FallMessage[];
  pillboxOpenTimes: { deviceId: string; time: number }[];
  colours: Record<string, Level>;              // last colour we reported for each resident or place
  activeActions: Record<string, true>;         // reasons that already produced an action and are still present
}

export interface StepResult { state: MonitorState; records: ReportRecord[] }

export function createMonitor(): MonitorState {
  return { now: null, coverageStart: null, snapshot: null, changes: [], falls: [], pillboxOpenTimes: [], colours: {}, activeActions: {} };
}

const isPillboxOpen = (m: StateChangeMessage): boolean => m.deviceId.endsWith("-pillbox") && m.state === "open";

/** Keeps the newest change of every device (so "since when" stays stable) plus everything recent. */
function pruneChanges(changes: StateChangeMessage[], now: number): StateChangeMessage[] {
  const newest = new Map<string, StateChangeMessage>();
  for (const c of changes) if (!newest.has(c.deviceId) || c.time >= (newest.get(c.deviceId) as StateChangeMessage).time) newest.set(c.deviceId, c); // has() checked first
  return changes.filter((c) => now - c.time <= CHANGE_RETENTION_MS || newest.get(c.deviceId) === c);
}

/** Adds one message to the remembered facts. The feed repeats falls and can arrive out of order. */
function absorb(state: MonitorState, message: FeedMessage): MonitorState {
  const now = Math.max(state.now ?? message.time, message.time);
  const base = { ...state, now, coverageStart: state.coverageStart ?? message.time };
  switch (message.type) {
    case "state_snapshot":
      return { ...base, snapshot: !state.snapshot || message.time >= state.snapshot.time ? message : state.snapshot };
    case "state_change":
      return {
        ...base, changes: pruneChanges([...state.changes, message], now),
        pillboxOpenTimes: isPillboxOpen(message) ? [...state.pillboxOpenTimes, { deviceId: message.deviceId, time: message.time }] : state.pillboxOpenTimes,
      };
    case "fall_detected": {
      const duplicate = state.falls.some((f) => f.deviceId === message.deviceId && f.occurredAt === message.occurredAt);
      return duplicate ? base : { ...base, falls: [...state.falls, message] };
    }
  }
}

function forget(state: MonitorState, now: number): MonitorState {
  const earliestPillbox = londonMidnight(now) - PILLBOX_LOOKBACK_MS;
  return {
    ...state,
    falls: state.falls.filter((f) => now - f.occurredAt <= FALL_RETENTION_MS),
    pillboxOpenTimes: state.pillboxOpenTimes.filter((o) => o.time >= earliestPillbox),
  };
}

const locationOf = (area: AreaId | null): LocationId | undefined => (area !== null && isLocationId(area) ? area : undefined);

/** Where the device reported the possible fall (not where the resident is now). */
function fallLocation(falls: FallView[], key: string): LocationId | undefined {
  const fall = falls.find((f) => f.key === key);
  return fall ? locationOf(areaOf(fall.position.x, fall.position.y)) : undefined;
}

type ActionSpec = { action: ActionName; targetId: string; locationId?: LocationId };

/**
 * Which staff action a reason asks for. Reason keys start with their kind (see core/rules.ts and
 * core/medication.ts), which is how we tell them apart without changing the rules.
 */
function actionFor(resident: ResidentView, reason: Reason, falls: FallView[]): ActionSpec | null {
  const kind = reason.key.split("|")[0];
  const here = locationOf(resident.area);
  const check = (locationId?: LocationId): ActionSpec => ({ action: "check_on_resident", targetId: resident.id, ...(locationId ? { locationId } : {}) });
  switch (kind) {
    case "fall": return check(fallLocation(falls, reason.key));
    case "outside": case "otherroom": case "nightbed": case "dayinbed": return check(here);
    case "nightdoor": return check(resident.room);
    case "kettleaway": case "kettlelong": return { action: "check_device", targetId: `${resident.room}-kettle` };
    case "pillextra": return { action: "check_device", targetId: `${resident.room}-pillbox` };
    case "stale": return { action: "check_device", targetId: resident.deviceId };
    case "med":
      if (reason.key.endsWith("|late")) return null;     // taken late: nothing left for staff to do
      if (reason.key.endsWith("|overdue")) return { action: "remind_resident_to_take_medication", targetId: resident.id };
      return check(here);                                // missed: go and check on them
    default: return null;
  }
}

/** The place a reason belongs to, so a kettle left on colours its room and a fall colours where it happened. */
function placeOf(resident: ResidentView, reason: Reason, falls: FallView[]): LocationId | undefined {
  const kind = reason.key.split("|")[0];
  switch (kind) {
    case "fall": return fallLocation(falls, reason.key);
    case "kettleaway": case "kettlelong": case "pillextra": case "nightbed": case "nightdoor": case "dayinbed": return resident.room;
    case "outside": case "otherroom": return locationOf(resident.area);
    default: return undefined;
  }
}

function placeLevels(state: State): Record<LocationId, Level> {
  const levels = Object.fromEntries(LOCATION_IDS.map((id) => [id, "green"])) as Record<LocationId, Level>; // every location starts green
  for (const resident of state.residents) {
    for (const reason of resident.reasons) {
      const place = placeOf(resident, reason, state.falls);
      if (place && LEVEL_RANK[reason.level] > LEVEL_RANK[levels[place]]) levels[place] = reason.level;
    }
  }
  return levels;
}

function colourChanges(state: MonitorState, view: State, time: string): { records: ReportRecord[]; colours: Record<string, Level> } {
  const colours = { ...state.colours };
  const records: ReportRecord[] = [];
  const report = (targetId: string, color: Level): void => {
    if (colours[targetId] === color) return;
    colours[targetId] = color;
    records.push({ time, type: "alert", targetId, color });
  };
  for (const resident of view.residents) report(resident.id, resident.status);
  const places = placeLevels(view);
  for (const id of LOCATION_IDS) if (colours[id] !== undefined || places[id] !== "green") report(id, places[id]); // places appear on their first non-green
  return { records, colours };
}

/** An action fires when a reason first appears, and again if it escalates (amber to red). */
function newActions(state: MonitorState, view: State, time: string): { records: ReportRecord[]; active: Record<string, true> } {
  const active: Record<string, true> = {};
  const records: ReportRecord[] = [];
  for (const resident of view.residents) {
    for (const reason of resident.reasons.filter((r) => r.level !== "green")) {
      const fireKey = `${reason.key}|${reason.level}`;
      active[fireKey] = true;
      if (state.activeActions[fireKey]) continue;
      const spec = actionFor(resident, reason, view.falls);
      if (spec) records.push({ time, type: "action", ...spec });
    }
  }
  return { records, active };
}

function evaluateAt(state: MonitorState, now: number): StepResult {
  const kept = forget({ ...state, now }, now);
  const view = evaluate({
    now, snapshot: kept.snapshot, coverageStart: kept.coverageStart, windowStart: kept.coverageStart ?? now,
    changes: kept.changes, falls: kept.falls, pillboxOpenTimes: kept.pillboxOpenTimes, acks: {},
    redExpiryMin: RULES.unattendedRedMin, // nobody can acknowledge in an unattended run, so red alerts fade instead of staying all day
  });
  const time = toUtc(now);
  const colour = colourChanges(kept, view, time);
  const actions = newActions(kept, view, time);
  return { state: { ...kept, colours: colour.colours, activeActions: actions.active }, records: [...colour.records, ...actions.records] };
}

/** While the feed is quiet nothing arrives to trigger a check, so we step the clock forward ourselves. */
function quietChecks(state: MonitorState, until: number): StepResult {
  let current = state;
  const records: ReportRecord[] = [];
  if (state.now === null || until - state.now <= QUIET_GAP_MS) return { state, records };
  for (let t = state.now + TICK_MS; t < until; t += TICK_MS) {
    const result = evaluateAt(current, t);
    current = result.state;
    records.push(...result.records);
  }
  return { state: current, records };
}

/** Processes one message. Decisions use only this message and the ones before it. */
export function step(state: MonitorState, message: FeedMessage): StepResult {
  const quiet = quietChecks(state, message.time);
  const absorbed = absorb(quiet.state, message);
  const result = evaluateAt(absorbed, absorbed.now ?? message.time);
  return { state: result.state, records: [...quiet.records, ...result.records] };
}

/** Moves the simulated clock forward with no new message, e.g. when the feed has gone quiet. */
export function advance(state: MonitorState, now: number): StepResult {
  if (state.now === null || now <= state.now) return { state, records: [] };
  const quiet = quietChecks(state, now);
  const result = evaluateAt(quiet.state, now);
  return { state: result.state, records: [...quiet.records, ...result.records] };
}

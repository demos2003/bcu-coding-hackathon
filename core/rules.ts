// Traffic-light rules. Pure functions: no database, network or clock access (time is passed in),
// so every rule can be tested with fixed data. Thresholds live in config.ts (RULES).
import { RESIDENTS, RULES, areaName, areaOf, type AreaId, type Resident, type RoomId } from "./config";
import { UNKNOWN_DEVICE, currentDevices } from "./devices";
import { evaluateMedication } from "./medication";
import type { FallMessage, Position, SnapshotMessage, StateChangeMessage } from "./messages";
import { MINUTE_MS, clock, londonMidnight, minutesOfDay, plural, toMinutes } from "./time";
import type { Acknowledgement, DeviceView, FallView, Level, Reason, ResidentView, RoomView, State } from "./types";

export interface RulesInput {
  now: number;                              // UTC ms; passed in so tests can fix the clock
  snapshot: SnapshotMessage | null;         // latest state_snapshot
  coverageStart: number | null;             // first time any device data arrived
  windowStart: number;                      // how far back `changes` reaches
  changes: StateChangeMessage[];
  falls: FallMessage[];                     // the feed sends each report twice; de-duplicated here
  pillboxOpenTimes: { deviceId: string; time: number }[];
  acks: Record<string, Acknowledgement>;
  redExpiryMin?: number;                    // unattended runs: stop raising a fall or missed dose this long after it started
}

const LEVEL_RANK: Record<Level, number> = { green: 0, amber: 1, red: 2 };
const ROOM_IDS: RoomId[] = ["A", "B", "C"];

interface ResidentContext {
  resident: Resident;
  now: number;
  localMinutes: number;     // minutes after midnight, UK time (routines are defined in UK local time)
  position: Position | null;
  area: AreaId | null;
  room: RoomView;
  isNight: boolean;
}

const isHomeRoom = (area: AreaId): area is RoomId => area === "A" || area === "B" || area === "C";
const firstName = (resident: Resident): string => resident.name.split(" ")[0];

/** True when `minute` falls in [start, end), where the window may wrap past midnight. */
export function inDailyWindow(minute: number, start: number, end: number): boolean {
  return start > end ? minute >= start || minute < end : minute >= start && minute < end;
}

export function isNightFor(resident: Resident, localMinutes: number): boolean {
  const nightStart = (resident.bed + RULES.nightGraceMin) % (24 * 60);
  return inDailyWindow(localMinutes, nightStart, resident.getUp - RULES.earlyRiseGraceMin);
}

export function dedupeFalls(falls: FallMessage[], acks: Record<string, Acknowledgement>): FallView[] {
  const unique = new Map<string, FallView>();
  for (const fall of falls) {
    const resident = RESIDENTS.find((r) => r.deviceId === fall.deviceId);
    const key = `fall|${fall.deviceId}|${new Date(fall.occurredAt).toISOString()}`;
    if (!resident || unique.has(key)) continue;
    unique.set(key, {
      key, residentId: resident.id, name: resident.name, position: fall.position,
      areaText: areaName(areaOf(fall.position.x, fall.position.y)), occurredAt: fall.occurredAt, acked: acks[key] ?? null,
    });
  }
  return [...unique.values()].sort((a, b) => b.occurredAt - a.occurredAt);
}

function fallReasons({ resident, now }: ResidentContext, falls: FallView[], redExpiryMin?: number): Reason[] {
  const reviewMin = Math.min(RULES.fallReviewHours * 60, redExpiryMin ?? Infinity);
  return falls
    .filter((f) => f.residentId === resident.id && !f.acked && now - f.occurredAt < reviewMin * MINUTE_MS)
    .map((f) => ({
      key: f.key, level: "red", sticky: true, ackable: true,
      text: `Possible fall in ${f.areaText} at ${clock(f.occurredAt)}`,
      task: `Go to ${f.areaText} and check on ${resident.name}, then press "I'm on it".`,
    }));
}

function locationReasons({ resident, now, position, area }: ResidentContext): Reason[] {
  if (!position || !area) return [];
  const bucket = Math.floor(now / (RULES.alertBucketMin * MINUTE_MS));
  const zone = RULES.exitZone;
  const atExit = position.x >= zone.x && position.y >= zone.y1 && position.y <= zone.y2;
  if (area === "outside" || atExit) {
    return [{ key: `outside|${resident.id}|${bucket}`, level: "red",
      text: area === "outside" ? "Outside the building" : "At the outside door",
      task: `Check ${resident.name} is not leaving the building.` }];
  }
  if (isHomeRoom(area) && area !== resident.room) {
    return [{ key: `otherroom|${resident.id}|${area}|${bucket}`, level: "amber",
      text: `In Room ${area} (not their own room)`, task: `Check on ${resident.name} in Room ${area}.` }];
  }
  return [];
}

function kettleReasons({ resident, now, area, room }: ResidentContext): Reason[] {
  if (room.kettle.state !== "heating") return [];
  const since = room.kettle.since ?? now;
  const minutesHeating = toMinutes(now - since);
  if (area && area !== resident.room) {
    return [{ key: `kettleaway|${resident.id}|${since}`, level: "amber", ackable: true,
      text: `Kettle on in Room ${resident.room} while ${firstName(resident)} is in ${areaName(area)}`,
      task: `Check the kettle in Room ${resident.room}.` }];
  }
  if (minutesHeating >= RULES.kettleLongMin) {
    return [{ key: `kettlelong|${resident.id}|${since}`, level: "amber", ackable: true,
      text: `Kettle in Room ${resident.room} heating for ${minutesHeating}+ minutes`,
      task: `Check the kettle in Room ${resident.room} has not been forgotten.` }];
  }
  return [];
}

/** When tonight started: the usual bedtime plus the grace period, at minute precision (UK time). */
function nightStartedAt(resident: Resident, now: number, localMinutes: number): number {
  const nightStart = (resident.bed + RULES.nightGraceMin) % (24 * 60);
  const minutesIntoNight = (localMinutes - nightStart + 24 * 60) % (24 * 60);
  return now - minutesIntoNight * MINUTE_MS;
}

function nightReasons({ resident, now, area, room, localMinutes }: ResidentContext): Reason[] {
  const reasons: Reason[] = [];
  const bedSince = room.bed.since ?? now;
  // Up all day and still up at bedtime is not "out of bed all night": count from when night began.
  const minutesOut = toMinutes(now - Math.max(bedSince, nightStartedAt(resident, now, localMinutes)));
  if (room.bed.state === "unoccupied" && minutesOut >= RULES.nightOutOfBedAmber) {
    const where = area ? `, now ${areaName(area)}` : "";
    const isRed = minutesOut >= RULES.nightOutOfBedRed;
    reasons.push({
      key: `nightbed|${resident.id}|${bedSince}`, level: isRed ? "red" : "amber", ackable: true,
      text: isRed ? `Out of bed for ${minutesOut}+ minutes at night${where}` : `Out of bed at night (${plural(minutesOut, "minute")})${where}`,
      task: `Check on ${resident.name}: out of bed ${isRed ? "a long time " : ""}at night.`,
    });
  }
  if (room.door.state === "open") {
    reasons.push({ key: `nightdoor|${resident.id}|${room.door.since}`, level: "amber", ackable: true,
      text: `Room ${resident.room} door open at night`, task: `Check the Room ${resident.room} door and that ${resident.name} is safe.` });
  }
  return reasons;
}

/** Daytime in bed outside the usual rest (e.g. Alice does not nap) is unusual, so amber. */
function daytimeBedReasons({ resident, now, localMinutes, room }: ResidentContext): Reason[] {
  const isDay = localMinutes >= resident.getUp + RULES.dayInBedAfterGetUpMin && localMinutes < resident.bed - RULES.dayInBedBeforeBedMin;
  const isUsualRest = resident.rest !== undefined && inDailyWindow(localMinutes, resident.rest[0], resident.rest[1]);
  const since = room.bed.since ?? now;
  const minutesInBed = toMinutes(now - since);
  if (!isDay || isUsualRest || room.bed.state !== "occupied" || minutesInBed < RULES.dayInBedMin) return [];
  return [{ key: `dayinbed|${resident.id}|${since}`, level: "amber", ackable: true,
    text: `In bed during the day for ${minutesInBed}+ minutes`,
    task: `Check ${resident.name} is well: in bed outside their usual rest time.` }];
}

function staleReason(resident: Resident, ageMs: number | null): Reason {
  return {
    key: `stale|${resident.id}`, level: "amber",
    text: ageMs === null ? "No sensor data received yet" : `No sensor updates for ${plural(Math.round(ageMs / 1000), "second")}: status may be out of date`,
    task: "Check the sensors and hub: updates have stopped.",
  };
}

function summaryFor(ctx: ResidentContext): string {
  const inBed = ctx.room.bed.state === "occupied";
  if (inBed && ctx.isNight) return "Asleep in bed";
  if (inBed && ctx.resident.rest && inDailyWindow(ctx.localMinutes, ctx.resident.rest[0], ctx.resident.rest[1])) return "Resting in room (usual nap time)";
  return "Everything matches the usual routine";
}

function roomView(devices: Record<string, DeviceView>, room: RoomId): RoomView {
  const get = (kind: string): DeviceView => devices[`${room}-${kind}`] ?? UNKNOWN_DEVICE;
  return { door: get("door"), bed: get("bed"), kettle: get("kettle"), pillbox: get("pillbox") };
}

function worstLevel(reasons: Reason[]): Level {
  return reasons.reduce<Level>((worst, r) => (LEVEL_RANK[r.level] > LEVEL_RANK[worst] ? r.level : worst), "green");
}

function hasOpenStickyAlert(r: ResidentView): number {
  return Number(r.reasons.some((x) => x.sticky && !x.acked));
}

export function evaluate(input: RulesInput): State {
  const { now, snapshot, acks } = input;
  const ageMs = snapshot ? now - snapshot.time : null;
  const stale = ageMs === null || ageMs > RULES.staleSeconds * 1000;
  const { devices, positions } = currentDevices(snapshot, input.changes, input.windowStart);
  const falls = dedupeFalls(input.falls, acks);
  const localMinutes = minutesOfDay(now);
  const midnight = londonMidnight(now);

  const residents = RESIDENTS.map((resident): ResidentView => {
    const position = positions[resident.deviceId] ?? null;
    const ctx: ResidentContext = {
      resident, now, localMinutes, position, area: position ? areaOf(position.x, position.y) : null,
      room: roomView(devices, resident.room), isNight: isNightFor(resident, localMinutes),
    };
    const medication = evaluateMedication(resident, {
      now, coverageStart: input.coverageStart, acks, redExpiryMin: input.redExpiryMin,
      pillboxOpenTimes: input.pillboxOpenTimes
        .filter((o) => o.deviceId === `${resident.room}-pillbox` && o.time >= midnight)
        .map((o) => o.time).sort((a, b) => a - b),
    });
    const reasons: Reason[] = [
      ...fallReasons(ctx, falls, input.redExpiryMin), ...locationReasons(ctx), ...kettleReasons(ctx),
      ...(ctx.isNight ? nightReasons(ctx) : daytimeBedReasons(ctx)),
      ...medication.reasons, ...(stale ? [staleReason(resident, ageMs)] : []),
    ].map((r) => ({ ...r, acked: acks[r.key] ?? null }))
      .sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level]);
    return {
      id: resident.id, name: resident.name, room: resident.room, deviceId: resident.deviceId,
      status: worstLevel(reasons), summary: summaryFor(ctx), reasons,
      tasks: reasons.flatMap((r) => (r.task && !r.acked ? [r.task] : [])),
      position, area: ctx.area, areaText: ctx.area ? areaName(ctx.area) : "unknown", meds: medication.doses,
    };
  });

  residents.sort((a, b) =>
    LEVEL_RANK[b.status] - LEVEL_RANK[a.status] || hasOpenStickyAlert(b) - hasOpenStickyAlert(a) ||
    b.reasons.length - a.reasons.length || a.id.localeCompare(b.id));

  return {
    now, residents, falls,
    rooms: Object.fromEntries(ROOM_IDS.map((id) => [id, roomView(devices, id)])) as State["rooms"], // keys are exactly ROOM_IDS
    feed: { lastSnapshotAt: snapshot?.time ?? null, stale, ageSeconds: ageMs === null ? null : Math.round(ageMs / 1000) },
  };
}

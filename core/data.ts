// Database access: reads the live feed stored by /api/ingest and builds the full view for the UI.
import { db } from "../lib";
import { RESIDENTS, roomOfDevice } from "./config";
import { parseFeedMessage, type FallMessage, type FeedMessage, type SnapshotMessage, type StateChangeMessage } from "./messages";
import { evaluate } from "./rules";
import { HOUR_MS, londonMidnight } from "./time";
import type { Acknowledgement, AlertHistoryRow, EventKind, EventView, FullState, Level, State } from "./types";

// How much history each query reads.
const CHANGE_WINDOW_HOURS = 2;      // enough for "out of bed for 30 min" and "kettle on for 20 min"
const FALL_WINDOW_HOURS = 24;
const ACK_WINDOW_HOURS = 72;
const MAX_CHANGES = 1500;
const MAX_FALLS = 200;
const MAX_PILLBOX_EVENTS = 200;
const MAX_EVENTS_SHOWN = 60;
const MAX_ALERT_HISTORY = 60;

interface EventRow { received_at: string; body: unknown }

const iso = (ms: number): string => new Date(ms).toISOString();

function messagesOf<T extends FeedMessage["type"]>(rows: EventRow[] | null, type: T): Extract<FeedMessage, { type: T }>[] {
  const messages: Extract<FeedMessage, { type: T }>[] = [];
  for (const row of rows ?? []) {
    const message = parseFeedMessage(row.body);
    if (message?.type === type) messages.push(message as Extract<FeedMessage, { type: T }>); // type checked on the line above
    else console.warn(`[state] ignored a stored ${type} event that failed validation`);
  }
  return messages;
}

const EVENT_TEXT: Record<string, (room: string, who: string, state: string) => { kind: EventKind; text: string }> = {
  door: (room, _who, state) => ({ kind: "door", text: `Room ${room} door ${state === "open" ? "opened" : "closed"}` }),
  bed: (_room, who, state) => ({ kind: "bed", text: state === "occupied" ? `${who} got into bed` : `${who} got out of bed` }),
  kettle: (room, _who, state) => ({ kind: "kettle", text: state === "heating" ? `Room ${room} kettle switched on` : `Room ${room} kettle off` }),
  pillbox: (_room, who, state) => ({ kind: "pillbox", text: `${who} ${state === "open" ? "opened" : "closed"} the pillbox` }),
};

export function describeChange(change: StateChangeMessage): EventView | null {
  const room = roomOfDevice(change.deviceId);
  const kind = change.deviceId.split("-")[1];
  const who = RESIDENTS.find((r) => r.room === room)?.name.split(" ")[0] ?? `Room ${room}`;
  const describe = EVENT_TEXT[kind];
  return room && describe ? { time: change.time, ...describe(room, who, change.state) } : null;
}

function buildEvents(changes: StateChangeMessage[], state: State): EventView[] {
  const fromChanges = changes.flatMap((c) => describeChange(c) ?? []);
  const fromFalls = state.falls.map((f): EventView => ({
    time: f.occurredAt, kind: "fall",
    text: `Possible fall: ${f.name} in ${f.areaText}${f.acked ? ` (acknowledged by ${f.acked.by})` : ""}`,
  }));
  return [...fromChanges, ...fromFalls].sort((a, b) => b.time - a.time).slice(0, MAX_EVENTS_SHOWN);
}

interface AlertRow { key: string; resident_id: string; level: Level; text: string; first_seen: string; last_seen: string }

/** Remembers every amber/red alert we see, so staff can look back at what happened. */
async function recordAlerts(state: State): Promise<void> {
  const live = state.residents.flatMap((r) => r.reasons.filter((x) => x.level !== "green")
    .map((x) => ({ key: x.key, resident_id: r.id, level: x.level, text: x.text, last_seen: iso(state.now) })));
  if (live.length === 0) return;
  const { error } = await db().from("alerts").upsert(live, { onConflict: "key" }); // first_seen keeps its default
  if (error) console.error("[state] could not record alert history:", error.message);
}

function buildAlertHistory(stored: AlertRow[], state: State, acks: Record<string, Acknowledgement>): AlertHistoryRow[] {
  const rows = new Map(stored.map((a) => [a.key, a]));
  const liveKeys = new Set<string>();
  for (const r of state.residents) {
    for (const x of r.reasons.filter((x) => x.level !== "green")) {
      liveKeys.add(x.key);
      rows.set(x.key, { key: x.key, resident_id: r.id, level: x.level, text: x.text, first_seen: rows.get(x.key)?.first_seen ?? iso(state.now), last_seen: iso(state.now) });
    }
  }
  return [...rows.values()].sort((a, b) => Date.parse(b.first_seen) - Date.parse(a.first_seen)).slice(0, MAX_ALERT_HISTORY)
    .map((a) => ({
      key: a.key, residentId: a.resident_id, name: RESIDENTS.find((r) => r.id === a.resident_id)?.name ?? "Resident",
      level: a.level, text: a.text, firstSeen: a.first_seen, lastSeen: a.last_seen, active: liveKeys.has(a.key), acked: acks[a.key] ?? null,
    }));
}

export async function loadState(now: number): Promise<FullState> {
  const client = db();
  const changeSince = now - CHANGE_WINDOW_HOURS * HOUR_MS;
  const feedEvents = () => client.from("raw_events").select("received_at,body");
  const [latest, first, changes, falls, pills, acks, alerts] = await Promise.all([
    feedEvents().eq("body->>type", "state_snapshot").order("id", { ascending: false }).limit(1),
    feedEvents().eq("body->>type", "state_snapshot").order("id", { ascending: true }).limit(1),
    feedEvents().eq("body->>type", "state_change").gte("received_at", iso(changeSince)).order("id", { ascending: false }).limit(MAX_CHANGES),
    feedEvents().eq("body->>type", "fall_detected").gte("received_at", iso(now - FALL_WINDOW_HOURS * HOUR_MS)).order("id", { ascending: false }).limit(MAX_FALLS),
    feedEvents().eq("body->>type", "state_change").like("body->>deviceId", "%-pillbox").eq("body->>state", "open")
      .gte("received_at", iso(londonMidnight(now) - HOUR_MS)).order("id", { ascending: false }).limit(MAX_PILLBOX_EVENTS),
    client.from("acks").select("key,by_user,at").gte("at", iso(now - ACK_WINDOW_HOURS * HOUR_MS)),
    client.from("alerts").select("key,resident_id,level,text,first_seen,last_seen").order("first_seen", { ascending: false }).limit(MAX_ALERT_HISTORY),
  ]);
  const failed = [latest, first, changes, falls, pills, acks, alerts].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);

  const ackMap: Record<string, Acknowledgement> = {};
  for (const a of acks.data ?? []) ackMap[a.key] = { by: a.by_user, at: a.at };

  const snapshot: SnapshotMessage | null = messagesOf(latest.data as EventRow[] | null, "state_snapshot")[0] ?? null; // untyped JSON column, validated by parseFeedMessage
  const firstSnapshot = messagesOf(first.data as EventRow[] | null, "state_snapshot")[0];
  const changeMessages = messagesOf(changes.data as EventRow[] | null, "state_change");
  const fallMessages: FallMessage[] = messagesOf(falls.data as EventRow[] | null, "fall_detected");

  const state = evaluate({
    now, snapshot, coverageStart: firstSnapshot?.time ?? null, windowStart: changeSince,
    changes: changeMessages, falls: fallMessages, acks: ackMap,
    pillboxOpenTimes: messagesOf(pills.data as EventRow[] | null, "state_change").map((m) => ({ deviceId: m.deviceId, time: m.time })),
  });
  await recordAlerts(state);
  return { ...state, events: buildEvents(changeMessages, state), alertHistory: buildAlertHistory(alerts.data as AlertRow[], state, ackMap) };
}

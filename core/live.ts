// Live unattended monitoring: keeps the engine's state in the database so every incoming message (and a
// once-a-minute watchdog) can advance it with nobody viewing the website.
import { db } from "../lib";
import { advance, createMonitor, step, type MonitorState, type StepResult } from "./monitor";
import type { FeedMessage } from "./messages";
import type { ReportRecord } from "./report";

const MAX_ATTEMPTS = 4;

interface StateRow { version: number; state: MonitorState; last_ingest_at: string }

async function loadRow(): Promise<StateRow | null> {
  const { data, error } = await db().from("monitor_state").select("version,state,last_ingest_at").eq("id", 1).maybeSingle();
  if (error) throw new Error(`could not read monitor state: ${error.message}`);
  return data as StateRow | null; // jsonb column written only by this module
}

/** Saves the new state only if nobody else changed it meanwhile. Returns false when we lost the race. */
async function saveRow(row: StateRow | null, state: MonitorState, touchedByFeed: boolean): Promise<boolean> {
  const client = db();
  const lastIngest = touchedByFeed ? new Date().toISOString() : row?.last_ingest_at ?? new Date().toISOString();
  if (!row) {
    const { error } = await client.from("monitor_state").insert({ id: 1, version: 1, state, last_ingest_at: lastIngest });
    return !error; // a duplicate key means another message created it first: retry
  }
  const { data, error } = await client.from("monitor_state")
    .update({ state, version: row.version + 1, last_ingest_at: lastIngest, updated_at: new Date().toISOString() })
    .eq("id", 1).eq("version", row.version).select("version");
  if (error) throw new Error(`could not save monitor state: ${error.message}`);
  return (data ?? []).length === 1;
}

async function storeRecords(records: ReportRecord[]): Promise<void> {
  if (records.length === 0) return;
  const rows = records.map((r) => ({
    time: r.time, type: r.type, target_id: r.targetId,
    color: r.type === "alert" ? r.color : null, action: r.type === "action" ? r.action : null,
    location_id: r.type === "action" ? r.locationId ?? null : null,
  }));
  const { error } = await db().from("staff_messages").insert(rows);
  if (error) console.error("[live] generated messages could not be stored:", error.message);
}

async function apply(change: (state: MonitorState, row: StateRow | null) => StepResult, fromFeed: boolean): Promise<ReportRecord[]> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const row = await loadRow();
    const result = change(row?.state ?? createMonitor(), row);
    if (await saveRow(row, result.state, fromFeed)) {
      await storeRecords(result.records);
      return result.records;
    }
  }
  throw new Error("monitor state kept changing; gave up after several attempts");
}

/** Called for every valid device message that arrives. */
export const processLiveMessage = (message: FeedMessage): Promise<ReportRecord[]> => apply((state) => step(state, message), true);

/**
 * Called once a minute. If the feed has gone quiet, the simulated clock moves on by the real time that has
 * passed since the last message (so it works whether the feed uses real or simulated times).
 */
export const runWatchdog = (nowMs: number): Promise<ReportRecord[]> =>
  apply((state, row) => {
    if (!row || state.now === null) return { state, records: [] };
    const silentMs = nowMs - Date.parse(row.last_ingest_at);
    return advance(state, state.now + Math.max(0, silentMs));
  }, false);

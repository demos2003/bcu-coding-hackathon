// Activity reports (events and alert history) that staff can download.
import { db } from "../lib";
import { RESIDENTS } from "./config";
import { describeChange } from "./data";
import { parseFeedMessage, type FallMessage, type StateChangeMessage } from "./messages";
import { dedupeFalls } from "./rules";
import { HOUR_MS, londonDateKey, londonDateTime } from "./time";
import type { CsvCell } from "./csv";
import type { Acknowledgement } from "./types";

export type ReportKind = "events" | "alerts";
export interface Report { filename: string; headers: string[]; rows: CsvCell[][] }

const EVENT_REPORT_HOURS = 24;
const MAX_REPORT_ROWS = 5000;
const iso = (ms: number): string => new Date(ms).toISOString();

interface StoredRow { received_at: string; body: unknown }

async function storedMessages(type: string, sinceMs: number): Promise<StoredRow[]> {
  const { data, error } = await db().from("raw_events").select("received_at,body").eq("body->>type", type)
    .gte("received_at", iso(sinceMs)).order("id", { ascending: false }).limit(MAX_REPORT_ROWS);
  if (error) throw new Error(error.message);
  return (data ?? []) as StoredRow[]; // untyped JSON column, validated by parseFeedMessage below
}

async function loadAcks(sinceMs: number): Promise<Record<string, Acknowledgement>> {
  const { data, error } = await db().from("acks").select("key,by_user,at").gte("at", iso(sinceMs));
  if (error) throw new Error(error.message);
  return Object.fromEntries((data ?? []).map((a) => [a.key, { by: a.by_user, at: a.at }]));
}

async function eventsReport(now: number): Promise<Report> {
  const since = now - EVENT_REPORT_HOURS * HOUR_MS;
  const [changeRows, fallRows, acks] = await Promise.all([storedMessages("state_change", since), storedMessages("fall_detected", since), loadAcks(since)]);
  const changes = changeRows.map((r) => parseFeedMessage(r.body)).filter((m): m is StateChangeMessage => m?.type === "state_change");
  const falls = fallRows.map((r) => parseFeedMessage(r.body)).filter((m): m is FallMessage => m?.type === "fall_detected");
  const events = [
    ...changes.flatMap((c) => describeChange(c) ?? []),
    ...dedupeFalls(falls, acks).map((f) => ({ time: f.occurredAt, kind: "fall", text: `Possible fall: ${f.name} in ${f.areaText}${f.acked ? ` (acknowledged by ${f.acked.by})` : ""}` })),
  ].sort((a, b) => a.time - b.time);
  return {
    filename: `activity-events-${londonDateKey(now)}.csv`,
    headers: ["time_utc", "time_uk", "kind", "description"],
    rows: events.map((e) => [iso(e.time), londonDateTime(e.time), e.kind, e.text]),
  };
}

async function alertsReport(now: number): Promise<Report> {
  const [alerts, acks] = await Promise.all([
    db().from("alerts").select("key,resident_id,level,text,first_seen,last_seen").order("first_seen", { ascending: true }).limit(MAX_REPORT_ROWS),
    loadAcks(0),
  ]);
  if (alerts.error) throw new Error(alerts.error.message);
  return {
    filename: `alert-history-${londonDateKey(now)}.csv`,
    headers: ["first_seen_utc", "first_seen_uk", "last_seen_utc", "resident", "level", "description", "acknowledged_by", "acknowledged_at_utc"],
    rows: (alerts.data ?? []).map((a) => [
      a.first_seen, londonDateTime(Date.parse(a.first_seen)), a.last_seen,
      RESIDENTS.find((r) => r.id === a.resident_id)?.name ?? "Resident", a.level, a.text,
      acks[a.key]?.by ?? "", acks[a.key]?.at ?? "",
    ]),
  };
}

export function loadReport(kind: ReportKind, now: number): Promise<Report> {
  return kind === "events" ? eventsReport(now) : alertsReport(now);
}

// Stage 2 result records (STAGE-2-BRIEF.md "Result format") and a validator that mirrors its JSON Schema
// plus the ID checks the brief asks for (resident IDs, location IDs and device IDs are different things).
import { RESIDENTS } from "./config";
import type { Level } from "./types";

export type ActionName = "check_on_resident" | "remind_resident_to_take_medication" | "check_device";
export type LocationId = "A" | "B" | "C" | "corridor" | "lounge";

export interface AlertRecord { time: string; type: "alert"; targetId: string; color: Level }
export interface ActionRecord { time: string; type: "action"; targetId: string; action: ActionName; locationId?: LocationId }
export type ReportRecord = AlertRecord | ActionRecord;

export const LOCATION_IDS: readonly LocationId[] = ["A", "B", "C", "corridor", "lounge"];
const COLORS: readonly string[] = ["green", "amber", "red"];
const ACTIONS: readonly string[] = ["check_on_resident", "remind_resident_to_take_medication", "check_device"];
const ROOM_DEVICE_ID = /^[ABC]-(door|bed|kettle|pillbox)$/;
const UTC_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

const RESIDENT_IDS = RESIDENTS.map((r) => r.id);
const WEARABLE_IDS = RESIDENTS.map((r) => r.deviceId);

export const isResidentId = (id: string): boolean => RESIDENT_IDS.includes(id);
export const isLocationId = (id: string): id is LocationId => (LOCATION_IDS as readonly string[]).includes(id);
export const isDeviceId = (id: string): boolean => ROOM_DEVICE_ID.test(id) || WEARABLE_IDS.includes(id);

/** Whole-second UTC time like the feed uses, e.g. "2026-12-11T08:35:00Z". */
export const toUtc = (ms: number): string => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");

const ALLOWED_KEYS = ["time", "type", "targetId", "color", "action", "locationId"];

/** Returns a list of problems; an empty list means the report follows the brief. */
export function validateReport(report: unknown): string[] {
  if (!Array.isArray(report)) return ["The report must be a JSON array."];
  const problems: string[] = [];
  report.forEach((r: unknown, i) => {
    const at = `record ${i}`;
    if (typeof r !== "object" || r === null || Array.isArray(r)) return void problems.push(`${at}: not an object`);
    const rec = r as Record<string, unknown>; // shape is checked field by field below
    for (const key of Object.keys(rec)) if (!ALLOWED_KEYS.includes(key)) problems.push(`${at}: unexpected field "${key}"`);
    if (typeof rec.time !== "string" || !UTC_TIMESTAMP.test(rec.time)) problems.push(`${at}: time must be a UTC timestamp ending in Z`);
    if (typeof rec.targetId !== "string" || rec.targetId === "") return void problems.push(`${at}: targetId is required`);
    if (rec.type === "alert") {
      if (!COLORS.includes(rec.color as string)) problems.push(`${at}: color must be green, amber or red`);
      if ("action" in rec || "locationId" in rec) problems.push(`${at}: an alert must not have action or locationId`);
      if (!isResidentId(rec.targetId) && !isLocationId(rec.targetId)) problems.push(`${at}: alert targetId "${rec.targetId}" must be a resident ID or location ID`);
    } else if (rec.type === "action") {
      if (!ACTIONS.includes(rec.action as string)) return void problems.push(`${at}: unknown action`);
      if ("color" in rec) problems.push(`${at}: an action must not have color`);
      if (rec.action === "check_device" && !isDeviceId(rec.targetId)) problems.push(`${at}: check_device targetId "${rec.targetId}" must be a device ID`);
      if (rec.action !== "check_device" && !isResidentId(rec.targetId)) problems.push(`${at}: ${rec.action} targetId "${rec.targetId}" must be a resident ID`);
      if ("locationId" in rec && (rec.action !== "check_on_resident" || !isLocationId(String(rec.locationId))))
        problems.push(`${at}: locationId is only allowed on check_on_resident and must be a location ID`);
    } else problems.push(`${at}: type must be alert or action`);
  });
  return problems;
}

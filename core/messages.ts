// Typed device messages and validation. Everything from the live feed passes through
// parseFeedMessage before the rest of the code sees it (CLAUDE.md section 5).
import { RESIDENTS } from "./config";

export interface Position { x: number; y: number }
export type RoomDeviceKind = "door" | "bed" | "kettle" | "pillbox";

/** Allowed `state` values per room device kind, copied from the brief. */
export const ROOM_DEVICE_STATES: Record<RoomDeviceKind, readonly string[]> = {
  door: ["open", "closed"],
  bed: ["occupied", "unoccupied"],
  kettle: ["heating", "idle"],
  pillbox: ["open", "closed"],
};

export interface WearableReading { deviceId: string; position: Position }
export interface RoomDeviceReading { deviceId: string; state: string }
export type DeviceReading = WearableReading | RoomDeviceReading;

export interface SnapshotMessage { type: "state_snapshot"; time: number; readings: DeviceReading[] }
export interface StateChangeMessage { type: "state_change"; time: number; deviceId: string; state: string }
export interface FallMessage { type: "fall_detected"; time: number; deviceId: string; occurredAt: number; position: Position }
export type FeedMessage = SnapshotMessage | StateChangeMessage | FallMessage;

const ROOM_DEVICE_ID = /^([ABC])-(door|bed|kettle|pillbox)$/;
const UTC_TIMESTAMP = /Z$/;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function utcTime(v: unknown): number | null {
  if (typeof v !== "string" || !UTC_TIMESTAMP.test(v)) return null;
  const ms = Date.parse(v);
  return Number.isNaN(ms) ? null : ms;
}

function position(v: unknown): Position | null {
  if (!isRecord(v) || typeof v.x !== "number" || typeof v.y !== "number") return null;
  return { x: v.x, y: v.y };
}

const isWearableId = (id: unknown): id is string => RESIDENTS.some((r) => r.deviceId === id);

export function roomDeviceKind(deviceId: string): RoomDeviceKind | null {
  const match = ROOM_DEVICE_ID.exec(deviceId);
  return match ? (match[2] as RoomDeviceKind) : null; // regex limits group 2 to RoomDeviceKind
}

function isValidRoomState(deviceId: unknown, state: unknown): boolean {
  if (typeof deviceId !== "string" || typeof state !== "string") return false;
  const kind = roomDeviceKind(deviceId);
  return kind !== null && ROOM_DEVICE_STATES[kind].includes(state);
}

function reading(v: unknown): DeviceReading | null {
  if (!isRecord(v) || typeof v.deviceId !== "string") return null;
  if (isWearableId(v.deviceId)) {
    const p = position(v.position);
    return p ? { deviceId: v.deviceId, position: p } : null;
  }
  return isValidRoomState(v.deviceId, v.state) ? { deviceId: v.deviceId, state: v.state as string } : null; // checked above
}

function parseSnapshot(raw: Record<string, unknown>, time: number): SnapshotMessage | null {
  if (!Array.isArray(raw.devices)) return null;
  const readings = raw.devices.map(reading);
  // Drop unreadable entries rather than the whole snapshot: one bad reading must not blind staff.
  return { type: "state_snapshot", time, readings: readings.filter((r): r is DeviceReading => r !== null) };
}

function parseFall(raw: Record<string, unknown>, time: number): FallMessage | null {
  const occurredAt = utcTime(raw.occurredAt);
  const at = position(raw.position);
  if (!isWearableId(raw.deviceId) || occurredAt === null || at === null) return null;
  return { type: "fall_detected", time, deviceId: raw.deviceId, occurredAt, position: at };
}

/** Returns a typed message, or null for anything that is not valid device data (e.g. heartbeats). */
export function parseFeedMessage(raw: unknown): FeedMessage | null {
  if (!isRecord(raw)) return null;
  const time = utcTime(raw.time);
  if (time === null) return null;
  switch (raw.type) {
    case "state_snapshot": return parseSnapshot(raw, time);
    case "state_change":
      return isValidRoomState(raw.deviceId, raw.state)
        ? { type: "state_change", time, deviceId: raw.deviceId as string, state: raw.state as string } // checked above
        : null;
    case "fall_detected": return parseFall(raw, time);
    default: return null;
  }
}

// Builders for rule tests. Time is fixed: tests never read the real clock.
import type { FallMessage, SnapshotMessage, StateChangeMessage } from "../core/messages";
import { evaluate, type RulesInput } from "../core/rules";
import { MINUTE_MS } from "../core/time";
import type { ResidentView, State } from "../core/types";

/** 10:00 UK time on 10 Dec 2026 (UK is on UTC in December). */
export const MORNING = Date.parse("2026-12-10T10:00:05Z");
export const at = (iso: string): number => Date.parse(iso);
export const minutesBefore = (now: number, minutes: number): number => now - minutes * MINUTE_MS;

const QUIET_ROOM_DEVICES: Record<string, string> = Object.fromEntries(
  ["A", "B", "C"].flatMap((room) => [[`${room}-door`, "closed"], [`${room}-bed`, "unoccupied"], [`${room}-kettle`, "idle"], [`${room}-pillbox`, "closed"]]));
/** Each resident in the middle of their own room. */
const HOME_POSITIONS: Record<string, { x: number; y: number }> = {
  "wearable-01": { x: 100, y: 60 }, "wearable-02": { x: 300, y: 60 }, "wearable-03": { x: 500, y: 60 },
};

export interface SnapshotOptions { time?: number; states?: Record<string, string>; positions?: Record<string, { x: number; y: number }> }

export function snapshot(options: SnapshotOptions = {}): SnapshotMessage {
  const states = { ...QUIET_ROOM_DEVICES, ...options.states };
  const positions = { ...HOME_POSITIONS, ...options.positions };
  return {
    type: "state_snapshot", time: options.time ?? MORNING,
    readings: [
      ...Object.entries(positions).map(([deviceId, position]) => ({ deviceId, position })),
      ...Object.entries(states).map(([deviceId, state]) => ({ deviceId, state })),
    ],
  };
}

export const change = (time: number, deviceId: string, state: string): StateChangeMessage => ({ type: "state_change", time, deviceId, state });
export const fall = (deviceId: string, occurredAt: number, sentAt: number, x = 100, y = 60): FallMessage =>
  ({ type: "fall_detected", time: sentAt, deviceId, occurredAt, position: { x, y } });

/** By default the feed has just started, so no medication verdicts are made (coverageStart = now). */
export function input(overrides: Partial<RulesInput> = {}): RulesInput {
  const now = overrides.now ?? MORNING;
  return {
    now, snapshot: snapshot({ time: now }), coverageStart: now, windowStart: minutesBefore(now, 120),
    changes: [], falls: [], pillboxOpenTimes: [], acks: {}, ...overrides,
  };
}

export const run = (overrides: Partial<RulesInput> = {}): State => evaluate(input(overrides));
export const resident = (state: State, id: string): ResidentView => {
  const found = state.residents.find((r) => r.id === id);
  if (!found) throw new Error(`resident ${id} missing`);
  return found;
};
export const reasonTexts = (r: ResidentView): string[] => r.reasons.map((x) => x.text);

// Works out the current state of every device from the latest snapshot plus newer changes.
import type { Position, SnapshotMessage, StateChangeMessage } from "./messages";
import type { DeviceView } from "./types";

export interface DeviceSnapshot {
  devices: Record<string, DeviceView>;
  positions: Record<string, Position>;
}

export const UNKNOWN_DEVICE: DeviceView = { state: "unknown", since: null };

/**
 * `windowStart` is how far back `changes` reaches. A device with no change in that window has been
 * in its state "at least" that long, so we use it as the `since` time (a safe lower bound).
 * Messages can arrive out of order, so changes are sorted by their own timestamp.
 */
export function currentDevices(snapshot: SnapshotMessage | null, changes: StateChangeMessage[], windowStart: number): DeviceSnapshot {
  const devices: Record<string, DeviceView> = {};
  const positions: Record<string, Position> = {};
  for (const reading of snapshot?.readings ?? []) {
    if ("position" in reading) positions[reading.deviceId] = reading.position;
    else devices[reading.deviceId] = { state: reading.state, since: null };
  }

  const latestChange = new Map<string, StateChangeMessage>();
  for (const change of [...changes].sort((a, b) => a.time - b.time)) latestChange.set(change.deviceId, change);
  for (const [deviceId, change] of latestChange) {
    const newerThanSnapshot = !snapshot || change.time > snapshot.time;
    const current = devices[deviceId];
    if (newerThanSnapshot || !current) devices[deviceId] = { state: change.state, since: change.time };
    else if (current.state === change.state) current.since = change.time;
  }
  for (const view of Object.values(devices)) if (view.since === null) view.since = windowStart;
  return { devices, positions };
}

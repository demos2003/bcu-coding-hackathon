// View models shared by the rules, the API and the UI.
import type { AreaId, RoomId } from "./config";
import type { Position } from "./messages";

export type Level = "green" | "amber" | "red";

export interface Acknowledgement { by: string; at: string }

export interface Reason {
  key: string;            // stable id, used to acknowledge and to de-duplicate alert history
  level: Level;
  text: string;           // plain words for staff
  task?: string;          // what staff should do
  sticky?: boolean;       // stays until staff acknowledge it (falls, missed medication)
  ackable?: boolean;      // staff can press "I'm on it"
  acked?: Acknowledgement | null;
}

export type DoseStatus = "upcoming" | "due" | "on_time" | "late" | "overdue" | "missed" | "no_data";
export interface DoseView {
  key: string; time: string; label: string; status: DoseStatus;
  takenAt?: number; minutes?: number; acked?: Acknowledgement | null;
}

export interface DeviceView { state: string; since: number | null }

export interface ResidentView {
  id: string; name: string; room: RoomId; deviceId: string;
  status: Level; summary: string; reasons: Reason[]; tasks: string[];
  position: Position | null; area: AreaId | null; areaText: string;
  meds: DoseView[];
}

export interface FallView {
  key: string; residentId: string; name: string; position: Position;
  areaText: string; occurredAt: number; acked: Acknowledgement | null;
}

export interface RoomView { door: DeviceView; bed: DeviceView; kettle: DeviceView; pillbox: DeviceView }

export interface State {
  now: number;
  feed: { lastSnapshotAt: number | null; stale: boolean; ageSeconds: number | null };
  residents: ResidentView[];
  rooms: Record<RoomId, RoomView>;
  falls: FallView[];
}

export type EventKind = "fall" | "door" | "bed" | "kettle" | "pillbox";
export interface EventView { time: number; text: string; kind: EventKind }
export interface AlertHistoryRow {
  key: string; residentId: string; name: string; level: Level; text: string;
  firstSeen: string; lastSeen: string; active: boolean; acked: Acknowledgement | null;
}
export interface FullState extends State { events: EventView[]; alertHistory: AlertHistoryRow[] }

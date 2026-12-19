// Plain-words wording for alert and action records, shared by the dashboard and the replay page.
import { AREAS, RESIDENTS } from "../core/config";

export interface DescribableRecord {
  type: "alert" | "action";
  targetId: string;
  color?: string | null;
  action?: string | null;
  locationId?: string | null;
}

export const COLOUR_LABEL: Record<string, string> = { green: "Green", amber: "Amber", red: "Red" };
const COLOUR_MEANING: Record<string, string> = { green: "all clear", amber: "worth a look", red: "needs attention now" };

const placeName = (id: string): string => AREAS.find((a) => a.id === id)?.label ?? id;
const residentName = (id: string): string => RESIDENTS.find((r) => r.id === id)?.name ?? id;

export const targetName = (id: string): string => (RESIDENTS.some((r) => r.id === id) ? residentName(id) : placeName(id));

function deviceName(id: string): string {
  const owner = RESIDENTS.find((r) => r.deviceId === id);
  if (owner) return `${owner.name}'s wearable`;
  const [room, kind] = id.split("-");
  return `Room ${room} ${kind}`;
}

/** What staff should do, or what changed, in one short sentence. */
export function describeRecord(record: DescribableRecord): string {
  if (record.type === "alert") return `${targetName(record.targetId)} is ${COLOUR_LABEL[record.color ?? ""]?.toLowerCase() ?? record.color} (${COLOUR_MEANING[record.color ?? ""] ?? ""})`;
  const where = record.locationId ? ` (${placeName(record.locationId)})` : "";
  switch (record.action) {
    case "check_on_resident": return `Go and check on ${residentName(record.targetId)}${where}`;
    case "remind_resident_to_take_medication": return `Remind ${residentName(record.targetId)} to take their medication`;
    default: return `Check ${deviceName(record.targetId)}`;
  }
}

// Static facts from STAGE-1-BRIEF.md: residents, floor layout, routines.

export type RoomId = "A" | "B" | "C";

export interface Resident {
  id: string;
  name: string;
  room: RoomId;
  deviceId: string;
  getUp: number; // minutes after midnight, UK time
  bed: number; // usual bedtime, minutes after midnight, UK time
  meds: string[]; // "HH:MM" UK time
  rest?: [number, number]; // usual afternoon rest window (with tolerance), minutes
}

const hm = (s: string): number => {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
};

export const RESIDENTS: Resident[] = [
  { id: "resident-01", name: "Alice Morgan", room: "A", deviceId: "wearable-01",
    getUp: hm("07:30"), bed: hm("21:30"), meds: ["07:45", "13:00", "19:30"] },
  { id: "resident-02", name: "Daniel Reed", room: "B", deviceId: "wearable-02",
    getUp: hm("08:00"), bed: hm("22:00"), meds: ["09:00", "12:30", "19:00"],
    rest: [hm("13:15"), hm("14:30")] }, // usual nap 13:30-14:15 +/- 15 min
  { id: "resident-03", name: "Priya Shah", room: "C", deviceId: "wearable-03",
    getUp: hm("06:45"), bed: hm("21:00"), meds: ["08:00", "20:00"],
    rest: [hm("13:45"), hm("14:45")] }, // "sometimes" naps around 14:00
];

// Floor is 600 x 330 units (1 unit = 0.025 m). Origin top-left, y grows downwards.
export const FLOOR = { w: 600, h: 330 };

export const AREAS = [
  { id: "A", label: "Room A", x: 0, y: 0, w: 200, h: 120 },
  { id: "B", label: "Room B", x: 200, y: 0, w: 200, h: 120 },
  { id: "C", label: "Room C", x: 400, y: 0, w: 200, h: 120 },
  { id: "corridor", label: "Corridor", x: 0, y: 120, w: 600, h: 75 },
  { id: "lounge", label: "Lounge", x: 0, y: 195, w: 600, h: 135 },
] as const;

export const OPENINGS = [
  { id: "A", x1: 82, y1: 120, x2: 118, y2: 120 },
  { id: "B", x1: 282, y1: 120, x2: 318, y2: 120 },
  { id: "C", x1: 482, y1: 120, x2: 518, y2: 120 },
  { id: "lounge", x1: 276, y1: 195, x2: 324, y2: 195 },
  { id: "outside", x1: 600, y1: 143, x2: 600, y2: 179 },
];

export const OBJECTS = [
  { area: "A", kind: "bed", x1: 18, x2: 61, y1: 35, y2: 113 },
  { area: "A", kind: "kettle", x1: 139, x2: 183, y1: 47, y2: 74 },
  { area: "A", kind: "chair", x1: 151, x2: 171, y1: 82, y2: 101 },
  { area: "B", kind: "bed", x1: 343, x2: 386, y1: 35, y2: 113 },
  { area: "B", kind: "kettle", x1: 219, x2: 263, y1: 49, y2: 76 },
  { area: "B", kind: "chair", x1: 231, x2: 251, y1: 83, y2: 102 },
  { area: "C", kind: "bed", x1: 422, x2: 465, y1: 35, y2: 113 },
  { area: "C", kind: "kettle", x1: 535, x2: 579, y1: 88, y2: 115 },
  { area: "C", kind: "chair", x1: 548, x2: 568, y1: 41, y2: 60 },
  { area: "lounge", kind: "sofa", x1: 55, x2: 160, y1: 244, y2: 274 },
  { area: "lounge", kind: "tv", x1: 80, x2: 134, y1: 303, y2: 315 },
  { area: "lounge", kind: "table", x1: 485, x2: 563, y1: 237, y2: 283 },
];

// Not in the brief: where we draw each room's pillbox icon (beside the bed).
export const PILLBOX_POS: Record<RoomId, { x: number; y: number }> = {
  A: { x: 70, y: 40 }, B: { x: 331, y: 40 }, C: { x: 474, y: 40 },
};

export type AreaId = "A" | "B" | "C" | "corridor" | "lounge" | "outside";

export function areaOf(x: number, y: number): AreaId {
  if (x < 0 || y < 0 || x > FLOOR.w || y > FLOOR.h) return "outside";
  if (y < 120) return x < 200 ? "A" : x < 400 ? "B" : "C";
  if (y < 195) return "corridor";
  return "lounge";
}

export const areaName = (a: AreaId): string =>
  a === "outside" ? "outside the building"
    : a === "corridor" ? "the corridor"
    : a === "lounge" ? "the lounge" : `Room ${a}`;

// Tunable thresholds (minutes unless stated). Documented in README.
export const RULES = {
  staleSeconds: 30,           // feed sends a snapshot every 5 s
  medWindow: 15,              // normal window: +/- 15 min
  medMaxLate: 60,             // red after 1 hour
  lateTakenShowMin: 60,       // keep "taken late" amber for this long
  unexpectedPillShowMin: 30,  // keep "unexpected pillbox" amber for this long
  nightGraceMin: 30,          // night starts this long after usual bedtime
  earlyRiseGraceMin: 30,      // night ends this long before the usual get-up time: waking a little early is normal
  nightOutOfBedAmber: 2,
  nightOutOfBedRed: 30,
  kettleLongMin: 20,
  dayInBedMin: 45,
  dayInBedAfterGetUpMin: 60,  // "daytime" runs from 1 h after getting up ...
  dayInBedBeforeBedMin: 60,   // ... until 1 h before usual bedtime
  fallReviewHours: 24,        // unacknowledged falls older than this are not raised again
  unattendedRedMin: 30,       // with nobody to acknowledge, a fall or missed dose stays red this long, then stops being raised
  alertBucketMin: 30,         // position-based alerts have no natural start time, so group by 30 min
  exitZone: { x: 560, y1: 130, y2: 190 }, // near the outside door
};

/** Room letter from a device id such as "B-kettle"; null for wearables. */
export function roomOfDevice(deviceId: string): RoomId | null {
  const prefix = deviceId.split("-")[0];
  return prefix === "A" || prefix === "B" || prefix === "C" ? prefix : null;
}

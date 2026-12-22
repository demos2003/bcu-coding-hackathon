// UK-time helpers. Feed timestamps are UTC; routines are UK local time.
const fmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London", hour12: false,
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
});

interface LondonParts { y: number; m: number; d: number; h: number; mi: number; s: number }

// Formatting a date in a time zone is slow, and one evaluation asks about the same instant many times,
// so recent answers are remembered. The cache is cleared when it grows, so memory stays small.
const PARTS_CACHE_LIMIT = 4096;
const partsCache = new Map<number, LondonParts>();

export function londonParts(ms: number): LondonParts {
  const cached = partsCache.get(ms);
  if (cached) return cached;
  const p: Record<string, string> = {};
  for (const x of fmt.formatToParts(new Date(ms))) p[x.type] = x.value;
  const parts = { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second };
  if (partsCache.size >= PARTS_CACHE_LIMIT) partsCache.clear();
  partsCache.set(ms, parts);
  return parts;
}

/** UTC instant for a UK wall-clock time. */
export function londonToUtc(y: number, m: number, d: number, h: number, mi: number): number {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const p = londonParts(guess);
  const off = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - guess;
  return guess - off;
}

export const minutesOfDay = (ms: number): number => {
  const p = londonParts(ms);
  return p.h * 60 + p.mi;
};

export const londonDateKey = (ms: number): string => {
  const p = londonParts(ms);
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
};

export const londonMidnight = (ms: number): number => {
  const p = londonParts(ms);
  return londonToUtc(p.y, p.m, p.d, 0, 0);
};

export const clock = (ms: number): string =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));

export const MINUTE_MS = 60_000;
export const HOUR_MS = 3_600_000;
export const toMinutes = (ms: number): number => Math.round(ms / MINUTE_MS);
export const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;

const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
});
/** "2026-12-10 16:12" in UK time, for reports that staff read. */
export function londonDateTime(ms: number): string {
  const p: Record<string, string> = {};
  for (const part of dateTimeFormat.formatToParts(new Date(ms))) p[part.type] = part.value;
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

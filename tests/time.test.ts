import { describe, expect, it } from "vitest";
import { at } from "./helpers";
import { clock, londonDateKey, londonMidnight, londonToUtc, minutesOfDay } from "../core/time";

describe("UK time helpers", () => {
  it("matches UTC in winter", () => {
    expect(minutesOfDay(at("2026-12-10T10:30:00Z"))).toBe(10 * 60 + 30);
    expect(londonToUtc(2026, 12, 10, 13, 0)).toBe(at("2026-12-10T13:00:00Z"));
  });

  it("is one hour ahead of UTC in summer", () => {
    expect(minutesOfDay(at("2026-07-01T12:00:00Z"))).toBe(13 * 60);
    expect(londonToUtc(2026, 7, 1, 13, 0)).toBe(at("2026-07-01T12:00:00Z"));
    expect(clock(at("2026-07-01T12:00:00Z"))).toBe("13:00");
  });

  it("changes UK date at local midnight, not UTC midnight, in summer", () => {
    expect(londonDateKey(at("2026-07-01T23:30:00Z"))).toBe("2026-07-02");
    expect(londonMidnight(at("2026-07-01T10:00:00Z"))).toBe(at("2026-06-30T23:00:00Z"));
  });
});

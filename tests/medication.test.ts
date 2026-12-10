import { describe, expect, it } from "vitest";
import { MINUTE_MS } from "../core/time";
import { at, reasonTexts, resident, run, snapshot, type SnapshotOptions } from "./helpers";

const ALICE = "resident-01"; // doses 07:45, 13:00, 19:30
const FEED_START = at("2026-12-10T12:00:00Z"); // after the morning dose window, so only the 13:00 dose is judged
const LUNCH = at("2026-12-10T13:00:00Z");
const plusMinutes = (base: number, minutes: number): number => base + minutes * MINUTE_MS;

/** Alice's 13:00 dose, checked `nowMinutes` after 13:00, with the pillbox opened at the given minutes after 13:00. */
function lunch(nowMinutes: number, opens: number[] = [], extra: { acks?: Record<string, { by: string; at: string }>; coverageStart?: number } = {}) {
  const now = plusMinutes(LUNCH, nowMinutes);
  const options: SnapshotOptions = { time: now };
  const state = run({
    now, snapshot: snapshot(options), coverageStart: extra.coverageStart ?? FEED_START, acks: extra.acks ?? {},
    pillboxOpenTimes: opens.map((m) => ({ deviceId: "A-pillbox", time: plusMinutes(LUNCH, m) })),
  });
  const alice = resident(state, ALICE);
  return { alice, dose: alice.meds.find((d) => d.time === "13:00")! };
}

describe("medication taken", () => {
  it.each([[-15], [0], [15]])("is on time when the pillbox opens %i minutes from the scheduled time", (offset) => {
    const { dose, alice } = lunch(offset + 1, [offset]);
    expect(dose.status).toBe("on_time");
    expect(reasonTexts(alice).filter((t) => t.includes("medication"))).toEqual([]);
  });

  it("is late and amber when taken 16 minutes after", () => {
    const { dose, alice } = lunch(17, [16]);
    expect(dose.status).toBe("late");
    expect(reasonTexts(alice)).toContain("Lunchtime medication taken 16 minutes late");
  });

  it("is still counted as taken, late, at exactly one hour", () => {
    expect(lunch(61, [60]).dose.status).toBe("late");
  });

  it("stops showing the late amber an hour after it was taken", () => {
    expect(reasonTexts(lunch(60 + 61, [60]).alice).filter((t) => t.includes("taken"))).toEqual([]);
  });
});

describe("medication not taken", () => {
  it("is due, not a problem, inside the normal window", () => {
    expect(lunch(15).dose.status).toBe("due");
    expect(lunch(15).alice.status).toBe("green");
  });

  it("is amber and says how late from 16 minutes", () => {
    const { dose, alice } = lunch(40);
    expect(dose.status).toBe("overdue");
    expect(reasonTexts(alice)).toContain("Lunchtime medication 40 minutes late");
  });

  it("is still amber at exactly one hour", () => {
    expect(lunch(60).alice.status).toBe("amber");
  });

  it("is red and missed after one hour", () => {
    const { dose, alice } = lunch(61);
    expect(dose.status).toBe("missed");
    expect(alice.status).toBe("red");
  });

  it("goes back to normal once staff acknowledge the missed dose", () => {
    const key = lunch(61).dose.key;
    const { alice } = lunch(61, [], { acks: { [key]: { by: "Ladenas", at: "2026-12-10T14:02:00Z" } } });
    expect(alice.status).toBe("green");
  });

  it("makes no judgement when the feed only started after the window closed", () => {
    const { dose, alice } = lunch(90, [], { coverageStart: plusMinutes(LUNCH, 80) });
    expect(dose.status).toBe("no_data");
    expect(alice.status).toBe("green");
  });

  it("looks forward, not back, before the window opens", () => {
    expect(lunch(-16).dose.status).toBe("upcoming");
  });
});

describe("pillbox opened at the wrong time", () => {
  it("is amber when opened outside any dose window", () => {
    const { alice } = lunch(-20, [-20]);
    expect(reasonTexts(alice)[0]).toContain("Pillbox opened at an unexpected time");
  });

  it("is amber when opened a second time after the dose was taken", () => {
    const { alice } = lunch(11, [0, 10]);
    expect(reasonTexts(alice)[0]).toContain("unexpected time");
  });

  it("is forgotten after 30 minutes", () => {
    expect(lunch(-20 + 31, [-20]).alice.status).toBe("green");
  });
});

describe("British Summer Time", () => {
  it("uses UK local time for scheduled doses, which is an hour earlier in UTC", () => {
    const now = at("2026-07-01T12:45:00Z"); // 13:45 UK: 45 minutes after the 13:00 dose
    const state = run({ now, snapshot: snapshot({ time: now }), coverageStart: at("2026-07-01T00:00:00Z") });
    expect(reasonTexts(resident(state, ALICE))).toContain("Lunchtime medication 45 minutes late");
  });
});

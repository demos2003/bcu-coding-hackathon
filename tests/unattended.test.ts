import { describe, expect, it } from "vitest";
import { at, change, fall, reasonTexts, resident, run, snapshot } from "./helpers";

const ALICE = "resident-01";
const MIDNIGHT = at("2026-12-10T00:00:00Z");

describe("out of bed at night counts from when night began", () => {
  // Alice has been up since 07:30; her night starts at 22:00 (usual bedtime 21:30 + 30 minutes).
  const up = (time: string) => {
    const now = at(time);
    return run({
      now, snapshot: snapshot({ time: now, states: { "A-bed": "unoccupied" } }),
      changes: [change(at("2026-12-10T07:30:00Z"), "A-bed", "unoccupied")], coverageStart: MIDNIGHT, windowStart: MIDNIGHT,
      redExpiryMin: 30, // her earlier missed doses (no pillbox openings in this test) have faded by now
    });
  };

  it("is quiet in the first minute of the night even though she has been up all day", () => {
    expect(resident(up("2026-12-10T22:01:05Z"), ALICE).status).toBe("green");
  });

  it("turns amber after 2 minutes of night", () => {
    expect(resident(up("2026-12-10T22:03:05Z"), ALICE).status).toBe("amber");
  });

  it("turns red after 30 minutes of night", () => {
    const alice = resident(up("2026-12-10T22:30:05Z"), ALICE);
    expect(alice.status).toBe("red");
    expect(reasonTexts(alice)[0]).toContain("Out of bed for 30+ minutes at night");
  });
});

describe("red alerts fade when nobody can acknowledge them", () => {
  const first = fall("wearable-01", at("2026-12-10T10:00:00Z"), at("2026-12-10T10:00:00Z"), 115, 150);

  it("keeps a fall red inside the window", () => {
    expect(resident(run({ now: at("2026-12-10T10:29:00Z"), falls: [first], redExpiryMin: 30 }), ALICE).status).toBe("red");
  });

  it("stops raising a fall 30 minutes after it happened", () => {
    expect(resident(run({ now: at("2026-12-10T10:30:00Z"), falls: [first], redExpiryMin: 30 }), ALICE).status).toBe("green");
  });

  it("still stays red all day when no expiry is set (the dashboard, where staff can acknowledge)", () => {
    expect(resident(run({ now: at("2026-12-10T16:00:00Z"), falls: [first] }), ALICE).status).toBe("red");
  });

  it("stops raising a missed dose 30 minutes after it became missed", () => {
    const base = { coverageStart: MIDNIGHT, windowStart: MIDNIGHT, redExpiryMin: 30 };
    const missed = (time: string) => { const now = at(time); return run({ ...base, now, snapshot: snapshot({ time: now }) }); };
    expect(resident(missed("2026-12-10T14:10:00Z"), ALICE).status).toBe("red");   // 13:00 dose, missed after 14:00
    expect(resident(missed("2026-12-10T14:31:00Z"), ALICE).status).toBe("green");
  });
});

describe("waking a little before the usual time", () => {
  // Priya usually gets up at 06:45. Getting up at 06:43 is normal, not an out-of-bed-at-night alert.
  const priyaAt = (time: string) => {
    const now = at(time);
    return run({
      now, snapshot: snapshot({ time: now, states: { "C-bed": "unoccupied" } }),
      changes: [change(at("2026-12-10T06:43:00Z"), "C-bed", "unoccupied")], coverageStart: at("2026-12-10T06:00:00Z"), windowStart: at("2026-12-10T06:00:00Z"),
    });
  };

  it("is not raised two minutes before the usual get-up time", () => {
    expect(resident(priyaAt("2026-12-10T06:44:30Z"), "resident-03").status).toBe("green");
  });

  it("is still raised when she is up much earlier than usual", () => {
    expect(resident(priyaAt("2026-12-10T06:16:00Z"), "resident-03").status).toBe("green"); // bed state unchanged until 06:43, so quiet
    const early = at("2026-12-10T05:00:00Z");
    const state = run({
      now: early + 5 * 60_000, snapshot: snapshot({ time: early + 5 * 60_000, states: { "C-bed": "unoccupied" } }),
      changes: [change(early, "C-bed", "unoccupied")], coverageStart: early - 60_000, windowStart: early - 60_000,
    });
    expect(resident(state, "resident-03").status).toBe("amber");
  });
});

import { describe, expect, it } from "vitest";
import { MORNING, at, change, fall, minutesBefore, reasonTexts, resident, run, snapshot } from "./helpers";

const ALICE = "resident-01";
const DANIEL = "resident-02";
const PRIYA = "resident-03";
const NIGHT = at("2026-12-10T23:30:00Z"); // 23:30 UK: after everyone's bedtime + 30 min

describe("everyday routine", () => {
  it("shows everyone green when nothing is unusual", () => {
    const state = run();
    expect(state.residents.map((r) => r.status)).toEqual(["green", "green", "green"]);
  });

  it("lists the most urgent resident first", () => {
    const state = run({ snapshot: snapshot({ positions: { "wearable-03": { x: 590, y: 160 } } }) });
    expect(state.residents[0].id).toBe(PRIYA);
  });
});

describe("possible falls", () => {
  const first = fall("wearable-01", at("2026-12-10T10:00:00Z"), at("2026-12-10T10:00:00Z"), 115, 150);
  const second = { ...first, time: at("2026-12-10T10:00:05Z") };

  it("duplicate fall report creates one alert", () => {
    const state = run({ falls: [first, second] });
    expect(state.falls).toHaveLength(1);
    expect(resident(state, ALICE).reasons.filter((r) => r.level === "red")).toHaveLength(1);
  });

  it("turns the resident red and says who and where", () => {
    const alice = resident(run({ falls: [first] }), ALICE);
    expect(alice.status).toBe("red");
    expect(alice.reasons[0].text).toContain("Possible fall in the corridor");
  });

  it("stays red until staff acknowledge it", () => {
    const key = run({ falls: [first] }).falls[0].key;
    const acknowledged = run({ falls: [first], acks: { [key]: { by: "Jackson", at: "2026-12-10T10:01:00Z" } } });
    expect(resident(acknowledged, ALICE).status).toBe("green");
  });

  it("does not raise a fall from more than a day ago", () => {
    const old = fall("wearable-01", MORNING - 25 * 3_600_000, MORNING - 25 * 3_600_000);
    expect(resident(run({ falls: [old] }), ALICE).status).toBe("green");
  });
});

describe("location", () => {
  it("is red at the outside door", () => {
    const alice = resident(run({ snapshot: snapshot({ positions: { "wearable-01": { x: 590, y: 160 } } }) }), ALICE);
    expect(alice.status).toBe("red");
    expect(reasonTexts(alice)).toContain("At the outside door");
  });

  it("is not red just inside the exit zone boundary", () => {
    const alice = resident(run({ snapshot: snapshot({ positions: { "wearable-01": { x: 559, y: 160 } } }) }), ALICE);
    expect(alice.status).toBe("green");
  });

  it("is red when outside the building", () => {
    const alice = resident(run({ snapshot: snapshot({ positions: { "wearable-01": { x: 640, y: 160 } } }) }), ALICE);
    expect(reasonTexts(alice)).toContain("Outside the building");
  });

  it("is amber in another resident's room", () => {
    const alice = resident(run({ snapshot: snapshot({ positions: { "wearable-01": { x: 300, y: 60 } } }) }), ALICE);
    expect(alice.status).toBe("amber");
    expect(reasonTexts(alice)[0]).toContain("Room B");
  });

  it("is green in the lounge or corridor", () => {
    const state = run({ snapshot: snapshot({ positions: { "wearable-01": { x: 100, y: 150 }, "wearable-02": { x: 300, y: 250 } } }) });
    expect(resident(state, ALICE).status).toBe("green");
    expect(resident(state, DANIEL).status).toBe("green");
  });
});

describe("kettle", () => {
  const heating = (minutes: number) => ({
    snapshot: snapshot({ states: { "A-kettle": "heating" } }),
    changes: [change(minutesBefore(MORNING, minutes), "A-kettle", "heating")],
  });

  it("is amber when on while the resident is out of their room", () => {
    const state = run({ ...heating(1), snapshot: snapshot({ states: { "A-kettle": "heating" }, positions: { "wearable-01": { x: 100, y: 250 } } }) });
    expect(reasonTexts(resident(state, ALICE))[0]).toContain("Kettle on in Room A while Alice is in the lounge");
  });

  it("is green when heating for under 20 minutes with the resident present", () => {
    expect(resident(run(heating(19)), ALICE).status).toBe("green");
  });

  it("is amber once heating for 20 minutes", () => {
    expect(reasonTexts(resident(run(heating(20)), ALICE))[0]).toContain("heating for 20+ minutes");
  });
});

describe("night", () => {
  const outOfBed = (minutes: number) => run({
    now: NIGHT, snapshot: snapshot({ time: NIGHT }),
    changes: [change(minutesBefore(NIGHT, minutes), "A-bed", "unoccupied")],
  });

  it("ignores a short time out of bed (under 2 minutes)", () => {
    expect(resident(outOfBed(1), ALICE).status).toBe("green");
  });

  it("is amber after 2 minutes out of bed at night", () => {
    expect(resident(outOfBed(2), ALICE).status).toBe("amber");
  });

  it("is still amber at 29 minutes and red at 30", () => {
    expect(resident(outOfBed(29), ALICE).status).toBe("amber");
    expect(resident(outOfBed(30), ALICE).status).toBe("red");
  });

  it("is amber when the room door is open at night", () => {
    const state = run({ now: NIGHT, snapshot: snapshot({ time: NIGHT, states: { "A-door": "open", "A-bed": "occupied" } }) });
    expect(reasonTexts(resident(state, ALICE))).toContain("Room A door open at night");
  });

  it("is green and says asleep when in bed at night", () => {
    const alice = resident(run({ now: NIGHT, snapshot: snapshot({ time: NIGHT, states: { "A-bed": "occupied" } }) }), ALICE);
    expect(alice.status).toBe("green");
    expect(alice.summary).toBe("Asleep in bed");
  });

  it("does not flag being out of bed during the day", () => {
    expect(resident(run(), ALICE).status).toBe("green");
  });
});

describe("in bed during the day", () => {
  const inBed = (now: number, minutes: number) => run({
    now, snapshot: snapshot({ time: now, states: { "A-bed": "occupied", "B-bed": "occupied" } }),
    changes: [change(minutesBefore(now, minutes), "A-bed", "occupied"), change(minutesBefore(now, minutes), "B-bed", "occupied")],
  });

  it("is green for 44 minutes and amber from 45 minutes for someone who does not nap", () => {
    expect(resident(inBed(MORNING, 44), ALICE).status).toBe("green");
    expect(resident(inBed(MORNING, 45), ALICE).status).toBe("amber");
  });

  it("is green for Daniel's usual afternoon nap but amber for Alice at the same time", () => {
    const state = inBed(at("2026-12-10T13:50:00Z"), 60);
    expect(resident(state, DANIEL).status).toBe("green");
    expect(resident(state, DANIEL).summary).toBe("Resting in room (usual nap time)");
    expect(resident(state, ALICE).status).toBe("amber");
  });
});

describe("sensors stop sending", () => {
  const withAge = (seconds: number) => run({ snapshot: snapshot({ time: MORNING - seconds * 1000 }) });

  it("is fine at exactly 30 seconds old", () => {
    expect(withAge(30).feed.stale).toBe(false);
  });

  it("warns on every resident after 30 seconds", () => {
    const state = withAge(31);
    expect(state.feed.stale).toBe(true);
    expect(state.residents.every((r) => r.status === "amber")).toBe(true);
  });

  it("warns when no data has ever arrived", () => {
    const state = run({ snapshot: null, coverageStart: null });
    expect(reasonTexts(resident(state, ALICE))).toContain("No sensor data received yet");
  });
});

describe("room devices", () => {
  it("applies newer state changes on top of the snapshot", () => {
    const state = run({ changes: [change(MORNING + 1000, "B-door", "open")] });
    expect(state.rooms.B.door).toEqual({ state: "open", since: MORNING + 1000 });
  });

  it("ignores a change that is older than the snapshot", () => {
    const state = run({ changes: [change(MORNING - 60_000, "B-door", "open")] });
    expect(state.rooms.B.door.state).toBe("closed");
  });
});

import { describe, expect, it } from "vitest";
import { createMonitor, step, type MonitorState } from "../core/monitor";
import { replay } from "../core/replay";
import { validateReport, type ReportRecord } from "../core/report";
import type { FeedMessage } from "../core/messages";
import { at, change, fall, snapshot } from "./helpers";

const T0 = at("2026-12-10T10:00:00Z");
const SECOND = 1000;

/** Feeds messages through the engine and collects every record. */
function run(messages: FeedMessage[]): { records: ReportRecord[]; state: MonitorState } {
  let state = createMonitor();
  const records: ReportRecord[] = [];
  for (const m of messages) {
    const result = step(state, m);
    state = result.state;
    records.push(...result.records);
  }
  return { records, state };
}

/** A quiet snapshot every 5 seconds from `from` for `seconds`, with optional overrides. */
function snapshots(from: number, seconds: number, options: Parameters<typeof snapshot>[0] = {}): FeedMessage[] {
  return Array.from({ length: Math.floor(seconds / 5) + 1 }, (_, i) => snapshot({ ...options, time: from + i * 5 * SECOND }));
}

describe("colour records", () => {
  it("records each resident's first colour once, then nothing while it stays the same", () => {
    const { records } = run(snapshots(T0, 60));
    expect(records.filter((r) => r.type === "alert")).toEqual([
      { time: "2026-12-10T10:00:00Z", type: "alert", targetId: "resident-01", color: "green" },
      { time: "2026-12-10T10:00:00Z", type: "alert", targetId: "resident-02", color: "green" },
      { time: "2026-12-10T10:00:00Z", type: "alert", targetId: "resident-03", color: "green" },
    ]);
  });

  it("goes red for the resident and the place when a fall is reported, with one check action", () => {
    const f = fall("wearable-01", T0 + 10 * SECOND, T0 + 10 * SECOND, 115, 150);
    const { records } = run([...snapshots(T0, 10), f, { ...f, time: f.time + 5 * SECOND }, ...snapshots(T0 + 20 * SECOND, 20)]);
    expect(records).toContainEqual({ time: "2026-12-10T10:00:10Z", type: "alert", targetId: "resident-01", color: "red" });
    expect(records).toContainEqual({ time: "2026-12-10T10:00:10Z", type: "alert", targetId: "corridor", color: "red" });
    expect(records.filter((r) => r.type === "action")).toEqual([
      { time: "2026-12-10T10:00:10Z", type: "action", targetId: "resident-01", action: "check_on_resident", locationId: "corridor" },
    ]);
  });

  it("uses where the device reported the fall, not where the resident is now", () => {
    const f = fall("wearable-02", T0, T0, 300, 160); // corridor
    const moved = snapshot({ time: T0 + 5 * SECOND, positions: { "wearable-02": { x: 300, y: 60 } } }); // back in Room B
    const { records } = run([snapshot({ time: T0 }), f, moved]);
    expect(records.find((r) => r.type === "action")).toMatchObject({ targetId: "resident-02", locationId: "corridor" });
  });
});

describe("staff actions", () => {
  it("asks staff to check the kettle once when it has been left on too long", () => {
    const on = change(T0, "A-kettle", "heating");
    const { records } = run([snapshot({ time: T0 }), on, ...snapshots(T0 + 5 * SECOND, 25 * 60, { states: { "A-kettle": "heating" } })]);
    const actions = records.filter((r) => r.type === "action");
    expect(actions).toEqual([expect.objectContaining({ targetId: "A-kettle", action: "check_device" })]);
    expect(actions[0].time).toBe("2026-12-10T10:19:30Z"); // minutes are rounded, so "20 minutes" starts at 19:30
  });

  it("reminds a resident whose medication is more than 15 minutes late, then asks staff to check when it is missed", () => {
    // Alice's 13:00 dose: overdue from 13:15, missed after 14:00. The feed starts before the window opens.
    const start = at("2026-12-10T12:30:00Z");
    const { records } = run(snapshots(start, 100 * 60));
    const actions = records.filter((r) => r.type === "action" && r.targetId === "resident-01");
    expect(actions[0]).toMatchObject({ targetId: "resident-01", action: "remind_resident_to_take_medication", time: "2026-12-10T13:15:05Z" }); // the window includes 13:15:00 itself
    expect(actions[1]).toMatchObject({ targetId: "resident-01", action: "check_on_resident" });
    expect(actions[1].time >= "2026-12-10T14:00:00Z").toBe(true);
  });

  it("does not remind when the pillbox was opened in the window", () => {
    const start = at("2026-12-10T12:30:00Z");
    const open = change(at("2026-12-10T13:02:00Z"), "A-pillbox", "open");
    const messages = [...snapshots(start, 32 * 60), open, ...snapshots(at("2026-12-10T13:02:05Z"), 60 * 60)];
    expect(run(messages).records.filter((r) => r.type === "action" && r.targetId === "resident-01")).toEqual([]);
  });
});

describe("quiet feed and clock", () => {
  it("raises sensors-stopped while the feed is silent, using the simulated clock", () => {
    const { records } = run([...snapshots(T0, 10), snapshot({ time: T0 + 10 * 60 * SECOND })]);
    expect(records).toContainEqual({ time: "2026-12-10T10:00:55Z", type: "alert", targetId: "resident-01", color: "amber" });
    expect(records).toContainEqual(expect.objectContaining({ type: "action", action: "check_device", targetId: "wearable-01" }));
    const recovery = records.filter((r) => r.type === "alert" && r.targetId === "resident-01").pop();
    expect(recovery).toMatchObject({ color: "green", time: "2026-12-10T10:10:00Z" });
  });

  it("gives identical results every time for the same input", () => {
    const messages = [...snapshots(T0, 120), fall("wearable-03", T0 + 60 * SECOND, T0 + 60 * SECOND, 590, 160)];
    expect(replay(messages.map(toWire))).toEqual(replay(messages.map(toWire)));
  });
});

/** The JSON the live feed actually sends, so replay is tested on what an uploaded file contains. */
function toWire(message: FeedMessage): unknown {
  const time = new Date(message.time).toISOString();
  switch (message.type) {
    case "state_snapshot": return { type: message.type, time, devices: message.readings };
    case "state_change": return { type: message.type, time, deviceId: message.deviceId, state: message.state };
    case "fall_detected": return { type: message.type, time, deviceId: message.deviceId, occurredAt: new Date(message.occurredAt).toISOString(), position: message.position };
  }
}

describe("replay", () => {
  it("skips heartbeats and malformed entries without stopping", () => {
    const result = replay([{ type: "heartbeat", time: "2026-12-10T10:00:00Z" }, null, "junk", ...snapshots(T0, 10).map(toWire)]);
    expect(result.skipped).toBe(3);
    expect(result.processed).toBe(3);
  });

  it("produces a report that follows the Stage 2 format", () => {
    const f = fall("wearable-01", T0 + 10 * SECOND, T0 + 10 * SECOND, 590, 160);
    const messages = [...snapshots(T0, 40), f, change(T0 + 20 * SECOND, "B-kettle", "heating"), ...snapshots(T0 + 45 * SECOND, 2 * 60 * 60, { states: { "B-kettle": "heating" } })];
    const { report } = replay(messages.map(toWire));
    expect(report.length).toBeGreaterThan(3);
    expect(validateReport(report)).toEqual([]);
  });

  it("returns an empty report when there are no messages", () => {
    expect(replay([]).report).toEqual([]);
  });
});

describe("report validator", () => {
  it("accepts the example from the brief", () => {
    expect(validateReport([
      { time: "2026-12-11T08:35:00Z", type: "alert", targetId: "resident-02", color: "amber" },
      { time: "2026-12-11T08:46:00Z", type: "action", targetId: "C-kettle", action: "check_device" },
    ])).toEqual([]);
  });

  it("rejects wrong kinds of ID and forbidden fields", () => {
    const problems = validateReport([
      { time: "2026-12-11T08:35:00Z", type: "alert", targetId: "Alice Morgan", color: "amber" },
      { time: "2026-12-11T08:35:00Z", type: "action", targetId: "wearable-01", action: "check_on_resident" },
      { time: "2026-12-11T08:35:00Z", type: "action", targetId: "C-kettle", action: "check_device", locationId: "C" },
      { time: "2026-12-11T08:35:00", type: "alert", targetId: "resident-01", color: "pink" },
    ]);
    expect(problems).toHaveLength(5);
  });
});

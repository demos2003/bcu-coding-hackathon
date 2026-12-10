import { describe, expect, it } from "vitest";
import { parseFeedMessage } from "../core/messages";
import briefFallFirst from "./fixtures/brief-fall-first.json";
import briefSnapshot from "./fixtures/brief-snapshot.json";
import briefStateChange from "./fixtures/brief-state-change.json";

describe("parseFeedMessage", () => {
  it("accepts the snapshot example from the brief", () => {
    const parsed = parseFeedMessage(briefSnapshot);
    expect(parsed?.type).toBe("state_snapshot");
    if (parsed?.type === "state_snapshot") expect(parsed.readings).toHaveLength(15);
  });

  it("accepts the state change example from the brief", () => {
    expect(parseFeedMessage(briefStateChange)).toEqual({ type: "state_change", time: Date.parse("2026-12-10T10:00:07Z"), deviceId: "B-door", state: "open" });
  });

  it("accepts the fall example from the brief and keeps when it occurred", () => {
    const parsed = parseFeedMessage(briefFallFirst);
    expect(parsed).toMatchObject({ type: "fall_detected", deviceId: "wearable-01", occurredAt: Date.parse("2026-12-10T10:00:08Z"), position: { x: 115, y: 150 } });
  });

  it("ignores heartbeats because they are not device data", () => {
    expect(parseFeedMessage({ type: "heartbeat", sentAt: "2026-12-10T10:00:00Z", teamName: "x" })).toBeNull();
  });

  it.each([
    ["a time that is not UTC", { ...briefStateChange, time: "2026-12-10T10:00:07+01:00" }],
    ["an unknown device id", { ...briefStateChange, deviceId: "D-door" }],
    ["a state that does not belong to the device kind", { ...briefStateChange, deviceId: "B-kettle", state: "open" }],
    ["a fall without a position", { ...briefFallFirst, position: undefined }],
    ["a fall from a device that is not a wearable", { ...briefFallFirst, deviceId: "A-door" }],
    ["a message that is not an object", "hello"],
    ["an empty body", null],
  ])("rejects %s", (_name, message) => {
    expect(parseFeedMessage(message)).toBeNull();
  });

  it("keeps the good readings when one reading in a snapshot is invalid", () => {
    const parsed = parseFeedMessage({ ...briefSnapshot, devices: [...briefSnapshot.devices, { deviceId: "A-kettle", state: "exploding" }] });
    expect(parsed?.type === "state_snapshot" && parsed.readings.length).toBe(15);
  });
});

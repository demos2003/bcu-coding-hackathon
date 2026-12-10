import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../core/passwords";

describe("passwords", () => {
  it("accepts the password a hash was made from", () => {
    expect(verifyPassword("correct horse battery", hashPassword("correct horse battery"))).toBe(true);
  });

  it("rejects a different password", () => {
    expect(verifyPassword("wrong password!!", hashPassword("correct horse battery"))).toBe(false);
  });

  it("gives different hashes for the same password (random salt)", () => {
    expect(hashPassword("same password 1")).not.toBe(hashPassword("same password 1"));
  });

  it("rejects stored values that are not in the scrypt format", () => {
    expect(verifyPassword("anything", "plain-text-password")).toBe(false);
    expect(verifyPassword("anything", "")).toBe(false);
  });
});

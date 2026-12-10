import { describe, expect, it } from "vitest";
import { toCsv } from "../core/csv";
import { at } from "./helpers";
import { londonDateTime } from "../core/time";

const BOM = "﻿";

describe("toCsv", () => {
  it("writes a header row and one line per record", () => {
    expect(toCsv(["a", "b"], [["1", 2]])).toBe(`${BOM}a,b\r\n1,2\r\n`);
  });

  it("writes only the header when there are no rows", () => {
    expect(toCsv(["a"], [])).toBe(`${BOM}a\r\n`);
  });

  it("quotes cells containing commas, quotes and new lines", () => {
    expect(toCsv(["t"], [['say "hi", ok'], ["two\nlines"]])).toBe(`${BOM}t\r\n"say ""hi"", ok"\r\n"two\nlines"\r\n`);
  });

  it("leaves empty cells empty", () => {
    expect(toCsv(["a", "b"], [[null, undefined]])).toBe(`${BOM}a,b\r\n,\r\n`);
  });

  it("defuses text that a spreadsheet would run as a formula", () => {
    expect(toCsv(["t"], [["=1+1"], ["+cmd"], ["@sum"], ["-1 minute"]])).toBe(`${BOM}t\r\n'=1+1\r\n'+cmd\r\n'@sum\r\n'-1 minute\r\n`);
  });

  it("does not change real negative numbers", () => {
    expect(toCsv(["n"], [[-5]])).toBe(`${BOM}n\r\n-5\r\n`);
  });
});

describe("londonDateTime", () => {
  it("shows UK time in winter and summer", () => {
    expect(londonDateTime(at("2026-12-10T16:12:00Z"))).toBe("2026-12-10 16:12");
    expect(londonDateTime(at("2026-07-01T12:00:00Z"))).toBe("2026-07-01 13:00");
  });
});

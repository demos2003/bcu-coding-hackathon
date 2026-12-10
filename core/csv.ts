// Minimal CSV writer for the activity reports.
export type CsvCell = string | number | null | undefined;

const NEEDS_QUOTES = /[",\r\n]/;
// Spreadsheets run cells that start with these as formulas, so we defuse text that does.
const FORMULA_START = /^[=+\-@\t\r]/;

function cell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  const text = typeof value === "string" && FORMULA_START.test(value) ? `'${value}` : String(value);
  return NEEDS_QUOTES.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const UTF8_BOM = "﻿"; // makes Excel read accents and symbols correctly

export function toCsv(headers: string[], rows: CsvCell[][]): string {
  return UTF8_BOM + [headers, ...rows].map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

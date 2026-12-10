import { toCsv } from "../../../core/csv";
import { loadReport, type ReportKind } from "../../../core/reports";

export const dynamic = "force-dynamic";

const KINDS: ReportKind[] = ["events", "alerts"];
const FORMATS = ["csv", "json"] as const;
type Format = (typeof FORMATS)[number];

const isKind = (value: string | null): value is ReportKind => KINDS.includes(value as ReportKind); // includes() only accepts the union
const isFormat = (value: string): value is Format => FORMATS.includes(value as Format);

// Staff download of the activity reports: /api/export?kind=events|alerts&format=csv|json
export async function GET(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams;
  const kind = params.get("kind"), format = params.get("format") ?? "csv";
  if (!isKind(kind) || !isFormat(format)) return Response.json({ error: "kind must be events or alerts; format must be csv or json" }, { status: 400 });
  try {
    const report = await loadReport(kind, Date.now());
    const asJson = format === "json";
    const body = asJson
      ? JSON.stringify(report.rows.map((row) => Object.fromEntries(report.headers.map((header, i) => [header, row[i]]))), null, 2)
      : toCsv(report.headers, report.rows);
    return new Response(body, { headers: {
      "Content-Type": asJson ? "application/json" : "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${report.filename.replace(/\.csv$/, `.${format}`)}"`,
      "Cache-Control": "no-store",
    } });
  } catch (error) {
    console.error("[export] failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Could not build the report" }, { status: 500 });
  }
}

import { loadState } from "../../../core/data";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    return Response.json(await loadState(Date.now()), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[state] load failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Could not load live data" }, { status: 500 });
  }
}

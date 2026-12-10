import { db } from "../../../lib";

export const dynamic = "force-dynamic";

// Stub: store every request verbatim so we can learn the real payload shape.
// Always returns 200 quickly so the competition server doesn't treat us as down.
async function handle(req: Request) {
  const text = await req.text().catch(() => "");
  let body: unknown = null;
  try { body = text ? JSON.parse(text) : null; } catch {}
  const headers = Object.fromEntries([...(req.headers as any)] as [string, string][]);
  delete headers.cookie;
  try {
    await db().from("raw_events").insert({
      method: req.method, path: new URL(req.url).pathname + new URL(req.url).search,
      headers, body, body_text: body === null ? text : null,
    });
  } catch (e) { console.error("ingest store failed", e); }
  return Response.json({ ok: true });
}
export { handle as GET, handle as POST, handle as PUT, handle as PATCH };

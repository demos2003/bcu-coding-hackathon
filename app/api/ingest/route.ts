import { db } from "../../../lib";
import { parseFeedMessage } from "../../../core/messages";
import { processLiveMessage } from "../../../core/live";

export const dynamic = "force-dynamic";

const SENSITIVE_HEADERS = ["cookie", "authorization"];

function parseJson(text: string): unknown {
  if (!text) return null;
  try { return JSON.parse(text); } catch { return null; } // not JSON: stored as text below
}

function safeHeaders(req: Request): Record<string, string> {
  const headers: Record<string, string> = {};
  req.headers.forEach((value, name) => { headers[name] = value; });
  for (const name of SENSITIVE_HEADERS) delete headers[name];
  return headers;
}

// Every request is stored verbatim so nothing is lost, then answered with 200 straight away so the
// competition server never treats us as down. Invalid device data is logged, not rejected.
async function handle(req: Request): Promise<Response> {
  const text = await req.text().catch(() => "");
  const body = parseJson(text);
  const isHeartbeat = typeof body === "object" && body !== null && (body as { type?: unknown }).type === "heartbeat"; // only reads `type`
  const message = req.method === "POST" && !isHeartbeat ? parseFeedMessage(body) : null;
  if (req.method === "POST" && !isHeartbeat && message === null)
    console.warn("[ingest] message did not match the device schema; stored for review");

  const url = new URL(req.url);
  const { error } = await db().from("raw_events").insert({
    method: req.method, path: url.pathname + url.search, headers: safeHeaders(req),
    body, body_text: body === null ? text : null,
  });
  if (error) console.error("[ingest] could not store request:", error.message);
  // Unattended monitoring: a failure here must never make the feed think we are down, so it is logged only.
  if (message) await processLiveMessage(message).catch((e: unknown) => console.error("[ingest] monitoring failed:", e instanceof Error ? e.message : e));
  return Response.json({ ok: true });
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH };

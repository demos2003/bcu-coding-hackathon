import { cookies } from "next/headers";
import { db } from "../../../lib";
import { SESSION_COOKIE, readSession } from "../../../core/auth";

export const dynamic = "force-dynamic";
const MAX_KEY_LENGTH = 200;

// Staff press "I'm on it" on an alert.
export async function POST(req: Request): Promise<Response> {
  const user = await readSession((await cookies()).get(SESSION_COOKIE)?.value, Date.now());
  if (!user) return Response.json({ error: "Please sign in" }, { status: 401 });
  const body: unknown = await req.json().catch(() => null);
  const key = typeof body === "object" && body !== null && "key" in body ? (body as { key: unknown }).key : null; // narrowed by the checks
  if (typeof key !== "string" || key.length === 0 || key.length > MAX_KEY_LENGTH)
    return Response.json({ error: "An alert key is required" }, { status: 400 });
  const { error } = await db().from("acks").upsert({ key, by_user: user }, { onConflict: "key", ignoreDuplicates: true });
  if (error) {
    console.error("[ack] save failed:", error.message);
    return Response.json({ error: "Could not save. Please try again." }, { status: 500 });
  }
  return Response.json({ ok: true, by: user });
}

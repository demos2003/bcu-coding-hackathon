import { db } from "../../../lib";

export const dynamic = "force-dynamic";

const MAX_MESSAGES = 60;

interface MessageRow { id: number; time: string; type: "alert" | "action"; target_id: string; color: string | null; action: string | null; location_id: string | null }

/** The newest messages the unattended monitor has generated, newest first. */
export async function GET(): Promise<Response> {
  const { data, error } = await db().from("staff_messages")
    .select("id,time,type,target_id,color,action,location_id").order("id", { ascending: false }).limit(MAX_MESSAGES);
  if (error) {
    console.error("[messages] load failed:", error.message);
    return Response.json({ error: "Could not load messages" }, { status: 500 });
  }
  const messages = (data as MessageRow[]).map((m) => ({
    id: m.id, time: m.time, type: m.type, targetId: m.target_id, color: m.color, action: m.action, locationId: m.location_id,
  }));
  return Response.json({ messages }, { headers: { "Cache-Control": "no-store" } });
}

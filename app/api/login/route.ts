import { db } from "../../../lib";
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS, makeSession } from "../../../core/auth";
import { verifyPassword } from "../../../core/passwords";

export const dynamic = "force-dynamic";

const redirect = (req: Request, path: string): Response =>
  new Response(null, { status: 303, headers: { Location: new URL(path, req.url).toString() } });

export async function POST(req: Request): Promise<Response> {
  const form = await req.formData();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return redirect(req, "/login?error=1");

  const { data, error } = await db().from("staff").select("display_name,password_hash").eq("email", email).maybeSingle();
  if (error) {
    console.error("[login] staff lookup failed:", error.message);
    return redirect(req, "/login?error=2");
  }
  if (!data || !verifyPassword(password, data.password_hash)) return redirect(req, "/login?error=1");

  const res = redirect(req, "/");
  res.headers.append("Set-Cookie",
    `${SESSION_COOKIE}=${await makeSession(data.display_name, Date.now())}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=${SESSION_MAX_AGE_SECONDS}`);
  return res;
}

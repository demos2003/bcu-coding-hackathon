import { SESSION_COOKIE } from "../../../core/auth";

export async function POST(req: Request): Promise<Response> {
  return new Response(null, {
    status: 303,
    headers: { Location: new URL("/login", req.url).toString(), "Set-Cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; Max-Age=0` },
  });
}

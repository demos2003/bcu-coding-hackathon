import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, readSession } from "./core/auth";

// Staff pages and APIs need a login. /api/ingest (device feed), /login and /debug stay open.
export async function middleware(req: NextRequest): Promise<NextResponse> {
  const user = await readSession(req.cookies.get(SESSION_COOKIE)?.value, Date.now());
  if (user) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "Please sign in" }, { status: 401 });
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = { matcher: ["/", "/api/state", "/api/ack", "/api/export", "/api/messages"] };

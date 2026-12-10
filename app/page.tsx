import { cookies } from "next/headers";
import { SESSION_COOKIE, readSession } from "../core/auth";
import Dashboard from "./dashboard";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = (await readSession((await cookies()).get(SESSION_COOKIE)?.value, Date.now())) ?? "Staff";
  return <Dashboard user={user} />;
}

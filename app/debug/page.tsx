import { db } from "../../lib";
export const dynamic = "force-dynamic";

export default async function Debug({ searchParams }: { searchParams: Promise<{ key?: string }> }) {
  const { key } = await searchParams;
  if (!process.env.DEBUG_KEY || key !== process.env.DEBUG_KEY) return <p>Not authorised.</p>;
  const { data, count } = await db().from("raw_events")
    .select("*", { count: "exact" }).order("id", { ascending: false }).limit(50);
  return (
    <>
      <h1>Raw events ({count} total, latest 50)</h1>
      {data?.map((r) => (
        <pre key={r.id} style={{ background: "#f4f4f4", padding: 8, overflow: "auto" }}>
          {r.received_at} {r.method} {r.path}{"\n"}
          {JSON.stringify(r.body ?? r.body_text, null, 2)}{"\n"}
          headers: {JSON.stringify(r.headers)}
        </pre>
      ))}
    </>
  );
}

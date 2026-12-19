// Runs every minute on Netlify. If the device feed goes quiet, no message arrives to trigger a check, so this
// advances the monitor and lets "sensors stopped" be raised with nobody watching.
import { runWatchdog } from "../../core/live";

export default async function handler(): Promise<Response> {
  try {
    const records = await runWatchdog(Date.now());
    console.log(`[watchdog] generated ${records.length} message(s)`);
    return Response.json({ generated: records.length });
  } catch (error) {
    console.error("[watchdog] failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "watchdog failed" }, { status: 500 });
  }
}

export const config = { schedule: "* * * * *" };

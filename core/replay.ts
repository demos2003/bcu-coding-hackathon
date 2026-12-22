// Historical replay: runs a file of past device messages through the monitoring engine on a simulated
// clock and returns the report. Always starts from fresh state, so it never mixes with the live feed.
import { parseFeedMessage, type FeedMessage } from "./messages";
import { createMonitor, step } from "./monitor";
import type { ReportRecord } from "./report";

export interface ReplayResult { report: ReportRecord[]; processed: number; skipped: number }

/** Parses the uploaded file: it must be one JSON array of Stage 1 messages. */
export function parseReplayFile(text: string): unknown[] {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new Error("The file is not valid JSON."); }
  if (!Array.isArray(parsed)) throw new Error("The file must contain one JSON array of device messages.");
  return parsed;
}

export interface ReplayProgress { processed: number; total: number }

/**
 * Messages are processed in file order, as the brief says; `time` only moves the simulated clock.
 * A generator lets the browser show progress and stay responsive: it yields after every message.
 */
export function* replaySteps(rawMessages: unknown[]): Generator<ReplayProgress, ReplayResult> {
  let state = createMonitor();
  const report: ReportRecord[] = [];
  let processed = 0;
  for (const raw of rawMessages) {
    const message: FeedMessage | null = parseFeedMessage(raw); // heartbeats and malformed entries are skipped, not fatal
    if (message !== null) {
      const result = step(state, message);
      state = result.state;
      report.push(...result.records);
      processed += 1;
    }
    yield { processed, total: rawMessages.length };
  }
  return { report, processed, skipped: rawMessages.length - processed };
}

export function replay(rawMessages: unknown[]): ReplayResult {
  const steps = replaySteps(rawMessages);
  for (let next = steps.next(); ; next = steps.next()) if (next.done) return next.value;
}

"use client";
// Upload a file of past device messages, run it through the monitoring engine on a simulated clock and
// download the report. Everything happens in this browser tab: no database, no live feed, no network.
import { useState } from "react";
import { parseReplayFile, replaySteps, type ReplayResult } from "../../core/replay";
import { validateReport } from "../../core/report";

const YIELD_EVERY = 400; // messages between screen updates

const DAY_FILES = { "1": "results-day-1.json", "2": "results-day-2.json" } as const;
type Day = keyof typeof DAY_FILES;

type Status =
  | { kind: "idle" }
  | { kind: "running"; processed: number; total: number }
  | { kind: "done"; result: ReplayResult; problems: string[]; fileName: string }
  | { kind: "error"; message: string };

const nextFrame = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

export default function ReplayTool() {
  const [day, setDay] = useState<Day>("1");
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  async function onFile(file: File | undefined): Promise<void> {
    if (!file) return;
    try {
      const messages = parseReplayFile(await file.text());
      const steps = replaySteps(messages);
      let count = 0;
      for (let next = steps.next(); ; next = steps.next()) {
        if (next.done) {
          setStatus({ kind: "done", result: next.value, problems: validateReport(next.value.report), fileName: file.name });
          return;
        }
        count += 1;
        if (count % YIELD_EVERY === 0) {
          setStatus({ kind: "running", processed: next.value.processed, total: next.value.total });
          await nextFrame();
        }
      }
    } catch (error) {
      setStatus({ kind: "error", message: error instanceof Error ? error.message : "Could not process the file." });
    }
  }

  function download(report: ReplayResult["report"]): void {
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = DAY_FILES[day];
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main style={{ maxWidth: 760, margin: "0 auto", lineHeight: 1.5 }}>
      <h1>Replay a day and download the report</h1>
      <p>
        Upload a file of past device messages. It is processed in your browser with the same monitoring rules as the live feed,
        using the times in the messages as a simulated clock. Nothing is shown as live and nothing is saved.
      </p>

      <label htmlFor="day"><strong>Which day is this file?</strong></label>{" "}
      <select id="day" value={day} onChange={(e) => setDay(e.target.value as Day)}>
        <option value="1">Day 1 (saves as results-day-1.json)</option>
        <option value="2">Day 2 (saves as results-day-2.json)</option>
      </select>

      <p>
        <label htmlFor="file"><strong>Device messages file (.json)</strong></label><br />
        <input id="file" type="file" accept=".json,application/json" onChange={(e) => void onFile(e.target.files?.[0])} />
      </p>

      <div aria-live="polite">
        {status.kind === "running" && <p>Processing… {status.processed.toLocaleString()} of {status.total.toLocaleString()} messages</p>}
        {status.kind === "error" && <p role="alert">Problem: {status.message}</p>}
        {status.kind === "done" && <Summary status={status} onDownload={() => download(status.result.report)} fileName={DAY_FILES[day]} />}
      </div>
    </main>
  );
}

function Summary({ status, onDownload, fileName }: { status: Extract<Status, { kind: "done" }>; onDownload: () => void; fileName: string }) {
  const { report, processed, skipped } = status.result;
  const alerts = report.filter((r) => r.type === "alert").length;
  return (
    <section>
      <h2>Done: {status.fileName}</h2>
      <ul>
        <li>{processed.toLocaleString()} messages processed{skipped > 0 && `, ${skipped.toLocaleString()} skipped (heartbeats or invalid)`}</li>
        <li>{alerts} colour records and {report.length - alerts} staff actions</li>
        <li>{status.problems.length === 0 ? "Report matches the required format." : `${status.problems.length} format problems, see below.`}</li>
      </ul>
      {status.problems.length > 0 && <pre>{status.problems.slice(0, 20).join("\n")}</pre>}
      <button type="button" onClick={onDownload}>Download {fileName}</button>
      <h3>First records</h3>
      <pre style={{ maxHeight: 320, overflow: "auto", background: "#f4f4f4", padding: 8 }}>
        {report.length === 0 ? "[]" : report.slice(0, 40).map((r) => JSON.stringify(r)).join("\n")}
      </pre>
    </section>
  );
}

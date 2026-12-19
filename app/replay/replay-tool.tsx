"use client";
// Upload a file of past device messages, run it through the monitoring engine on a simulated clock and
// download the report. Everything happens in this browser tab: no database, no live feed, no network.
import { useState, type DragEvent } from "react";
import { parseReplayFile, replaySteps, type ReplayResult } from "../../core/replay";
import { validateReport } from "../../core/report";
import { londonDateTime } from "../../core/time";
import { COLOUR_LABEL, describeRecord } from "../describe";

const YIELD_EVERY = 400;     // messages between screen updates
const RECORDS_SHOWN = 100;

const DAY_FILES = { "1": "results-day-1.json", "2": "results-day-2.json" } as const;
type Day = keyof typeof DAY_FILES;

type Status =
  | { kind: "idle" }
  | { kind: "running"; fileName: string; processed: number; total: number }
  | { kind: "done"; result: ReplayResult; problems: string[]; fileName: string }
  | { kind: "error"; message: string };

const nextFrame = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

export default function ReplayTool() {
  const [day, setDay] = useState<Day>("1");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [dragging, setDragging] = useState(false);

  async function process(file: File | undefined): Promise<void> {
    if (!file) return;
    try {
      const messages = parseReplayFile(await file.text());
      const steps = replaySteps(messages);
      setStatus({ kind: "running", fileName: file.name, processed: 0, total: messages.length });
      let count = 0;
      for (let next = steps.next(); ; next = steps.next()) {
        if (next.done) {
          setStatus({ kind: "done", result: next.value, problems: validateReport(next.value.report), fileName: file.name });
          return;
        }
        count += 1;
        if (count % YIELD_EVERY === 0) {
          setStatus({ kind: "running", fileName: file.name, processed: count, total: next.value.total });
          await nextFrame();
        }
      }
    } catch (error) {
      setStatus({ kind: "error", message: error instanceof Error ? error.message : "Could not process the file." });
    }
  }

  function onDrop(event: DragEvent<HTMLLabelElement>): void {
    event.preventDefault();
    setDragging(false);
    void process(event.dataTransfer.files[0]);
  }

  function download(report: ReplayResult["report"]): void {
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = DAY_FILES[day];
    link.click();
    URL.revokeObjectURL(url);
  }

  const busy = status.kind === "running";
  return (
    <main className="page">
      <div className="card">
        <h2>1. Choose the day and upload its file</h2>
        <p className="muted">
          The file is processed in your browser with the same monitoring rules as the live feed, using the times in the messages as a
          simulated clock. Nothing is shown as live and nothing is saved.
        </p>
        <div className="seg" role="group" aria-label="Which day is this file?">
          {(Object.keys(DAY_FILES) as Day[]).map((d) => (
            <button key={d} type="button" aria-pressed={day === d} onClick={() => setDay(d)}>Day {d}</button>
          ))}
        </div>
        <label className={`drop ${dragging ? "over" : ""}`} onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)} onDrop={onDrop}>
          <span className="drop-icon" aria-hidden>⬆</span>
          <b>{busy ? "Processing…" : "Drop the device messages file here"}</b>
          <span className="muted">or click to choose a .json file</span>
          <input type="file" accept=".json,application/json" disabled={busy} className="sr" onChange={(e) => void process(e.target.files?.[0])} />
        </label>
        <p className="muted"><small>The report will be saved as <b>{DAY_FILES[day]}</b>.</small></p>
      </div>

      <div aria-live="polite">
        {status.kind === "running" && <Progress status={status} />}
        {status.kind === "error" && <p role="alert" className="err">Problem: {status.message}</p>}
        {status.kind === "done" && <Results status={status} fileName={DAY_FILES[day]} onDownload={() => download(status.result.report)} />}
      </div>
    </main>
  );
}

function Progress({ status }: { status: Extract<Status, { kind: "running" }> }) {
  const percent = status.total === 0 ? 0 : Math.round((status.processed / status.total) * 100);
  return (
    <div className="card">
      <h2>Processing {status.fileName}</h2>
      <div className="bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${percent}%` }} /></div>
      <p className="muted">{status.processed.toLocaleString()} of {status.total.toLocaleString()} messages ({percent}%)</p>
    </div>
  );
}

function Results({ status, fileName, onDownload }: { status: Extract<Status, { kind: "done" }>; fileName: string; onDownload: () => void }) {
  const { report, processed, skipped } = status.result;
  const alerts = report.filter((r) => r.type === "alert").length;
  const valid = status.problems.length === 0;
  return (
    <div className="card">
      <h2>2. Report for {status.fileName}
        <span className={`lvl ${valid ? "green" : "red"}`}>{valid ? "Format OK" : "Format problems"}</span>
      </h2>
      <div className="stats">
        <div className="stat"><b>{processed.toLocaleString()}</b><span className="muted">messages processed{skipped > 0 && `, ${skipped.toLocaleString()} skipped`}</span></div>
        <div className="stat"><b>{alerts}</b><span className="muted">colour changes</span></div>
        <div className="stat"><b>{report.length - alerts}</b><span className="muted">staff actions</span></div>
      </div>
      {!valid && <pre className="err">{status.problems.slice(0, 20).join("\n")}</pre>}
      <p><button type="button" className="btn primary" onClick={onDownload}>Download {fileName}</button></p>

      <h3>{report.length === 0 ? "Nothing was generated for this file" : `Records in time order (first ${Math.min(report.length, RECORDS_SHOWN)} of ${report.length})`}</h3>
      {report.length > 0 && (
        <div className="tablewrap">
          <table className="rec">
            <thead><tr><th>Time (UK)</th><th>Kind</th><th>What happened</th></tr></thead>
            <tbody>
              {report.slice(0, RECORDS_SHOWN).map((r, i) => (
                <tr key={i}>
                  <td>{londonDateTime(Date.parse(r.time))}</td>
                  <td>{r.type === "alert" ? <span className={`lvl ${r.color}`}>{COLOUR_LABEL[r.color]}</span> : <span className="lvl todo">To do</span>}</td>
                  <td>{describeRecord(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

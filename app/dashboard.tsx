"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AREAS, FLOOR, OBJECTS, OPENINGS, PILLBOX_POS, RESIDENTS } from "../core/config";
import { clock } from "../core/time";
import { DashboardSkeleton } from "./skeleton";
import StaffMessages from "./staff-messages";
import { TOUR_SEEN_KEY, startTour } from "./tour";
import type { FullState, Level, Reason, ResidentView } from "../core/types";

const COLOR: Record<Level, string> = { green: "#1e9e57", amber: "#e8a100", red: "#d62839" };
const WORD: Record<Level, string> = { green: "OK", amber: "Check soon", red: "Act now" };
const WORD_LONG: Record<Level, string> = { green: "all is well", amber: "check soon", red: "act now" };
const ago = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)}h ${Math.round((s % 3600) / 60)}m`;
};

export default function Dashboard({ user }: { user: string }) {
  const [s, setS] = useState<FullState | null>(null);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [tab, setTab] = useState<"events" | "alerts">("events");
  const [modal, setModal] = useState<null | "tasks" | "help">(null);
  const [sound, setSound] = useState(false);
  const [fetchedAt, setFetchedAt] = useState(0);
  const [pendingKeys, setPendingKeys] = useState<string[]>([]);
  const [exporting, setExporting] = useState<string | null>(null);
  const [exportError, setExportError] = useState("");
  const [tick, setTick] = useState(0);
  const seen = useRef<Set<string>>(new Set());
  const audio = useRef<AudioContext | null>(null);

  const tourChecked = useRef(false);
  const beep = useCallback(() => {
    const ctx = audio.current;
    if (!ctx) return;
    [0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; g.gain.value = 0.15;
      o.connect(g); g.connect(ctx.destination);
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.18);
    });
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/state", { cache: "no-store" });
      if (r.status === 401) { location.href = "/login"; return; }
      const body: unknown = await r.json();
      if (!r.ok) throw new Error("Could not load data");
      setS(body as FullState); // our own /api/state response; shape is defined by FullState
      setErr(""); setFetchedAt(Date.now());
    } catch (error) { setErr(error instanceof Error ? error.message : "Connection problem"); }
  }, []);

  useEffect(() => { load(); const i = setInterval(load, 3000); return () => clearInterval(i); }, [load]);
  useEffect(() => { const i = setInterval(() => setTick((t) => t + 1), 1000); return () => clearInterval(i); }, []);
  useEffect(() => {
    if (!s || tourChecked.current) return;
    tourChecked.current = true;
    if (!localStorage.getItem(TOUR_SEEN_KEY)) setTimeout(startTour, 600); // let the page paint first
  }, [s]);
  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") setModal(null); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);

  const reds = s ? s.residents.flatMap((r) => r.reasons.filter((x) => x.level === "red").map((x) => ({ r, x }))) : [];
  useEffect(() => {
    let fresh = false;
    for (const { x } of reds) if (!seen.current.has(x.key)) { seen.current.add(x.key); fresh = true; }
    if (fresh && sound) beep();
  }, [s]); // eslint-disable-line react-hooks/exhaustive-deps

  async function ack(key: string) {
    setPendingKeys((keys) => [...keys, key]);
    try {
      const r = await fetch("/api/ack", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }) });
      if (!r.ok) setErr("Could not save that. Please try again.");
      await load();
    } finally { setPendingKeys((keys) => keys.filter((k) => k !== key)); }
  }
  async function exportReport(kind: "events" | "alerts", format: "csv" | "json") {
    const id = `${kind}-${format}`;
    setExporting(id); setExportError("");
    try {
      const r = await fetch(`/api/export?kind=${kind}&format=${format}`);
      if (!r.ok) throw new Error("The report could not be created. Please try again.");
      const filename = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") ?? "")?.[1] ?? `${kind}.${format}`;
      const url = URL.createObjectURL(await r.blob());
      const link = document.createElement("a");
      link.href = url; link.download = filename; link.click();
      URL.revokeObjectURL(url);
    } catch (error) { setExportError(error instanceof Error ? error.message : "Export failed"); }
    finally { setExporting(null); }
  }
  function toggleSound() {
    if (!sound) { audio.current = audio.current ?? new AudioContext(); audio.current.resume(); }
    setSound(!sound);
  }

  if (!s) return <DashboardSkeleton message={err ? `${err} — retrying…` : undefined} />;

  const selected = s.residents.find((r) => r.id === sel) ?? s.residents[0];
  const taskCount = s.residents.reduce((n, r) => n + r.tasks.length, 0);
  const topRed = reds[0];
  const liveAge = s.feed.ageSeconds === null ? null : s.feed.ageSeconds + Math.round((Date.now() - fetchedAt) / 1000);
  void tick; // re-render every second so "data N s old" counts up between polls

  return (
    <>
      <header className="top">
        <h1>Care Home Monitor</h1>
        <span className={`live ${s.feed.stale || err ? "bad" : ""}`} aria-live="polite">
          <i className="pulse" />{err ? "Connection problem" : s.feed.stale ? "Sensors silent" : "Live"}
          {liveAge !== null && <span style={{ opacity: .8 }}> · data {ago(liveAge * 1000)} old</span>}
        </span>
        <span className="who">Signed in: <b>{user}</b></span>
        <button id="tour-tasks" className="btn" onClick={() => setModal("tasks")}>Check tasks {taskCount > 0 && <span className="badge">{taskCount}</span>}</button>
        <button id="tour-sound" className="btn" onClick={toggleSound} aria-pressed={sound}>{sound ? "🔔 Sound on" : "🔕 Sound off"}</button>
        <a className="btn" href="/replay">Replay and report</a>
        <form method="post" action="/api/logout"><button className="btn">Sign out</button></form>
      </header>

      {topRed && (
        <div className="banner red" role="alert">
          <span>🚨 {topRed.r.name}: {topRed.x.text}{reds.length > 1 && ` (+${reds.length - 1} more)`}</span>
          {topRed.x.ackable && !topRed.x.acked && <AckButton ackKey={topRed.x.key} ack={ack} pending={pendingKeys} />}
        </div>
      )}
      {s.feed.stale && (
        <div className="banner amber" role="status">
          ⚠ No sensor updates {s.feed.ageSeconds === null ? "received yet" : `for ${ago((s.feed.ageSeconds) * 1000)}`}. What you see may be out of date.
        </div>
      )}
      {err && !s.feed.stale && <div className="banner amber">⚠ Connection problem: {err}. Retrying…</div>}

      <div className={`grid ${err ? "refreshing" : ""}`}>
        <section className="side">
          <div className="card" id="tour-priority">
            <h2>Priority list <span className="muted" style={{ fontWeight: 400, fontSize: 13 }}>most urgent first</span></h2>
            <ul className="plist">
              {s.residents.map((r) => (
                <li key={r.id}>
                  <button className={`pitem ${selected.id === r.id ? "sel" : ""}`} onClick={() => setSel(r.id)}>
                    <i className={`dot ${r.status}`} aria-hidden />
                    <span><b>{r.name} · Room {r.room}</b><small>{r.reasons[0]?.text ?? r.summary}</small></span>
                    <span className={`lvl ${r.status}`}>{WORD[r.status]}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <Detail r={selected} ack={ack} pending={pendingKeys} />
        </section>

        <section className="main">
          <div className="card" id="tour-map">
            <h2>Live map <span className="muted" style={{ fontWeight: 400, fontSize: 13 }}>updates every few seconds</span></h2>
            <FloorMap s={s} selId={selected.id} onSel={setSel} />
          </div>
          <div className="card" id="tour-rooms">
            <h2>Room devices</h2>
            <div className="rooms">
              {(["A", "B", "C"] as const).map((k) => {
                const rm = s.rooms[k], who = RESIDENTS.find((r) => r.room === k)!;
                const rows: [string, string, boolean][] = [
                  ["🚪 Door", rm.door.state, rm.door.state === "open"],
                  ["🛏 Bed", rm.bed.state, false],
                  ["♨ Kettle", rm.kettle.state, rm.kettle.state === "heating"],
                  ["💊 Pillbox", rm.pillbox.state, rm.pillbox.state === "open"],
                ];
                return (
                  <div className={`room ${k}`} key={k}>
                    <h3>Room {k}<span className="muted" style={{ fontWeight: 400 }}>{who.name.split(" ")[0]}</span></h3>
                    {rows.map(([n, st, warn]) => (
                      <div className="dev" key={n}><span>{n}</span><b className={warn ? "warn" : ""}>{st}</b></div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
          <StaffMessages />
          <div className="card" id="tour-activity">
            <h2>Activity monitor
              <span className="tabs">
                <button className={`tab ${tab === "events" ? "on" : ""}`} onClick={() => setTab("events")}>Events</button>
                <button className={`tab ${tab === "alerts" ? "on" : ""}`} onClick={() => setTab("alerts")}>Alert history</button>
              </span>
            </h2>
            <div className="exports">
              <span className="muted">Download report:</span>
              {(["csv", "json"] as const).map((format) => (
                <button key={format} className="btn sm" disabled={exporting !== null} onClick={() => exportReport(tab, format)}>
                  {exporting === `${tab}-${format}` ? <><span className="spinner" aria-hidden /> Preparing…</> : format.toUpperCase()}
                </button>
              ))}
              {exportError && <span role="alert" className="err">{exportError}</span>}
            </div>
            {tab === "events" ? (
              <ul className="log">
                {s.events.length === 0 && <li className="muted">No events yet.</li>}
                {s.events.map((e, i) => <li key={i} className={e.kind}><time>{clock(e.time)}</time><span>{e.kind === "fall" ? "🚨 " : ""}{e.text}</span></li>)}
              </ul>
            ) : (
              <ul className="log">
                {s.alertHistory.length === 0 && <li className="muted">No alerts recorded yet.</li>}
                {s.alertHistory.map((a) => (
                  <li key={a.key} className={a.level === "red" ? "fall" : ""}>
                    <time>{clock(Date.parse(a.firstSeen))}</time>
                    <span><span className={`lvl ${a.level}`} style={{ marginRight: 6 }}>{a.level}</span>{a.name}: {a.text}
                      <small className="muted"> · {a.active ? "active now" : "cleared"}{a.acked ? ` · acknowledged by ${a.acked.by}` : ""}</small></span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      <div className="foot">
        <button id="tour-help" className="btn" onClick={() => setModal("help")}>Legend &amp; how to use this</button>
      </div>

      {modal && (
        <div className="modal" onClick={() => setModal(null)}>
          <div className="card" role="dialog" aria-modal="true" aria-label="Care home monitor help" onClick={(e) => e.stopPropagation()}>
            {modal === "tasks" ? <Tasks s={s} close={() => setModal(null)} onSel={(id) => { setSel(id); setModal(null); }} /> : <Help close={() => setModal(null)} onTour={() => { setModal(null); setTimeout(startTour, 200); }} />}
          </div>
        </div>
      )}
    </>
  );
}

function AckButton({ ackKey, ack, pending, small }: { ackKey: string; ack: (k: string) => void; pending: string[]; small?: boolean }) {
  const busy = pending.includes(ackKey);
  return (
    <button className={`btn ${small ? "sm" : ""}`} disabled={busy} onClick={() => ack(ackKey)}>
      {busy ? <><span className="spinner" aria-hidden /> Saving…</> : "I'm on it"}
    </button>
  );
}

function Detail({ r, ack, pending }: { r: ResidentView; ack: (k: string) => void; pending: string[] }) {
  const doseText: Record<string, string> = { upcoming: "Upcoming", due: "Due now", on_time: "Taken on time", late: "Taken late", overdue: "Overdue", missed: "Missed", no_data: "No data" };
  return (
    <div className="card" id="tour-detail">
      <h2><span className="inline-title"><i className={`dot ${r.status}`} aria-hidden />{r.name}</span><span className={`lvl ${r.status}`}>{WORD[r.status]}</span></h2>
      <p className="muted" style={{ margin: "0 0 6px" }}>Room {r.room} · now {r.areaText}</p>
      {r.reasons.length === 0 && <p>✅ {r.summary}</p>}
      {r.reasons.map((x: Reason) => (
        <div className="reason" key={x.key}>
          <i className={`dot ${x.level}`} aria-hidden />
          <span>{x.text}{x.acked && <small className="muted"> · {x.acked.by} is on it</small>}</span>
          {x.ackable && !x.acked && <AckButton ackKey={x.key} ack={ack} pending={pending} small />}
        </div>
      ))}
      <h3 style={{ margin: "12px 0 4px" }}>Medication today</h3>
      <table>
        <thead><tr><th>Due</th><th>Dose</th><th>Status</th></tr></thead>
        <tbody>
          {r.meds.map((m) => (
            <tr key={m.time}><td>{m.time}</td><td>{m.label}</td>
              <td><span className={`pill ${m.status}`}>{doseText[m.status]}</span>
                {m.takenAt && <small className="muted"> {clock(m.takenAt)}{m.minutes ? ` (+${m.minutes} min)` : ""}</small>}
                {m.status === "overdue" && <small className="muted"> {m.minutes} min late</small>}</td></tr>
          ))}
        </tbody>
      </table>
      {r.tasks.length > 0 && (<><h3 style={{ margin: "12px 0 4px" }}>Tasks</h3><ol>{r.tasks.map((t, i) => <li key={i}>{t}</li>)}</ol></>)}
    </div>
  );
}

function FloorMap({ s, selId, onSel }: { s: FullState; selId: string; onSel: (id: string) => void }) {
  const fill: Record<string, string> = { A: "#e3f0ff", B: "#e2f6ea", C: "#efe6fb", corridor: "#fbf1dc", lounge: "#fde9e1" };
  const clampX = (x: number) => Math.min(FLOOR.w + 12, Math.max(-6, x)), clampY = (y: number) => Math.min(FLOOR.h + 6, Math.max(-6, y));
  return (
    <svg className="map" viewBox="-8 -8 640 346" role="img" aria-label="Floor plan with resident positions">
      {AREAS.map((a) => (
        <g key={a.id}>
          <rect x={a.x} y={a.y} width={a.w} height={a.h} fill={fill[a.id]} stroke="#8294ad" strokeWidth={1.5} />
          <text x={a.x + 6} y={a.y + 14}>{a.label}</text>
        </g>
      ))}
      {OBJECTS.map((o, i) => {
        const room = o.area as "A" | "B" | "C";
        const isRoom = "ABC".includes(o.area);
        let f = "#e3e8ef";
        if (isRoom && o.kind === "bed") f = s.rooms[room].bed.state === "occupied" ? "#a9cdf3" : "#eef2f6";
        if (isRoom && o.kind === "kettle") f = s.rooms[room].kettle.state === "heating" ? "#ffb347" : "#e3e8ef";
        return (
          <g key={i}>
            <rect x={o.x1} y={o.y1} width={o.x2 - o.x1} height={o.y2 - o.y1} rx={3} fill={f} stroke="#9aa7b8" />
            <text x={(o.x1 + o.x2) / 2} y={(o.y1 + o.y2) / 2 + 4} textAnchor="middle" style={{ fontSize: 9 }}>
              {isRoom && o.kind === "kettle" && s.rooms[room].kettle.state === "heating" ? "♨ kettle ON" : o.kind}
            </text>
          </g>
        );
      })}
      {(["A", "B", "C"] as const).map((k) => {
        const p = PILLBOX_POS[k], open = s.rooms[k].pillbox.state === "open";
        return (<g key={k}><rect x={p.x} y={p.y} width={12} height={9} rx={2} fill={open ? "#e8a100" : "#fff"} stroke="#6b7a90" /><text x={p.x + 6} y={p.y + 20} textAnchor="middle" style={{ fontSize: 8 }}>pills</text></g>);
      })}
      {OPENINGS.map((o) => {
        const room = (["A", "B", "C"] as const).find((k) => k === o.id);
        const open = room ? s.rooms[room].door.state === "open" : true;
        return (
          <g key={o.id}>
            <line x1={o.x1} y1={o.y1} x2={o.x2} y2={o.y2} stroke={open ? "#fff" : "#7a4b1f"} strokeWidth={open ? 4 : 5} />
            {room && <text x={(o.x1 + o.x2) / 2} y={o.y1 + (room ? -4 : 12)} textAnchor="middle" style={{ fontSize: 8 }}>{open ? "door open" : "door"}</text>}
            {o.id === "outside" && <text x={o.x1 + 4} y={(o.y1 + o.y2) / 2 + 3} style={{ fontSize: 9, fontWeight: 700 }}>EXIT</text>}
          </g>
        );
      })}
      {s.falls.filter((f) => !f.acked).map((f) => (
        <g key={f.key}>
          <circle className="ring" cx={f.position.x} cy={f.position.y} r={14} fill="#d62839" />
          <circle cx={f.position.x} cy={f.position.y} r={9} fill="#fff" stroke="#d62839" strokeWidth={3} />
          <text x={f.position.x} y={f.position.y + 4} textAnchor="middle" style={{ fill: "#d62839", fontWeight: 800, fontSize: 12 }}>!</text>
        </g>
      ))}
      {s.residents.map((r) => r.position && (
        <g key={r.id} className={`res ${selId === r.id ? "sel" : ""}`} role="button" tabIndex={0}
          aria-label={`${r.name}, ${WORD_LONG[r.status]}, ${r.areaText}`}
          onClick={() => onSel(r.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSel(r.id); } }}
          style={{ cursor: "pointer" }}>
          {r.status === "red" && <circle className="ring" cx={clampX(r.position.x)} cy={clampY(r.position.y)} r={12} fill={COLOR.red} />}
          <circle className="body" cx={clampX(r.position.x)} cy={clampY(r.position.y)} r={11} fill={COLOR[r.status]} stroke="#fff" strokeWidth={2} />
          <text className="initials" x={clampX(r.position.x)} y={clampY(r.position.y) + 3.5} textAnchor="middle">{r.name[0]}{r.name.split(" ")[1][0]}</text>
          <text x={clampX(r.position.x)} y={clampY(r.position.y) + 24} textAnchor="middle" style={{ fill: "#16202e", fontSize: 10.5 }}>{r.name.split(" ")[0]}</text>
        </g>
      ))}
    </svg>
  );
}

function Tasks({ s, close, onSel }: { s: FullState; close: () => void; onSel: (id: string) => void }) {
  const any = s.residents.some((r) => r.tasks.length);
  return (
    <>
      <h2>Check tasks <button className="btn sm" onClick={close}>Close</button></h2>
      {!any && <p>✅ Nothing needs doing right now.</p>}
      {s.residents.filter((r) => r.tasks.length).map((r) => (
        <div key={r.id} style={{ marginTop: 10 }}>
          <h3 className="inline-title"><i className={`dot ${r.status}`} aria-hidden />{r.name}</h3>
          <ol>{r.tasks.map((t, i) => <li key={i}>{t}</li>)}</ol>
          <button className="btn sm" onClick={() => onSel(r.id)}>Open resident</button>
        </div>
      ))}
    </>
  );
}

function Help({ close, onTour }: { close: () => void; onTour: () => void }) {
  return (
    <>
      <h2>Legend &amp; how to use this <button className="btn sm" onClick={close}>Close</button></h2>
      <div className="legend">
        <div><i className="dot green" /> <b>Green</b> – everything looks normal. No action needed.</div>
        <div><i className="dot amber" /> <b>Amber</b> – something is unusual. Take a look soon.</div>
        <div><i className="dot red" /> <b>Red</b> – something may be wrong. Go now. A fall report is only a warning from the tag: it does not confirm a fall.</div>
      </div>
      <h3>How to use it</h3>
      <ol>
        <li>The <b>priority list</b> shows the most urgent resident first. Tap a name to see why and what to do.</li>
        <li>The <b>map</b> shows where each resident is. A pulsing red <b>!</b> marks a possible fall.</li>
        <li>Press <b>I&apos;m on it</b> to tell colleagues you are dealing with an alert. Falls and missed medication stay red until someone does.</li>
        <li><b>Check tasks</b> lists everything that needs doing. Turn on <b>Sound</b> to hear red alerts.</li>
        <li>The <b>activity monitor</b> keeps a history of events and alerts.</li>
      </ol>
      <p><button className="btn primary" onClick={onTour}>▶ Take the guided tour</button></p>
      <h3>Map symbols</h3>
      <p className="muted">Blue bed = someone in bed · orange kettle = heating · yellow pillbox = open · light gap in a wall = door open.</p>
      <p className="muted">The page updates by itself every few seconds. If sensors go quiet, an amber warning appears at the top.</p>
    </>
  );
}

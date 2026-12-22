"use client";
// Messages the unattended monitor has generated: colour changes and things staff are asked to do.
import { useEffect, useState } from "react";
import { clock } from "../core/time";
import { COLOUR_LABEL, describeRecord } from "./describe";

interface Message { id: number; time: string; type: "alert" | "action"; targetId: string; color: string | null; action: string | null; locationId: string | null }

const POLL_MS = 5000;

export default function StaffMessages() {
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stopped = false;
    async function load(): Promise<void> {
      try {
        const response = await fetch("/api/messages", { cache: "no-store" });
        if (!response.ok) throw new Error(String(response.status));
        const body = (await response.json()) as { messages: Message[] };
        if (!stopped) { setMessages(body.messages); setFailed(false); }
      } catch { if (!stopped) setFailed(true); }
    }
    void load();
    const timer = setInterval(load, POLL_MS);
    return () => { stopped = true; clearInterval(timer); };
  }, []);

  return (
    <div className="card" id="staff-messages">
      <h2>Messages for staff <span className="muted">generated automatically, even when no one is watching</span></h2>
      {failed && <p role="alert" className="err">Could not load messages.</p>}
      {messages?.length === 0 && <p className="muted">No messages yet.</p>}
      <ul className="msgs">
        {messages?.map((m) => (
          <li key={m.id}>
            <span className="muted">{clock(Date.parse(m.time))}</span>
            {m.type === "alert" && m.color ? <span className={`lvl ${m.color}`}>{COLOUR_LABEL[m.color]}</span> : <span className="lvl todo">To do</span>}
            <span>{describeRecord(m)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

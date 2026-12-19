"use client";
// Messages the unattended monitor has generated: colour changes and things staff are asked to do.
import { useEffect, useState } from "react";
import { AREAS, RESIDENTS } from "../core/config";
import { clock } from "../core/time";

interface Message { id: number; time: string; type: "alert" | "action"; targetId: string; color: string | null; action: string | null; locationId: string | null }

const POLL_MS = 5000;
const COLOUR_WORDS: Record<string, string> = { green: "Green: all clear", amber: "Amber: worth a look", red: "Red: needs attention now" };

const placeName = (id: string): string => AREAS.find((a) => a.id === id)?.label ?? id;
const residentName = (id: string): string => RESIDENTS.find((r) => r.id === id)?.name ?? id;
const targetName = (id: string): string => (RESIDENTS.some((r) => r.id === id) ? residentName(id) : placeName(id));

function deviceName(id: string): string {
  const resident = RESIDENTS.find((r) => r.deviceId === id);
  if (resident) return `${resident.name}'s wearable`;
  const [room, kind] = id.split("-");
  return `Room ${room} ${kind}`;
}

function describe(m: Message): string {
  if (m.type === "alert") return `${targetName(m.targetId)}: ${COLOUR_WORDS[m.color ?? ""] ?? m.color}`;
  switch (m.action) {
    case "check_on_resident": return `Go and check on ${residentName(m.targetId)}${m.locationId ? ` (${placeName(m.locationId)})` : ""}`;
    case "remind_resident_to_take_medication": return `Remind ${residentName(m.targetId)} to take their medication`;
    default: return `Check ${deviceName(m.targetId)}`;
  }
}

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
      <ul style={{ listStyle: "none", margin: 0, padding: 0, maxHeight: 260, overflow: "auto" }}>
        {messages?.map((m) => (
          <li key={m.id} style={{ padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
            <b>{m.type === "alert" ? "Status" : "Action"}</b> · <span className="muted">{clock(Date.parse(m.time))}</span> · {describe(m)}
          </li>
        ))}
      </ul>
    </div>
  );
}

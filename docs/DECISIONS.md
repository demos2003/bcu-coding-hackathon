# Decisions log

Newest last. Each entry: decision, options considered, reason, who. Thresholds are in `core/config.ts` (`RULES`).

## 2026-12-10 Store every device message first, derive everything else
- **Decision:** `/api/ingest` stores each request verbatim in `raw_events` and always answers 200. The website computes status from those rows on every poll.
- **Options:** parse and store per-device tables at ingest; keep state in memory.
- **Reason:** the payload shape was unknown when the endpoint went live, and serverless functions keep no memory. Raw storage lost nothing while we learned the format, and the rules can change without migrating data.
- **By:** team (Claude Code session).

## 2026-12-10 Traffic-light thresholds (assumptions; the brief leaves them open)
- Out of bed at night: amber after 2 min, red after 30 min. Night = usual bedtime + 30 min until usual get-up time, per resident.
- Kettle heating: amber after 20 min, or immediately if the resident is out of their room.
- In bed in the daytime outside the usual rest window: amber after 45 min. Daniel's rest window is 13:15 to 14:30 and Priya's 13:45 to 14:45 (usual time plus 15 min). Alice has none.
- Sensors silent: amber after 30 s (the feed sends a snapshot every 5 s).
- Falls and missed medication stay red until a staff member acknowledges them; other alerts clear when the condition clears.
- Medication: the pillbox opening counts as taking the dose. A dose is claimed by the first opening between 15 min before and 60 min after it. Other openings are "unexpected" (amber for 30 min).
- If the feed started after a dose window closed, we make no verdict ("no data") instead of reporting a false miss.
- **Reason:** drawn from the requirements draft (traffic-light table). Each number has boundary tests in `tests/`.

## 2026-12-10 Staff accounts in the database, not a shared password
- **Decision:** staff sign in with email and password checked against a `staff` table (scrypt hashes). The session is a signed cookie that expires after 12 hours.
- **Options:** one shared password in an environment variable; Supabase Auth.
- **Reason:** acknowledgements need to say who is on it. No credentials are committed: accounts are added directly in the database.

## 2026-12-10 Polling every 3 seconds
- **Decision:** the page polls `/api/state` every 3 s instead of using websockets.
- **Reason:** simplest option that updates by itself and works on Netlify. Data arrives every 5 s, so 3 s is enough.

## 2026-12-10 Activity report export
- **Decision:** staff download the activity reports from `/api/export?kind=events|alerts&format=csv|json`. The server builds a fuller history than the screen shows (24 hours of events, all stored alerts). CSV files start with a byte-order mark so Excel reads them correctly, and text that starts with `=`, `+`, `-` or `@` is prefixed with `'` so spreadsheets do not run it as a formula.
- **Options:** export only the rows already on screen; PDF.
- **Reason:** a report that stops at the 60 rows on screen would not help a manager review a shift. CSV opens in any spreadsheet. Tests: `tests/csv.test.ts`.
- **Note:** this is the staff-facing activity report. It is separate from the Stage 2 replay report, which has its own required JSON format.

## 2026-12-19 Stage 2: one engine for live and replay, run message by message
- **Decision:** `core/monitor.ts` wraps the Stage 1 `evaluate()` rules in a pure `step(state, message)` that returns the new state and the Stage 2 records. The live feed and the replay use the same function. Time comes only from message `time` values, so a replayed day runs at full speed and never reads the real clock or the database.
- **Options:** recompute everything from stored messages on every request (what the dashboard does); a separate rules implementation for replay.
- **Reason:** the brief says replay must use "the same monitoring logic as the live feed". The dashboard's approach re-reads stored messages each time, which is too slow for 17,000 messages. Reusing `evaluate()` keeps one set of rules and one set of tests.
- **Replay is independent of the live feed.** It reads an uploaded file in the browser. If the competition server is down, the reports can still be made.
- **When the feed is silent** no message arrives to trigger a check, so the engine steps the simulated clock forward every 15 s across any gap longer than 10 s. This is how "sensors stopped" appears in a replay.
- **Colour records:** residents are recorded at their first evaluation and on every change. Places (A, B, C, corridor, lounge) are recorded when they first become amber or red, then on every change. A place takes the worst reason attributed to it: a fall colours where the device reported it, a kettle, bed, door or pillbox reason colours the resident's room, and being outside or in the wrong room colours where the resident is.
- **Action mapping** (kept in `actionFor`): fall, outside door, wrong room, out of bed (night) or in bed (day) become `check_on_resident` with a `locationId` where we know it. Late-and-overdue medication becomes `remind_resident_to_take_medication`; missed medication becomes `check_on_resident`. Kettle and pillbox reasons become `check_device` on that room's device. Sensors silent becomes `check_device` on each resident's wearable, because the wearable is the device that stops reporting positions. An action fires when a reason first appears and again if it escalates amber to red. A reason that disappears and returns fires again.
- **No acknowledgements in replay.** Nobody is there to press "I'm on it", so a fall stays red for the review period (24 h) and a missed dose stays red until the next UK day. This matches the live rule.
- **Known quirk:** minutes are rounded in `core/time.ts`, so a "20 minutes" threshold triggers 30 s early. Left as it is; tests record it.
- **By:** team (Claude Code session). Tests: `tests/monitor.test.ts`.

## 2026-12-22 Tuning the engine on the organizers' day files
- **What we found:** each day file has 172,800 snapshots, one every 0.5 s (the brief said about 5 s), plus 140 to 150 state changes and 2 to 4 falls. Each is about 125 MB, so they are not committed (GitHub rejects files over 100 MB); only the two small reports are.
- **Speed:** the first full run took 214 s per day. UK-time conversion was recomputed many times for the same instant, so `londonParts` now remembers recent answers. A day takes about 30 s and parses in about 330 MB, which a browser tab handles.
- **Red alerts fade in unattended runs.** With no one to press "I'm on it", a fall or a missed dose stayed red until midnight and hid everything else about that resident. In the unattended engine they now stop being raised 30 minutes after they started (`RULES.unattendedRedMin`). The dashboard still keeps them red until acknowledged. All falls in the test data are followed by normal walking within seconds, so a day-long red was clearly wrong.
- **Night timer counts from when night began.** Alice was "out of bed for 14 hours" at 22:00 because the timer started at 07:30. It now starts at the later of the bed change and the start of night.
- **Night ends 30 minutes before the usual get-up time** (`RULES.earlyRiseGraceMin`). Priya getting up at 06:43 instead of 06:45 raised a false alarm.
- **Tests:** `tests/unattended.test.ts`. Both real days produce reports that pass the Stage 2 format check.
- **By:** team (Claude Code session).

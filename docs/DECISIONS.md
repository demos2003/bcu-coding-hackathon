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

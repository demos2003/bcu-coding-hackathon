# Care Home Monitor

A live monitoring website for a small care home. It reads the device feed and shows each resident as **green, amber or red** with a reason in plain words, a live floor map, room devices, medication tracking, alerts with "I'm on it" acknowledgement, and a history.

- **Website:** https://care-home-monitor-13960.netlify.app (sign in with a staff account)
- **Brief:** [docs/STAGE-1-BRIEF.md](docs/STAGE-1-BRIEF.md) · **Team standards:** [CLAUDE.md](CLAUDE.md) · **Decisions:** [docs/DECISIONS.md](docs/DECISIONS.md)

## Tools and models
- Claude Code (Anthropic CLI) with model **claude-sonnet-5-5** (Sonnet 5.5)
- Next.js 15, React 19, TypeScript, Supabase (Postgres), Netlify, Vitest, driver.js

## How it works
Staff can download the event log and alert history as CSV or JSON from the Activity monitor.

`/api/ingest` (open endpoint registered with the competition) stores every message in Supabase. `core/` holds the pure rules (`rules.ts`, `medication.ts`, `devices.ts`) and message validation (`messages.ts`). `/api/state` reads recent messages, runs the rules and returns the view; the page polls it every 3 seconds.

## Run locally
```bash
npm install
cp .env.example .env.local   # fill in SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
npm run dev                  # http://localhost:3000
npm run typecheck && npm test
```
Create the tables with `supabase/schema.sql`, then add staff accounts directly in the `staff` table (password hashes are `scrypt$<salt hex>$<hash hex>`, 64-byte key).

## Deploy (Netlify)
1. Connect this repository to a Netlify site (build command `npm run build`; the Next.js runtime is detected automatically).
2. Set the environment variables from `.env.example` in Netlify (mark the key as a secret).
3. Deploy. Register `https://<your-site>/api/ingest` as the receiving address on the participant setup page.

## Key decisions
- Rules are pure and take the time as an argument, so they are tested with a fixed clock: see `tests/rules.test.ts` and `tests/medication.test.ts`.
- Thresholds and their reasons: [docs/DECISIONS.md](docs/DECISIONS.md).
- Agent chats: [agent-sessions/](agent-sessions/).

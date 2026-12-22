# Care Home Monitor

A live monitoring website for a small care home. It reads the device feed and shows each resident as **green, amber or red** with a reason in plain words, a live floor map, room devices, medication tracking, alerts with "I'm on it" acknowledgement, and a history.

- **Website:** https://care-home-monitor-13960.netlify.app (sign in with a staff account)
- **Full setup, run and deploy instructions:** [docs/SETUP.md](docs/SETUP.md)
- **Briefs:** [Stage 1](docs/STAGE-1-BRIEF.md), [Stage 2](docs/STAGE-2-BRIEF.md) · **Team standards:** [CLAUDE.md](CLAUDE.md) · **Decisions:** [docs/DECISIONS.md](docs/DECISIONS.md)

## Tools and models
- Claude Code (Anthropic CLI) with model **claude-sonnet-5-5** (Sonnet 5.5)
- Next.js 15, React 19, TypeScript, Supabase (Postgres), Netlify, Vitest, driver.js

## How it works
Staff can download the event log and alert history as CSV or JSON from the Activity monitor.

`/api/ingest` (open endpoint registered with the competition) stores every message in Supabase. `core/` holds the pure rules (`rules.ts`, `medication.ts`, `devices.ts`) and message validation (`messages.ts`). `/api/state` reads recent messages, runs the rules and returns the view; the page polls it every 3 seconds.

## Credentials you need
Nothing secret is stored in this repository. To run the app you need these values, kept in `.env.local` (local) or Netlify environment variables (deployed). `.env.example` lists them with empty values.

| Variable | Required | What it is | Where to get it |
|---|---|---|---|
| `SUPABASE_URL` | Yes | Your Supabase project URL, like `https://<ref>.supabase.co` | Supabase dashboard, Project Settings, API |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Secret key used only on the server. It bypasses row-level security, so never put it in browser code or commit it | Project Settings, API Keys: the **Secret key** (`sb_secret_...`), or the `service_role` key on the Legacy tab |
| `AUTH_SECRET` | No | Signs staff session cookies. Falls back to the service role key if empty | Any long random string |
| `SEED_STAFF_PASSWORD` | No | Password used by `npm run seed:staff` (min 10 characters). If empty, a random one is generated and printed | Any password you choose |
| `DEBUG_KEY` | No | Opens `/debug?key=...`, a raw view of stored messages | Any secret you choose |

## Set up Supabase
1. Create a project at https://supabase.com (the free plan is enough). Pick a region close to the care home, for example London.
2. Open **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql). It creates `raw_events` (every device message), `acks` (staff "I'm on it"), `alerts` (alert history) and `staff` (sign-in accounts). Row-level security is on with no policies, so only the server key can read or write them.
3. Copy the project URL and the **Secret key** from Project Settings (see the table above).
4. Create staff accounts you can sign in as. With `.env.local` filled in, run:
   ```bash
   npm run seed:staff                                   # two demo accounts: demo.staff1@example.test and demo.staff2@example.test
   npm run seed:staff -- ana@example.com:"Ana Lopez"    # or your own accounts (email:Display Name)
   npm run seed:staff -- --dry-run                      # show what would happen without saving
   ```
   The password is never stored in this repository. Set `SEED_STAFF_PASSWORD` (at least 10 characters) to choose it, or leave it empty and the script generates a random password and prints it once. Running it again resets the password of existing accounts. Passwords are saved as salted scrypt hashes, never as text.

   To add one account by hand instead, make a hash (replace `YourPassword`):
   ```bash
   node -e "const c=require('crypto');const s=c.randomBytes(16).toString('hex');console.log('scrypt\$'+s+'\$'+c.scryptSync(process.argv[1],s,64).toString('hex'))" "YourPassword"
   ```
   and insert it in the SQL Editor:
   ```sql
   insert into staff (email, display_name, password_hash)
   values ('name@example.com', 'Name', 'scrypt$<salt>$<hash>');
   ```
5. Register `https://<your-site>/api/ingest` as the receiving address on the participant setup page. The competition server then posts device messages there, and they appear in `raw_events`.

## Run locally
```bash
npm install
cp .env.example .env.local   # fill in the values from the table above
npm run dev                  # http://localhost:3000, then sign in with a staff account
npm run typecheck && npm test
```

## Deploy (Netlify)
1. Connect this repository to a Netlify site (build command `npm run build`; the Next.js runtime is detected automatically).
2. Set the variables from the table above in Netlify (mark `SUPABASE_SERVICE_ROLE_KEY` as a secret).
3. Deploy, then register `https://<your-site>/api/ingest` as described in step 5 above.

## Key decisions
- **Rules are pure and take the time as an argument**, so they are tested with a fixed clock: [tests/rules.test.ts](tests/rules.test.ts), [tests/medication.test.ts](tests/medication.test.ts), commits `f972d4a` (rules) and `4063adf` (tests).
- **Every device message is stored first, and status is worked out from the stored messages.** The payload shape was unknown when the endpoint went live, so nothing was lost while it was learned. See [docs/DECISIONS.md](docs/DECISIONS.md) and the chat [scaffold and register](agent-sessions/2026-12-10_1440_demos2003_claude-code_scaffold-and-register.md).
- **Deploy with the Netlify CLI, not from GitHub pushes.** A repo-triggered build returned 404 on every route and cut off the feed for about an hour. The cause, the fix and the safe procedure are in [docs/SETUP.md](docs/SETUP.md) and the [build chat](agent-sessions/2026-12-10_1457_demos2003_claude-code_care-home-monitor-build.md).
- Thresholds and their reasons: [docs/DECISIONS.md](docs/DECISIONS.md).

## Submission checklist
- README with the public URL and the tools and models (this file)
- Agent chats: [agent-sessions/](agent-sessions/) (four sessions, secrets removed; index in [agent-sessions/README.md](agent-sessions/README.md); Stage 1 prompts are also listed in [docs/PROMPTS.md](docs/PROMPTS.md))
- Stage 2 reports: [results-day-1.json](results-day-1.json) and [results-day-2.json](results-day-2.json)
- Deployment instructions: [docs/SETUP.md](docs/SETUP.md)

## Stage 2: unattended monitoring and replay reports
- **Unattended monitoring.** `/api/ingest` runs every device message through `core/monitor.ts` and stores the colour changes and staff actions it generates in `staff_messages`, so they build up with nobody viewing the site. A scheduled function (`netlify/functions/watchdog.ts`, every minute) keeps the clock moving when the feed goes quiet. The dashboard shows them under "Messages for staff".
- **Replay and report.** Open `/replay`, choose Day 1 or Day 2, upload the organizers' file and download `results-day-N.json`. It runs in the browser with fresh state, using the same engine and a simulated clock, so it does not need the live feed or the database.
- **Reports.** [results-day-1.json](results-day-1.json) (24 records) and [results-day-2.json](results-day-2.json) (30 records) were made by uploading the organizers' two day files to the deployed `/replay` page. The day files are about 125 MB each, so they are not in the repository.
- **Key Stage 2 decisions:**
  - One pure engine for live and replay, run message by message on a simulated clock: commit `4c688ac`, [tests/monitor.test.ts](tests/monitor.test.ts), [DECISIONS.md](docs/DECISIONS.md).
  - Tuned on the real day files (30 s per day instead of 214 s; red alerts fade after 30 minutes when nobody can acknowledge; night timer starts when night begins): commit `cbfb28e`, [tests/unattended.test.ts](tests/unattended.test.ts).
  - Chat for this work: [agent-sessions/2026-12-10_1440_demos2003_claude-code_stage2-monitoring-and-submission.md](agent-sessions/2026-12-10_1440_demos2003_claude-code_stage2-monitoring-and-submission.md).
- **Models for Stage 2:** Claude Code with **claude-sonnet-5-5** (shown by the tool); no subagents.

## Status
Stage 1 and Stage 2 are complete and deployed. Both reports are in the repository root.

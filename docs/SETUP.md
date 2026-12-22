# Setup, run and deploy: full instructions

Follow this from top to bottom to go from an empty machine to a running, deployed Care Home Monitor that receives the live device feed. The README has the short version. Nothing in this file is a real credential: anything in `<angle brackets>` is a value you fill in.

Commands are written for a terminal such as Git Bash. On Windows PowerShell, use `copy` instead of `cp`.

## 0. What you need
| Tool | Why | Check |
|---|---|---|
| Node.js 22.18 or newer | runs the app and the seed script (it runs TypeScript directly) | `node --version` |
| npm | installs packages | `npm --version` |
| Git and a GitHub account | the code and pull requests | `git --version` |
| A Supabase account | the database (free plan is enough) | https://supabase.com |
| A Netlify account and its CLI | hosting | `npm install -g netlify-cli`, then `netlify --version` |

## 1. Get the code
```bash
git clone https://github.com/demos2003/bcu-coding-hackathon.git
cd bcu-coding-hackathon
npm install
```

## 2. Create the Supabase project
1. In the Supabase dashboard choose **New project**. Pick a name and a region close to the care home (for example London). Save the database password it asks for somewhere safe. The app does not use it.
2. Wait until the project status is healthy.
3. Open **SQL Editor**, paste the whole of [`supabase/schema.sql`](../supabase/schema.sql) and run it. This creates six tables:
   | Table | Holds |
   |---|---|
   | `raw_events` | every device message the competition server sends |
   | `staff` | sign-in accounts (password hashes only) |
   | `acks` | who pressed "I'm on it" on which alert |
   | `alerts` | history of every amber and red alert |
   The same file also creates `monitor_state` (the monitoring engine's memory between messages) and `staff_messages` (every colour change and staff action it generates).
   Row-level security is on for all of them with no policies, so only the server key can read or write.
4. Collect two values from **Project Settings**:
   - **Project URL**: Settings, API. It looks like `https://<project-ref>.supabase.co`.
   - **Secret key**: Settings, API Keys. Use the **Secret key** (starts `sb_secret_`). On older projects use the `service_role` key on the Legacy tab. This key can read and write everything, so keep it out of browser code, chats and Git.

## 3. Configure the environment
```bash
cp .env.example .env.local
```
Fill in `.env.local` (it is gitignored):
| Variable | Required | Value |
|---|---|---|
| `SUPABASE_URL` | yes | the project URL from step 2 |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | the secret key from step 2 |
| `AUTH_SECRET` | no | any long random string; signs sign-in cookies. Falls back to the secret key |
| `DEBUG_KEY` | no | a secret you choose; opens `/debug?key=<DEBUG_KEY>` (raw stored messages) |
| `SEED_STAFF_PASSWORD` | no | password for the seed script, at least 10 characters. Empty means a random one is printed |

## 4. Create staff accounts to sign in with
```bash
npm run seed:staff -- --dry-run          # preview, saves nothing
npm run seed:staff                       # two demo accounts: demo.staff1@example.test, demo.staff2@example.test
npm run seed:staff -- ana@example.com:"Ana Lopez"   # your own accounts (email:Display Name)
```
- With `SEED_STAFF_PASSWORD` set, every account created in that run gets that password. Without it, a random password is printed once, so copy it then.
- Running the script again for an existing email resets that person's password.
- To add one account by hand, see the README (hash command plus an `insert into staff` statement).

## 5. Run it locally
```bash
npm run dev
```
Open http://localhost:3000 (or the port shown). You are sent to the sign-in page. Sign in with an account from step 4.

Other commands:
```bash
npm run typecheck    # TypeScript check
npm test             # all tests (rules, medication, messages, CSV and password tests)
```
Before every commit, both must pass (`CLAUDE.md` section 7.3).

## 6. Check the data path
The competition server posts device messages to `/api/ingest`. You can test it yourself:
```bash
curl -s -X POST http://localhost:3000/api/ingest -H "content-type: application/json" -d '{"test":"hello"}'
# expected: {"ok":true}
```
Then in Supabase run `select id, received_at, body from raw_events order by id desc limit 5;` and confirm the row is there. The endpoint always answers 200, stores every request as it arrived, and logs (but keeps) anything that does not match the device schema.

Locally the competition server cannot reach you, so you will only see real data after deploying (step 7), or by using the live database as the data source.

## 7. Deploy to Netlify
Deploy with the CLI. This is the method that has been proven to work for this project.

1. Sign in and connect a site (first time only):
   ```bash
   netlify login
   netlify init        # create and link a new site, or: netlify link  to use an existing one
   ```
2. Set the environment variables on the site. The URL is not secret:
   ```bash
   netlify env:set SUPABASE_URL "<project URL>"
   netlify env:set SUPABASE_SERVICE_ROLE_KEY "<secret key>" --secret --context production deploy-preview branch-deploy
   ```
   Secret values must name contexts (the CLI refuses the default). Add `AUTH_SECRET` and `DEBUG_KEY` the same way if you use them. Type the key into your own terminal, not into a chat.
3. Stop any local dev server first. It shares the `.next` build folder and can make the build fail.
4. Deploy:
   ```bash
   netlify deploy --prod --build
   ```
   The build takes about two minutes. One build on this project failed with a generic "Error while running build" while the dev server was running; the next attempt succeeded. If it fails, stop the dev server and run it again.
5. Check it worked (replace the URL with yours):
   ```bash
   curl -s -o /dev/null -w "%{http_code}\n" https://<your-site>/api/ingest   # expect 200
   curl -s -o /dev/null -w "%{http_code}\n" https://<your-site>/login        # expect 200
   curl -s -o /dev/null -w "%{http_code}\n" https://<your-site>/             # expect 307 (redirect to sign-in)
   ```
6. Register the receiving address on the participant setup page (https://bcu-coding-hackthon-2026.azurewebsites.net/participants): `https://<your-site>/api/ingest`. Within a minute the server sends a heartbeat, and `raw_events` starts filling.

Every time you change the code, repeat steps 3 and 4. Environment variable changes also need a new deploy.

### Do not rely on GitHub-triggered builds yet
On 2026-12-10 linking the Netlify site to the GitHub repo through the API caused a build that returned 404 on every route, including `/api/ingest`. The feed was lost for about an hour until a CLI deploy replaced it. So:
- Deploy with `netlify deploy --prod --build`, not by pushing to `main`.
- If you want deploys from GitHub, first add a `netlify.toml` (build command `npm run build`, Next.js plugin) and test it on a deploy preview. Check `/api/ingest` returns 200 before it goes to production.
- In Netlify, Deploys, **Lock publishing** stops automatic builds replacing a deploy you know works. To go back to a good deploy, open it in the Netlify Deploys list and choose **Publish deploy**.
- After any deploy, run the three `curl` checks in step 7.5.

## 8. Day-to-day checks
**Is the feed alive?** Run in the Supabase SQL Editor:
```sql
select now() as now, max(received_at) as last_message, now() - max(received_at) as silent_for from raw_events;
```
Messages normally arrive every few seconds. If `silent_for` is more than a minute, the staff page shows an amber "sensors silent" banner. Check the deploy is healthy (step 7.5) and the address is registered (step 7.6).

**Add or reset a staff account:** `npm run seed:staff -- <email>:"<Name>"`.

**Rotate the secret key** (do this if it was ever pasted into a chat or file):
1. In Supabase, Settings, API Keys, create a new secret key and delete the old one.
2. Update `.env.local`.
3. `netlify env:set SUPABASE_SERVICE_ROLE_KEY "<new key>" --secret --context production deploy-preview branch-deploy`
4. Redeploy (step 7.4). Everyone is signed out if `AUTH_SECRET` was not set, because sessions are signed with the key.

**Change a threshold** (for example how long before out-of-bed turns red): edit `RULES` in `core/config.ts`, update the matching test, run `npm test`, and record the reason in `docs/DECISIONS.md`.

## 9. Troubleshooting
| Symptom | Likely cause | Fix |
|---|---|---|
| Sign-in says "Wrong email or password" | the account does not exist, or the password is wrong | run `npm run seed:staff` and use the password it used or printed |
| Sign-in says "unavailable right now" | the app cannot reach Supabase | check `SUPABASE_URL` and the key in `.env.local` or Netlify, then redeploy |
| Dashboard stuck on loading or shows "Connection problem" | `/api/state` is failing | check the env variables; look at the function logs in Netlify |
| `/api/ingest` returns 404 after a deploy | a bad build was published (see the Netlify warning above) | deploy again with the CLI, or publish an earlier good deploy |
| "Sensors silent" banner | no messages for 30 seconds | check the feed (step 8) and the registered address |
| Everyone is amber with "no sensor data received yet" | the table is empty or the feed never started | register the address, wait for a heartbeat |
| Build fails with a generic error | possibly the local dev server, which shares the `.next` folder | stop it and deploy again |
| Seed script says "could not save staff" | tables missing or wrong key | run `supabase/schema.sql`; check the secret key |
| Sign-in loops back to the sign-in page on a non-localhost `http://` address | session cookie is `Secure` and only works over HTTPS (or `localhost`) | use HTTPS, or `localhost` |

## 10. How the pieces fit
| Path | Role |
|---|---|
| `app/api/ingest/route.ts` | receives device messages, stores them, always answers 200 |
| `core/messages.ts` | validates device messages and defines their types |
| `core/rules.ts`, `core/medication.ts`, `core/devices.ts` | the traffic-light rules (pure functions, time passed in) |
| `core/config.ts` | residents, floor layout and all thresholds (`RULES`) |
| `core/data.ts` | reads recent messages from Supabase and builds the view |
| `app/api/state/route.ts` | what the page polls every 3 seconds |
| `app/api/ack/route.ts` | "I'm on it" |
| `app/api/export/route.ts` | CSV or JSON downloads of events and alert history |
| `app/dashboard.tsx` | the staff page: map, priority list, rooms, activity |
| `middleware.ts`, `core/auth.ts` | keeps staff pages behind sign-in |
| `scripts/seed-staff.ts` | creates sign-in accounts |
| `tests/` | rules, medication windows, messages, CSV and password tests with a fixed clock |

## 11. Team workflow (from `CLAUDE.md`)
- Pull `main` first, then work on `<type>/<short-description>` (for example `feat/medication-rules`).
- Commit messages: `[Initial]`, `[Milestone N]` and `[Final]` for the milestone commits; Conventional Commits (`feat(rules): ...`) for the rest.
- Run `npm run typecheck` and `npm test` before every commit. Never commit secrets or `.env` files.
- Merge through pull requests with a teammate's review. Never force-push or rewrite pushed history.
- Save agent chats to `agent-sessions/` with secrets removed. Record non-obvious choices in `docs/DECISIONS.md`.

## 12. Stage 2: unattended monitoring and replay reports
- **Tables:** `supabase/schema.sql` also creates `monitor_state` and `staff_messages`. Run the whole file in the SQL Editor (it is safe to run again).
- **Unattended monitoring needs nothing extra.** `/api/ingest` runs the engine on each message. The once-a-minute watchdog is `netlify/functions/watchdog.ts`; `netlify deploy --prod --build` publishes it with the site. Scheduled functions only run on the published production deploy.
- **Replay and reports.** Open `/replay` (no sign-in, runs entirely in the browser), choose Day 1 or Day 2, drop the organizers' file and download `results-day-N.json`. A full day (about 173,000 messages) takes about a minute and uses roughly half a gigabyte of memory.
- **Tests:** `npm test` (92 tests). The engine is in `core/monitor.ts`, the replay driver in `core/replay.ts`, the report format check in `core/report.ts`.

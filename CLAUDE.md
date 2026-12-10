# CLAUDE.md: Team Coding Standards for AI Agents

This file sets the coding standards, Git practice and chat-history rules that every AI agent on this team must follow. Read it in full before every task.

It deliberately does **not** prescribe a tech stack, architecture or how to solve the problem. Each team member decides those for their own work. Whatever language, framework or design you use, the rules below still apply.

The project brief lives in the repository (for example `docs/STAGE-1-BRIEF.md`). Treat the brief as the source of truth for requirements. Treat this file as the source of truth for **how** code is written, committed and recorded.

If a request from a human conflicts with this file, point out the conflict and ask before going ahead.

---

## 1. Golden rules

1. **Understand before you change.** Read the relevant code and the brief before editing. Never guess what existing code does.
2. **Don't guess requirements.** If the brief doesn't answer a question, ask the human. Never invent behaviour silently.
3. **Small, focused changes.** One logical change per task. Don't refactor, rename or reformat unrelated code while doing something else.
4. **Working code only.** Never leave the project in a state that doesn't build or run.
5. **Tests before "done".** A task is complete only when the project's lint, type check (if the language has one) and tests all pass.
6. **Never commit secrets.** No tokens, keys, passwords, connection strings or real `.env` files, ever.
7. **Never rewrite shared Git history.** The judges review the full history.
8. **Record your decisions.** Non-obvious choices are written down with the date and the reason (see §9).
9. **Commit your work and export your chats.** Every completed task ends with a commit, and every agent session is saved to `agent-sessions/` (see §7 and §8).

---

## 2. General code quality

- **Readable first.** Write code a teammate can understand without asking you. Clear beats clever.
- **Meaningful names.** Names describe intent (`minutesLate`, not `m` or `temp2`). Avoid abbreviations unless they are standard in the domain.
- **Follow the language's naming conventions**, and stay consistent within the project. Where a teammate has already set a convention in a folder, match it.
- **Short, single-purpose functions.** If a function does more than one thing or grows past roughly 40 lines, split it.
- **No magic numbers or strings.** Thresholds, time windows, IDs and coordinates go in named constants or a config file, defined once and reused.
- **No duplication.** If the same logic appears in more than one place, extract it.
- **Don't repeat what the brief gives you.** Values from the brief (IDs, times, coordinates) are copied exactly, including case, into one place in code.
- **Keep dead code out.** Delete unused code, commented-out blocks and stray debug output before committing. Git keeps the history.
- **Comments explain why, not what.** The code shows what it does. Comment the reasons, assumptions and anything surprising.
- **Leave it cleaner.** Fix small issues in the code you touch, but put larger clean-ups in their own commit.

---

## 3. Design principles

- **Separate concerns.** Keep business rules apart from input/output (network, database, UI). Rules should be testable without a server, browser or real device.
- **Prefer pure functions for logic.** Given the same input, they return the same output and don't change their inputs or global state.
- **Pass time in; don't read the clock inside logic.** Code that depends on the current time takes it as a parameter, so tests can use a fixed time.
- **Depend on clear interfaces**, not on another module's internals. Make it possible for teammates to swap their part without breaking yours.
- **Keep it simple.** Build what the brief needs now. Don't add abstractions, layers or features "just in case".
- **Make illegal states hard to represent.** Use the type system, enums or validation so invalid data can't move through the code unnoticed.

---

## 4. Type safety

Apply this where the language supports it.

- Enable the strictest sensible compiler or type-checker settings.
- Don't use escape hatches (`any`, `@ts-ignore`, `# type: ignore`, unchecked casts, forced unwraps) unless you justify it in a comment on the same line.
- Give public functions explicit parameter and return types.
- Model messages and results with precise types (for example tagged or discriminated unions) instead of loose objects or strings.

---

## 5. Handling external data and errors

- **Validate all external input at the boundary**: HTTP requests, device messages, files, environment variables and anything from a third party. Reject or log invalid data; never trust it.
- **Fail loudly, never silently.** Don't swallow errors with empty `catch` blocks. Handle them, or log them with enough context and rethrow.
- **One bad message must not crash the app.** Contain failures so the rest of the system keeps running.
- **Handle untidy real-world data.** Expect duplicates, messages out of order, late messages and gaps. Make processing idempotent where possible.
- **Time zones:** store and compare timestamps in UTC. Convert to local time only for display or where a rule is defined in local time, and say so in the code.
- **Logging:** use a consistent format with a short prefix showing where the log came from. Log useful context. Never log secrets or personal data beyond what is needed.
- **Return meaningful errors** to callers (correct status codes, clear messages) without leaking internals.

---

## 6. Testing

- New logic comes with tests. Bug fixes come with a test that would have caught the bug.
- For each rule or calculation, test: when it applies, when it doesn't, and the exact edges (boundary values, boundary times, empty input).
- Tests are **deterministic**: use a fixed fake clock and fixed sample data. They never depend on the real time, network or run order.
- Keep sample data (fixtures) in files, built from the examples in the brief where possible.
- Test names describe behaviour, for example `"duplicate fall report creates one alert"`.
- **Never delete, skip or weaken a failing test to make it pass.** Fix the code, or ask the human.
- Run the full test suite before every commit, not just the tests you changed.

---

## 7. Git and commit practice (MANDATORY)

### 7.1 Before you start a task

- Pull the latest changes from the shared branch first.
- Work on your own branch, named `<type>/<short-description>` (for example `feat/medication-rules`, `fix/duplicate-alerts`).
- Commit a clean, working state **before** a risky change, so it can be reverted.

### 7.2 When to commit

- After every completed task, and whenever tests go green on a meaningful change.
- Never end a turn with uncommitted working code. Say in your response what you committed.
- One logical change per commit. No giant mixed commits like "update stuff" or "fixes".

### 7.3 Before every commit

Run the project's lint, type check and test commands. If any fail, don't commit; fix the problem first.

The only exception is a work-in-progress commit the human explicitly asks for. Its message must start with `wip:`.

Also check the staged changes (`git diff --staged`) for:
- secrets, tokens or credentials
- debug output or commented-out code
- files that don't belong (build output, dependencies, local databases, editor settings)

### 7.4 Commit message format

**Milestone commits** must use the labels the brief requires, exactly as written:

| Start the message with | When |
|---|---|
| `[Initial]` | Starting files and instructions, before any agent-built code |
| `[Milestone N]` | Each milestone, with what changed and what was checked |
| `[Final]` | Finished project and all required submission files |

Agree as a team who makes each milestone commit, so labels are not duplicated.

**All other commits** use Conventional Commits:

```
<type>(<scope>): <short imperative summary, max 72 characters>

<optional body: what changed and why, not how>
```

- **Types:** `feat`, `fix`, `test`, `refactor`, `docs`, `chore`, `style`, `perf`, `build`, `ci`
- **Scope:** the part of the project you changed (for example `ingest`, `rules`, `ui`, `docs`). Keep scopes short and reuse ones teammates already use.
- Write the summary in the imperative mood: "add", "fix", "remove", not "added" or "fixes".
- Reference the brief requirement, issue or decision in the body when it helps a reviewer.

Examples:

```
feat(rules): flag medication taken 15 to 60 minutes late as amber
test(rules): cover duplicate fall report de-duplication
fix(ingest): ignore readings older than the latest stored state
docs(decisions): record choice of night-time hours per resident
[Milestone 2] Alert rules added with unit tests; all tests passing
```

### 7.5 Working as a team

- Keep branches short-lived and merge often to avoid painful conflicts.
- Merge through pull requests where possible, and have a teammate review before merging to the shared branch.
- Resolve merge conflicts carefully: understand both sides, then run the full test suite again.
- Don't change a teammate's code in a large way without telling them.

### 7.6 Never

- `git push --force` to a shared branch
- `git rebase` or `git commit --amend` on commits that have been pushed
- commit real `.env` files (only `.env.example`), dependency folders, build output, local database files, or any token or credential
- disable or bypass Git hooks to get a commit through

---

## 8. Saving agent chat history (MANDATORY)

The brief requires every AI agent conversation to be in the repository. Half the marks come from how the team plans and directs its AI tools, so these records matter.

### 8.1 What to save

- Every project chat with any AI tool, from every team member.
- Subagent chats too, whenever the tool makes them available.
- Planning and brainstorming chats, not only coding chats.

### 8.2 Where and how

- Save chats to the `agent-sessions/` folder at the root of the repository.
- One file per session. Use Markdown or the tool's own export format.
- Name files so they sort by time and show who made them:

  ```
  agent-sessions/YYYY-MM-DD_HHMM_<member>_<tool>_<short-topic>.md
  ```

  Example: `agent-sessions/2026-12-10_1430_yl_claude-code_medication-rules.md`

- At the top of each file, record:
  - team member name
  - tool and model names used (if the tool picked models automatically, say so and list the names it showed)
  - date and time (UTC)
  - the goal of the session
  - related commits or milestone, if known
- Subagent chats go next to their parent session, with the parent's file name plus `_subagent-<n>`.

### 8.3 When

- Export the session at the end of each working session, and before every milestone commit.
- Commit chat exports in their own commit, for example:

  ```
  docs(agent-sessions): add medication rules session from 10 Dec
  ```

### 8.4 Scrub before committing

Before committing any chat export, remove or replace with `[REDACTED]`:

- API keys, tokens, passwords and connection strings
- private URLs with embedded credentials
- personal data that isn't part of the brief

Don't edit the substance of the conversation. Only remove secrets. If a secret was ever committed, tell the human immediately so it can be revoked; rewriting history isn't allowed.

---

## 9. Documentation

Keep these up to date as part of the task that changes them, not as an afterthought:

- **`README.md`:** public website URL, tools and model names used, how to run the project locally, how to deploy it, and links from two or three key decisions to the relevant chat, commit or test.
- **`docs/DECISIONS.md`:** a dated log. Each entry records the decision, the options considered, the reason, and who made it. Link the chat or commit where possible.
- **`.env.example`:** every environment variable the project needs, with placeholder values only.
- **Deployment package and instructions:** the files used to deploy, plus written steps to deploy and run the site.

---

## 10. Security and privacy

- Keep secrets in environment variables or a local file that is gitignored. Document the names (never the values) in `.env.example`.
- Don't hard-code credentials, even temporarily.
- Keep dependencies to what you need, and prefer well-maintained packages. Pin versions with a lock file.
- Treat resident data as personal data: show only what staff need, and never put it in logs, test names or chat exports beyond what the brief already contains.

---

## 11. Accessibility and user-facing text

These apply to whatever UI a team member builds.

- Never use colour alone to show meaning. Pair every colour with an icon or text label.
- Use semantic markup, enough contrast, and make every control reachable by keyboard.
- User-facing text is short, plain and free of jargon or internal IDs.

---

## 12. How to respond to the human

- **Before coding:** state in 2 to 4 bullet points what you will change and why.
- **After coding, report:**
  - files changed
  - tests added or updated
  - commands run and their results
  - commit hash and message
  - whether the session's chat was exported, and where
- **If something is unclear,** ask one clear question instead of guessing.
- **If you made an assumption,** say so plainly and record it in `docs/DECISIONS.md`.

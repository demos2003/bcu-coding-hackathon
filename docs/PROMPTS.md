# Prompts used to build this project

The prompts the team typed to Claude Code (model: claude-sonnet-5-5) in the main build session on 2026-12-10, in order and word for word, with typos kept. Credentials and personal details are replaced with `[REDACTED]` (see `CLAUDE.md` section 8.4).

This is a record written from the session. The full chat export, with the agent's replies, goes in `agent-sessions/`.

## 1. Setting up Supabase and the first deploy
1. `there is supabase mcp now`
2. `can we do the supabase connection for the care home monitoring`
3. `yes, create a new project`
4. `so now the nelify app is linked to the superbase?`
5. `yes you do` (the agent had said it could not set Netlify variables)
6. `have you set the env`
7. `get it from supabase and set it on netlify`
8. `npx supabase login` (run in the terminal)
9. `you have the supabase mcp and youre already logged in`
10. `tell me where i can get it in the supbase app`
11. `[REDACTED publishable key] is this it`
12. `[REDACTED secret key]`
13. `isnt it already deployed`
14. `yes redeploy it`

## 2. GitHub, the commit labels and the live feed
15. `https://github.com/demos2003/bcu-coding-hackathon.git  so push to this and link it to the netlify, [Initial]    Your starting files and initial instructions, before asking an AI agent to build the entry. [Milestone 1], [Milestone 2], …    Each milestone, with a short description of what changed or what you checked. [Final]    The finished project and all required submission files., use this pushing guides, so this initial push would be initial`
16. `can i export a history of the chat`
17. `https://care-home-monitor-13960.netlify.app/api/ingest can we check if we are getting anything from the conpetitions server`
18. `can you show me a log`
19. `do you have the data of the blue print of the home`
20. `pull from main`
21. `fix whatever issue and run the app, we want to see the UI`

## 3. Building the UI and backend from the brief
22. `yes build the UI"C:\Users\hp\Downloads\Care home monitoring requirements.pdf"C:\Users\hp\Downloads\STAGE-1-BRIEF.md, "C:\Users\hp\Downloads\care home.xlsx"`
23. `build the backend simultaneously, its meant to be receiviong live dtata from competitions server`
24. `C:\Users\hp\Downloads\CLAUDE.md use this as a guide while writing the code`
25. `seed the db with 2 dummy staff, [REDACTED two staff emails and shared password]`
26. `give it a bit of color`
27. `can we add driver.js to help firsttime users understand the app`
28. `"C:\Users\hp\Downloads\STAGE-2-BRIEF (1).md" we want to consider the stage 2 brief how can apply this in the project`

## 4. Polish, loaders and reports
29. `lets add a background image to the landing page`
30. `can we polish the overall ui, make it more modern`
31. `add loaders where they need to be, and when they login let there be skeleton loaders`
32. `lets be able to export the activity reports`

## 5. Outage, milestone and pull request
33. `we noticed the patients arent moving is everything good`
34. `can you fix it without rolling back`
35. `what are you doing ?`
36. `any progress?`
37. `run the app on localhost`
38. `okay make another milestone commit, dont crash the app`
39. `open a pull request into main`
40. `can you make a md file our the prompts used to make this project`

## Agent and tools used
- **AI agent:** Claude Code (Anthropic CLI). **Model:** claude-sonnet-5-5 (Sonnet 5.5), chosen by the session, not switched during the work.
- **Subagents:** none. Everything in this session was done by the one agent, so there are no subagent chats to export.
- **Skills:** none invoked.
- **Connected tools (MCP):**
  - Supabase MCP: created the project, applied migrations, ran SQL to check the live feed and seed the staff accounts
  - Claude in Chrome: signed in on localhost and took screenshots to check the UI
- **Command-line tools the agent ran:** Netlify CLI (environment variables, deploys), GitHub CLI (pull request), git, npm, TypeScript (`tsc`) and Vitest.
- **Libraries added:** vitest (tests) and driver.js (guided tour).
- **Other agents:** the Milestone 1 frontend commit (`ea20d50`) came from a teammate, and any agent they used is theirs to record in `agent-sessions/`.

## Notes
- Prompts 22 to 24 pointed the agent at the requirements PDF, the Stage 1 brief, the wireframe spreadsheet and `CLAUDE.md`. The code follows those files.
- Prompts 28 to 32 followed a first working version, so they are small refinements. Prompt 28 asked for a Stage 2 plan only. Stage 2 has not been built yet.
- Prompts 33 and 34 were the outage. The cause was our own repo-linked Netlify build, found by the agent. Details are in the pull request and `docs/DECISIONS.md`.

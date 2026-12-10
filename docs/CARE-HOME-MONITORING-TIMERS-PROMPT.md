# Care Home Monitoring Timers — AI Design & Implementation Prompt

> Source: Gemini session (`https://gemini.google.com/app/ae39a9c992a7db90`) — Care Home Monitoring Timers & Stage 1/Stage 2 Architecture.

---

## 1. Context-Aware Thresholds (Task & Routine Based)

Instead of single static timers, group rules by **risk type** and **resident routine**. Using the exact `(x, y)` bounding boxes from the Stage 1 brief, infer what a resident is doing (e.g., sitting on the sofa near the TV vs. pacing in the corridor).

| Activity / Trigger | Green (Normal) | Amber (Worth a look soon) | Red (Action needed now) | Why / Logic |
| --- | --- | --- | --- | --- |
| **Kettle Heating** | `< 4 mins` (and resident is in their own room) | `4–6 mins` heating, OR `> 1 min` while resident has left their room | `> 8 mins` heating continuously (potential boil-dry/fault) | Standard UK kettles take 2–3 mins to boil. 10 mins is quite long for a boiling kettle—triggering Amber at 4–5 mins catches a stuck switch or forgotten brew early. |
| **Lounge / TV** | `< 2 hours` seated on Sofa (`55–160, 244–274`) during daytime | `2–3 hours` stationary on Sofa (gentle check-in / hydration prompt) | `> 4 hours` completely motionless in one spot (possible silent medical event) | 1–2 hours of TV is normal; 2+ hours justifies a wellness/mobility check without causing alarm fatigue. |
| **Nighttime Out-of-Bed** | `< 10 mins` (normal bathroom trip) | `10–20 mins` out of bed, OR room door opens at night | `> 20 mins` out of bed at night, OR enters corridor at night | 10 mins covers a standard toilet visit. Longer suggests confusion, wandering, or a silent fall that the wearable missed. |
| **Daytime Bed / Napping** | Matches routine (e.g., Daniel `13:30–14:15`, Priya `~14:00`) | Unscheduled bed occupancy `> 45 mins` (e.g., Alice in bed at `13:30`), OR scheduled nap exceeding `+45 mins` | In bed `> 2 hours` past normal wake-up time | Personalizing this per resident prevents false alarms for Daniel while flagging if Alice goes to bed feeling unwell. |
| **Medication (Pillbox)** | Opened within `±15 mins` of scheduled time | `15–60 mins` past scheduled time, OR opened outside any scheduled window (double-dose risk) | `> 60 mins` past scheduled time without opening | Directly enforces the care home's strict 15-minute and 1-hour rules. |
| **Location / Movement** | In own room, corridor (in transit), or lounge | In another resident's room (`> 1 min`), OR stationary in corridor (`> 5 mins`) | Within `1m` (`40 units`) of Outside Door (`600, 143–179`), OR `fall_detected` | Nobody hangs out in a corridor or by the exit door; immediate proximity to the exit requires instant intervention. |
| **System Health** | `state_snapshot` arriving every `~5s` | `> 15 seconds` since last `state_snapshot` | `> 60 seconds` without data (sensor/network offline) | Staff must know immediately if their "safety net" has gone blind. |

---

## 2. Open Brainstorming Answers

1. **How long out of bed at night should turn amber, then red?**
   - **Green:** Under `10 minutes` (covers a normal trip to the bathroom without waking staff).
   - **Amber:** `10 to 20 minutes` out of bed (suggests confusion, trouble getting back to bed, or lingering in the room).
   - **Red:** Over `20 minutes` out of bed, or **immediately** if they leave their room into the corridor (`y > 120`) during night hours (risk of wandering or an undetected fall).

2. **How long can a kettle heat before it looks forgotten?**
   - **Scenario A (Resident is in their room):** Normal UK kettles boil in 2–3 minutes. Trigger **Amber** at `4 minutes` (likely a stuck switch or forgotten brew) and **Red** at `8 minutes` (potential boil-dry/fire risk).
   - **Scenario B (Resident leaves their room):** If the kettle is still heating (`A-kettle`, `B-kettle`, or `C-kettle`) and the resident's wearable enters the corridor (`y > 120`), trigger **Amber** after just `1 minute`—they walked away and forgot it.

3. **When does "night" start and end for each resident?**
   - **Dynamic per resident (Primary rule):** "Night" starts the first time their bed sensor switches to `occupied` within 45 minutes of their routine bedtime (`21:00` for Priya, `21:30` for Alice, `22:00` for Daniel) and ends when they get up after `06:00`.
   - **Fallback rule:** If a resident never goes to bed on time, night mode forces on at `Bedtime + 45 minutes` (which also raises an Amber alert for being unusually late to bed).

4. **Should Daniel in bed at 13:30 be green (his usual nap) but Alice in bed then be amber?**
   - **Yes.** Personalizing alerts to each resident's routine prevents alarm fatigue:
     - **Daniel:** Bed `occupied` between `13:15` and `14:30` stays **Green** (turns Amber only if he stays in bed past `15:00`).
     - **Priya:** Bed `occupied` around `13:45–14:45` stays **Green** (she sometimes takes a short post-lunch nap).
     - **Alice:** Does not usually nap, so bed `occupied` during the day stays **Green** for up to `20 minutes` (e.g., sitting/resting briefly), then turns **Amber** (she may be feeling unwell).

5. **Should two red alerts at once be ranked, and how?**
   - **Yes—rank by immediate physical danger rather than newest-first:**
     1. **Possible fall (`fall_detected`):** Highest priority; potential acute injury.
     2. **Resident at the outside door (`600, 143–179`):** Immediate risk of leaving the building unsupervised.
     3. **Environmental/medical danger:** Kettle overheating `> 8 minutes`, or resident out of bed at night `> 20 minutes`.
     4. **Missed medication (`> 1 hour` late):** Urgent clinical task, but lower immediate physical risk than a fall or open exit door.

6. **What should staff see first when they open the page: the map, or a list of alerts?**
   - **Both, using a split hierarchy:**
     - **Top banner (Pinned):** Any active Red or Amber alerts in plain English (e.g., *"Alice Morgan: Possible fall in Corridor"*), so an exhausted night-shift worker sees emergencies in under 2 seconds.
     - **Main screen (Below banner):** The live floor plan (showing real-time resident dots and room device icons) alongside the three Resident Status Cards. If everything is Green, the alert banner collapses to a calm *"All 3 residents safe"* bar, letting the map take center stage.

7. **How should an alert clear: automatically, or only when staff acknowledge it?**
   - **Red alerts — Manual acknowledgement only:** Staff must click **"I'm on it"** / **"Resolved"**. Even if a resident stands back up after a `fall_detected` alert, staff still need to physically check on them.
   - **Amber alerts — Auto-clear when resolved:** If the sensor condition returns to normal (e.g., the resident returns to their room and turns the kettle `idle`, or opens their pillbox within the 1-hour window), the status reverts to **Green** automatically while keeping a record in the event history log.

8. **Should the page work well on a phone or tablet carried by staff?**
   - **Yes—mobile-first responsive design is essential.** Care staff walk the floor rather than sitting at a desk. Design large tap targets (for acknowledging alerts with one thumb), high-contrast Red/Amber/Green cards that stack cleanly on a phone screen, and ensure the floor plan scales without horizontal scrolling.

9. **What other patterns might worry staff that the rules above miss?**
   - **TV / Lounge Prolonged Inactivity:** Sitting on the lounge sofa (`55–160, 244–274`) for 1–2 hours is normal (**Green**), 2–3 hours turns **Amber** (prompting a gentle hydration/movement check), and `> 4 hours` completely stationary turns **Red** (possible silent medical issue).
   - **Frequent Nighttime Bathroom Trips (Restlessness):** Getting out of bed for `< 10 minutes` once or twice is Green, but **3 or more times in a single night** escalates to **Amber** (a classic early indicator of a UTI, pain, or distress).
   - **Corridor Loitering:** Nobody hangs out in the corridor (`y: 120–195`). If a wearable stays stationary in the corridor for `> 5 minutes`, trigger **Amber** (resident may be disoriented or dizzy).
   - **Duplicate Fall Signals & Sensor Dropouts:** Deduplicate `fall_detected` messages sharing the same `deviceId` and `occurredAt` (since the feed sends every fall twice, 5 seconds apart) so staff aren't spam-alerted, and trigger **Amber** if no `state_snapshot` arrives for `> 15 seconds` (escalating to **Red** at `60 seconds`).

---

## 3. Core Architectural Rules (Built for Stage 1 + Stage 2)

- **Pure, Clock-Driven Monitoring Engine:** Do not use `setInterval` or `Date.now()` inside your monitoring logic. Pass each incoming message's `time` field (`2026-12-10T10:00:05Z`) into your rules engine as the source of truth. In Stage 1, this runs against live incoming POSTs; in Stage 2, you feed an uploaded JSON array through the exact same function to fast-forward simulated time.
- **Strict ID Separation:** Never mix up IDs—the Stage 2 JSON schema validates them strictly:
  - **Residents:** `resident-01` (Alice, Room A), `resident-02` (Daniel, Room B), `resident-03` (Priya, Room C).
  - **Locations:** `A`, `B`, `C`, `corridor`, `lounge`.
  - **Devices:** `wearable-01..03`, `A-door..C-door`, `A-pillbox..C-pillbox`, `A-kettle..C-kettle`, `A-bed..C-bed`.
- **State-Change Deduplication:** Stage 2 requires recording an `alert` when a target's colour is first set, and then **only** when the colour changes (e.g., `green -> amber -> red -> green`), rather than emitting an alert on every 5-second snapshot.
- **UTC vs. UK Local Time:** The device feed sends timestamps in UTC (`Z`), while resident routines are in UK local time. Explicitly handle timezone conversion in your logic.

### Stage 2 Action Mapping

| Trigger Condition | Alert (`targetId` + `color`) | Action (`action` + `targetId` + optional `locationId`) |
| --- | --- | --- |
| Medication 15–60m late | `resident-0X -> amber` | `remind_resident_to_take_medication` (`targetId: resident-0X`) |
| Medication > 60m late | `resident-0X -> red` | `remind_resident_to_take_medication` (`targetId: resident-0X`) |
| Possible fall (`fall_detected`) | `resident-0X -> red` | `check_on_resident` (`targetId: resident-0X`, `locationId: current area`) |
| Out of bed at night / TV > 2h / Outside door | `resident-0X -> amber / red` | `check_on_resident` (`targetId: resident-0X`, `locationId: current area`) |
| Kettle heating too long / left unattended | `Room (A/B/C)` or `resident-0X -> amber / red` | `check_device` (`targetId: A-kettle / B-kettle / C-kettle`) |
| Pillbox opened outside window (double dose) | `resident-0X -> amber` | `check_device` (`targetId: A-pillbox / B-pillbox / C-pillbox`) |
| Sensor offline / missing updates | `resident-0X` or `Room -> amber / red` | `check_device` (`targetId: wearable-0X` or room device ID) |

---

## 4. AI Coding Agent Prompt (Build)

```markdown
# Project: Care Home Real-Time & Replay Monitoring Dashboard

Build a web-based care home monitoring dashboard that fulfills both Stage 1 (live real-time dashboard) and Stage 2 (unattended replay & JSON report export).

## 1. Core Architecture Requirements
- **Pure, Clock-Driven Monitoring Engine (`MonitoringSession`):** Do NOT use `setInterval` or `Date.now()` inside the rules engine. Pass each incoming message's `time` field (`2026-12-10T10:00:05Z`) as the source of truth.
- **Isolated State:** Encapsulate the monitoring state in an instantiable class/module so the live HTTP POST webhook feed and Stage 2 historical JSON replay never share or pollute each other's state.
- **Mobile-First, Non-Technical UI:** Care staff walk the floor using tablets/phones. Use large tap targets, high-contrast Red/Amber/Green status cards, and plain-English alerts.

## 2. Domain Data & Exact IDs (Case-Sensitive)
### Residents & Routines (Local UK Time)
- **Alice Morgan** (`residentId`: `"resident-01"`, Room: `"A"`, Wearable: `"wearable-01"`)
  - Gets up: ~07:30 | Afternoon nap: None | Bedtime: ~21:30 | Meds: `07:45, 13:00, 19:30`
- **Daniel Reed** (`residentId`: `"resident-02"`, Room: `"B"`, Wearable: `"wearable-02"`)
  - Gets up: ~08:00 | Afternoon nap: `13:30-14:15` in Room B | Bedtime: ~22:00 | Meds: `09:00, 12:30, 19:00`
- **Priya Shah** (`residentId`: `"resident-03"`, Room: `"C"`, Wearable: `"wearable-03"`)
  - Gets up: ~06:45 | Afternoon nap: Optional ~14:00 | Bedtime: ~21:00 | Meds: `08:00, 20:00`

### Floor Coordinate Map (`(0, 0)` top-left to `(600, 330)` bottom-right (`1 unit = 0.025m`))
- **Areas (`locationId`):**
  - `"A"` (Room A): `x: 0-200, y: 0-120` (Bed: `18-61, 35-113`, Kettle: `139-183, 47-74`, Chair: `151-171, 82-101`)
  - `"B"` (Room B): `x: 200-400, y: 0-120` (Bed: `343-386, 35-113`, Kettle: `219-263, 49-76`, Chair: `231-251, 83-102`)
  - `"C"` (Room C): `x: 400-600, y: 0-120` (Bed: `422-465, 35-113`, Kettle: `535-579, 88-115`, Chair: `548-568, 41-60`)
  - `"corridor"`: `x: 0-600, y: 120-195`
  - `"lounge"`: `x: 0-600, y: 195-330` (Sofa: `55-160, 244-274`, TV: `80-134, 303-315`, Table: `485-563, 237-283`)
- **Doors / Openings:**
  - Room A door: `(82-118, 120)` | Room B door: `(282-318, 120)` | Room C door: `(482-518, 120)`
  - Corridor to Lounge: `(276-324, 195)` | Corridor to Outside Exit: `(600, 143-179)`

### Room Device IDs & States
- Pillboxes: `A-pillbox`, `B-pillbox`, `C-pillbox` (`"open" | "closed"`)
- Kettles: `A-kettle`, `B-kettle`, `C-kettle` (`"heating" | "idle"`)
- Doors: `A-door`, `B-door`, `C-door` (`"open" | "closed"`)
- Beds: `A-bed`, `B-bed`, `C-bed` (`"occupied" | "unoccupied"`)

## 3. Incoming Webhook & Message Schema
- Endpoint must accept HTTP `POST` JSON messages: `heartbeat` (acknowledge 200 OK, ignore in rules), `state_snapshot` (every ~5s), `fall_detected`.
- **Fall Deduplication:** `fall_detected` is sent twice (~5 seconds apart) with identical `deviceId`, `occurredAt`, and `position`. Deduplicate so only one Red alert and one Stage 2 action are triggered.

## 4. Context-Aware Traffic-Light Rules & Stage 2 Action Mapping
Record a Stage 2 `alert` ONLY when a target's color is first established or changes (`green` / `amber` / `red`). Pair Amber/Red alerts with the exact Stage 2 `action`:

1. **Possible Fall (`fall_detected`):**
   - `resident-0X` -> **RED** (requires manual staff acknowledgement `"I'm on it"` to clear; never auto-clears).
   - Emit Action: `check_on_resident` (`targetId`: `resident-0X`, `locationId`: detected area).
2. **Outside Door Proximity:**
   - Resident within 40 units (1m) of `(600, 143-179)` -> **RED**.
   - Emit Action: `check_on_resident` (`targetId`: `resident-0X`, `locationId`: `"corridor"`).
3. **Medication (Pillbox opening counts as taken):**
   - Within `±15 mins` of scheduled time -> **GREEN**.
   - `15-60 mins` overdue -> **AMBER** | Emit Action: `remind_resident_to_take_medication` (`targetId`: `resident-0X`).
   - `> 60 mins` overdue -> **RED** | Emit Action: `remind_resident_to_take_medication` (`targetId`: `resident-0X`).
   - Opened outside any scheduled window (`±60 mins`) -> **AMBER** (double-dose risk) | Emit Action: `check_device` (`targetId`: `X-pillbox`).
4. **Kettle Safety:**
   - Heating `< 4 mins` while resident is in own room -> **GREEN**.
   - Heating `> 1 min` while resident has left their room (`y > 120`), OR heating `4-8 mins` -> **AMBER** | Emit Action: `check_device` (`targetId`: `X-kettle`).
   - Heating `> 8 mins` continuously -> **RED** | Emit Action: `check_device` (`targetId`: `X-kettle`).
5. **Nighttime Routine & Out-of-Bed:**
   - "Night" starts dynamically when bed becomes `occupied` within 45 mins of resident's usual bedtime (fallback: `Bedtime + 45 mins`, which also triggers **AMBER**).
   - Out of bed `< 10 mins` at night -> **GREEN** (escalates to **AMBER** if `>= 3` trips in one night).
   - Out of bed `10-20 mins` at night, OR room door opens at night -> **AMBER** | Emit Action: `check_on_resident`.
   - Out of bed `> 20 mins` at night, OR enters corridor at night -> **RED** | Emit Action: `check_on_resident`.
6. **Daytime Naps & Lounge / TV Inactivity:**
   - Daniel in bed `13:15-14:30` and Priya `13:45-14:45` -> **GREEN** (**AMBER** if `> 45 mins` past nap window). Alice in bed `> 20 mins` during day -> **AMBER**.
   - Stationary on Lounge Sofa (`55-160, 244-274`) for `2-4 hours` -> **AMBER** (`> 4 hours` -> **RED**) | Emit Action: `check_on_resident`.
   - In another resident's room `> 1 min`, or stationary in corridor `> 5 mins` -> **AMBER** | Emit Action: `check_on_resident`.
7. **Sensor Health:**
   - No `state_snapshot` for `> 15s` -> **AMBER** (`> 60s` -> **RED**) | Emit Action: `check_device` (`targetId`: affected wearable or room device).

**Alert Priority & Clearing:**
- Rank multiple Red alerts by severity: `1. Fall -> 2. Outside Door -> 3. Kettle/Night Wandering/Immobility -> 4. Missed Medication (>1h)`.
- Red alerts require manual staff acknowledgement; Amber alerts auto-clear when sensors return to normal (while remaining in event history).

## 5. Required Features to Build
1. **Live Dashboard:** Interactive SVG/Canvas floor plan showing live `(x, y)` resident positions and room device states, pinned plain-English alert banner at top, and 3 Resident Status Cards.
2. **Stage 2 Historical Replay Uploader:** UI control to upload a `.json` array of historical messages, run it through a fresh `MonitoringSession`, and download the exact Stage 2 JSON report:
   - Alert object: `{ "time": "...Z", "type": "alert", "targetId": "<residentId|locationId>", "color": "green|amber|red" }`
   - Action object: `{ "time": "...Z", "type": "action", "targetId": "<residentId|deviceId>", "action": "check_on_resident|remind_resident_to_take_medication|check_device", "locationId"?: "<A|B|C|corridor|lounge>" }`

Ask me what tech stack and hosting platform we are using before generating the code, then scaffold the project cleanly.
```

---

## 5. Bug-Fix & QA Audit Prompt

```markdown
# Bug-Fix, Edge-Case & Schema Compliance Audit Prompt

Act as a senior QA and backend engineer. Audit the existing codebase for the Care Home Monitoring System against all Stage 1 and Stage 2 specifications.

## 1. Critical Bugs & Spec Traps to Inspect & Fix

1. **Duplicate Fall Messages (`fall_detected`):**
   - **Rule:** The feed sends every `fall_detected` report twice (immediately and ~5 seconds later) with identical `deviceId`, `occurredAt`, and `position`.
   - **Bug to check:** Does the code trigger two separate Red alerts or emit duplicate Stage 2 `alert` / `action` records?
   - **Position trap:** Ensure the alert uses the `position` inside the `fall_detected` payload (where the fall happened), not an outdated snapshot position.

2. **Real-Time Clock vs. Simulated Message Clock:**
   - **Rule:** Stage 2 historical replay processes past JSON arrays using the messages' UTC `time` timestamps rather than wall-clock time.
   - **Bug to check:** Search the entire rules engine for `Date.now()`, `new Date()` (with no arguments), `setTimeout`, or `setInterval`. Replace all timer/elapsed-time checks with differences calculated from incoming `message.time`.

3. **Live Feed vs. Historical Replay State Pollution:**
   - **Rule:** Stage 2 replays must start with fresh monitoring state separate from the live feed.
   - **Bug to check:** Ensure uploading a replay JSON file instantiates an isolated `MonitoringSession` and never overwrites or reads from the live dashboard's state.

4. **Strict Stage 2 JSON Schema & ID Validation:**
   - **Rule:** Audit the exported Stage 2 JSON report against the exact schema:
     - Every object must have `additionalProperties: false` and UTC timestamps ending in `Z`.
     - `alert` records MUST have `time`, `type: "alert"`, `targetId` (`resident-01..03` or `A`/`B`/`C`/`corridor`/`lounge`), and `color` (`green`/`amber`/`red`).
     - `action` records MUST have `time`, `type: "action"`, `targetId`, and `action` (`check_on_resident`, `remind_resident_to_take_medication`, or `check_device`).
     - `locationId` is ONLY permitted when `action === "check_on_resident"` (never on `remind_resident_to_take_medication` or `check_device`).
     - Never substitute resident names (`"Alice Morgan"`) or wearable IDs (`"wearable-01"`) where `residentId` (`"resident-01"`) is required.

5. **Alert State-Change Deduplication:**
   - **Rule:** Record a Stage 2 `alert` when a target's colour is first set, and then ONLY when its colour changes (e.g., `green` -> `amber` -> `red` -> `green`).
   - **Bug to check:** Verify the system does not emit repeated identical `alert` objects on every 5-second `state_snapshot`.

6. **Webhook Handling & Resilience:**
   - **Bug to check:** Ensure `heartbeat` POST requests return HTTP `200 OK` without throwing schema validation errors or affecting monitoring timers.

7. **Time-Based Thresholds & Routine Edge Cases:**
   - Verify UK local time conversion from UTC `Z` timestamps for resident routines (waking, naps, bedtimes, and `±15m` / `>60m` medication windows).
   - Verify Red alerts require manual staff acknowledgement to clear on the UI, whereas Amber alerts auto-clear cleanly when sensors return to normal.

## Output Format
1. List every bug or schema mismatch found (with exact file paths and line numbers).
2. Apply the fixes cleanly across the codebase.
3. Provide a quick verification summary (or unit test script) proving a simulated Stage 2 replay file passes the exact Stage 2 schema.
```

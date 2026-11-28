# When a build gets stuck — analysis of "Find a spring" and the plan

Written 2026-10-27. This file covers:
- what happened in the "Find a spring" build (desktop app, run from `npm run dev`, single `/clone-theme` session on Opus 5.5);
- why it took 2.5 hours;
- the plan so that a customer always knows what is going on and what to press.

Evidence: `shopify_works/find_a_spring/factory/logs/run-1-interrupted-2026-10-27/` (copies of
`clone-0.log`, the raw stream, and `clone-0.events.jsonl`, the activity feed).

---

## 1. What happened (times are local)

| When | How long | What the build did |
|---|---|---|
| 01:44 → 01:56 | 12 min | **Getting ready and planning.** A big site: 2,418 springs (4.7 MB of data), an interactive map, a blog, about 45 routes plus 28 extra "original" pages. |
| 01:56 → 02:22 | 26 min | **Theme core** (header, footer, shared sections, CSS) built by one helper, pixel-checked against the React site. Meanwhile, **store setup**: 64 images, 47 pages, 17 blog posts, 3 menus, and an import of 2,418 springs (about 30 min on its own). |
| 02:23 → 03:23 | 60 min | **8 page helpers in parallel.** They finished in this order: legal (02:33), Home (02:40), Contact and Submit (02:46), blog (02:47), spring detail (02:56), About, Why and Donate (03:20), the 28 original pages (03:20), atlas map and Favorites (03:23). Every page was pixel-checked at 1440 px and 390 px. |
| 03:04 → 04:16 | ~70 min | **Final check of the whole site (67 routes).** 28 routes got "429 Too Many Requests" from **Shopify**. The build then waited for Shopify's limit to cool down, 3 times, about 10 minutes each. The app showed nothing during those waits. |
| ~04:16 | — | **The app's server restarted and could not start again.** The build session ended with it. Only the last check script is still running on its own. |

**Result:** the theme is essentially built. All 16 page types are pushed to the draft theme and each
was checked by its helper. The site-wide check is unfinished, but only because of Shopify's limit:
the 28 failures are all HTTP 429, not broken pages.

## 2. Why it took 2.5 hours

1. **The site is big, and the AI was not slow.** The real building took about 1 h 40 min: 9 helpers,
   16 page types and a 2,418-record import. That is reasonable for this size.
2. **Shopify slowed us down, not Claude.**
   - Draft (unpublished) themes are rendered fresh for every preview request, and Shopify limits
     how many preview requests come from one address.
   - 8 helpers taking screenshots at once, plus a 67-route check, used that allowance up.
   - The first 429 came at 02:11. By 03:09 the helpers were reporting it. In the final check 28 of
     67 routes failed with it.
   - Waiting and retrying cost about **45–55 minutes**.
3. **Your AI plan was never the bottleneck.** The 5-hour window peaked at 27% and the weekly
   allowance went from 12% to 16%. Every AI limit event said "allowed".
4. **The waits were silent.**
   - The main session ended its turn with "waiting…" 33 times, then woke when a background job
     finished.
   - The waiting scripts print nothing until they end. So the feed stood still for 5.7, 9.8, 9.7
     and 10.5 minutes, then 14 minutes until the crash.
   - The progress card meanwhile said "About 3 min left". That is the freeze you saw.
5. **Waking up is expensive.**
   - Each of the 33 wake-ups re-read the whole conversation, about 370,000–420,000 tokens from the
     cache, just to say "still waiting".
   - The session also loaded every MCP tool on this computer (Canva, Gmail, Klaviyo, Shopify,
     HIGS…). That is about 69,000 tokens before any work, and the build could have called them.
6. **Helpers can't ask for permission.**
   - Commands were blocked 15 times. Two helpers stopped at the start until the main session sent
     them the allowed-command rules.
   - It only cost a couple of minutes, but it is the same problem: a silent stall.
7. **The crash.**
   - `npm run dev` runs the server in watch mode. The server restarted, failed to start again, and
     the build died.
   - The installed desktop app doesn't use watch mode. But "the app closed or crashed in the middle
     of a build" is the same case for a customer.
   - On the next start the app **starts a fresh `/clone-theme` session from the top** (no
     `--resume`). It redoes the preflight and the planning and costs more tokens. The recipe's
     `progress.json` should skip finished pages, but nothing guarantees it.

Cost, by Claude Code's own counter: about $75 at API prices. On a Claude plan this is subscription
usage, about 4% of the weekly allowance. Tokens: about 201 million read from cache and 4 million
written. Opus did about 82% of the AI turns, Sonnet the rest.

## 2b. Why the same skill "just works" in the terminal (checked twice)

This section compares the 12 `/clone-theme` runs started by hand in `shopify_works` with this
build.
- **Source:** the Claude Code transcripts in `~/.claude/projects/*shopify-works*`, including every
  helper's own transcript in `<session>/subagents/`.
- **Scripts:** `clone-runs2.mjs` and `tools-by-run.mjs` in the session scratchpad.
- A first, rougher pass got two things wrong. It counted only the main session, and it matched
  token counts such as "14734429" as 429s. The figures below are from the careful pass.

### What holds

- **Same recipe.**
  - The app's build ran the owner's personal `~/.claude/commands/clone-theme.md` (62 KB). Its
    transcript contains text that exists only in that file: "Storefront password gate", "VARIANT
    — 3D", "3 agents in parallel".
  - The workspace copy from `templates/factory/commands/clone-theme.md` (37 KB, older) was
    overridden.
  - So the instructions were not the difference. It is a separate bug: on this PC the app never
    tests its own recipe, and customers would get the older one.
- **Shopify throttling is what's really different.** Counted in the main session and all
  helpers:

  | Run | Shopify 429s (main / helpers) | How pages were checked |
  |---|---|---|
  | Find a spring (app) | **11 / 48**, all 9 helpers hit it | 0 Chrome actions, 87 Playwright script runs from 9 helpers at once, unpublished draft theme (`preview_theme_id`) |
  | water-house | 1 / 1 | 74 Chrome actions + 277 scripts, but the clone **was the published theme** |
  | sherwood | 0 | 70 Chrome actions, clone published |
  | vac-and-stack | 0 | **404 Chrome actions** (one tab, one page at a time), draft theme |
  | Academy of Oracle Arts | 0 | 95 Chrome actions + 18 scripts, draft theme |
  | Omari | 0 | 29 Chrome actions + 5 scripts, draft theme |
  | bear-river | 0 | 13 Chrome actions + 32 scripts (6 helpers), draft theme |
  | carly (run in parallel with manahouse) | 1 / 0 | 6 Chrome actions + 10 scripts |

  By hand, page checks mostly went through **the owner's single Chrome tab**, one page at a time,
  or hit a **published** theme. The app has no Chrome. Its 9 helpers drive Playwright at the
  same time against an **unpublished** draft. Each page view there is rendered fresh, and
  Shopify answers `429 local_rate_limited`.

  This is the best explanation the data supports. It isn't proven from Shopify's side, and it is
  unknown whether the limit is per store or per IP. This build was **not** competing with the
  owner's other sessions: in that window they made only a few Chrome clicks. So it throttled
  itself.
- **Blocked commands.**
  - The terminal runs used **auto mode**: 0 blocked commands.
  - Find a spring had **15** (the CLI's own `permission_denied` events; 13 show in the
    transcripts: 1 in the main session, 12 in helpers). Two helpers stopped at the start because
    of them.
  - Helpers in a headless run can't ask for permission.
- **The host can die.**
  - In the app the build lives inside the app's server. The dev server (watch mode) restarted at
    about 04:16 and could not start again; why it restarted isn't known, since no file in
    `server/` changed. The build died with it.
  - On the next start the app begins a fresh session from the top (`runLocalClone`, no
    `--resume`).
- **The AI plan was never limited** in this build: every limit event said "allowed".

### What was wrong in the first pass

- **"You were the watchdog, typing 'continue' when it froze": mostly no.** Of the messages typed
  during manual builds, nearly all were one of:
  - answers to the skill's own questions: identity "y/go", "just start", which source to use, the
    storefront password, the app install;
  - new instructions;
  - complaints about quality.

  Only two were real "it stopped, carry on" nudges:
  - bear-river "cpomnitue", after it ended its turn halfway through a check;
  - manahouse "contuie", after an AI "Connection closed mid-response" error, 60 minutes later.

  In headless mode the skill answers its own questions with the job.json rules, so this is **not**
  why the app froze.
- **"Manual runs weren't faster": misleading.** The earlier spans included follow-up work and time
  the session sat waiting for the owner (25–349 minutes per run). Time from the command to the
  final report, where one was written:
  - Omari: 48 min;
  - Academy: 88 min;
  - vac-and-stack: 103 min;
  - water-house: 146 min.

  Find a spring had no final report after 138 minutes. It is also the biggest site, with 2,418
  records and 67 routes.
- **"Manual runs hit 429 too, 1–2 each": wrong.** 9 of the 12 manual runs had none.

### The owner's 6 stores in parallel

The owner has built and published 6 stores at once without any of them stopping. That run is not
in the saved transcripts:
- Claude Code deleted conversations after 30 days until the setting was raised; nearly all
  surviving files are from August onwards.
- In what survives, at most 4–5 Shopify projects were active in the same half hour, mostly edits.
  At most 2 clone builds ran at once (carly and manahouse, 15 July).

It supports the reading above. Running in parallel is not the problem in itself:
- Published clones are checked on pages Shopify caches.
- The skill was much lighter on checks back then.
- The owner could see each terminal.

Also, Find a spring **did not stop because of Shopify**. It slowed down, waited, and was
re-checking once the limit cleared (04:02). What stopped it was the app's server going down between
04:13 and 04:16. No Claude session touched the app's files in that window: this session's first
command was at 04:16:34, after the server had already failed at 04:16:28.

### What this changes in the plan

The most important engine fix is to **check pages the way the terminal runs did**:
- one shared browser, logged in to the storefront once;
- one page at a time;
- with a shared request budget for the whole build.

This replaces 9 helpers each opening their own Playwright against the draft theme (sections 5.1
and 5.2). The visibility and buttons work (section 4) is still needed, because some waiting
cannot be avoided.

## 3. What can go wrong during a build (the list to design for)

| # | Situation | How the app can tell |
|---|---|---|
| A | **Shopify slows us down** (storefront preview 429, or Admin API throttling) | 429 in a script's output, or a `waiting.json` signal (see 5.1) |
| B | **The AI plan limit is reached** (5-hour or weekly window) | stream `rate_limit_event` with status other than `allowed`, with `resetsAt` |
| C | **A long background job is running** (import, site check, screenshots) | stream `task_started` / `task_notification` / `background_tasks_changed` (already in the log, never shown) |
| D | **Really stuck**: no output and no background job | no stream lines for N minutes and no open background task |
| E | **A helper is blocked**: permission denied, or it needs an answer | stream `permission_denied`; `BLOCKED.md`; a question in the text |
| F | **The app or server closed or crashed mid-build**, or the PC slept | on start: a job still marked active, plus its `session_id` |
| G | **Something outside is down**: no internet, the React site offline, the store's password page, the Shopify app keys revoked | fetch errors, 401/403, timeouts |
| H | **The computer is short of memory** | the OS / Claude Code kills processes; same recovery as F |

## 4. What the customer sees: always "what's happening, since when, what to press"

### 4.1 A status line at the top of the build panel

It replaces the fixed "Working through the plan" with one plain sentence, a timer and, when known, a
countdown. Examples:

- **Working:** "Building the Atlas page — helper 7 of 8 · 12 min".
- **Waiting (A):** "Shopify is limiting how fast we can check pages. Waiting about 9 more minutes,
  then carrying on by itself. Nothing for you to do."
- **Waiting (B):** "Your Claude plan's 5-hour limit is reached. The build pauses and carries on at
  06:00 (in 1 h 44 min)."
- **Waiting (C):** "Checking all 67 pages of the site — 41 of 67 done · 6 min".
- **Stuck (D):** "Nothing has happened for 12 minutes and nothing is running. This usually means the
  AI session got stuck." The buttons below appear.
- **Needs you (E/G):** "The store's password page is blocking the check. Enter the storefront
  password in the build settings, then press Continue."

The ETA ("About 3 min left") is **hidden while waiting** and comes back once work starts again.

### 4.2 A "Waiting on" list

This is every helper and background job, with how long it has run and its last line of output, for
example:
- "Site check (67 pages) · 14 min · last: 429 on /blog/… retrying";
- "Atlas helper · 41 min · last: comparing map pins".

The data is already in the stream (`task_started`, `task_progress`, `task_notification`,
`background_tasks_changed`); the runner throws it away today.

### 4.3 Buttons that match the situation

| Button | When it shows | What it does |
|---|---|---|
| **Keep waiting** (default) | A, B, C | Nothing; it only confirms that waiting is fine |
| **Ask what's happening** | Always | A small, cheap AI call (Haiku) reads the last ~80 activity lines and the waiting list. It answers in 2–3 plain sentences with a recommendation. It never touches the build |
| **Finish now** | Pages done, only checks left | Ends the build and keeps everything built, marked "not fully checked". The free **Run check** later finishes the checking |
| **Continue where it stopped** | D, F, after B | Resumes the **same** AI session (`--resume <session_id>`) with a note: "You were interrupted at <time> while <last step>. Carry on from progress.json". Only if that fails does it start fresh |
| **Restart this step** | D | Stops the stuck session and continues with a fresh one from the first unfinished step |
| **Send a note to the build** | Always | The app's version of typing in the terminal ("continue", "the storefront password is 12345", "skip the map check"). Runs the session with `--input-format stream-json` so a note arrives mid-run; if the session has ended, resumes it with the note (`--resume <id>`) |
| **Stop** | Always | As today |

### 4.3b The Helper: a small read-only assistant (owner's idea, 2026-10-27)

A small chat button on every page of the app (and **Ask what's happening** in the build panel)
opens the **Helper**. It answers short questions, points the user to the right place, and moves the
app there. It is **not** Claude Code: it can't edit files, run commands, touch the theme or the
store, or iterate on a design.

**What it knows** (a small context pack the server assembles; the model reads no files itself):
- the page the user is on;
- for the open build:
  - its status and the last ~80 activity lines;
  - the "Waiting on" list;
  - the final report summary and its open questions;
- every project and build:
  - name, short names and aliases (for example "California 89" = CA89), store domain, status,
    last run, folder;
- the app's map: pages, tabs, and what each button does (Run check, Fix differences, Resume,
  Open Themes, and so on).

**What it can do** (the only actions, checked by the server against an allow-list):
- **Answer** in at most 3 sentences.
- **Go to a page:**
  - Builds;
  - one build and its tab (Overview, Activity, Differences, Pictures);
  - Projects, or one project;
  - Connections;
  - Settings.
- **Open the project folder**, desktop only, through the existing `POST /workspace/open-folder`.
- **Point at a button**: highlight it, for example "press Run check".
- **Find a project** by fuzzy name, store or alias. For example, "where is California 89" finds
  CA89, opens it in Projects and offers **Open folder**.

**What it can't do** (enforced in code, not only in its instructions):
- The model gets no tools except those actions. It replies in JSON (`{say, actions[]}`), and
  anything else is dropped.
- It can't start, stop or resume builds, run checks, or change settings. It can only take the
  user to the button; the user clicks.
- Design or code requests ("make the hero bigger") get a short "I can't change designs" and a
  pointer: Fix differences or Send a note to the build.
- It keeps only a short memory (the last 6 messages) and is limited to about 20 questions an hour.

**Engine and cost:**
- **Model:** **Claude Haiku 5.5 (`claude-haiku-5-5`)**, the latest Haiku (owner's choice,
  2026-10-27). It is pinned by its full id, not by an alias, at effort `low`: short chat answers
  don't need more.
  - Desktop: the Claude CLI with `--model claude-haiku-5-5`, every tool off and no MCP servers.
  - Online: Manasites Engine, whose `haiku` tier is already `claude-haiku-5-5` (`engine/src/models.ts`).
- **Price:** $0.10 per million input tokens and $0.50 per million output tokens (prompts under 100K
  tokens).
  - A question is about 5,000 tokens in and about 200 out: roughly **$0.0006**, well under a tenth
    of a cent.
  - With the fixed part of the prompt cached it costs less still.
- Online, every question is logged on the Usage page as "helper".

**Size:** about 2 days, sharing the "what's happening" data from step 1.

### 4.4 Notifications
- A desktop notification (online: an email) when the build **needs you** or has been **stuck for 15
  minutes**.
- Never for normal waits.

## 5. Engine changes so the build doesn't get stuck in the first place

1. **One Shopify request budget for the whole build.**
   - All helpers' storefront and preview fetches go through one shared throttle, a lock file plus a
     token bucket in `qa/state/` used by `fetch-page.mjs` and the screenshot helper. Target: about 1
     preview render every 1.5 seconds per build.
   - On a 429 the build reads `Retry-After` and **everyone** pauses.
   - It writes `qa/state/waiting.json` (`{reason: "shopify_rate_limit", since, until}`). The app
     shows it as the status line (4.1).
2. **Fewer screenshot-heavy helpers at once:** at most 4 page helpers in parallel, the rest queued.
   Shopify's limit, not the AI, sets the speed, so 8 at once mostly causes waiting.
3. **Long scripts print progress:**
   - every QA, check and import script prints `PROGRESS <done>/<total> <label>` lines;
   - the app turns them into "41 of 67 done";
   - no script stays silent for more than about 60 seconds.
4. **A status file from the AI session.**
   - The recipe asks the session to keep `qa/state/status.json` current:
     `{phase, doing, waiting_on, next}`.
   - The app prefers it to guessing from file counts.
5. **Waiting costs little:**
   - the recipe tells the main session to wait **inside** one tool call (a blocking wait on the
     background job) instead of ending its turn and waking up 33 times;
   - expected saving: about 30 × 400,000 cached tokens per build.
6. **A clean AI session:**
   - start builds with `--strict-mcp-config`, an empty MCP config and an explicit allow-list;
   - no personal Canva, Gmail or Klaviyo tools in a build;
   - saves about 69,000 tokens on every call and removes the risk of a build using someone's
     email;
   - the allow-list goes in the workspace settings, so helpers aren't blocked (`permission_denied`
     → 0).
7. **Real resume.**
   - Keep `session_id` with the job; it is already captured.
   - After a crash, a restart or Resume, run `claude -p --resume <id>` with a short "carry on" note.
   - Don't overwrite `clone-0.log`; write `clone-0.r2.log` and so on.
8. **AI plan limits (B).**
   - Read `rate_limit_event`. At `allowed_warning`, show a heads-up.
   - At `rejected`, pause the build with a countdown to `resetsAt`.
   - Carry on by itself at the reset, with an option to "Switch to Sonnet now" when only the Opus
     window is full.
9. **Smarter watchdog** (today: 20 minutes of silence = kill, then "Paused: nothing happened for 20
   minutes"):
   - quiet while a **known** wait or background job runs → fine, show it;
   - quiet for 10 minutes with **nothing** running → "Looks stuck" status and buttons;
   - 20 minutes → one automatic nudge: resume the session with "Report your status in one line and
     carry on";
   - 30 minutes → pause, with an explanation, plus **Continue where it stopped**.
10. **Use the app's own recipe, kept up to date.**
    - Invoke it under a name a personal command can't override (for example `/vibeport-clone`), or
      pass it as the prompt.
    - Merge the newer personal recipe into `templates/factory/commands/clone-theme.md`: storefront
      password step, 3D variant, decision log, patterns.
11. **Permissions like auto mode.** Give builds an allow-list wide enough for everything the recipe
    and its helpers run, so `permission_denied` stays at 0, and treat any denial as a "needs
    attention" event. Never stay silent about a denial.
12. **Dev mode only:** `npm run dev`'s watch mode must not kill a running build. Run the factory
    server without `--watch` while a build runs, or warn in the console. The installed app already
    asks before quitting during a build; keep that.

## 6. Order of work (suggested)

1. **Done 2026-10-27 (local, not deployed).** **Show what's already known** (no engine change):
   - background jobs and helpers as the "Waiting on" list;
   - AI-limit events;
   - the ETA hidden while waiting;
   - the "Looks stuck" status and **Continue where it stopped** with `--resume`;
   - **Finish now**.

   This fixes "I had nowhere to look and nothing to press". Size: about 2–3 days.
2. **The Helper** (4.3b): a read-only assistant on every page. It also provides "Ask what's
   happening" in the build panel. Plus **Send a note to the build**. About 2–3 days.
3. **Engine:**
   - the shared Shopify throttle and `waiting.json`;
   - progress lines in the scripts;
   - at most 4 page helpers;
   - waiting inside one tool call;
   - a clean MCP config.

   About 2–3 days. This makes builds like this one roughly 45 minutes shorter and cheaper.
4. **Smarter watchdog and notifications.** About 1 day.
5. **Test:** replay this build's log through the new status code (a unit test with fixtures from
   `run-1-interrupted-2026-10-27`). Then run one real build on the dev store and kill the server
   halfway, to prove "Continue where it stopped".

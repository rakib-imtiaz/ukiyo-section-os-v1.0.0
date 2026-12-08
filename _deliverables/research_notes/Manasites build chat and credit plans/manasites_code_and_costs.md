# Manasites code and real AI costs: what exists for a build chat, an in-app preview and monthly credit plans

Research date: 2026-12-05. Read-only. No file was changed, no build was run, no outside service was called.
All paths are relative to `C:\patrick_workspace\SHOPIFY_APP\themebot-desktop\`. A number after a colon is a line number.
Marks used for costs: [M] measured from AI logs, [E] estimate in a source report, [calc] my own arithmetic on cited numbers.

## 1. Build workspace UI: what a build page shows today, and where a chat panel and an embedded preview fit

### Takeaway
The build page is one full-screen side panel with one column: header, cost meter, check card, then four tabs. It has no chat, no iframe and no embedded preview. The only preview is a link that opens the Shopify draft theme in a new browser tab, and theme-zip builds have no preview link at all.

### Cited Findings
- The build page is `JobDetail`. It renders in a `Sheet` with `wide="full"` and one flex column (`mm-jd flex h-full flex-col gap-5`) — `src/factory/JobDetail.tsx:582-584`
- The sheet "covers almost the whole window (up to 1400 px wide); on a phone it is full width" — `docs/UI_CONTEXT.md:210`
- Order of the page: header (name, route, status pill, Draft theme tag, Storefront / Admin / Themes links, match ruler, action buttons) → budget box → progress card when running → cost meter → check panel → tabs → tab body — `src/factory/JobDetail.tsx:586-648, 651, 655, 658, 661, 666-672, 674-729`
- Tabs today: Overview (`timeline`), Compare, "Still different" (`issues`), Live code (`code`). Log and Reports show only in developer mode — `src/factory/JobDetail.tsx:666-672`
- The tab type is `PanelTab = 'timeline' | 'compare' | 'issues' | 'code' | 'log' | 'reports'`. `visibleTabs()` adds a tab only when it has content — `src/factory/panelModel.ts:164, 170-179`
- A checked build opens on Compare; other builds open on Overview — `src/factory/JobDetail.tsx:456-461`; `docs/UI_CONTEXT.md:525`
- The preview URL is built by `shopifyPreviewUrl(job, themeId)`: it prefers `job.preview_url`, then `<store_url>/?preview_theme_id=<id>`, else the plain store URL — `src/factory/JobDetail.tsx:24-30`
- The preview only opens a new tab: `window.open(shopifyPreviewUrl(job, themeId), '_blank', 'noopener')`, in the next-steps box and in the "more" menu ("Preview the draft theme") — `src/factory/JobDetail.tsx:82, 637`
- The Storefront link in the header "does **not** open a preview of the draft theme" — `docs/UI_CONTEXT.md:467`
- A theme-zip (download) build shows no store links and "no preview link anywhere" — `src/factory/JobDetail.tsx:59-60, 589-590, 598, 637`; `docs/UI_CONTEXT.md:463`
- A theme-zip build runs on a Manasites build store. That store keeps the finished build's pages, products and theme only "until ANOTHER build needs the store" (lazy reset) — `migrations/008_build_stores.sql:2-4, 24-27`
- The page polls the job every 3 s (`usePoll(() => api.getJob(jobId), 3000)`). Live activity polls every 3 s and the live log every 2 s — `src/factory/JobDetail.tsx:439, 344, 370`
- Buttons lock while a request runs (`act()`) — `src/factory/JobDetail.tsx:485-492`
- The check card holds "Run check (free)", "Fix differences" (1 / up to 3 / up to 5 rounds → `api.fix(job.id, rounds)`) and the draft-theme upload line — `src/factory/CheckPanel.tsx:32-37, 67-79, 82, 113-122`
- The check card is active only when the build is idle: `idle = !running && !['draft','queued'].includes(status)` — `src/factory/CheckPanel.tsx:25`
- The Compare tab shows static screenshots taken by the check (`qa/screenshots/factory/<round>/<page>/{react,shopify}-{desktop,mobile}.png`), in side / overlay / diff modes at 1440 and 375 px. It is not a live preview — `src/factory/CompareView.tsx:4, 19, 22, 198`
- On a phone (max-width 720 px) Compare shows one picture at a time — `src/factory/CompareView.tsx:32-41`
- Phone layout of the build page: "The header stacks: route, tags, links, the match ruler, then the buttons. The four tabs are wider than the screen." — `docs/UI_CONTEXT.md:577`
- Rule to keep: "Pause, resume and stop must never lose work." — `docs/UI_CONTEXT.md:579`
- Known problem: inside the build panel, Escape closes the whole panel, not only an open menu — `docs/UI_CONTEXT.md:212, 923`
- The app server sends `Content-Security-Policy` with `frame-src https://www.youtube-nocookie.com` only, and `img-src 'self' data: https:` — `server/index.ts:43`
- The app also sends `X-Frame-Options: DENY` and `frame-ancestors 'none'` for its own pages — `server/index.ts:42-43`; `deploy/app/manasites.caddy:57`
- A server-side preview already exists for the wizard: `POST /intake/preview` starts a preview run, `GET /intake/preview/:id` returns its state, and `GET /intake/preview/:id/screenshot` serves a PNG. It is scoped to the account — `server/factory/routes.ts:1836-1872`
- Screenshots of a build are served by account-scoped routes (`/jobs/:id/screenshots` list and file) — `server/factory/routes.ts:841-866`
- A build can store a storefront password (`POST /jobs/:id/storefront-password`); it is saved encrypted on the job and the saved store — `server/factory/routes.ts:576-591`

### Inferences
- A chat and a preview fit best as two new `PanelTab` values (for example `chat` and `preview`) in `panelModel.ts`, because the page is one column and every large view is already a tab. On wide screens (the sheet is up to 1400 px) a two-column body (chat left, preview right) is possible, but that is a new layout, not an existing one.
- On a phone the tab row already overflows with four tabs. Two more tabs make it worse, so the phone layout needs a decision (scrolling tab row, or chat as a bottom sheet).
- An `<iframe>` of the Shopify draft theme is blocked today by the app's own CSP. `frame-src` must list the store domain (`https://*.myshopify.com` or the exact shop) before any iframe can load.
- A password-protected storefront (all build stores, many dev stores) will show the password page inside an iframe. The check scripts already handle the password on the server side, so a server-made screenshot or a server proxy is the safer route for theme-zip builds.
- The lowest-risk "in-app preview" reuses what exists: server-side screenshots of the draft theme (the check already makes `shopify-desktop.png` and `shopify-mobile.png` per page, and the wizard has a screenshot preview route). This gives a picture, not a clickable page.
- For theme-zip builds, a preview or a chat edit works only while the build store still holds that build. After another build takes the store, the theme is gone from the store.
- The chat input must follow the same idle rule as the check card: no chat edit while a run is active.

### Gaps
- I did not test whether Shopify lets a storefront preview load inside an iframe on another site. Shopify's own response headers (`X-Frame-Options`, `frame-ancestors`) decide this. No outside call was allowed in this research. This must be tested on a dev store before the design is fixed.
- I did not read `startPreview` / `publicPreview` (the code behind `/intake/preview`), so I do not know if it can point at a Shopify draft theme with a password.
- I did not read what happens to a theme-zip build's later check or fix after its build store was reset for another build.
- `docs/UI_CONTEXT.md` sections 4.1, 4.2 and 5 (other pages) were not read.

## 2. Fix rounds: how a fix run gets its prompt, runs, pushes and charges; can a chat edit reuse it

### Takeaway
A chat edit can reuse most of the fix-round plumbing: the step spawner, the caps, the draft-theme upload, the credit hold and the record files. It cannot reuse the planner or the prompt, because both are built only from check findings, and the engine never waits for a "yes".

### Cited Findings
- `POST /jobs/:id/fix` refuses a busy build, clamps rounds to 1-10, places the credit hold with `holdRun(job, response)`, then calls `factoryScheduler.runMode(job.id, { kind: 'fix', rounds })` — `server/factory/routes.ts:493-496`
- `POST /jobs/:id/check` runs `runMode(job.id, { kind: 'check' })` and holds no credits — `server/factory/routes.ts:479-487`; `docs/UI_CONTEXT.md:518-519`
- Run modes are only `{ kind: 'check' } | { kind: 'fix'; rounds: number }` — `server/factory/convergence.ts:185`
- A hand-started run goes straight to the check/fix loop — `server/factory/convergence.ts:265`
- Hosted builds run a fix round as short steps through `runFixSteps` — `server/factory/convergence.ts:1003-1006, 1078-1234`
- `runFixSteps` reads the check's issues, returns nothing when there are none, and plans with `planFixRound` — `server/factory/convergence.ts:1080, 1082, 1087`
- `planFixRound(allIssues, pages, options)` is a pure function over QA findings (`QaIssue[]`), not free text — `server/factory/fix-steps.ts:266-356`
- Step kinds are `all`, `pattern`, `pages`, `shared`. Order: all/pattern alone, page steps two at a time, shared last — `server/factory/fix-steps.ts:66-87`; `server/factory/convergence.ts:1196-1212`
- The prompt comes from the recipe: `renderFixStepPrompt(recipe, base, step, context)` fills `FIX_SCOPE`, `FIX_ISSUES`, `FIX_FILES_RULE`, `SIGNAL`, `ITER` and returns `recipe.fixStep(values)?.prompt` — `server/factory/fix-steps.ts:442-449`
- Each step kind has a file-scope rule, and the prompt lists section files with line counts — `server/factory/fix-steps.ts:426-437, 455-475`
- A copy of every prompt is saved to `factory/logs/fix-prompts/<stepId>.md` — `server/factory/fix-steps.ts:478-482`; `server/factory/convergence.ts:1144`
- `spawnFixStep(job, step, model, scrub, timeouts)` starts one engine process with `-p --model <m> --max-turns <n> [--max-session-usd] [--max-context] [--chrome] --no-session-persistence`, the prompt on stdin, a signal file as the "done" marker, logs in `factory/logs/fix-<iter>.log` and `fix-<iter>.events.jsonl`, and usage tag `fix:<kind>` — `server/factory/runner.ts:784-807`
- Per-step limits: turns = min(45, 12 + 1.5 × findings) (+15 for non-page steps), cost cap $0.50 Haiku / $1.00 Sonnet / $1.50 Opus, context 100,000 tokens — `server/factory/fix-steps.ts:35-41`
- The automatic loop always uses Sonnet since 2026-12-02 — `server/factory/fix-steps.ts:206-224`; `docs/PROJECT-LOG.md:31`
- Files reach the draft theme in two ways: the AI pushes during its step, and the factory then calls `uploadToDraft(job)` for anything left (`pushLeftovers`) — `server/factory/convergence.ts:1183-1191`
- `uploadToDraft` compares local MD5 with the draft theme's checksums, uploads only missing or changed files, waits 550 ms between files, writes `factory/logs/sync.log`, and refuses a theme with role `main` — `server/factory/theme-sync.ts:47, 71-92, 95-119`
- The UI has the same upload as a button (`GET/POST /jobs/:id/sync`) — `server/factory/routes.ts:502-515`; `src/factory/CheckPanel.tsx:67-79`
- Every round, step and result is written to `<workspace>/factory/fix-rounds.jsonl` plus a server-wide copy. A step record holds `usage` and `summary` — `server/factory/fix-steps.ts:109-118, 143-145`; `server/factory/convergence.ts:1155-1161`
- A round ends with `qa/reports/fix-complete-<n>.md` — `server/factory/convergence.ts:1218-1221`
- A snapshot of the draft theme is saved before every fix session — `server/factory/convergence.ts:997-999`
- The engine runs under the hold: hosted mode always uses the Manasites engine, capped by the hold, with a ledger file per job — `server/factory/runner.ts:174-176, 186-188, 453`
- A run is refused before it starts when the job's ledger is already at the cap — `server/factory/runner.ts:423-425`
- "Manasites Engine keeps no session to resume" — `server/factory/convergence.ts:318-320`
- The old single-session fix prompt already tells the AI about `seed/edits.log` and `seed/.snapshots/` — `server/factory/convergence.ts:226-243`

### Inferences
- Reuse as is: `spawnFixStep` (prompt on stdin, caps, signal file, usage tags, events log), `uploadToDraft`, `holdRun` → `placeRunHold` / `settleRun`, the scheduler's `runMode` entry, the prompt-copy and step-record pattern, and the busy check.
- New work needed: (a) a run mode such as `{ kind: 'chat' }` in `convergence.ts`; (b) a prompt builder for a user instruction plus chat history plus image paths (the recipe has only `fixStep`, which expects QA findings); (c) a route such as `POST /jobs/:id/chat`; (d) a usage tag such as `chat:propose` / `chat:apply` so the Usage page separates chat spend.
- Propose-then-apply needs two engine runs, because one run cannot pause for a "yes": run 1 reads the theme and writes a plan file (no edits, no push); the server shows the plan; after the user's "yes", run 2 gets the plan and the transcript as its prompt and applies it. The server must hold the state between the two runs.
- The apply run should finish with `uploadToDraft` so the preview shows the change, as fix steps do today.
- A free check after an apply run would tell the user if the edit broke the match, at no AI cost, but a check takes minutes (see section 7).
- A chat edit is the first place where a customer's free text becomes the main task of an agent that has Bash and Write on the app server. Fix prompts today come from the recipe and from check findings. This raises the value of a sandbox per build (see section 4).

### Gaps
- I did not read `holdRun` in `routes.ts` line by line, nor `factoryScheduler.runMode`, so the exact queue behaviour for a third run mode is not confirmed.
- I did not read the recipe's `fixStep` template text (served by the Cloud), so I cannot say how much of it a chat prompt can copy.
- No chat-style edit was ever run, so its turn count and success rate are unknown.

## 3. Engine: images in the prompt, read-only tool modes, a plan without applying

### Takeaway
The engine is a one-shot process: one text prompt in, one stream of events out, no saved session. It has no plan mode and no read-only switch for the main agent, and its system prompt forbids questions. It can read image files from the workspace today, but it cannot take images inside the first user message.

### Cited Findings
- The prompt comes from `-p` or stdin, one `session.run(task.text)` runs, then the process exits 0 or 1 — `engine/src/cli.ts:45-46, 101, 126`
- The first message is `[{ role: 'user', content: agent.prompt }]` and `prompt` is a `string`, so the user turn is text only — `engine/src/agent.ts:118, 250`
- History lives in memory and is append-only; nothing is stored — `engine/src/agent.ts:8-10`
- `--no-session-persistence` is accepted and ignored: "always stream-json, never persisted" — `engine/src/args.ts:11, 31`
- `--permission-mode`, `--allowedTools`, `--disallowedTools`, `--session-id` and `--settings` are accepted and ignored — `engine/src/args.ts:30`
- Real flags: `-p`, `--model`, `--append-system-prompt`, `--max-budget-usd`, `--ledger`, `--max-turns`, `--max-session-usd`, `--max-context`, `--chrome` — `engine/src/args.ts:4-10, 43-70`
- Permissions come only from `<workspace>/.claude/settings.json` (`permissions.allow` / `deny`), one file per workspace. There is no per-session permission argument — `engine/src/permissions.ts:1-7, 54-63`
- The default allow list includes Read, Glob, Grep, Edit, Write, Bash prefixes, `WebFetch(domain:cdn.shopify.com)`, Agent and TodoWrite — `engine/src/permissions.ts:21`
- A plain tool name in `deny` switches that tool off — `engine/src/permissions.ts:49`
- A read-only tool set exists: `READ_ONLY = new Set(['Read','Glob','Grep','WebFetch','TodoWrite'])`. Only sub-agents of kind `explore` get it; the main agent always gets every allowed tool — `engine/src/tools/index.ts:57, 63-71`; `engine/src/agent.ts:379`
- The system prompt says "there is no person at the keyboard during this session, so never ask questions or wait for confirmation" and "The user message is your complete task" — `engine/src/prompt.ts:42, 45`
- Tool results can carry images: `ToolContent = string | Array<BetaTextBlockParam | BetaImageBlockParam>` — `engine/src/tools/types.ts:6`
- The Read tool returns PNG, JPG, GIF and WebP files as an image block and refuses images over 5 MB — `engine/src/tools/fs.ts:10, 75, 87, 89`
- The engine counts about 5,000 tokens per image in its estimates (`IMAGE_TOKENS = 5000`) — `engine/src/agent.ts:26`
- End states: `'done' | 'budget' | 'refusal' | 'max_turns' | 'error' | 'aborted' | 'context' | 'step_limit'` — `engine/src/agent.ts:33`
- Per-step caps (`maxSessionUsd`, `maxContext`) end a session with `step_limit`, after a wrap-up notice — `engine/src/agent.ts:69-77, 273-274`
- The final result line carries `total_cost_usd` and `themebot.status`; usage tags come from `MANASITES_ENGINE_USAGE_TAGS` — `engine/src/cli.ts:86, 114-125, 137-146`
- The engine reserves budget before each request — `engine/src/agent.ts:181-192`

### Inferences
- Reference images work today without an engine change if the server saves them into the workspace and the chat prompt names the file paths. The AI then opens them with Read. Limit: 5 MB per image, four formats.
- Sending images as blocks in the first user message needs an engine change in `agent.ts:250` and in how `cli.ts` reads stdin (for example a JSON prompt with image paths).
- At about 5,000 tokens per image and Sonnet input at $2 per million tokens (rate from `_deliverables/2026-12-02_pricing/Manasites-Web-Pricing-Evidence-2026-12-02.md:34`), one image read costs about $0.01 of AI before caching [calc]. Images are cheap next to the step itself.
- A "propose" run can be made read-only in two ways. (1) Add a real flag (for example `--read-only`) that gives the main agent the existing `READ_ONLY` set plus a single allowed Write path for the plan file. (2) Write a `deny` list into the workspace settings before the run. Way 2 is weak: the settings file is one per workspace, so it would also bind any other run in that workspace, and it must be put back after.
- The line "never ask questions or wait for confirmation" must stay for build steps. A chat run needs its own appended system text ("write a plan to <file>, change nothing") through `--append-system-prompt`.
- Because no session is kept, every chat turn must replay the needed history in its prompt. Long chats will cost more per turn unless the server sends a short summary plus the last turns.

### Gaps
- I did not read `engine/src/tools/bash.ts` or the Bash permission matcher in detail, so I cannot say how well a prompt-only "do not edit" rule holds without a real read-only mode.
- I did not check whether `--append-system-prompt` is used by fix steps today.
- No measurement exists of image-reading quality for design references in this engine.

## 4. Storage: where builds, workspaces and logs live; where chat sessions and images could go

### Takeaway
Builds are rows in Postgres plus a workspace folder per build under the account's own folder. Small per-feature state is stored either as a JSON file in the workspace or as one JSON row in `app_settings`. There is no chat table and no per-build upload folder yet.

### Cited Findings
- "Each account has its own folder: `<builds folder>/accounts/<account>/` (builds) and `…/_intake/` (uploads)" — `docs/HOSTED.md:80-81`
- On the server the builds folder is `/var/lib/vibeport-app/builds/` and the AI usage log is `.factory/ai-usage.jsonl` inside it — `CLAUDE.md:53-54`; `docs/launch-setup/07-cost-tracking.md:28-31`
- Every `/api/factory` route checks the session account; another account's build answers 404 — `docs/HOSTED.md:76-79`
- Accounts live only in the Cloud; the app server keeps the cookie `tb_session` — `docs/HOSTED.md:55-59`
- Postgres tables: `factory_jobs` (id, name, slug, `workspace_path`, store fields as ciphers, status, scores, timestamps) and `factory_iterations` (job_id with `ON DELETE CASCADE`, iteration, kind, status, score, breakdown, report and log paths) — `migrations/002_factory.sql:3-31, 33-45`
- `app_settings` is a key/value table; `setSetting` upserts a JSON value — `migrations/002_factory.sql:48`; `server/db.ts:535-541`
- Migration 007 added `account_id` to `factory_jobs` and `factory_stores` — `migrations/007_hosted_accounts.sql:8-13`
- Migrations are plain numbered `.sql` files. All of them run on every boot, so each must be idempotent — `server/db.ts:122-124`; `migrations/007_hosted_accounts.sql:7`
- The newest migration is `008_build_stores.sql` (delivery column, `build_stores` table) — `migrations/008_build_stores.sql:5, 11-31`
- Database migrations need the owner's OK before a deploy — `CLAUDE.md:43`
- Per-build JSON state pattern: `<workspace>/factory/steps-build.json`, written by temp file + rename, with one serialized queue per workspace — `server/factory/step-service.ts:29-43, 59-65, 110-119`
- Per-build logs: `factory/logs/fix-<iter>.log`, `fix-<iter>.events.jsonl`, `factory/logs/fix-prompts/<stepId>.md`, `factory/logs/sync.log` — `server/factory/runner.ts:784-807`; `server/factory/fix-steps.ts:478-482`; `server/factory/theme-sync.ts:95-119`
- Server-wide files: engine ledger `<workspaceRoot>/.factory/engine-ledger/<jobId>.jsonl` and usage log `<workspaceRoot>/.factory/ai-usage.jsonl` — `server/factory/runner.ts:186-188, 193-195`
- Holds and per-build charge totals are two JSON rows in `app_settings` (`hosted_holds`, `hosted_charges`), with one writer at a time in the process — `server/hosted/holds.ts:28-37`
- Credit requests are also one JSON settings row (`hosted_credit_requests`) — `server/hosted/credit-requests.ts:31-50` (as cited in `_deliverables/research_notes/Manasites credit top up plan/existing_manasites_code.md`)
- Uploads: the intake route takes raw bodies up to 200 MB in hosted mode; zips are unpacked with limits of 60,000 files and 1 GB — `server/factory/routes.ts:1816`; `docs/HOSTED.md:92-93`
- Draft-theme sync and the theme zip work from fixed theme folders (`THEME_DIRS`) — `server/factory/theme-sync.ts:15`; `server/factory/routes.ts:520-543`
- Not done yet: builds run as processes on the app server with no sandbox per build, and one app server is assumed — `docs/HOSTED.md:271-284`
- The Cloud uses SQLite with its own numbered migrations (4-8 cover credits) — `cloud/src/db.ts:247-448` (as cited in the earlier research note named above)

### Inferences
- Simplest store for chat, with no migration: `<workspace>/factory/chat/session.jsonl` (one line per message, plan or apply result) and `<workspace>/factory/chat/images/`. This copies the `steps-build.json` and `fix-rounds.jsonl` patterns, stays inside the account's folder, and is deleted with the build.
- Keep chat files outside the theme folders, so `uploadToDraft` and the theme zip never pick them up.
- A Postgres table (for example `build_chat_messages` with `job_id REFERENCES factory_jobs(id) ON DELETE CASCADE`, `account_id`, role, text, image paths, state, cost) is better if chats must be listed, searched or counted across builds. It needs migration `009_…sql`, written idempotent, and the owner's OK to deploy.
- Do not store chat in an `app_settings` JSON row. That pattern rewrites the whole value on each change and fits small maps only.
- Image upload needs a new small route (size cap near the engine's 5 MB limit, image types only). The 200 MB intake route is for project zips and is the wrong tool.
- The "one app server" assumption means workspace files are safe as the store today. A move to more servers would force chat into the database.

### Gaps
- I did not find a rule for how long workspaces are kept or when they are cleaned, so the life of a chat stored in the workspace is unknown.
- I did not read `server/hosted/accounts.ts` path helpers, so the exact folder name pattern under `accounts/<account>/` is not confirmed beyond `docs/HOSTED.md`.
- Backup coverage of workspace files (only `pg_dump` is named in `CLAUDE.md:43`) was not checked.

## 5. Credits: holds, settles and markup end to end; what a per-message chat charge needs

### Takeaway
Credits are dollars in an append-only Cloud ledger. Money moves only twice per run: a hold when the run starts and a settle when it ends, at AI cost × markup (×3 by default since 2026-12-05), capped at the hold. There is one hold per build at a time and a $1 minimum, so a per-message chat charge needs a new, smaller hold scheme or one hold per chat session.

### Cited Findings
- Charge rule: `charge = min(hold, engineUsd × markup)` — `cloud/src/credits.ts:121-130`
- Markup default: "×3 since 2026-12-05 (owner decision; was ×2). The admin creditMarkup setting still wins." `markup: number('CLOUD_CREDIT_MARKUP', 3, 1, 20)` — `cloud/src/config.ts:255-256`
- The admin setting `creditMarkup` (1-20) overrides the default — `cloud/src/credits.ts:27-30`
- Two docs still say ×2 and are stale: `docs/HOSTED.md:196` and `docs/UI_CONTEXT.md:900`
- Ledger kinds: `'grant' | 'adjust' | 'signup' | 'purchase' | 'refund' | 'charge'`; `addCredits` is idempotent by `ref` — `cloud/src/credits.ts:22, 75-83`
- `placeHold` is idempotent per (account, ref) and answers 402 `INSUFFICIENT_CREDITS` when the free balance is too small — `cloud/src/credits.ts:98-115`
- A hold left open expires after 48 hours and is not charged — `cloud/src/credits.ts:16`; `docs/UI_CONTEXT.md:898`
- App server side: `placeRunHold(job)` uses ref `job-<jobId>-run-<n>`, calls `hostedCloud.hold(accountId, ref, amount, name)`, and saves a `RunHold` with `markup` and `ledgerBefore` — `server/hosted/billing.ts:106-120`
- Holds are kept as `holds[jobId]`: one hold per build — `server/hosted/holds.ts:51-61`
- The engine cap for the run is `ledgerBefore + amountUsd / markup` — `server/hosted/holds.ts:84-88`
- The hold amount is the usable amount minus what the build was already charged; "Budget per build" is $1-$500 with default $10 — `docs/UI_CONTEXT.md:896-898`; `server/hosted/billing.ts:66-78`
- A run needs a minimum usable amount (`MIN_RUN_USD`); the UI doc gives $1 — `server/hosted/billing.ts:50-52, 74-76`; `docs/UI_CONTEXT.md:897`
- Owner builds hold nothing — `server/hosted/billing.ts:126-134`
- Settle: `engineUsd = engineSpent − ledgerBefore`, then `hostedCloud.settle`; a Cloud 404 means charge 0 — `server/hosted/billing.ts:142-174`
- Settling happens when the scheduler is idle, plus a 60-second sweep — `server/hosted/billing.ts:214-223`
- `jobCosts` gives the live cost for the cost meter — `server/hosted/billing.ts:198-208`
- `GET /jobs/:id` returns the job with its `ai` spend and cap — `server/factory/routes.ts:405-417`
- Cloud routes: `/accounts/:id/credits`, `/credits/hold`, `/credits/settle`, `/credits/release`, `/topups`, `/usage` — `cloud/src/web.ts:284-333`
- Each AI response is priced from token counts at list prices and logged with build, step and model; each run's real AI cost is stored next to the charge (`credit_holds.engine_micros`) — `docs/launch-setup/07-cost-tracking.md:28-35`
- Service-wide spend limits start at $20 a day and $100 a month; at a limit, new runs are refused — `docs/launch-setup/07-cost-tracking.md:42-47`
- "Fix differences" holds credits; "Run check" holds none — `docs/UI_CONTEXT.md:518-519`
- "A top-up during a run does not raise that run's cap." The run stops with outcome `budget` and the customer presses Resume — `_deliverables/reports/Manasites credit top up plan.md:69`
- Risk already noted: `settleHold` read the markup at settle time while the engine cap used the markup from the start; the fix "Save the markup in the hold" is in the top-up plan — `_deliverables/reports/Manasites credit top up plan.md:70`; the app-side `RunHold` now stores `markup` — `server/hosted/billing.ts:117-118`
- In-app top-ups (phase 1) are built locally and not deployed: whole dollars, $1 paid = $1 credit, presets $25 / $50 / $100 / $250 or any amount $10-$1,000 — `docs/PROJECT-LOG.md:7-13`; `cloud/src/billing/topups.ts:10-12`; `cloud/src/config.ts:121-122`
- Old confusion on record: "$10 of credits = $5 of AI. A 10–14 page site needs about $9–12 of AI." — `_deliverables/2026-11-29_overnight-builds/Manasites-Overnight-Build-Report-2026-11-29.md:38`

### Inferences
- With markup ×3, the default $10 "Budget per build" buys only about $3.33 of AI [calc]. The measured 10-page build cost $7.80 of AI (section 7), so the default budget stops such a build. `TODO.md:269` already proposes a default of about $75; phase 2 (a quote before the build) is still open (`TODO.md:136`).
- A finished build that has used most of its budget cannot start a chat edit: hold = budget − charged, and under $1 the run is refused. Chat needs either its own budget ("chat budget per build") or a rule that chat holds come from the free balance, not from the build budget.
- Option A, a hold per chat turn: new ref such as `job-<id>-chat-<n>`, a small fixed hold (for example the Sonnet step cap $1.00 of AI × 3 = $3 of credits [calc]), settle as soon as the turn ends. This matches "charged to the user's credits per message" and reuses `placeHold` / `settleHold` unchanged in the Cloud. It needs `holds.ts` to allow a hold while no other hold of that job is open (already true if chat is refused during a run) and a lower `MIN_RUN_USD` or a separate minimum.
- Option B, one hold per chat session: hold once when the chat opens, settle on idle (the existing sweep). Fewer Cloud calls, but credits stay "in use" while the user thinks, and a propose step that the user rejects is still charged at settle.
- The propose run costs AI even when the user says "no". The plan must say who pays for a rejected proposal. The ledger can only charge AI cost × markup per hold; a "free proposals" rule needs the propose run tagged and left out of the hold (it would then count as an internal cost).
- Usage tags (`purpose`) already label spend on the owner's Usage page, so `chat:propose` and `chat:apply` would show up without a new report.
- The settle sweep runs every 60 s and on idle, so the pill may show credits "in use" for up to a minute after a chat turn unless the chat path settles at once.

### Gaps
- I did not read `server/hosted/billing.ts` `holdRun` callers for the exact refusal text shown to users at 402.
- I did not verify in code whether the Cloud's `settleHold` now uses the markup stored at hold time; only the app-side `RunHold.markup` field was seen.
- No source states a decided price or rule for chat edits (free proposals, minimum charge, chat budget). These are open owner decisions.

## 6. Undo: snapshot and restore of theme files

### Takeaway
One undo mechanism exists, and it is internal: a snapshot of the draft theme per check iteration, used to restore the best-scoring theme when fix rounds make things worse. Nothing gives a user "undo my last change", and the normal upload keeps no backup of the file it overwrites.

### Cited Findings
- `node qa/snapshot.mjs save <iter>` downloads every installable file of the dev theme into `qa/state/theme-snapshots/iter-<iter>/` with a `manifest.json` (file list, sha256 hashes, sizes) — `templates/factory/workspace/qa/snapshot.mjs:5-8`
- `node qa/snapshot.mjs restore <iter>` puts exactly the manifest's files back on the dev theme, with 429 backoff and concurrency 2 — `templates/factory/workspace/qa/snapshot.mjs:9-10`
- Scope: text files (layout, sections, snippets, templates, config, and `.css/.js/.json/.liquid/.svg` assets). Binary CDN assets are not in the snapshot — `templates/factory/workspace/qa/snapshot.mjs:12-14, 53`
- The script refuses the published (main) theme — `templates/factory/workspace/qa/snapshot.mjs:16-17, 40-49`
- The factory calls it through `runSnapshot(job, 'save'|'restore', iteration, logPath)` with a 10-minute timeout — `server/factory/convergence.ts:91, 101-107`
- A snapshot is saved before every fix session — `server/factory/convergence.ts:997-999`
- `maybeRestoreBest` restores the best iteration when the loop stops without reaching the goal (`BEST_RESTORE_EPSILON = 0.005`) — `server/factory/convergence.ts:93, 136-141, 950, 957, 968, 985`
- Old snapshots are deleted with old iterations, except the best one — `server/factory/convergence.ts:151-161`
- Since 2026-12-02 a restore also writes the workspace files, not only the theme — `docs/PROJECT-LOG.md:25`
- Keep-or-undo per fix step is "LOG ONLY since 2026-12-02: nothing is undone yet"; each step record says "keep", "would undo" or "unclear" — `server/factory/fix-steps.ts:131-135, 565-628`; `docs/PROJECT-LOG.md:19`
- `uploadToDraft` uploads changed files and makes no copy of the remote file first — `server/factory/theme-sync.ts:95-119`
- Real use of restore: in test T7 an Opus round lowered the score, "the stop rule ended the build and the best theme was kept" — `docs/PROJECT-LOG.md:50`

### Inferences
- A chat "Undo" can reuse `qa/snapshot.mjs` unchanged: save a snapshot before each apply run, and restore it on Undo. The CLI takes only a number as the snapshot name (`/^\d+$/`), so chat snapshots need their own number range or a small change to accept a name.
- A full snapshot downloads the whole theme each time. For small chat edits a cheaper undo is a copy of only the files the apply run changed (the events log lists the edits), restored with `uploadToDraft`.
- Snapshot pruning is tied to iterations, so chat snapshots need their own keep rule (for example the last N).
- Undo restores theme text files only. Store content changed by the AI (pages, menus, products, metafields) is outside the snapshot, so the chat prompt should limit edits to theme files, or the UI must say that Undo covers the theme only.
- The owner's standing rule for theme edits (pull first, save a snapshot, log the edit) matches a "snapshot before apply" design.

### Gaps
- I read only lines 1-60 of `snapshot.mjs` (124 lines). The save and restore loops were not read.
- I did not measure how long a snapshot save or restore takes on a real theme; only the 10-minute timeout is known.
- I found no code that restores a single file or a single step.

## 7. Real costs: measured AI cost per build, and credits at markup ×3

### Takeaway
Nine app test builds exist, on only three different sites. At today's recipe a 7-page small shop cost $2.11 of AI (about 6.3 credits at ×3) and a 10-page rich shop cost $7.80 (about 23.4 credits). The same two sites cost $1.41-$19.49 under older recipes, so the spread by recipe and by page richness is larger than the spread by page count.

### Cited Findings

**Table A. Every measured app build (AI cost at list prices; credits = AI total × 3, $1 = 1 credit) [calc for the last column]**

| Build | Date | Pages | Products | Build AI | Fix AI | Total AI | Credits ×3 |
|---|---|---|---|---|---|---|---|
| Eco Eli | 11-29 | 17 planned, 0 done | not stated | $4.72 | none | $4.72 | not finished |
| Hearth and Wick (before) | 11-29 | 7 | 10 | $1.68 | none | $1.68 | 5.04 |
| Hearth and Wick (after) | 11-29 | 7 (6 written) | 10 | $1.85 | none | $1.85 | 5.55 |
| 3d furniture (old recipe) | 11-29 | 10 | 10 at most | $7.83 | $11.65 | $19.49 | 58.47 |
| cinamtic flight (old recipe) | 11-29 | 14 | 10 at most | $8.67 | $4.35 | $13.02 | 39.06 |
| T6 Hearth and Wick (fix steps test) | 11-30 / 12-01 | 7 | 10 | $1.71 | $0.40 | $2.11 | 6.33 |
| T7 3d furniture (fresh test) | 12-01 | 10 | 10 at most | $5.66 | $2.14 | $7.80 | 23.40 |
| Hearth and Wick (DeepSeek pages) | 12-01 | 7, stopped early | 10 | $1.36 | none | $1.36 | partial |
| Hearth and Wick (Haiku pages, M1) | 12-02 | 7 | 10 | $0.63 | none | $0.63 | 1.89 |

Sources and model mix for Table A:
- Eco Eli (17 pages, a real customer site): one long Sonnet 5.5 session, 106 calls, 18.3 minutes, $4.7197; stopped at the $5 AI cap with no page done — `_deliverables/2026-12-01_fix-round-data/data-after-deepseek/stages.csv` (row "Eco Eli"); `_deliverables/2026-11-29_sonnet-test/REPORT.md:44`; `docs/PROJECT-LOG.md:112`. The meter was high then; the real cost was about $4.08 — `_deliverables/2026-11-29_ai-cost-research/REPORT.md` section 1, point 1
- Hearth and Wick (before): one Sonnet session, 32 calls, 8.7 minutes, $1.68 by the old meter, $1.41 at the correct price. Site: 7 pages (Home, Shop, Product with 10 products, About, FAQ, Contact, Not Found) — `_deliverables/2026-11-29_sonnet-test/REPORT.md:3, 13-22`
- Hearth and Wick (after): 17 step sessions, 135 calls, $1.85; pages $0.82, verify $0.37, final step on Haiku $0.01; first valid check 88.1% — `_deliverables/2026-11-29_sonnet-test/REPORT.md:11-20, 26-34, 56`
- 3d furniture (old recipe): build stages on Sonnet sum to $7.83 [calc from `stages.csv` rows bootstrap $0.6134, final $0.0081, inventory $0.3049, page $5.6214, preflight $0.2676, store-setup $0.4262, verify $0.5913]; fix round 1 Opus $1.6071; fix round 2 Opus $10.0451 (157 calls); total $19.49, stopped at budget at 74.1% — `stages.csv`; `rounds.csv` (same folder); `_deliverables/2026-12-01_fix-round-data/Manasites-Cost-Cut-Results-2026-12-01.md:63`
- cinamtic flight (old recipe): build stages sum to $8.67 [calc from `stages.csv`: page $5.2547, verify Sonnet $2.2672, verify Haiku $0.0876, bootstrap $0.3948, inventory $0.284, preflight $0.2181, store-setup $0.1498, final $0.0107]; one Opus fix round $4.3499 (88.1% → 93.9%); total $13.02; 14 of 14 pages — `stages.csv`; `rounds.csv`; `_deliverables/2026-11-29_overnight-builds/Manasites-Overnight-Build-Report-2026-11-29.md:11, 14`
- Page counts of the two old-recipe builds: 3d furniture "10 of 10", cinamtic flight "14 of 14" — `_deliverables/2026-11-29_overnight-builds/Manasites-Overnight-Build-Report-2026-11-29.md:11-12`
- T6: build stage $1.71 (6 pages, 17 sections, 13 minutes); one fix round of 3 Sonnet steps $0.40 (90.7% → 98.4%, 48 → 15 findings); total $2.11 — `_deliverables/2026-12-01_fix-round-data/Manasites-Cost-Cut-Results-2026-12-01.md:41-51`; `docs/PROJECT-LOG.md:49, 63`
- T7: build stage $5.66 (16 steps, 16 minutes, 83.4%); fix round 1 Sonnet $0.12 (91.4%, best); round 2 Sonnet $0.66; round 3 Opus $1.36 (pushed no file); total $7.80 — `_deliverables/2026-12-01_fix-round-data/Manasites-Cost-Cut-Results-2026-12-01.md:53-65, 70`
- T7 split: page steps $5.04 of the $5.66 build stage (10 page sessions) — `stages.csv` row "3d furniture (fresh test), build:page"; `Manasites-Cost-Cut-Results-2026-12-01.md:72`
- DeepSeek pages test: $1.36 of a $3 cap (Claude $0.58, DeepSeek $0.79, 349 calls), stopped early; About, FAQ and product pages were not built — `Manasites-Cost-Cut-Results-2026-12-01.md:110`
- Haiku pages test M1: "$0.63 for the whole build", page steps $0.136 against $0.82 on Sonnet, check 90.5% against 90.7%, but it failed the quality rule (one fixed product on every product page) — `docs/PROJECT-LOG.md:33`
- All nine test builds together cost $52.65 of AI — `_deliverables/2026-12-05_local-vs-app/source/data.json` (keys `tests.total_usd`, `tests.builds`)
- "Largest catalog: 10 products" in any test — `_deliverables/2026-12-02_pricing/Manasites-Web-Pricing-Evidence-2026-12-02.md:204`
- Only 3 different sites were built: Hearth and Wick (6 kinds of page, 15-17 bands), 3d furniture (10 kinds, 104 bands), cinamtic flight (14 kinds, 129 bands). No Small site (5 kinds or fewer) was ever built — `Manasites-Web-Pricing-Evidence-2026-12-02.md:58-59`

**Unit costs (Sonnet 5.5, today's recipe)**
- Core steps $0.60 per build (max $0.67); one page step median $0.24, p90 $0.63, max $0.73; check $0; one Sonnet fix step median $0.12 (max $0.29); one Sonnet fix round median $0.40 (max $0.66); an Opus second try $1.36 — `Manasites-Web-Pricing-Evidence-2026-12-02.md:77-89`
- A light kind of page costs about $0.14 (1-5 bands), a rich kind about $0.50 (7-14 bands); about $0.048 per band; rule: build stage = $0.60 + $0.048 × bands — `Manasites-Web-Pricing-Evidence-2026-12-02.md:99-110`
- Fix steps "cost $0.08–0.29 and finish in about a minute" — `Manasites-Cost-Cut-Results-2026-12-01.md:69`
- Fix rounds now cost $0.12-0.67 a round, against $1.61-10.05 for the old single Opus session — `Manasites-Cost-Cut-Results-2026-12-01.md:8`
- Rates used: Sonnet 5.5 $2 / $10, Opus 5.5 $4 / $20, Haiku 5.5 $0.10 / $0.50 per million tokens in / out — `Manasites-Web-Pricing-Evidence-2026-12-02.md:34`
- The check uses no AI ("$0 for every quality check"); a repeat check is about 24% faster (508 s → 388 s on Hearth and Wick); a check of 11 pages takes 13-20 minutes — `docs/PROJECT-LOG.md:18`; `_deliverables/2026-12-02_decision-review/Manasites-Decision-Review-2026-12-02.md:425`

**Table B. Tier model from the pricing evidence [E], with credits at ×3 [calc]**

| Tier | Kinds of page | AI median | AI high | Credits median | Credits high | Proposed AI cap |
|---|---|---|---|---|---|---|
| Small | up to 5 | $2.33 | $5.78 | 7.0 | 17.3 | $8 |
| Medium | 6 to 12 | $4.49 | $11.13 | 13.5 | 33.4 | $15 |
| Large | 13 to 20 | $7.51 | $17.24 | 22.5 | 51.7 | $25 |

- Source of the AI columns and caps — `Manasites-Web-Pricing-Evidence-2026-12-02.md:159-163`; formula 0.60 + k × c + r × k × 0.066 (+ $1.36 in the high case) — same file `:678`
- Whole-build estimates at today's recipe: cinamtic flight $5.80-$7.70 [E]; Eco Eli $8-$15 [E]; T6 without verify steps $1.75 [E] — `Manasites-Web-Pricing-Evidence-2026-12-02.md:138-148`
- The top-up plan already gives the customer price at each markup: 7-page site $4.22 (×2) / $5.28 (×2.5) / $6.33 (×3); 10-page site $15.60 / $19.50 / $23.40; AI share 50% / 40% / 33% — `_deliverables/reports/Manasites credit top up plan.md:196-200`

**Other measured costs**
- Old way (one long hand-steered session on a developer's PC) for the same 10-page furniture site: $122.78 at the time, $60.68 at today's rates, 207 million tokens, about 1,100 calls, about 3 hours. App: $7.80, 13.7 million tokens, 281 calls, 71 minutes — `_deliverables/2026-12-05_local-vs-app/source/data.json` (keys `old`, `app`)
- Desktop-era builds (usage log, API prices, before the cost cuts): small builds $11-16; Fire Breath Media $34; Find a spring $76 and eco eli $85 (16 page types each); "about $4–5 of AI per page type" — `docs/PROJECT-LOG.md:198-203`
- Meter against the provider console, 2026-11-28 to 30: console $48.25, meter $50.65 (5% high); fixed after that — `docs/PROJECT-LOG.md:38-42`

**Variance on record**
- Same site, two recipes: 3d furniture $19.49 → $7.80; Hearth and Wick $0.63 to $2.11 across five runs — Table A sources
- Page-step cost per page: $0.137 on Hearth and Wick (T6: $0.8195 over 6 sessions) against $0.504 on 3d furniture (T7: $5.0407 over 10 sessions) [calc from `stages.csv`]
- One page step ranges from a median of $0.24 to a max of $0.73 — `Manasites-Web-Pricing-Evidence-2026-12-02.md:77-89`
- The evidence report calls itself thin: "no Small build, no Large build at today's recipe" — `docs/PROJECT-LOG.md:34`
- T7's scores after round 1 were not valid because the click check failed, so its fix-round count is not a clean guide — `Manasites-Cost-Cut-Results-2026-12-01.md:71`

### Inferences
- Site kind (my labels, not from the reports): Hearth and Wick is a small e-commerce site (a candle shop with 10 products). 3d furniture is an e-commerce site with rich, long pages (104 bands on 10 kinds of page; the old-way theme is "the client's live shop"). No source says what kind cinamtic flight or Eco Eli is.
- The cost driver is bands (sections) per page and fix rounds, not page count. A credits table by "pages" alone will be wrong by up to about 4× between a light and a rich site of the same page count [calc from the two page-step averages]. A table by site type should use "light / rich" or bands as a second axis.
- Draft "typical credits" at ×3 from measured builds: small light shop (7 pages) about 6 credits; rich 10-page shop about 23 credits; a 14-page site about 17-23 credits by estimate ($5.80-$7.70 × 3) [calc]. From the tier model: Small 7-17, Medium 13-33, Large 23-52 credits [calc].
- "$20 a month = 20 credits" at ×3 pays for $6.67 of AI [calc]. That covers about three T6-type small builds, or one Medium build at the median, but not one T7-type rich 10-page build (23.4 credits) [calc].
- A chat edit should cost about the same as one Sonnet fix step: $0.08-$0.29 of AI, so about 0.25-0.9 credits at ×3 [calc]. A propose run plus an apply run is two sessions, so about 0.5-1.8 credits per accepted change, with a hard top of 3 credits per session from the $1.00 Sonnet step cap [calc]. This is an estimate; no chat edit was measured.
- Every session starts cold and writes its prompt to the cache again (the reason short sessions cost 31% more on a small site, `_deliverables/2026-11-29_sonnet-test/REPORT.md:7, 38`). Many small chat turns pay this start cost each time, so a chat turn has a cost floor even for a one-word change.
- Checks are free in AI but use server time (minutes per check). If a plan includes "free checks", the limit is server load, not credits.

### Gaps
- No pure brochure site, no long one-page site, no Small site (5 kinds or fewer) and no site with more than 10 products was ever built in the app. The table cannot give measured credits for those types.
- The reports do not label sites as brochure / long / e-commerce. The labels above are mine; cinamtic flight and Eco Eli are unlabelled.
- Product counts for 3d furniture and cinamtic flight are not stated; only the "largest catalog: 10 products" line bounds them.
- No Large site was built at today's recipe; the Large tier is an estimate.
- `_deliverables/2026-12-02_haiku-test/` holds no text or data file at the depth I listed; the M1 numbers come from the project log only.
- No build since 2026-12-02 is in the reports, so the effect of the newest changes (new section finder, React-side reuse) on AI cost is not measured.
- I did not read `data-after-deepseek/steps.csv` or `usage-calls.jsonl`, so per-step spread beyond the cited medians is not in these notes.

## 8. Pricing history: what has been decided or proposed

### Takeaway
Decided: dollar credits at AI cost × 3, one-time top-ups ($25 / $50 / $100 / $250 or $10-$1,000) that never expire, and desktop plans priced by users. Proposed but not decided: per-site prices of $99 / $199 / $349. Patrick's newest direction (2026-12-02) replaces the per-site default with a membership for individuals plus an agency plan, each with an AI allowance; prices and allowances are still open, and no code grants credits on a subscription.

### Cited Findings

**Timeline**
- 2026-10-14, first proposal: one-time credit packs Starter $39 → $40, Growth $99 → $110, Agency $299 → $360, credits never expire; desktop $29 a month per computer. Reason given: packs fit the existing code and "monthly credit plans would need new webhook work" — `docs/PROJECT-LOG.md:389-395`
- 2026-11-19, new proposal: desktop Solo $79 a month, Studio $199 a month for 3 computers; web credit packs $99 / $299 / $899 "at AI cost × 3" — `docs/PROJECT-LOG.md:205-207`; `TODO.md:267`
- 2026-11-25, monetization research: lead with a fixed price per site and a pass guarantee ($149 / $299 / $499); "Keep credits only as the hidden meter and as an agency's prepaid balance"; drop "Unlimited builds"; prepaid balance $1,000 → $1,200 and $2,500 → $3,250; desktop Solo $79 / Studio $199 / Agency $499 with caps of 5 / 20 / 60 new sites a month — `_deliverables/2026-11-25_monetization-research/REPORT.md:326-333, 337-364`
- Same report, card 2 option C: "Keep credit packs at cost × 3 (about $40–255 a site, the customer pays for failed builds)"; card 6: a cap on new sites a month, re-builds free — `_deliverables/2026-11-25_monetization-research/REPORT.md:436-439, 456-459`
- 2026-11-27, owner decision: desktop plans are priced by users (one user = one computer at a time), no site count. "The 20-site cap is dropped: the customer pays for the AI, so a site limit made no sense." Web prices show "Coming soon" — `docs/PROJECT-LOG.md:141-142`; `_deliverables/2026-11-27_desktop-pricing/REPORT.md:3-5`
- Same day, proposals still open: keep $79 / $199 / $499, extra users $59 and $45, founding deal 40% off for the first 25 agencies, 30-day money-back, referral 20% — `_deliverables/2026-11-27_desktop-pricing/REPORT.md:13-20, 157-162`; `TODO.md:376`
- 2026-11-29, owner decision: parallel builds per plan (Solo 1, Studio 2, Agency 3, web credit accounts 1) — `docs/PROJECT-LOG.md:106`
- 2026-12-02, pricing evidence (Fable): price per site $99 / $199 / $349 recommended, AI caps $8 / $15 / $25, margins 79-91%; owner decisions pending — `docs/PROJECT-LOG.md:34`; `TODO.md:133`
- Same report on credit packs: at markup ×3 a Medium build keeps 39% (median), 50% (high case), 23% with the guarantee — `_deliverables/2026-12-02_pricing/Manasites-Web-Pricing-Evidence-2026-12-02.md:407-415`
- Same report on subscriptions: examples $99 for 1 site, $249 for 3 sites, $599 for 10 sites, with the risk that a customer "converts one site and cancels"; decision card 8 default: no web subscription at launch — `Manasites-Web-Pricing-Evidence-2026-12-02.md:425-440, 621-625`
- Guide on record: price about 6-8× the expected AI cost — `TODO.md:374`
- 2026-12-02, decision review: agrees with a price per site plus packs (D1) and $99 / $199 / $349 (D2); changes the free credit of $3 to a trial limited by scope (D6); a quote above 20 kinds of page (D11) — `_deliverables/2026-12-02_decision-review/Manasites-Decision-Review-2026-12-02.md:39-50`
- 2026-12-02 evening, Patrick's direction: "charge higher for now; a membership for individuals plus an agency plan, each with an allowance of AI use. Exact prices and allowances are still open; this replaces the per-site price default" — `docs/PROJECT-LOG.md:20`; `TODO.md:132`
- 2026-12-05, owner accepted all 12 defaults of the top-up plan: dollar credits at AI cost × 3; presets $25 / $50 / $100 / $250 or any amount $10-$1,000; no bonus packs or promotion codes; only signed-in web accounts buy, in the app; paid credits never expire; refund of unused credits within 14 days; no charge for builds that fail on our side (phase 2); auto-recharge later (phase 3) — `docs/PROJECT-LOG.md:9`
- Phase 1 is built locally and not deployed; the Cloud deploy needs the owner's "deploy"; no Stripe test key or webhook yet; the terms need a lawyer — `docs/PROJECT-LOG.md:7, 13`; `TODO.md:134-136`
- 2026-12-05, update for Patrick: card D16 "How plans state their AI allowance", suggested "In sites per month ('about 3 medium sites'), with a token limit behind it"; other options: raw tokens, or dollars of credit. Card P1: plan prices and allowances (individual and agency) still open. "This week: … a draft of the individual and agency plans" — `_deliverables/2026-12-05_local-vs-app/source/report.html` (cards D16 and P1, section "What's next for us")
- The same update keeps $99 / $199 / $349 as "the floor" because Patrick asked for higher prices — `_deliverables/2026-12-05_local-vs-app/source/report.html` (section "What a site earns"); `_deliverables/2026-12-05_local-vs-app/source/data.json` (key `tiers`)
- This task is on the checklist: a plan for the chat panel, the in-workspace preview and monthly credit plans "like Higgsfield" — `TODO.md:137`
- `docs/LAUNCH_DECISIONS.md` is an older document for "Ukiyo Section OS". Its pricing part only says billing stays off until a monthly plan price, trial length and limits are approved — `docs/LAUNCH_DECISIONS.md:18-27`

**What the code can sell today**
- Catalog kinds are `subscription | license | credits`. A `credits` entry "never changes plan, seats or dates"; a subscription entry is plan + seats only and has no credits field — `cloud/src/billing/catalog.ts:15, 21, 50-61`
- The web plan cannot be sold as a subscription: "sell web access as a credit pack" — `cloud/src/billing/catalog.ts:58`
- `invoice.paid` writes a `renewal` purchase row with ref `stripe-invoice:<id>` and grants no credits; `grantCredits` serves one-time packs only — `cloud/src/billing/stripe.ts:281-285, 336-350`
- Top-ups use Stripe Checkout in `payment` mode with `price_data`; there is one Stripe Customer per account "so a saved card can follow later (phase 3)" — `cloud/src/billing/topups.ts:13-14, 60-70, 72-98`
- Top-up terms in code: credits "have no cash value, can't be transferred and don't expire"; refund of unused credits within 14 days — `cloud/src/billing/topups.ts:31`
- Welcome credits default to 0 (`signupCreditsUsd`) — `cloud/src/config.ts:254`

**Market and legal notes already collected**
- Competitors sell credits at $0.20-$0.30 each; Lovable's credits expire after 12 months, Replit's after 6 months, Emergent's never — `_deliverables/reports/Manasites credit top up plan.md:30-41`
- Expiry was set to "never" to avoid the California and German expiry risks; the cost is "no breakage revenue until a lawyer and an accountant approve an expiry rule" — `_deliverables/reports/Manasites credit top up plan.md:216`
- UK: "The DMCC subscription regime is expected in 2027 and adds renewal reminders and cooling-off periods" — `_deliverables/reports/Manasites credit top up plan.md:133`
- Card fees: Stripe 2.9% + $0.30, Stripe Billing +0.7% — `_deliverables/2026-12-02_pricing/Manasites-Web-Pricing-Evidence-2026-12-02.md:338-349`; fee share of a $25 top-up is 4.1% — `_deliverables/reports/Manasites credit top up plan.md:202-207`

### Inferences
- "$20 a month = N credits" is new work in the Cloud: (a) a catalog kind for a subscription that carries credits per period; (b) a grant on `invoice.paid`, idempotent by the existing ref `stripe-invoice:<id>`; (c) a rule for unused plan credits (roll over, cap, or expire); (d) a way to cancel or change the plan (no customer portal was seen in the code I read); (e) what happens to a running build when a renewal fails.
- Plan credits clash with today's promise that credits "don't expire". Monthly allowances that expire need a second class of credit (plan credits, used first) next to paid top-up credits that never expire. The ledger kinds have no such class today.
- Two units are on the table and they conflict: the owner's accepted rule is dollar credits at AI cost × 3; the Patrick update suggests stating the allowance "in sites per month" with a limit behind it. A plan page can show both ("$20 = 20 credits, about one medium site"), but the wording must not promise a site count, because a rich 10-page site already costs 23.4 credits (section 7).
- A low-price monthly plan fits chat edits and small sites better than whole builds: 20 credits cover many chat edits (about 0.5-1.8 credits each, estimate) but only one median Medium build.
- On a $20 monthly charge, Stripe fees are about $1.02 (2.9% + $0.30 + 0.7%), which is about 5% [calc]. At ×3 the AI share is 33%, so about 62% is left before server, support, refunds and free credits [calc].
- The subscription risk named in the evidence ("converts one site and cancels") is weaker when the plan also pays for ongoing chat edits, because chat gives a reason to stay. This is reasoning, not evidence.
- Parallel-build limits already depend on the plan (Solo 1, Studio 2, Agency 3, web 1), so web membership tiers can reuse that setting as a plan benefit.

### Gaps
- No plan price or allowance has been decided. Patrick's P1 and D16 cards are open, and decision cards 1-12 of the pricing evidence are open (`TODO.md:133`).
- I did not read the Stripe event switch (`cloud/src/billing/stripe.ts`, about lines 468-532) line by line, so subscription cancel, past-due and plan-change handling is not confirmed.
- I did not check whether the credit ledger has any expiry or "bucket" field. Only the kinds list was read.
- I found no Higgsfield pricing data in the repository. The TODO line names it as the model, but no report describes its plans. Another researcher must supply it.
- `_deliverables/2026-12-02_patrick-update/` (the 14 cards D1-D14) was read only through the decision review, not directly.
- `docs/launch-setup/08-stripe.md` and `10-credit-terms-draft.md` were not read.

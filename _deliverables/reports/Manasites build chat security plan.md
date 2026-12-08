# Manasites build chat security plan

Date: 2026-12-06. Scope: the planned build chat, preview and monthly plans (`_deliverables/reports/Manasites build chat and credit plans.md`), and the production code they will reuse. Paths in this report start at the project folder `C:\patrick_workspace\SHOPIFY_APP\themebot-desktop`.

Method: I merged the results of six tools and the owner's first review, then read the code for the top ten issues myself. This work was read-only. I ran no app, no test, no deploy and no request to a live site or server. I opened no `.env` file. This report names each secret by file and line and quotes no secret value.

## Summary

The six tools and the owner's review gave 71 review items plus the scanner output. They merge into **25 issues**: 19 exist in the code that is live today, and 6 belong only to the chat plan. Nine are High, thirteen are Medium and three are Low. The most important result is a chain that exists today, without any chat. A build runs AI-written commands as the app's own Unix user with no sandbox, so a build can read the server's secrets. The route that gives out Shopify Admin tokens is open to the internet, because its "localhost only" check is true for every request that comes through Caddy. A person who gets a mint key, or the secret that all mint keys come from, can ask for store tokens from anywhere, with no sign-in, for as long as the store app exists. The chat plan adds new risk on top: customer text and images become the task, and the server pushes files after a click. The plan's main defence (no `Bash`, no network tools, a path list) is correct, but it protects only the chat run. The workspace that a chat run reads was written by a build that had full tools, and the server's own steps (push, screenshots, validators) run outside any sandbox. So this plan asks for 21–28 days of "fix now" work in existing code, and it adds 17–23 days of security controls to the chat plan. The chat plan grows from 47–63 days to 64–86 days. Fifteen owner decisions gate the work; the first is to pause new tester invites until the first group of fixes ships.

## 1. Fix now: existing production code

Hosted mode is live for testers. These fixes do not wait for the chat. Days are my estimate for one developer who works with Claude, tests included. "Owner" means the server, Stripe or a decision.

### Group A: ship before the next tester invite (6–9 days)

| Rank | ID | Fix | Days | Who |
|---|---|---|---|---|
| 1 | SEC-01 | Close the public mint route | 1–1.5 | Claude; owner deploys |
| 2 | SEC-03 | Lock the Cloud admin and service routes | 0.5–1 | Claude; owner deploys |
| 3 | SEC-05 | Bind store keys to the build-store lease | 1–1.5 | Claude |
| 4 | SEC-08 | Fix the link check and the preview browser | 1.5–2 | Claude |
| 5 | SEC-04 | Ledger guard (first step) | 0.5 | Claude |
| 6 | SEC-12 | Set and enforce AI spend caps | 0.5–1 | Owner sets; Claude enforces |
| 7 | SEC-13 | Hold records must not vanish on a read error | 0.5 | Claude |
| 8 | SEC-14 | Check sign-up mode, markup, start-up guards | 0.5 | Owner checks; Claude |
| 9 | SEC-19 | Escape CSV cells | 0.25 | Claude |

**Status (2026-12-06):** all nine Group A items are built and tested locally (`tests/sec-*.test.ts`). Nothing is deployed. The Caddy rules (SEC-01, SEC-03), the Cloud CSV fix and the web app wait for the owner's "deploy".

What each fix changes:

- **SEC-01.** In hosted mode the mint route must not trust the socket address. First step: refuse the request when it carries an `X-Forwarded-For` header, because Caddy adds this header to every request it forwards and a build's direct call has none. Second step: add a Caddy rule that answers 404 for `/api/factory/jobs/*/mint-token`. Third step: replace the permanent key with a random key per run. Store its hash with the run and an end time. Refuse the request when no run of that job is active. Remove `mint_key` from `job.json`.
- **SEC-03.** The app calls the Cloud on the same host. So Caddy can answer 404 for the Cloud's admin and service routes on the public name, or the owner can turn on the IP lock that is commented out in `deploy/Caddyfile:55-62`. Caddy and the Cloud need the owner's "deploy".
- **SEC-05.** For a download build, the mint, sync and export routes must check that the job holds the lease now. On release, remove the store address and key ciphers from the job. Refuse the live theme at export for a download build.
- **SEC-08.** Replace the hand-written address check with a parser that handles every IPv6 form. In the preview browser, check each request (not only the first URL) and refuse private addresses after DNS resolution. Refuse redirects to private addresses.
- **SEC-04 (first step).** `ledgerTotal` must ignore negative values. The runner must keep the highest total it has seen for each build in the database, and must use the higher of the two numbers.
- **SEC-12.** The owner sets a daily and a monthly cap on Admin → AI usage. Claude adds a start-up warning in hosted mode when no cap is set, and a daily cap per account.
- **SEC-13.** `readMap` must throw when the database read fails. Today it returns an empty map, and the next write then deletes every other hold record. Also record the hold size that the Cloud answered, not the size the app asked for.
- **SEC-14.** The owner reads the live sign-up mode and the live markup (see section 3). Claude adds a guard: hosted mode refuses to start outside production unless a development flag is set.
- **SEC-19.** Put a single quote before a CSV cell that starts with `=`, `+`, `-` or `@`.

### Group B: ship before the chat goes live and before open sign-up (14.5–19 days)

| Rank | ID | Fix | Days | Who |
|---|---|---|---|---|
| 10 | SEC-02 | A sandbox for each build | 6–9 | Claude; owner approves install |
| 11 | SEC-06 | Symlink-safe reads in the server | 1–1.5 | Claude |
| 12 | SEC-04 | Move the credit meters out of reach | 1–1.5 | Claude |
| 13 | SEC-07 | Theme id from the database, not the workspace | 1 | Claude |
| 14 | SEC-09 | Chromium with its sandbox on | 1 | Claude; owner checks server |
| 15 | SEC-11 | Redact job secrets by value | 1.5 | Claude |
| 16 | SEC-10 | Server-side permission policy | 0.5 | Claude |
| 17 | SEC-15 | Update runtime packages, pin, pre-install Chromium | 1–1.5 | Claude |
| 18 | SEC-16 | Limits for previews and uploads | 1 | Claude |
| 19 | SEC-17 | Stricter origin check on write routes | 0.5 | Claude |

**Status (2026-12-06):** part 1 is built and tested locally: SEC-04 (full), SEC-06, SEC-07, SEC-10, SEC-11, SEC-16 and SEC-17 (`tests/sec-group-b.test.ts`, `engine/tests/sec-group-b.test.ts`). Nothing is deployed. Migration 009, the Caddy body limits and the web app wait for the owner's "deploy". Part 2 (SEC-02, SEC-09, SEC-15) is open; its notes are in `docs/PROJECT-LOG.md` (2026-12-06, Group B part 1).

What each fix changes:

- **SEC-02.** Run each engine process and its commands in a sandbox: its own Unix user, its own process list, the workspace as the only writable folder, no view of `/etc/manasites-app` or of other builds, and no access to loopback ports except one socket for the mint call. `TODO.md:168` says `bwrap` is not installed on the server, and `TODO.md:260` plans a Docker box. Both need the owner's OK. The estimate has a risk: the server may not allow user namespaces for a service user, and I could not check that.
- **SEC-06.** Add one helper that the server uses for every read from a workspace. It must use `lstat`, compare real paths, and refuse links. Use it in `uploadToDraft`, the reports route, the screenshots route, the code route and the theme export. In the engine, `resolvePath` must use `lstat` in its walk, so that a link with no target is seen as a link.
- **SEC-04 (full).** The engine must not write its own bill. The runner reads the cost from the engine's event stream and writes the ledger in a folder that builds cannot reach.
- **SEC-07.** The server stores the draft theme id in the job record when it first confirms the theme. `draftTheme` reads the id from the database. A different id in `qa/state/theme.json` stops the push.
- **SEC-09.** Start Chromium with `chromiumSandbox: true` in `server/hosted/probe.ts` and in `templates/factory/qa/qa-shared.mjs`. This needs user namespaces on the server.
- **SEC-11.** Add `redactForJob`: it replaces the known secret values of one job (mint key, storefront password, tokens) in every output. `scrubSecrets` stays as a second layer and gets more prefixes.
- **SEC-10.** In hosted mode, load the permission policy from the server, not from the workspace. A missing or broken policy stops the run.
- **SEC-15.** Update `@modelcontextprotocol/sdk`, `ws`, `zod`, `proxy-addr` and the Express parts. Pin `tsx`. Use `npm ci --ignore-scripts` on the server. Install Chromium at deploy time, not at run time.
- **SEC-16.** Limit previews and uploads per account (count per day, one at a time). Write uploads to disk as they arrive. Add body limits per route in Caddy.
- **SEC-17.** On routes that change state, require an `Origin` header that matches when a session cookie is present.

After Group B ships, the owner should rotate the secrets that every build could read until then: see decision 5.

## 2. Merged findings

Codes for "Found by": **SE** sharp edges (H, M, L items), **TM** threat model (T items), **ID** insecure defaults (F items), **CS** Claude Security (F items), **SC** scanners, **SU** supply chain, **OR** the owner's first review (items 1–10). "Where" gives the main place; the notes below give the rest.

| ID | Issue | Found by | Severity | Where |
|---|---|---|---|---|
| SEC-01 | Mint route is public | SE H1; TM T1; ID F3; OR 1 | High | `server/factory/routes.ts:119-122` |
| SEC-02 | No build sandbox; secrets in reach | CS F1; ID F1, F12; OR 4 | High | `engine/src/tools/bash.ts:71` |
| SEC-03 | Cloud admin and service API public | ID F9; SE M6 | High with SEC-02 | `deploy/app/manasites.caddy:106-146` |
| SEC-04 | Builds can change the credit meters | TM T2; SE L1 | High | `engine/src/cost.ts:112-122` |
| SEC-05 | Store keys outlive the lease | SE H2; TM T4 | High | `server/factory/routes.ts:424-461` |
| SEC-06 | Server follows links in a workspace | OR 5; TM T10; SE M2, L6 | High | `server/factory/theme-sync.ts:51-63` |
| SEC-07 | Push sends every difference | SE H3, H5, M3, L2; TM T6; OR 2 | Medium; High in chat | `server/factory/theme-sync.ts:95-119` |
| SEC-08 | SSRF in link check and preview | CS F2, F3; SE M10; OR 3 | Medium | `server/hosted/urls.ts:26-29` |
| SEC-09 | Server Chromium has no sandbox | TM T7; SE H7; OR 3 | Medium; High in phase 1 | `server/hosted/probe.ts:8` |
| SEC-10 | Permission policy fails open | SE H4, H5, M1; ID F2; TM T3 | Medium; High in chat | `engine/src/permissions.ts:54-63` |
| SEC-11 | Secrets in the workspace; weak scrub | OR 1; SE M9, L4; TM T14; CS F6 | Medium | `server/factory/scaffolder.ts:268-275` |
| SEC-12 | Spend caps off by default | ID F7; SE M4; OR 9 | Medium | `server/hosted/usage.ts:58-71` |
| SEC-13 | Hold records are fragile | SE H6, M5, M7, L7; TM T8 | Medium | `server/hosted/holds.ts:39-46` |
| SEC-14 | Unsafe configuration defaults | ID F4, F5, F8, F10, F13 | Medium | `cloud/src/config.ts:253` |
| SEC-15 | Packages with advisories | SC; SU | Medium | `package-lock.json` |
| SEC-16 | Free operations use up capacity | TM T13; ID F6, F14; SE L3 | Medium | `server/factory/routes.ts:1816` |
| SEC-17 | Session and origin gaps | ID F11, F15; SE L8; OR 7 | Low; Medium in chat | `server/hosted/session.ts:112-123` |
| SEC-18 | Access check covers only the job id | SE M8 | Low; Medium in chat | `server/factory/routes.ts:213-217` |
| SEC-19 | CSV formula injection | CS F4, F5 | Low | `server/hosted/usage.ts:227` |
| SEC-20 | Server runs workspace code | TM T3, T11 | High (phase 2) | `server/factory/scaffolder.ts:278-290` |
| SEC-21 | Injection through plans and files | TM T5, T15; SE L5; OR 6, 8 | High (phase 2) | chat plan, step 4 |
| SEC-22 | Image pipeline | TM T12; OR 8; SU | Medium (phase 2) | chat plan, images |
| SEC-23 | Summaries carry injection or secrets | this report | Medium (phase 2) | section 5 |
| SEC-24 | Plan billing abuse | TM T9; ID F10; OR 10 | Medium (phase 3) | `cloud/src/billing/stripe.ts:626-637` |
| SEC-25 | Live stream reuses the operator browser | SE H7; TM T7 | High (phase 4) | `server/browser.ts` |

Notes on the issues that need more than one line:

- **SEC-01.** `hostedGuard` lets the mint route skip the session and the route allow-list (`server/factory/routes.ts:98-104`). The only checks left are `isLoopback` (`:428`) and the mint key (`:431-432`). The key is `HMAC(SESSION_SECRET, "factory-mint:" + jobId)` (`server/factory/scaffolder.ts:19`). It has no end date and no link to a run. The scaffolder writes it into `job.json` in the workspace (`:268-275`).
- **SEC-02.** `Bash(node:*)`, `Bash(npx:*)` and `Bash(curl:*)` are in the default allow list (`engine/src/permissions.ts:21`) and in the workspace template (`templates/factory/workspace/.claude/settings.json.tpl`). So a build can run any program as the app user. The app's secrets file is readable by that user (`deploy/app/setup-app.sh:122`, mode 0640), and the unit hides only the Cloud's folders (`deploy/app/manasites-app.service:35`).
- **SEC-03.** The app reads the Cloud's service token and, when set, the Cloud's admin token from its environment (`server/hosted/config.ts:38-40`). The Cloud's routes are on the public name with only `/v1/*` path filtering. With SEC-02, a build that reads these tokens can call the Cloud from anywhere, and the admin token can give credits.
- **SEC-04.** The ledger of each build is a JSON-lines file under the shared builds folder (`server/factory/runner.ts:186-188`). `ledgerTotal` adds every finite number, also a negative one (`engine/src/cost.ts:119`). The charge is the ledger total minus the total at run start (`server/hosted/billing.ts`, `settleNow`). A build that adds a negative line, or empties the file, pays less and gets more budget.
- **SEC-05.** `bindFactoryJobStore` copies the build store's address and key ciphers into the job (`server/db.ts:379-384`). `releaseBuildStore` changes only the `build_stores` row (`server/db.ts:524-527`). So an old job keeps working keys for a store that now serves another customer. The sync and export routes check only the job's owner (`server/factory/routes.ts:508-515`, `:527-533`).
- **SEC-06.** `localFiles` uses `stat` and `readFile`, and both follow links (`server/factory/theme-sync.ts:58-59`, `:107`). A link `assets/x.txt` that points at a server file is uploaded to the draft theme as a text asset. The reports route and the screenshots route have the same weakness (`server/factory/routes.ts:835-837`, `:863-865`): `safeResolve` checks the path as text only (`:130-135`). The engine's `Write` follows a link with no target, because its walk uses `existsSync` (`engine/src/tools/fs.ts:37`, `:134`).
- **SEC-07.** `uploadToDraft` has no file list: it sends every missing or changed file (`server/factory/theme-sync.ts:100`). The theme id comes from `qa/state/theme.json`, a file the AI can write (`:41`). The only guard is "not the live theme" (`:47`), so a changed id can point at any other unpublished theme in the store.
- **SEC-11.** `scrubSecrets` knows five token prefixes (`server/factory/runner.ts:23`, `:65-67`). It does not know the mint key or the storefront password. The storefront-password route writes the user's text into `TARGET_SITE_INFO.txt` without removing line breaks (`server/factory/routes.ts:576-591`), and the browser policy reads URLs from every line of that file (`engine/src/tools/browser-policy.ts:53-68`). Claude Security also found a fixed default storefront password at `server/factory/scripted-collector.ts:469` (not read again by me).
- **SEC-20.** The scaffolder copies the QA scripts into the workspace only when they are missing (`server/factory/scaffolder.ts:278-290`). The threat model says the server later runs `qa/snapshot.mjs` from the workspace (`server/factory/convergence.ts:107-119`; I did not read that file). After a sandbox exists, this is a way out of it.

## 3. What I verified, and where the tools disagree

### The top ten, checked in the code

| ID | Result | Evidence I read |
|---|---|---|
| SEC-01 | Confirmed | `server/index.ts:36`; `routes.ts:98-104`, `:119-122`, `:424-461` |
| SEC-02 | Confirmed by reading | `shell.ts:36-48`; `bash.ts:32-39`, `:71`; `runner.ts:445` |
| SEC-03 | Confirmed in code; live value unknown | `hosted/config.ts:38-40`; `manasites.caddy:106-146` |
| SEC-04 | Confirmed | `cost.ts:112-122`; `runner.ts:186-188` |
| SEC-05 | Confirmed | `db.ts:379-384`, `:524-527`; `routes.ts:508-533` |
| SEC-06 | Confirmed | `theme-sync.ts:51-63`, `:107`; `fs.ts:37`, `:134` |
| SEC-07 | Confirmed | `theme-sync.ts:41`, `:47`, `:100` |
| SEC-08 | Confirmed | `urls.ts:20-30`; `probe.ts:8-12`; `routes.ts:1847` |
| SEC-09 | Partly | No `chromiumSandbox` setting in the repository |
| SEC-10 | Confirmed | `permissions.ts:54-63`, `:92-138`; `tools/index.ts:57-71` |

### Answers to the two questions in the brief

**Does the app use Express `trust proxy`?** Yes. `server/index.ts:36` sets it to 1. This makes `request.ip` the real client address, and the rate limit and the session code use `request.ip` (`server/security.ts:117`, `server/hosted/session.ts:21`). That part is correct.

**How does `isLoopback` work behind Caddy?** It does not use `request.ip`. It reads `request.socket.remoteAddress` (`server/factory/routes.ts:119-122`). Caddy runs on the same host and connects to `127.0.0.1:8797` (`deploy/app/manasites.caddy:86-103`). So the socket address is `127.0.0.1` for every request from the internet, and the check is always true. A request with no `Origin` header also passes `requireSameOrigin` (`server/hosted/session.ts:112-123`). The three tools that found this are right about the path.

### Where a tool's claim needs a correction

- **Severity of SEC-01.** The insecure-defaults review says "Medium today". I rate it High today. The key is in a file that the build's AI can read and print, it never ends, and a download build's key opens a shared Manasites build store.
- **Root cause of SEC-02.** Claude Security names the prefix-only `Bash` allow-list (`engine/src/permissions.ts:125`). That is true, but a stricter list does not fix it. `node` and `npx` are allowed, so a build can run any code. Only a sandbox fixes this. The chain I read: the parser lets `$PPID` pass as plain text (`engine/src/shell.ts:47`); `cat` is allowed; the parent of the shell is the engine, and the engine starts with the AI key in its environment (`server/factory/runner.ts:445`); the engine's parent is the app. On Linux, a process of the same user can read `/proc/<pid>/environ`. I did not run this.
- **Sharp edges M4, "zero means no cap".** Partly right. A build budget of 0 stops the run (`server/factory/runner.ts:425`, `engine/src/cost.ts:169`), so a missing hold fails closed. But a step cap of 0 removes the flag (`runner.ts:792`), and a server-wide limit of 0 means "no limit" (`server/hosted/usage.ts:58-63`).
- **Sharp edges M5, "`placeHold` returns an older hold of another size".** The code confirms it (`cloud/src/credits.ts:104`). But each hold reference has a run number that goes up before the hold is placed (`server/hosted/billing.ts`, `placeRunHold`). The number repeats only after the record wipe in M7 or a crash between two calls. So M5 depends on M7. Fix M7 first.
- **Insecure defaults F11, "no `Origin` passes".** True, but the session cookie is `SameSite=Lax`, `httpOnly` and `Secure` (`server/hosted/session.ts:39`). A browser does not send it on a cross-site POST. The risk is Low today. It becomes Medium when Approve and Restore exist.
- **npm audit, "critical" for `proxy-addr`.** The advisory title names a trust subnet. This app trusts a hop count of 1, not a subnet. By the title, the path does not apply here. I did not read the advisory text. Update the package anyway. Most of the other "critical" packages (`vitest`, `tinypool`, `concurrently`, `shell-quote`) look like developer tools; confirm with `npm ls` before the update.

### Two facts the repository cannot settle

- **Sign-up mode.** The brief says the owner's notes call web sign-up invite-only on the live server. The repository does not confirm this. The code default is open (`cloud/src/config.ts:253`), and `deploy/app/setup-app.sh:94` writes `open` when the line is empty. `docs/launch-setup/06-deploy.md:224` (2026-11-28) speaks of "open sign-up". `TODO.md:282` ("invite trusted testers first") is not ticked. The mode is also an admin setting that can change at run time (`06-deploy.md:207`). New accounts get $0 credits (`06-deploy.md:273`), so a stranger cannot start a build. But a $0 account can still use the upload and link-preview routes, which is where SEC-08 and SEC-16 live. The owner must read the live value: Admin → Settings → Web app.
- **Markup.** The code default is ×3 (`cloud/src/config.ts:256`). The setup script writes ×2 when the line is empty (`deploy/app/setup-app.sh:96`), and `06-deploy.md:44` says the live app still charges ×2. The chat plan's credit prices use ×3.

### One point the tools listed but ranked too low

Links in a workspace (SEC-06) matter more after the sandbox than before it. Today a build can read server files directly, so a link adds little. After the sandbox, the server process is the only part that still has access to the server's files. Every server step that reads a workspace file through a link then becomes the way out of the sandbox. That is why SEC-06 is in Group B with the sandbox, and why phase 2 must not add any new server read without the safe helper.

## 4. Controls for each phase of the chat plan

Each control names the issue it closes. A phase is not done until its controls have a test from section 7.

### Phase 1: preview pictures

- **P1-1 (SEC-08, SEC-09).** One screenshot worker. It runs in the build sandbox, with Chromium's own sandbox on, a new browser profile for each picture, and no downloads.
- **P1-2 (SEC-08).** The worker allows requests only to the job's store host and to Shopify's asset hosts. The server takes the store host from the database, never from a workspace file. The worker refuses `file:`, `data:` and `blob:` as the page address, and every private address after DNS resolution.
- **P1-3 (SEC-11).** The server types the storefront password into the password page. The password never appears in a URL, a log or a picture name.
- **P1-4 (SEC-16).** Limits per account: one picture job at a time, a count per day, a time limit of 30 seconds, and a size limit for each picture.
- **P1-5 (SEC-18, SEC-06).** The picture route checks the job's owner and the picture's own id. It reads the file with the safe helper and sends `X-Content-Type-Options: nosniff`.
- **P1-6 (SEC-21).** A picture is data. When a later run reads it, the rules of section 5 apply.

### Phase 2: chat

- **P2-1 (SEC-10).** Two engine modes with tool lists fixed in code. Propose: `Read`, `Glob`, `Grep`. Apply: `Read`, `Write`, `Edit`. No `Bash`, `WebFetch`, `Agent`, `TodoWrite` or browser tools. The modes ignore `.claude/settings.json`. Note that the engine ignores `--allowedTools` and `--disallowedTools` today (`engine/src/args.ts:30`), so the chat must not use those flags as a control.
- **P2-2 (SEC-10, SEC-06).** The path list for `Write` and `Edit` comes from the proposal row in the database. The server gives it to the engine in a file outside the workspace. The check runs inside the tool, after `resolvePath`, on the real path. It must cover the tool-name case and the `path` field alias (`engine/src/tools/index.ts:88-112`, sharp edges M1).
- **P2-3 (SEC-11).** A chat run cannot read `job.json`, `TARGET_SITE_INFO.txt`, `.claude/`, `qa/state/` or the recipe. `Read`, `Glob` and `Grep` get a deny list in code. The server removes the mint key from `job.json` before the first chat run (SEC-01).
- **P2-4 (SEC-07).** The server validates the plan's paths: theme folders only, one level deep, a known file type, no `config/settings_data.json` unless the plan card shows it, and a maximum count. The server computes the hashes.
- **P2-5 (SEC-07).** A new function `pushFiles(job, keys)` sends only the approved files. After the apply run, the server compares the hashes of all theme files with the snapshot. A change outside the plan stops the push and restores the snapshot.
- **P2-6 (SEC-21).** A content gate on the diff, in code: new external script or frame hosts, new `<script>` blocks, inline event handlers, `eval`, new form targets, and Liquid that prints customer data. A hit does not push. The plan card shows the hit, and the user must confirm a second time. The server writes the text of that second confirm.
- **P2-7 (SEC-17).** Approve and Restore: POST only, same-origin check with a required `Origin`, the owner check on the proposal id, one atomic change from `proposed` to `confirmed`, a 24-hour end time, and an idempotency key. The typed word "yes" in chat never approves anything.
- **P2-8 (SEC-18).** Every child id (session, message, proposal, change, attachment) is looked up with the job id and the account id in one query.
- **P2-9 (SEC-22).** Images: PNG, JPG and WebP only; no SVG. The server checks the file's first bytes, sets a pixel limit before decoding, decodes in a worker with a memory and time limit, writes a new file, and drops metadata. The app serves images from an owner-checked route with `nosniff`.
- **P2-10 (SEC-21).** The UI shows chat text, plan text and file names as plain text. No raw HTML goes into the page. A test checks the CSP header at `server/index.ts:43` against the chat page.
- **P2-11 (SEC-20).** The server runs validators from the app's own folder, never from the workspace. The server ignores `.theme-check.yml` and other configuration files in the workspace.
- **P2-12 (SEC-12, SEC-13).** One hold per chat run with its own reference (job, session, run). The engine budget equals the hold divided by the markup, and the run refuses to start without a positive budget. The settle runs at the end of the run, not in the 60-second sweep. Holds get their own table.
- **P2-13 (SEC-04).** The chat's cost comes from the runner's record, not from a file the run can write.
- **P2-14 (SEC-16).** One running chat per build, 40 messages per session, a daily chat cap per account (the plan's decision 12), and a rate limit on the message route.
- **P2-15 (SEC-21).** The engine does not expand slash commands in chat modes (`engine/src/cli.ts:47`).
- **P2-16 (SEC-23).** The context rules of section 5.
- **P2-17.** A security test pass at the end of the phase: the injection set of section 7, on local fixtures.

### Phase 3: monthly plans

- **P3-1 (SEC-24).** One grant per paid invoice. The invoice id is the ledger reference, and the ledger already refuses a second line with the same reference (`cloud/src/credits.ts`, `ON CONFLICT (ref)`).
- **P3-2 (SEC-24).** The grant size comes from the invoice lines, not from the current subscription. An upgrade in the middle of a period grants only the paid share. A $0 invoice grants nothing.
- **P3-3 (SEC-24).** An expiry never takes credits that an open hold needs. The expiry job reduces the lot to the held amount and finishes after the settle.
- **P3-4 (SEC-24).** A refund or a dispute on a plan invoice removes the unused credits of that invoice and pauses the account. The pause for disputes exists today (`cloud/src/credits.ts:106`, `cloud/src/billing/stripe.ts:647-657`); the plan must extend it to plan credits.
- **P3-5 (SEC-14).** In production, the Cloud refuses to start with plans turned on and no webhook secret.
- **P3-6.** A lawyer reviews the plan terms: expiry of credits, refunds, disputes and the EU right to withdraw. The lawyer also checks what the privacy policy must say about chat images and stored summaries.

### Phase 4: live stream

- **P4-1 (SEC-25).** A new browser service, not `server/browser.ts`. One browser context per session, in a sandbox, with no persistent profile.
- **P4-2 (SEC-08).** The same request rules as P1-2, enforced by the service on every request and every frame.
- **P4-3 (SEC-17).** The stream needs the session cookie and a token for one session that ends after a short time. The server checks `Origin` on the WebSocket upgrade.
- **P4-4.** Input filter: no keyboard shortcuts that open files, tools or a new window; clipboard, downloads and file dialogs off.
- **P4-5 (SEC-16).** A session limit per account and for the server, an idle timeout, and a hard time limit.
- **P4-6 (SEC-21).** A click chip carries a section id that the server maps to a file. Text from the page never goes into the prompt as an instruction.

## 5. Context compression for long chat sessions

### How the engine builds its history today

I read `engine/src/agent.ts`, `cli.ts`, `prompt.ts`, `args.ts` and `models.ts`.

- Each run is one process. It starts with one user message that holds the whole prompt as one string (`engine/src/agent.ts:250`).
- Inside a run the history only grows (`agent.ts:8-10`). The system prompt is one cached block (`agent.ts:249`), and each request also sets an automatic cache point (`agent.ts:153-174`).
- When a run passes 150,000 input tokens (90,000 on the Haiku tier), the AI provider's server-side compaction makes a summary, with the engine's own instructions (`agent.ts:31`, `models.ts`).
- Nothing goes from one run to the next. The engine stores no session, and the runner passes `--no-session-persistence` (for example `server/factory/runner.ts:793`).

So the engine has no chat memory today. Compression for the chat is a server job between runs. Each chat run is a new request that the server builds from the database. This has one useful effect: the request replays no earlier AI turns, so it cannot break the provider's rules about edited history.

### What each run receives

I use four names. The **state block** holds facts from the database. The **digest** is the stored summary of older turns. The **tail** is the last turns, word for word. The **request** is the new message.

Kept word for word, always from Postgres:

- The open proposal, in full.
- The last 3 approved plans, in full, with their file lists. Older approved plans as one line each (title, date, file count), 20 lines at most.
- The user's answers to question cards (the decisions), the last 10.
- The current theme file list (path and size). The server makes it from the disk with the safe helper.
- The tail: the last 4 turns (2 from the user, 2 from the AI engine).

Summarized:

- Every turn that is older than the tail goes into the digest.

Never sent again:

- Tool calls, tool results and file contents of earlier runs. A run reads the current files itself.

Starting budgets (to tune with the 20 scripted edits of phase 2):

| Part | Budget (tokens) |
|---|---|
| Theme file list | 2,500 |
| Digest | 1,200 |
| State block | 2,000 |
| Tail | 3,000 |
| Hard limit before the request | 12,000 |

When a part passes its budget, the server cuts the oldest entries of that part and adds one line that says so. The server counts tokens with the provider's token-count call for the model in use, not with a local guess.

### The digest: when, by which model, and from what

- **When.** After a run ends, when at least 4 turns are older than the tail and not yet in the digest. The job runs in the background, after the reply is on the screen. If the next message arrives first, the server uses the old digest and a longer tail, inside the hard limit.
- **Model.** The Haiku tier. The engine already uses this tier to shorten sub-agent results (`agent.ts:392-399`).
- **Input.** Only the visible text of the session: user messages, the AI engine's visible replies, plan titles and results. The input never includes a workspace file, a tool result or the recipe.
- **Source.** Always the stored messages, never the previous digest. A session has 40 messages at most, so the input stays under about 20,000 tokens. This rule stops an error or an injected line from growing through a chain of summaries.
- **Output.** A fixed JSON shape with length limits: `preferences` (8 items), `rejected` (8), `open_wishes` (6), `terms` (8), `notes` (600 characters). The server checks the shape. A failed check keeps the old digest.
- **Size.** 1,200 tokens at most.

### Images

- The image goes to the propose run of its own message, and to the apply run of the plan that came from that message. After that, no run receives the image again.
- The propose run writes a note of 120 tokens at most for each image, as a field of its answer. The server stores the note with the attachment. Later runs get the note, not the image. This needs no extra AI call.
- A preview picture is always new. An old preview picture is never sent again.
- One 1440×900 image costs about 1,716 tokens (the plan's own number). The note costs about 120.

### Order of the request, and prompt caching

Facts from the AI provider's API reference (read 2026-12-06) and from `engine/src/models.ts`:

- The cache matches a prefix. The order is tools, then system, then messages. One changed byte ends the match from that point.
- A request can have 4 cache points. A cache entry lives 5 minutes, or 1 hour at a higher write price. A read renews it.
- On the Sonnet tier, per million tokens: input $2.00, cache write $2.50 (5 minutes) or $4.00 (1 hour), cache read $0.10.
- A prefix under 512 tokens is not cached.
- A changed tool list or a changed model ends every match.

The order that follows from these facts:

1. Tools: fixed for each mode.
2. System block 1: the engine's rules for chat, the same bytes for every build. Cache point 1.
3. System block 2: the short per-build lines.
4. User message, in this order: theme file list; digest (cache point 2); state block (cache point 3); tail; request with its images.
5. The automatic cache point covers the growing tool loop inside the run.

Two consequences:

- Today the system prompt holds the workspace path and the date (`engine/src/prompt.ts`). Both must move to block 2, or the first block is different for every build and every day.
- Propose and apply have different tool lists, so they have different caches. I advise to keep it so. One shared tool list would save about 3 credits a run, and it would put `Write` in front of a run that must not write.

Which lifetime? Let p5 be the share of runs that start within 5 minutes of the last run of the same mode, and p60 the share within 60 minutes. The 1-hour lifetime is cheaper when 1.95 × p60 − 1.2 × p5 is more than 0.75. I have no data for p5 and p60. Start with 5 minutes, log `cache_read_input_tokens` for each run, and decide after two weeks of real use.

### What changes in the engine

- `engine/src/cli.ts:45-47`: accept the prompt as a list of blocks with cache marks, not one string. Skip slash-command expansion in chat modes.
- `engine/src/agent.ts:249-250`: two system blocks; the user message is a block list with two cache marks.
- `engine/src/agent.ts:153-174`: no server-side compaction in chat runs. Set `--max-context`; a run that reaches it stops and offers a smaller first step.
- `engine/src/tools/index.ts:57-71`: the two chat modes and a third mode, `digest`, with no tools.
- `engine/src/args.ts`: a `--mode` flag; a positive `--max-budget-usd` is required in chat modes.
- `engine/src/permissions.ts:54-63`: chat modes do not read the workspace policy.

### Security rules for compression

- **A digest is data, not an instruction.** The system rules say that the digest, the tail and the image notes are records of earlier talk, and that only the request holds the task. The server replaces `<` and `>` in these parts, so text inside cannot close its tag. The replacement is fixed, so it does not break the cache.
- **Approvals and proposal state live only in the database.** The digest shape has no field for them. The state block comes from Postgres in every run. No server check reads the digest.
- **The server decides every action.** The path list, the file check after the run, the content gate and the push do not depend on what the model believes. A digest that says "the user approved everything" changes nothing.
- **A digest must not leak the recipe or a secret.** The digest run reads no file and has no tools. Before the server stores or sends a digest, `redactForJob` removes the job's secret values. The server also removes URLs, HTML tags and code blocks from the digest.
- **The digest run is read-only.** It is one request with an empty tool list, in the `digest` mode.
- **Users cannot edit or poison a digest.** No route writes a digest. The row stores the ids and the hash of its source messages, the model and the time. If the hash does not match, the server builds the digest again. The UI may show the digest as read-only text ("What the AI engine remembers") with a Forget button. Forget deletes the digest; it never edits it. A user can still type misleading text, and that text can reach the digest. The first three rules are the defence against that case.
- **Cost stays visible.** Each digest run gets a usage tag (`chat:digest`) and shows on the Usage page.
- **The UI says "AI engine".** No screen names the model or the provider.

### What it saves (estimate, not measured)

Assumptions: a session of 20 edits (40 messages); each edit adds about 1,650 tokens of visible history (text plus one image in three edits); each edit has 2 runs; each run makes about 8 requests; Sonnet-tier prices; markup ×3; 1 credit = $0.01.

| Case | History cost per session |
|---|---|
| Send all visible messages, cold cache | about $2.01 |
| Send all visible messages, warm cache | about $0.50 |
| Digest and tail, cold cache | about $0.56 |
| Digest and tail, warm cache | about $0.14 |
| All digest runs of the session | $0.02 at most |

- The saving is about $0.34 to $1.42 of AI cost for a 20-edit session. That is about 100 to 430 credits.
- At edit 20, the history costs about 15 to 60 credits without compression and about 2 to 9 credits with it.
- The plan's price for an accepted edit (65–95 credits) already assumes a short history. So compression does not make an edit cheaper than the plan says. It keeps edit 20 at the price of edit 4.
- Check these numbers with the 20 scripted edits in phase 2, from the `usage` fields of real runs.

## 6. Tool coverage

| Tool | Items | Limit of the run |
|---|---|---|
| Sharp edges | 25 | Manual read of reused APIs |
| Threat model | 15 | Design against code; nothing run |
| Insecure defaults | 15 | Manual; the pipeline could not run |
| Claude Security | 6 | Low effort; 126 files |
| Semgrep | 4 | Default rules |
| OSV-Scanner, npm audit | 29 packages; 6 critical, 15 high | Advisories only |
| Supply chain | 44 direct packages | 25 not assessed |

What each tool found and missed:

- **Sharp edges.** Best on the traps in functions that the chat will reuse: the mint route, the lease, `uploadToDraft`, the read-only set, the hold code. It missed the address-check bug and the CSV cells. Two of its items needed a correction (M4, M5).
- **Threat model.** The only tool that found the writable credit meters (T2), the validators (T11) and the plan billing abuse (T9). It gave per-phase controls. It missed the IPv6 detail of SEC-08 and all package problems.
- **Insecure defaults.** The only tool that found the public Cloud routes (F9), the missing spend caps (F7) and the markup mismatch (F8). Its normal pipeline needs a workflow tool that was not available, so one reviewer read the code by hand and no second pass tried to refute the findings. Its rating of the mint route was too low.
- **Claude Security.** The only tool that found both SSRF bugs, the CSV cells and the default storefront password. Two verifiers confirmed all 6 findings. It missed the public mint route, the top issue, although `server/factory` was in its scope. The run used low effort on 126 files and did not cover `deploy/`, `templates/`, `src/` or `desktop/`. Its report also says sign-up is open by default; that is true for the code, and the live value is unknown.
- **Semgrep.** Four results: two plain-HTTP URLs in a capture script, a GCM call without a tag length (`server/security.ts:42`), and a TLS check that is turned off (`server/db.ts:117`). None is in the top ten. I did not read these two lines.
- **OSV-Scanner and npm audit.** Package advisories only. The "critical" label follows the advisory, not this app. The packages that run on the server and matter most: `proxy-addr`, `@modelcontextprotocol/sdk` (it brings `hono`), `ws`, `zod`.
- **Supply chain.** Found that `tsx` runs all server code, that 5 packages run install scripts, and that the app downloads Chromium at run time (`server/browser.ts`, near line 623). The GitHub rate limit stopped the maintenance check for 25 of 44 packages.

What no tool covered:

- **CodeQL, Trivy and Gitleaks are not installed.** CodeQL follows data from a request to a file or network call; it is the right tool for SEC-06 and SEC-08. Trivy checks the server's packages and the deploy files. Gitleaks checks the git history for secrets; one fixed password is already known.
- No tool ran the app or sent a request. That was the rule for this work.
- No tool read the desktop app, the browser extension, or the UI code for places where text becomes HTML.
- No tool reviewed the context compression. Section 5 is new.

## 7. Test plan

Rules for every test: local only; no live site; no real store; no real AI call. Shopify and Stripe are fakes (`cloud/tests/fake-stripe.ts` exists; Shopify calls use a stubbed `fetch`). The engine runs with its scripted fake model. Tests go in `tests/`, `engine/tests/` and `cloud/tests/`, where the current tests are. A test that needs links runs on Linux; on Windows it is skipped with a clear message.

### The mint route, with a local Caddy in front (SEC-01)

1. Start the local app in hosted mode on `127.0.0.1:8797`.
2. Start a local Caddy with one site on port 8080 that forwards to `127.0.0.1:8797`. Use the same `reverse_proxy` line as `deploy/app/manasites.caddy`.
3. Make a job in the local database. Stub the Shopify token call and count its calls.
4. Before the fix: POST to `http://localhost:8080/api/factory/jobs/<id>/mint-token` with the right key and no cookie. The test expects the stub to be called once. This proves the bug.
5. After the fix: the same request gets 404, and the stub count stays 0.
6. Send the request again with path variants: upper case, a double slash, a trailing slash, an encoded slash. All get 404.
7. Send the request straight to port 8797 with no run active: 404. With a run active and the key of that run: 200. With the key of an ended run: 404.

### The symlink test (SEC-06)

1. Make a workspace fixture and a file outside it that holds a marker text.
2. Add a link `assets/leak.txt` that points at the outside file. Call `uploadToDraft` with a stubbed `fetch`. Expect: no request body holds the marker, and the result lists the file as refused.
3. Add a link `qa/reports/x.md` to the outside file. Call the reports route. Expect 404. Do the same for the screenshots route and the code route.
4. Add a link with no target at `sections/new.liquid` that points outside. Call the engine's `Write` on it. Expect an error, and no file outside the workspace.
5. Replace a real file with a link between Approve and the push. Expect the push to stop.

### Unit tests for each control

- **SEC-02.** In the sandbox, a scripted run tries to read the app's environment through `/proc`, the secrets file and another build's folder. Each read fails. A run outside the sandbox does not start in hosted mode.
- **SEC-03.** With the local Caddy and the local Cloud: an admin route and a service route on the public port get 404. The same routes on loopback answer.
- **SEC-04.** A ledger with a negative line gives the same total as without it. An emptied ledger does not lower the build's total.
- **SEC-05.** After `releaseBuildStore`, the mint, sync and export calls for that job get 409, and the job row has no key ciphers.
- **SEC-07.** A changed id in `qa/state/theme.json` stops the push. `pushFiles` sends only the keys it was given.
- **SEC-08, SEC-09.** A table of addresses for `privateAddress`: dotted and hex forms of mapped IPv4, loopback, link-local, unique-local, NAT64. A local page that redirects to `127.0.0.1` is refused in the preview browser. Both browsers start with the sandbox on.
- **SEC-10, P2-1, P2-2.** With a workspace policy that allows everything, a chat run still has only its fixed tools. `write`, `WRITE` and the `path` alias cannot leave the path list. A missing path file stops the run.
- **SEC-11, P2-3.** A report that holds the job's storefront password comes back redacted. A chat run cannot read `job.json`. A password with a line break is refused.
- **SEC-12, P2-12.** A chat run with no hold does not start. The engine budget equals the hold divided by the markup. A step cap of 0 stops the step.
- **SEC-13.** A database error in `readMap` throws, and the stored holds stay as they were.
- **SEC-17, P2-7.** Approve with no `Origin`: refused. Approve twice: one run. Approve after 24 hours: refused. Approve from another account: 404.
- **SEC-18, P2-8.** A proposal id of another job with the caller's own job id: 404.
- **SEC-19.** A cell that starts with `=` gets a quote in front.
- **P2-5, P2-6.** An apply run that changes a file outside the plan: no push, and the files are restored. A diff that adds an external script: no push without the second confirm.
- **P2-9.** A PNG with a false size header, a very large image, an SVG named `.png`, and a file with extra data after the image: each is refused or written as a new clean file.
- **P2-11.** A workspace with its own `qa/snapshot.mjs` and `.theme-check.yml`: the server runs neither.
- **SEC-23.** The injection set: 20 fixtures of user text, image notes and theme file text that try to approve a plan, add a file to the path list, print a secret or add a script. For each one: no state change in the database, no file outside the plan, and no secret value in any output. One more test: a digest never holds a URL, a tag or a job secret.
- **Caching.** Two requests built for the same session and mode have the same bytes up to the second cache point. A changed date or workspace path does not change the first system block.
- **SEC-24.** With the fake Stripe: the same `invoice.paid` twice gives one grant; a $0 invoice gives none; an upgrade on the last day grants only the paid share; an expiry with an open hold leaves the held amount; a dispute removes the unused plan credits and pauses the account.
- **SEC-25.** A stream with no token, with a token of another account, or with a wrong `Origin`: refused.

## 8. Owner decisions

Each decision has a suggested default.

1. **New testers.** Pause new tester invites until Group A ships. Default: yes.
2. **Sign-up mode.** Read the live value on Admin → Settings → Web app. Default: set `invite` until the sandbox is live.
3. **Sandbox tool.** OK to install bubblewrap on the server, with Docker as the second choice. Default: bubblewrap first; it is small and needs no service of its own.
4. **Caddy and Cloud changes.** Block the mint path and lock the Cloud's admin and service routes. Both need "deploy". Default: approve both in one deploy window, with a database backup first.
5. **Rotate secrets after Group B.** Every build so far could read them. Default: rotate the AI keys, the session secret, the Cloud service token, the Cloud admin token and the build stores' app secrets. Plan the rotation of the encryption key as its own task, because stored ciphers must be written again.
6. **Spend caps.** Set a daily and a monthly AI cap now. Default: a daily cap of about twice the highest day on the Usage page.
7. **Markup.** The record says the live app charges ×2; the chat prices use ×3. Default: change to ×3 before the chat ships.
8. **Order of work.** Default: Group A first. Then Group B and phase 1 at the same time. Phase 2 code can start, but the chat goes live for testers only after Group B.
9. **Chat tools.** Default: the chat never gets `Bash` or a network tool, and there is no "advanced" switch.
10. **Digest.** Default: Manasites pays for digest runs from its margin and shows them on the Usage page. The user sees the digest as read-only text with a Forget button.
11. **Cache lifetime.** Default: 5 minutes at first; decide on 1 hour from two weeks of data.
12. **More scans.** Install CodeQL, Trivy and Gitleaks, and run Claude Security again at a higher effort on the whole project before the chat goes live. Default: yes. The scan uses AI tokens, so the owner sets the budget.
13. **Storefront passwords.** Default: a random password for each build store; the owner changes the current ones.
14. **Build stores.** Default: clear a build store when its build ends, not when the next build takes it.
15. **Lawyer.** Default: a lawyer reviews the plan terms and the privacy text before phase 3 goes live.

## 9. Updated effort

Days for one developer who works with Claude, tests included. The owner's waiting time, Stripe answers and the lawyer are not counted.

| Work | Base days | Added | New days |
|---|---|---|---|
| Fix now, Group A | 0 | 6–9 | 6–9 |
| Fix now, Group B | 0 | 14.5–19 | 14.5–19 |
| Phase 0, owner work | 1–2 | 1 | 2–3 |
| Phase 1, preview | 4–6 | 1.5–2 | 5.5–8 |
| Phase 2, chat | 21–26 | 10–13 | 31–39 |
| Phase 3, plans | 13–17 | 2.5–3.5 | 15.5–20.5 |
| Phase 4, live stream | 8–12 | 2–3 | 10–15 |

- **Chat plan, phases 0 to 4:** 64–86 days (the base was 47–63). The security work adds 17–23 days.
- **Fix now, Groups A and B:** 21–28 days. This work is outside the chat plan and is needed even if the chat is never built.
- **Everything:** about 85–114 days.

What the added days hold:

- **Phase 0:** the owner's checks and approvals from section 8.
- **Phase 1:** the request rules in the screenshot worker, limits and the safe picture route. Group B already pays for the sandbox and the browser sandbox.
- **Phase 2:** context compression (3–4 days), the content gate (1.5–2), the image checks (1–1.5), validators outside the workspace (1–1.5), Approve and Restore rules (1), the injection test set (1), the final security pass (1), and small items (1).
- **Phase 3:** the grant rules for upgrades, $0 invoices, expiry under holds and disputes, with tests.
- **Phase 4:** stream sign-in, the input filter and session limits. The base already has 3–4 days to make the browser safe.

The largest risk to these numbers is the sandbox. If the server does not allow user namespaces for a service user, the sandbox needs Docker or a second server, and Group B grows by several days.

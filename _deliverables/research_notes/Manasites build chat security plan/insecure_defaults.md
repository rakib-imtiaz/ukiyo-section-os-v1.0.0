# Insecure defaults review: Manasites (read-only, 2026-12-05)

Method note. The skill `insecure-defaults:audit` asked for a `Workflow` tool (`insecure-defaults:audit-pipeline`). That tool was not available in this session. The reference corpus was present (6 category files). I did the review by hand with the same categories: fail-open security, fallback secrets, default credentials, debug features, permissive access. I read code only. I did not open any real `.env` file, did not run the app, and did not connect to any server. I quote no secret values. This is a manual review, not a full pipeline run, so absence of a finding is not proof of absence.

Scope read: `cloud/src/` (config, auth, web, mailer, middleware, billing, webhooks, rate-limit, index), `server/` (config, index, security, hosted/*, factory/routes, scaffolder, runner, local-reference), `engine/src/` (permissions, tools/bash, tools/fs, tools/web, env-names), `deploy/` (Caddyfile, systemd units, cloud.env.example, setup scripts, `deploy/app/*`), `docs/HOSTED.md`, and the chat plan.

Legend. "Today" = a risk with the app as it runs now. "Chat" = a risk that starts, or gets worse, when the build chat, AI apply runs, server screenshots or monthly plans ship.

---

## Findings

### F1. AI runs are not sandboxed, and server secrets are in reach (HIGH, today and worse with chat)
- File: `server/factory/runner.ts:433-470` (engine spawned as a child of the app server, no `bwrap`); `deploy/app/manasites-app.service:25-35`; `deploy/app/setup-app.sh:104,122` (app.env written `root:manasites-app 0640`); `engine/src/tools/bash.ts:32-39,71`; `docs/HOSTED.md:273-274`.
- Default: the model's Bash tool runs as the same OS user as the app server (`manasites-app`), with no namespace sandbox. `bwrap` is used only to build a customer's JS project (`server/factory/local-reference.ts:284-311`), not for AI runs. The env file is group-readable by that user. `commandEnv` removes `ANTHROPIC_`, `OPENROUTER_`, `MANASITES_` variables from the command's own environment, but it cannot hide files or `/proc` of a same-user process. The unit has no `ProtectProc=invisible` or `InaccessiblePaths` for `/etc/manasites-app`.
- Failure scenario: a build page, a customer React file or (with chat) a chat message or a scanned Shopify page holds a prompt injection. The model runs `cat /etc/manasites-app/app.env` (`Bash(cat:*)` has no path limit; only `cd` and redirects are confined, `permissions.ts:119-135`) or reads a parent process environment. It then sends the data out with `Bash(curl:*)` or `node -e`. That gives the database URL, `APP_ENCRYPTION_KEY` (decrypts every stored Shopify key), the service token, the engine API key, and `MANASITES_CLOUD_ADMIN_TOKEN` if set. `docs/HOSTED.md:273` already says "hosted mode is for trusted testers only" until sandboxes exist.
- Fix: run each AI session inside the same `bwrap` profile (no network except the model API host through a proxy, secrets hidden, only the build folder writable). Set app.env to `root:root 0600` (systemd reads it as root, so the app user does not need it). Add `ProtectProc=invisible`, `InaccessiblePaths=/etc/manasites-app`, and unset `MANASITES_CLOUD_ADMIN_TOKEN` from the app env (see F9).
- Matters: today (open sign-up gives any email a build slot) and more with chat (more untrusted text per run, more runs).

### F2. The permission policy fails open and lives in a file the AI can write (HIGH, chat)
- File: `engine/src/permissions.ts:21,54-63`; `engine/src/cli.ts:85`; `templates/factory/workspace/.claude/settings.json.tpl`.
- Default: `loadPermissions()` reads `<workspace>/.claude/settings.json`. If the file is missing, unreadable or malformed, the engine falls back to `DEFAULT_ALLOW`, which includes `Edit`, `Write`, `Bash(node:*)`, `Bash(npx:*)`, `Bash(npm install:*)`, `Bash(curl:*)`. There is no READ_ONLY mode for a whole run. The only read-only tool set is the `Explore` sub-agent (`engine/src/tools/index.ts:57`). The Write/Edit tools check the project folder boundary only (`tools/fs.ts:27-43`), so a run can edit `.claude/settings.json` and widen the next run.
- Failure scenario: the chat "plan" run is meant to be read-only. If the plan run reuses this loader, a bad or missing settings file gives it write and shell rights. A run that was allowed to write can also rewrite its own policy file for later runs, so "propose, then approve, then apply" does not hold.
- Fix: pass the permission set to the engine from the server (CLI argument or env), not from the workspace file. Add an explicit `readOnly` profile: tools `Read`, `Glob`, `Grep` only, no Bash, no Write. Make "no settings found" mean "deny all", not "allow defaults". Refuse Write/Edit on `.claude/**` and `job.json`. Apply writes in a separate run that starts only after the approval record exists.
- Matters: only after the chat ships. Today the policy is the single build recipe, which is meant to write.

### F3. "Localhost-only" checks do not hold behind Caddy; the token mint skips session auth (MEDIUM today, HIGH with chat)
- File: `server/factory/routes.ts:99-105` (hostedGuard lets `MINT_PATH` skip `requireHostedAccount`), `:119-126` (`isLoopback` reads `socket.remoteAddress`), `:428-432`; `server/factory/scaffolder.ts:19,274` (mint key = `hmac('factory-mint:'+jobId)`, written to `job.json` in the workspace).
- Default: in production Caddy connects from `127.0.0.1`, so every public request has a loopback socket address. The only real gate on `POST /api/factory/jobs/:id/mint-token` is the per-job mint key. That key never expires, is derived from `SESSION_SECRET`, and sits in `job.json` where the AI can read it.
- Failure scenario: anyone who obtains one job's mint key (a leaked workspace zip, an AI run that prints `job.json`, a screenshot of a log) can call `https://app.manasites.com/api/factory/jobs/<id>/mint-token` from the internet and get a live Shopify Admin token for the customer's store. With chat, a read-only "plan" run can read `job.json` and mint a write token, which skips the approval step.
- Fix: make the mint route require the job's account session, or listen on a second loopback-only port/Unix socket that Caddy never proxies. Make the key short-lived and bound to a run id. Keep it out of files the model can read; pass it in the command environment only for the apply phase. Test that `/mint-token` returns 404 through Caddy.
- Matters: today for leaked keys; for chat, the read-only/apply split depends on it.

### F4. One switch (`NODE_ENV`) decides every safe default (MEDIUM, today)
- File: `cloud/src/config.ts:207`; `cloud/src/index.ts:16-19`; `cloud/src/mailer.ts:10-15`; `cloud/src/billing/stripe.ts:124`; `server/config.ts:9,13,100,112,127,136`; `server/hosted/session.ts:29`.
- Default: production is `env.NODE_ENV === 'production'`. If it is anything else: the Cloud prints every sign-in code to stdout (journal), prints the admin token at start, auto-generates the signing key/pepper/admin token on disk, accepts Stripe/Lemon Squeezy test-mode events, and skips the mail-key requirement. The app's `FACTORY_ENABLED`, `TERMINAL_ENABLED`, `BROWSER_ENABLED` default to `true` (the last two stay off when `MANASITES_HOSTED=1`; the loopback check is the F3 problem). Both systemd units set `NODE_ENV=production` and `cloud.env` repeats it, so a current deploy is covered.
- Failure scenario: a new unit file, a Docker run, a test server copy or a manual `node` start without `NODE_ENV` runs with dev rules on a public host. Codes in logs mean anyone who reads the journal can sign in as any user.
- Fix: refuse to start when the bind host is not loopback and `NODE_ENV` is not `production`, or when `CLOUD_HOST`/`HOST` is public and the dev branch would run. Add a deploy check that greps the running unit's environment.
- Matters: today.

### F5. Open web sign-up is the default (MEDIUM, today)
- File: `cloud/src/config.ts:253` (`CLOUD_WEB_SIGNUP` default `open`); `deploy/app/setup-app.sh:94`.
- Default: any email that proves ownership creates a web account. Sign-up credits default to $0 (`config.ts:254`).
- Failure scenario: with no credit, an account can still upload up to 200 MB (`server/factory/routes.ts:1816`, Caddy `manasites.caddy:134`), start link previews (server-side fetch, DNS-rebinding gap noted in `docs/HOSTED.md:273`), and use any free quota the plans add later. With a free chat or a free plan tier, bots can farm credits.
- Fix: default to `invite`, and make `open` an explicit choice. Require a held credit before any upload, link preview or chat run.
- Matters: today (small), more once plans or free credits exist.

### F6. No cost-aware rate or concurrency limits on hosted routes; the limiter resets on restart (MEDIUM, chat)
- File: `server/factory/routes.ts:210` (`rateLimit(300)` per account per minute for the whole factory router); `server/hosted/routes.ts` (no `rateLimit`); `server/security.ts:114-133` (in-memory); `cloud/src/rate-limit.ts:1-3` (in-memory); `server/hosted/build-slots.ts` (limits only builds).
- Default: 300 requests/min/account for all factory routes. No per-run, per-message or per-screenshot limit. Per-build budget default $10, cap $500 (`server/hosted/config.ts:33,43`). The Cloud and app limiters live in process memory, so a restart clears them.
- Failure scenario: a chat message starts an AI run. One account can post many messages in parallel, each with its own run, until credits run out. A bot or a script that never reads the answer still starts runs. Server screenshots use a headless browser (memory heavy); 300/min can exhaust the 5 GB `MemoryMax`.
- Fix: a separate limiter for chat and screenshots (messages/min, one live run per build, max runs per account), enforced before the credit hold. Hold credits before spawn (as `placeRunHold` does for builds). Put the screenshot browser behind a small queue with a hard concurrency cap and a timeout.
- Matters: only after the chat ships.

### F7. Server-wide AI spend caps are off unless someone sets them (MEDIUM, today and chat)
- File: `server/hosted/usage.ts:57-70` (`MANASITES_AI_DAILY_CAP_USD` / `MONTHLY` unset gives `null`, meaning no limit).
- Default: no daily or monthly ceiling. The only brakes are each account's credit balance and the per-build budget.
- Failure scenario: a pricing error (see F8), a credit bug, a refund race or a monthly plan that grants credits that cost more than they sell for can burn the engine key without a stop. With plans, a bug in renewal could grant credits every day.
- Fix: set a non-null default cap at install (setup script writes both lines) and warn at start when both are empty. Route chat runs through the same `assertSpendAllowed` check.
- Matters: today, and more with plans.

### F8. Credit markup: the live default may not be the one in the plan (MEDIUM, today)
- File: `cloud/src/config.ts:255-256` (code default ×3, range 1 to 20); `deploy/app/setup-app.sh:96` (writes `CLOUD_CREDIT_MARKUP=2` into `cloud.env` when the line is empty); `docs/HOSTED.md:196` (still says ×2); `cloud/src/credits.ts:26-29` (admin setting wins).
- Default: a server set up before 2026-12-05 has an explicit `CLOUD_CREDIT_MARKUP=2` in its env file. The env value beats the code default, so the "×3" decision does not apply there unless the admin setting is saved. The floor is 1, so a typo (`0.5` becomes 1) sells at cost.
- Failure scenario: the owner believes ×3; the server charges ×2, or ×1 after a bad edit. Chat runs add many small runs, so the loss grows with use.
- Fix: remove the line from `setup-app.sh`; log the effective markup and its source at start; raise the floor to a value above 1 (for example 1.5) or refuse values below the plan's margin.
- Matters: today.

### F9. Cloud service and admin routes are on the public hostname with only a token in front (MEDIUM, today)
- File: `deploy/Caddyfile:55-66` (the admin IP lock is commented out); `deploy/app/manasites.caddy:149-186` (`api.manasites.com` has no lock at all); `cloud/src/web.ts:112-123` (`/v1/web/*`, service token); `cloud/src/middleware.ts:100-111` (admin token); `server/hosted/config.ts:16,40` (`MANASITES_CLOUD_ADMIN_TOKEN` read by the app).
- Default: `/v1/web/*` and `/v1/admin/*` answer to the internet. The app and the Cloud run on one server, yet the app calls the Cloud over `https://api.<domain>` (required by `validateHostedConfig`, `server/hosted/config.ts:72`). Bad token attempts are limited to 20 per 15 minutes per IP.
- Failure scenario: if the service token or admin token leaks (see F1), the attacker can call credit grant, account and session routes from anywhere. The rate limit does not stop a valid token. Forgetting to uncomment the Caddy lock leaves the admin API open to the world, protected by one 24+ character token.
- Fix: in Caddy, answer `/v1/web/*` and `/v1/admin/*` only to `remote_ip` of the server itself and the owner's address; let the app call the Cloud over loopback (allow `http://127.0.0.1` when the host is loopback). Do not give the app the Cloud admin token; use a separate, narrower token.
- Matters: today.

### F10. Monthly plans: a missing Stripe webhook only warns (MEDIUM, only after plans ship)
- File: `cloud/src/billing/stripe.ts:132-139`; `cloud/src/billing/routes.ts:165-170`.
- Default: `STRIPE_WEBHOOK_SECRET` empty gives 503 on the webhook (safe) but the Cloud still starts, with a warning. The file says "renewals, cancellations and refunds are then not applied".
- Failure scenario: monthly plan credits (expiring) depend on renewal and cancel events. Without the webhook, a cancelled or refunded customer keeps access, or a renewal never grants credits. The operator sees only one warning line in the journal.
- Fix: in production, refuse to start (or turn checkout off) when the catalog holds a subscription item and the webhook secret is empty. Add the monthly-credit grant and expiry to the idempotent ledger and test replayed events.
- Matters: only after monthly plans ship.

### F11. The same-origin check lets requests without an `Origin` header pass (LOW, chat)
- File: `server/hosted/session.ts:113-123` (`if (!origin) { next(); return; }`); `server/ws-hub.ts` (the hub has no origin check of its own; only the operator sockets in `browser.ts:636` and `terminal.ts:98` set `verifyClient`).
- Default: a state-changing call with a session cookie and no Origin header is accepted. Cookie is `SameSite=Lax`, so a cross-site POST from a browser does not carry it, and browsers send Origin on cross-site POST. The gap needs a non-browser client that already has the cookie.
- Failure scenario for chat: the Approve action and any new SSE or WebSocket stream for chat output. A new socket added to the hub without `verifyClient` accepts cross-site page connections (WebSocket upgrades ignore SameSite on some browsers and need an Origin check).
- Fix: treat missing Origin as a refusal for POST/PUT/DELETE when a session cookie is present; also check `Sec-Fetch-Site`. Give every new chat socket a `verifyClient` that checks Origin and the session. Require a one-time approval token (bound to the plan hash) on Approve.
- Matters: only after the chat ships.

### F12. The app unit is less hardened than the Cloud unit (LOW, today)
- File: `deploy/app/manasites-app.service:25-40` against `deploy/manasites-cloud.service:147-174`.
- Default: the app unit sets `NoNewPrivileges`, `PrivateTmp`, `ProtectSystem=strict`, `ProtectHome`, kernel protections. It lacks `ProtectProc=invisible`, `PrivateDevices`, `CapabilityBoundingSet=`, `RestrictAddressFamilies`, `SystemCallFilter`, `UMask=0077`, `LockPersonality`, `RestrictSUIDSGID`. `RestrictNamespaces` cannot be on while `bwrap` needs user namespaces. It runs `tsx` at run time (`ExecStart=... --import tsx`).
- Failure scenario: a code-run escape (F1) has more kernel surface and sees other processes.
- Fix: add the safe subset now (`ProtectProc=invisible`, `PrivateDevices=yes`, `CapabilityBoundingSet=`, `RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX`, `RestrictSUIDSGID`, `LockPersonality`, `UMask=0077`, `SystemCallFilter=@system-service`). Test that headless Chrome and `bwrap` still start. Consider `bwrap` capability setup separately.
- Matters: today, and more with the screenshot browser (Chrome needs a few syscalls the filter may block; test first).

### F13. `CLOUD_PEPPER` is not required in production (LOW, today)
- File: `cloud/src/config.ts:238` (`value('CLOUD_PEPPER') || persisted(...)`) against `:98` (signing key is required in production).
- Default: if unset, a random pepper is written into the data folder and used. Nothing fails at start.
- Failure scenario: the operator thinks the pepper is in the password manager copy of `cloud.env`, but it is only in `/var/lib/manasites-cloud/pepper`. Losing the data folder (or restoring the DB onto a new server) signs everyone out and breaks watermark leak tracing (`cloud.env.example:223-226`).
- Fix: require `CLOUD_PEPPER` in production, as for the signing key.
- Matters: today (disaster recovery, not an attack).

### F14. Caddy for the web app has no per-route body limits or rate limits (LOW, today)
- File: `deploy/app/manasites.caddy:130-146`.
- Default: 210 MiB body limit for every route on `app.manasites.com`, including JSON routes. The app limits JSON to 3 MB (`server/index.ts:57`) and uploads to 200 MB (`routes.ts:1816`), so the app is the real limit; the 200 MB upload is read into memory by `rawBody`. Only the site block `app.` lacks a CSP header at Caddy (the app sets one, `server/index.ts:43`). HSTS there has no `includeSubDomains` (fine, the main Cloud block has it).
- Failure scenario: parallel 200 MB uploads from several accounts exhaust memory (`MemoryMax=5G`). Chat file attachments added later (Shopify Sidekick takes 15 MB files) will use the same path.
- Fix: in Caddy, cap `/api/factory/intake/upload` at 210 MiB and everything else at 1 to 4 MiB. Stream the upload to disk. Give chat attachments their own small limit (for example 10 MB, image types only).
- Matters: today (small), and when chat attachments ship.

### F15. "Remember me" is the default and sessions slide for 180 days (LOW, today)
- File: `cloud/src/config.ts:257-260`; `cloud/src/web.ts:69-75`; `server/hosted/session.ts:32-42`.
- Default: sign-in page ticks "Keep me signed in"; a remembered session lasts 180 days and renews while used. An older web page that sends no flag gets 30 days. The 15 s session cache delays a revoke by up to 15 s.
- Failure scenario: a stolen cookie on a shared computer stays valid for months. Chat approvals made with such a cookie apply edits to a customer's store.
- Fix: for the apply action (and any spend above a set amount), require a session younger than a day or a fresh code. Keep the remember default; shorten it if the owner agrees.
- Matters: only after the chat ships (apply edits live stores).

---

## Settings checked and found safe

- Signing key: required in production, must be Ed25519 (`cloud/src/config.ts:91-104`).
- `ADMIN_TOKEN`: empty means the admin API is off (404); length checked when set (`config.ts:215-217`, `middleware.ts:100-111`); token compare is constant time.
- `HOSTED_SERVICE_TOKEN`: empty means `/v1/web/*` answers 503; at least 32 characters (`config.ts:219-220`, `web.ts:112-123`); bad attempts rate limited.
- App secrets: `APP_ENCRYPTION_KEY`, `SESSION_SECRET`, `API_KEY_PEPPER` required in production; the dev fallback is a random per-install value, not a shared constant (`server/config.ts:36-73`).
- Production start checks: `APP_URL` must be https; `MANASITES_CLOUD_URL` must be https; `MANASITES_HOSTED_DEMO` refused (`server/config.ts:152-163`, `server/hosted/config.ts:66-75`).
- Dev-only switches ignored in production: `MANASITES_HOSTED_ALLOW_PRIVATE_URLS`, `MANASITES_HOSTED_UNSANDBOXED_BUILDS`, fake Google endpoints (`server/hosted/config.ts:42,55`, `local-reference.ts:311-315`).
- Terminal and integrated browser: forced off in hosted mode and off by default in production (`server/config.ts:13,127,136`). Both bind checks are Host/Origin based, so do not reuse them for a web live view (see F3, F11).
- Bind addresses: Cloud and app both default to `127.0.0.1`; units set them again; `ufw` denies incoming except SSH, 80, 443 (`deploy/setup-server.sh:267-274`).
- Cookie flags: `httpOnly`, `SameSite=Lax`, `Secure` in production or on an https app URL, path `/` (`server/hosted/session.ts:29-42`; `server/security.ts:70-78`).
- Sign-in codes: 6 digits, stored hashed, 10 minutes, 5 tries per code, 30 wrong codes per email per day, 5 starts per 15 minutes per email, 15 mails per day, same answer for known and unknown email (`cloud/src/auth.ts:20-100`). The mail-domain check is on in production.
- Stripe webhook: raw body, HMAC-SHA256 over `t.body`, constant-time compare, 300 s tolerance, two secrets for rotation, empty secret gives 503; live/test mode mismatch ignored; test mode refused in production unless `STRIPE_ALLOW_TEST_MODE=1` (`cloud/src/billing/stripe-api.ts:87-98`, `routes.ts:165-170`, `stripe.ts:124,678-681`).
- Lemon Squeezy and Shopify webhooks: HMAC with constant-time compare; missing secret rejects (`cloud/src/webhooks.ts:75-79`, `server/security.ts:108-112`).
- CORS: an allow-list of site origins, echoed only on a match; no wildcard (`cloud/src/billing/routes.ts:33-41`, `public-downloads.ts:35-42`).
- Body limits: Cloud JSON 16 kB, QA 8 MB, webhooks 1 MB, Caddy limits slightly above (`cloud/src/app.ts:86`, `Caddyfile:28-39`); app JSON 3 MB, webhooks 1 MB.
- Top-up bounds: $10 to $1,000 defaults, whole dollars, preset list clamped (`cloud/src/config.ts:106-135`).
- Hosted route allow-list: a new factory route is invisible to web customers until it is added to `HOSTED_ROUTES` (fail closed) (`server/factory/routes.ts:81-98`). Add chat routes there deliberately.
- Per-account isolation: jobs and stores are checked against the account (`routes.ts:212-217`).
- Error output: the app and Cloud return a generic 500 in production; Caddy logs drop request and response headers (`server/index.ts:99-101`, `Caddyfile:86-91`).
- Cloud unit hardening: `NoNewPrivileges`, `ProtectSystem=strict`, empty capability set, syscall filter, `UMask=0077`, env file root-only 0600 (`deploy/manasites-cloud.service:147-174`).
- Security headers: nosniff, frame deny, no-referrer, CSP in app and Cloud, HSTS in production.

## Notes for the chat design (not findings)

- Give the plan run no shell and no write tools (F2). Do the apply as a separate run, started only from a stored approval that holds the plan hash, the account, the build and an expiry.
- Treat everything scraped from a store page or a screenshot caption as untrusted input to the model (F1, F3).
- Screenshots of draft themes need the existing URL guard (no private hosts) plus a short browser lifetime; the storefront password must stay out of logs and out of the model's context.
- Keep operator-only browser and terminal code out of the hosted bundle; the web live view needs its own origin and session check.

# Manasites build chat: threat model of the design against the real code

Date: 2026-12-06. Reviewer: Claude (security-audit skill, focused review in guidance mode).
Design under review: `_deliverables/reports/Manasites build chat and credit plans.md`.
Paths are relative to `C:\patrick_workspace\SHOPIFY_APP\themebot-desktop`.

## Method and limits

- Read only. No repo edits, no app run, no network probes, no live site or server contact.
- No `.env` file and no `secrets.env` file was opened. No secret value is in this file.
- Every claim comes from source. A claim that needs a running system is marked **validate locally**.
  Do these checks on a local copy (for example `npm run hosted:dev` with a local Caddy in front), never on the live server.
- The ten items in the brief ("already noted") are not repeated. Where this review adds evidence to one of them, the
  evidence is in the section "Evidence for items already noted".
- Ranks are risk ranks for this design review (likelihood × impact). They are not severities of confirmed findings.

## Trust boundaries and assets

Principals:

- **Customer A**: a signed-in web account. A controls the chat text, the images, the website that the build copies, and
  (through a build run that A's website text steers) most files in A's build folder.
- **Customer B**: another account on the same app server, the same Unix user, the same build-store pool.
- **Third party**: anyone who writes content that reaches the model without the customer's intent: reference-image
  sources, public product reviews and blog comments on the store, Shopify apps that inject theme snippets, store staff
  who edit the draft theme.
- **Internet attacker**: no account, or a free account.
- **Stripe**: signed webhook events.

Assets: Manasites' Anthropic and OpenRouter keys; the app server secrets (`APP_ENCRYPTION_KEY`, `DATABASE_URL`,
`SESSION_SECRET`, `MANASITES_CLOUD_ADMIN_TOKEN`); every customer's Shopify client secret (encrypted in Postgres); the
Manasites build stores and their app credentials; each customer's draft theme and theme zip; the credit ledger and the
money it stands for; the TLS front door (Caddy) and the session cookies that pass through it.

## Ranked summary

| Rank | ID | Threat | Phase | Design stops it? |
|---|---|---|---|---|
| 1 | T1 | Mint-token route reachable from the internet | now | No |
| 2 | T2 | Build processes rewrite the credit meters | now, 2 | No |
| 3 | T3 | Plan paths and tool set come from model and workspace | 2 | Partly |
| 4 | T4 | Shared build stores outlive the lease | now, 1, 2 | Partly |
| 5 | T5 | Injected content passes the plan card | 2 | No |
| 6 | T6 | Push sends more than the approved files | 2 | No |
| 7 | T7 | Server Chromium: no sandbox, file: URLs, shared profile | 1, 4 | Partly |
| 8 | T8 | Locks and holds break under concurrency | 2 | Partly |
| 9 | T9 | Plan upgrade farming and grant races | 3 | No |
| 10 | T10 | Approve-to-push TOCTOU, symlinks, snapshots | 2 | Partly |
| 11 | T11 | Validators run code from the workspace | 2 | No |
| 12 | T12 | Image decoder and decompression bombs | 2 | No |
| 13 | T13 | Free operations exhaust shared capacity | 1, 2 | No |
| 14 | T14 | Workspace files steer the browser and the password | now, 1 | No |
| 15 | T15 | Plan text, second confirm and "yes" binding | 2 | Partly |

---

## T1. The mint-token route is reachable from the internet (rank 1, now)

**Attacker.** Customer A, from any computer. Later, anyone who holds any job's mint key.

**Path.**

1. Caddy sends every path of `app.manasites.com` to `127.0.0.1:8797` with no path filter (`deploy/app/manasites.caddy:86-101`).
2. In hosted mode the factory guard lets `POST /jobs/:id/mint-token` through without a session (`server/factory/routes.ts:94`, `:99-100`).
3. The "localhost only" check reads `request.socket.remoteAddress` (`server/factory/routes.ts:116-119`). Behind Caddy, the TCP peer of every request is `127.0.0.1`, so the check passes for internet requests. `trust proxy` changes `request.ip`, not the socket address (`server/index.ts:36`).
4. The same-origin gate passes any request that has no `Origin` header, for example curl (`server/hosted/session.ts:113-116`).
5. The only remaining check is the mint key (`server/factory/routes.ts:431-432`). The key is `HMAC(SESSION_SECRET, "factory-mint:" + jobId)` (`server/factory/scaffolder.ts:19`). It never changes and never expires. It is written into `job.json` in the build folder (`server/factory/scaffolder.ts:268-275`). How a customer reads it is noted item 1; the code view does not mask a 64-hex key (`server/factory/runner.ts:23`), and a theme zip is not masked at all.
6. The route does not check that a run of this job is active, or that a download build still holds its build store (`server/factory/routes.ts:424-461`).
7. A download build copies the **Manasites build store's** URL and client credentials onto the job (`server/factory/build-stores.ts:113-115`). Release frees the store but leaves these on the job (`server/db.ts:525-528`). The next build of any customer gets the same store (`server/factory/build-stores.ts:1-13`).

**Impact.** Customer A keeps a working Admin API token factory for every build store that A's builds ever used. When customer B's build runs on that store, A can read and change B's draft theme, pages, products and menus. B's theme zip is read from the store (`server/factory/theme-export.ts:196-197`), so A can plant a script that B later installs on B's real store. For a connected-store job, a leaked key gives a 24-hour token for that customer's own store, again and again. If `SESSION_SECRET` leaks (see "Evidence for item 4"), every job's key can be computed from outside.

**Does the design stop it?** No. "The model gets no Shopify token" does not matter, because the token oracle sits outside the model.

**Missing controls (now).**

- Block `/api/factory/jobs/*/mint-token` in Caddy (`respond 404`).
- Serve the mint on a separate listener that Caddy never reaches (a Unix socket, or a second loopback port), or reject any request that carries `X-Forwarded-For` or `Via`.
- Replace the HMAC key with a random key per run. Store it server-side at spawn. Revoke it when the run ends.
- Refuse the mint unless `factoryScheduler.isRunning(job.id)`. For a download build, also require `build_stores.leased_job_id = job.id`.
- On release, clear or mark stale the build-store credentials on the job.

**Confidence.** High from source. **Validate locally**: a local Caddy in front of a local hosted app, then a curl POST through Caddy with the job's key.

---

## T2. Build processes can rewrite the credit meters (rank 2, now and phase 2)

**Attacker.** Customer A (steers A's own build). Customer A against customer B.

**Path.**

1. The engine's spend ledger is a plain JSONL file under the shared builds root: `<builds>/.factory/engine-ledger/<job>.jsonl` (`server/factory/runner.ts:186-188`). The server-wide AI log is `<builds>/.factory/ai-usage.jsonl` (`server/factory/runner.ts:193-195`).
2. Build runs have `Bash(cp:*)`, `Bash(node:*)`, `Bash(find:*)` and `Bash(sed -n:*)` (`templates/factory/workspace/.claude/settings.json.tpl:9`, `:17`, `:26`, `:32`). The Bash check only limits `cd` and redirects, not file arguments (`engine/src/permissions.ts:92-137`). So `cp fake.jsonl /…/.factory/engine-ledger/<job>.jsonl` passes.
3. `ledgerTotal` sums every `usd` field, negative values included (`engine/src/cost.ts:112-122`).
4. The engine cap is "ledger before + hold ÷ markup" (`server/hosted/holds.ts:84-87`). Settlement charges "ledger now − ledger before" (`server/hosted/billing.ts:162`). The daily and monthly spend caps read the AI log (`server/hosted/usage.ts:37`, `:86`, `:114-118`).

**Impact.**

- A appends `{"usd":-500}` to A's own ledger. A's engine sees room under its cap and keeps calling the AI. Settlement floors at 0. Manasites pays the AI cost; A pays at most the hold.
- A inflates B's ledger. B is charged the full hold of B's current run.
- Truncating the AI log turns off the server-wide spend caps.

**Does the design stop it?** No. The design plans "its own engine ledger file" per chat run, which keeps the same weakness. Chat runs have no Bash, but build runs of any customer on the same server do.

**Missing controls.**

- Now: reject `usd` values that are negative, not finite or larger than one request can cost.
- Now: settle from a meter the build cannot write. Options: the runner's parse of the engine's stdout stream (it already counts usage, `server/factory/runner.ts:505-600`), or a server-side AI proxy that holds the key and records cost.
- Phase 2: keep the JSONL only as a debug copy. Store chat run cost in `chat_runs` from the trusted meter.
- With sandboxing (noted item 4): the build process must not see `<builds>/.factory`.

**Confidence.** High from source.

---

## T3. The plan's file list and the run's tool set come from the model and the workspace (rank 3, phase 2)

**Attacker.** Customer A (directly), or a third party through injected text.

**Path.**

1. The engine takes its whole tool set from `<workspace>/.claude/settings.json` (`engine/src/permissions.ts:54-63`; `engine/src/tools/index.ts:63-71`; `engine/src/agent.ts:145`, `:243`). It ignores `--allowedTools`, `--disallowedTools` and `--permission-mode` (`engine/src/args.ts:30-31`). Any earlier run with `Write` can rewrite that file, for example to add `Bash(node:*)`.
2. The only read-only set includes `WebFetch` (`engine/src/tools/index.ts:57`). WebFetch can reach the React site host, which the customer controls (`templates/factory/workspace/.claude/settings.json.tpl:44-46`).
3. The proposal's file list is model output. The design checks the apply run's writes against that list, but nothing checks the list itself.
4. Files the server or later runs execute sit in the same folder:
   - The server runs `node <workspace>/qa/snapshot.mjs` during fix rounds (`server/factory/convergence.ts:107-119`, `:999`).
   - Build runs execute `push.mjs`, `qa/lib.mjs` and `preflight.mjs`. The scaffold writes these only when they are missing (`server/factory/scaffolder.ts:278-290`).
   - `qa/state/theme.json` picks the theme that uploads go to (`server/factory/theme-sync.ts:40-42`).
   - `TARGET_SITE_INFO.txt`, `job.json` and `theme.json` set the browser's allowed hosts and the host that gets the password (`engine/src/tools/browser-policy.ts:75-93`).
5. A chat text that starts with `/name` expands `.claude/commands/name.md` from the workspace as the task (`engine/src/prompt.ts:77-87`).

**Impact.** A plan that lists `qa/snapshot.mjs`, `.claude/settings.json` or `qa/state/theme.json` turns a "no Bash" apply run into code execution on the server, or into Bash for every later run, or into uploads to another theme. A non-technical user approves a card that says "update helper script".

**Does the design stop it?** Partly. The design removes Bash, network and Agent from chat runs, and plans a path allow-list for Write and Edit. It does not validate the plan's paths. It does not say that the read-only switch must ignore `.claude/settings.json` and must exclude `WebFetch`.

**Missing controls (phase 2).**

- A code-level engine mode (`--mode propose|apply`). It sets a fixed tool list, ignores `.claude/settings.json`, never adds WebFetch, Agent, Bash or browser tools, and turns off slash-command expansion.
- Server-side proposal validation before the proposal is stored:
  - path matches `^(layout|sections|blocks|snippets|templates|config|locales|assets)/[^/]+$`;
  - no dot files, no `..`, no absolute path, no two paths that differ only in case;
  - an allowlist of file types, a maximum number of files and a maximum file size;
  - the action (modify, create, delete) matches the file's state.
- Run chat in a server-made scratch folder that holds only a copy of the theme folders and the resized images. See T10.

**Confidence.** High from source.

---

## T4. Shared build stores outlive the lease (rank 4, now, phase 1 and phase 2)

**Attacker.** Customer A against customer B, who later gets the same build store.

**Path.**

1. A download build gets a Manasites build store. Its URL, client credentials and storefront password are copied onto the job (`server/factory/build-stores.ts:113-115`). The password is written into `TARGET_SITE_INFO.txt` (`server/factory/scaffolder.ts:256-257`).
2. At the end the store is released, but the job keeps all of these (`server/factory/build-stores.ts:145-152`; `server/db.ts:525-528`). The store goes to the next build, which may be B's (`server/db.ts:510-515`). Reset deletes old themes and data but does not change the password or the app credentials (`server/factory/build-stores.ts:61-72`).
3. `POST /jobs/:id/sync` and `POST /jobs/:id/export` are customer routes in hosted mode (`server/factory/routes.ts:84`). They do not check the lease (`:508-515`, `:527-533`). They mint a token with the job's stored credentials (`server/factory/theme-sync.ts:29-38`). They take the theme id from the workspace file `qa/state/theme.json` (`:40-42`). Export also accepts the live theme (`server/factory/theme-export.ts:197`). `GET /jobs/:id/sync` returns an error text that shows whether a theme id exists.
4. The design wants preview and chat for download builds "while the store still holds the build", but names no mechanism.

**Impact.** After B's build gets the store, A's sync can write A's files into B's draft theme, and A's export can download B's theme, once `theme.json` names B's theme id. T1 gives that id directly; otherwise the GET sync error text is an oracle. A phase 1 preview of A's build after the store moved shows B's pages and products. The build-store password is one shared secret for every customer whose build ever used that store.

**Does the design stop it?** Partly. It states the rule but not the lock.

**Missing controls.**

- Now: sync and export on a download build require the lease. If the store is free and `last_job_id = job` and `dirty`, take the lease with one conditional UPDATE for the whole operation. Otherwise refuse.
- Now: clear or mark stale the job's store credentials on release. Never write the build-store password into the build folder.
- Phase 1 and phase 2: preview, chat apply, Undo and restore take the same lease for their whole duration.
- Read the theme id from the database, not from `theme.json`.

**Confidence.** High from source.

---

## T5. Injected content passes the plan card (rank 5, phase 2)

**Attacker.** A third party: the source of a reference image, the author of a public product review or blog comment that shows in the preview, a Shopify app that injects theme snippets, store staff who edit the draft theme.

**Path.**

1. The propose run reads the customer's images, the server's own screenshot of the current preview (it shows store data and app widgets), and the theme files.
2. Injected text can steer the plan to list files that the customer expects, such as `layout/theme.liquid` or a snippet, and to describe the change in harmless words. The plan summary is model prose.
3. The apply run reads the same inputs and writes the attacker's content inside the approved files. The path allow-list limits paths, not content.
4. JSON files can carry code too. A "Custom Liquid" section setting in `templates/*.json` or `config/settings_data.json` holds raw HTML and script, so "JSON-only" changes are not safe.
5. The real diff is shown after the push to the draft. The merchant publishes later.

**Impact.** A skimmer or redirect script reaches the customer's live store when the merchant publishes. For a download build, the theme zip carries it.

**Does the design stop it?** No. "The propose run has no tool that writes" stops writes during planning, not a poisoned plan.

**Missing controls (phase 2).**

- A deterministic content gate on the apply output. Flag:
  - new `<script src>`, `<iframe>`, `<link>` or form actions to hosts that are not Shopify hosts;
  - inline event handlers, `eval`, `new Function`, `document.cookie`;
  - `<script` inside JSON settings values;
  - any change inside `<head>` of `layout/*.liquid`.
- A flagged change needs a second confirm that shows the exact changed lines and the new hosts.
- The plan card shows server-made facts beside the model prose: paths, actions, line counts, new external hosts.
- The prompt marks images, screenshots and theme text as untrusted data.

**Confidence.** High that the path exists. The rate of success depends on the model.

---

## T6. The push sends more than the approved files (rank 6, phase 2)

**Attacker.** Any other writer of the build folder. Indirectly, store staff whose theme-editor edits are lost.

**Path.**

1. `uploadToDraft` uploads every theme file whose MD5 differs from the remote copy, in all eight theme folders (`server/factory/theme-sync.ts:95-100`). It does not take a list of keys.
2. It reads each file again at push time (`:107`), after any validation.
3. The target theme comes from the workspace file `qa/state/theme.json` (`:40-42`).
4. A remote edit, for example a template JSON changed in Shopify's theme editor, counts as "changed", so the local copy overwrites it. `config/settings_data.json` is excluded from change detection (`:69`, `:85`), so the design's checksum guard cannot see remote edits to it.

**Impact.** "Only approved files change" is false. Leftover edits from a failed fix run, files that another writer changed, and stale local templates go live on the draft. Merchant edits on the draft are lost and Undo cannot bring them back.

**Does the design stop it?** No. It reuses `uploadToDraft`.

**Missing controls (phase 2).**

- A new push function that takes the exact key list of the validated proposal.
- Push the bytes that passed validation, from memory.
- Take the theme id from the database.
- Before each PUT, check that the remote checksum equals the checksum Manasites recorded at its last push (a three-way check). If not, stop and ask.
- Treat `config/settings_data.json` as a key-level merge or as a second-confirm change.
- Check the theme role right before each PUT, not once per batch.

**Confidence.** High from source.

---

## T7. Server Chromium: no renderer sandbox, file: URLs, a shared profile (rank 7, phase 1 and phase 4)

**Attacker.** Customer A (controls theme JavaScript and, in phase 4, mouse and keyboard). A third party (app snippets in the theme).

**Path.**

1. The QA capture launches Chromium with Playwright's defaults (`templates/factory/qa/qa-shared.mjs:294`). Playwright's default is `chromiumSandbox: false`, so the renderer runs without the OS sandbox. The app unit sets `NoNewPrivileges=true`, which also stops the setuid sandbox (`deploy/app/manasites-app.service`). Phase 1 plans to reuse these steps.
2. `server/browser.ts` is a single manager with one persistent profile for all tabs (`:274`). It loads extensions (`:249-256`). Its `navigate` message accepts `file:` and `data:` URLs (`:414-421`). Clients can also send `qa`, `install`, `headless` and `open-*` messages (`:152-164`). The WebSocket is guarded only by the `Host` and `Origin` headers (`:21-28`, `:634-640`), which a local process can set freely.
3. The engine's own browser guards only main-frame navigations (`engine/src/tools/browser-session.ts:210-217`). Subframes, `fetch` and images go anywhere.

**Impact.**

- A renderer bug in customer theme JavaScript becomes code execution as the app user. That user can read every customer's folder and the app's secrets.
- If phase 4 keeps the `navigate` message, a customer opens `file:///etc/manasites-app/app.env` and reads the secrets in the stream.
- One shared profile mixes the cookies of every store.
- If phase 4 uses a remote-debugging TCP port, any local process (any build) can drive every customer's stream.

**Does the design stop it?** Partly. Phase 4 plans one context per build, a host allow-list, an idle timeout and a session cap. It does not cover the sandbox, URL schemes, client messages, the profile, extensions, the debugging transport or WebSocket authentication.

**Missing controls.**

- Phase 1: `chromiumSandbox: true` in a container or a separate user that can use it. Otherwise run the browser inside bwrap with its own PID namespace and no access to the builds root.
- Phase 1: a fresh context per capture; downloads, permissions and pop-ups denied; dialogs dismissed; time and memory caps.
- Phase 4: write a new module; do not reuse `server/browser.ts`. The server picks every URL. Only `https:` on the store host is allowed. No client `navigate`, `qa`, `install`, `headless` or `open-*` messages. No persistent profile and no extensions. Pipe transport, never `--remote-debugging-port`.
- Phase 4: authenticate the WebSocket with the session cookie, check build ownership and the exact `Origin`, and allow one stream per build.

**Confidence.** High from source for the code paths. The Playwright default is from Playwright's documentation. **Validate locally**: `chrome://sandbox` inside the capture browser.

---

## T8. Locks and holds break under concurrency (rank 8, phase 2)

**Attacker.** Customer A, who clicks fast or uses two tabs. Also server restarts.

**Path.**

1. Busy checks read state, then act later. They are not atomic: `runMode` (`server/factory/scheduler.ts:359-367`), the fix route (`server/factory/routes.ts:493`), the rebuild route.
2. A `queued` build is not "running" (`server/factory/scheduler.ts:282`). A chat apply that checks `isRunning` starts, then the scheduler launches the queued build in the middle of the apply.
3. `POST /sync`, `POST /export`, `POST /storefront-password` and `DELETE /jobs/:id` have no busy check that knows a chat apply exists (`server/factory/routes.ts:508-515`, `:527-533`, `:576-591`).
4. Billing: the sweep settles every hold whose key is not a running scheduler job (`server/hosted/billing.ts:150-163`, `:217`). A chat hold in the same `hosted_holds` map is settled in the middle of its run, with a partial cost. The run keeps spending up to the cap it got at spawn. `placeRunHold` force-settles the job's hold before a build (`:108`).
5. The runner treats every session with the same job id as a session of the build: `holdSessionSlot` (`server/factory/runner.ts:253-268`), the cap from `hostedEngineCap(jobId)` (`:174-176`), and the job's ledger (`:186-188`, `:423-424`).
6. Locks and holds live in one process (`server/hosted/holds.ts:31-37`). At boot the scheduler resumes saved modes. Nothing orders chat recovery before it.

**Impact.** Two writers in one build folder. A push of half-written files. A chat run billed below its cost. A build cap cut by chat sessions, or a chat run that gets the build's cap.

**Does the design stop it?** Partly. It plans a chat-busy flag, a database lock, a key per hold, its own ledger and recovery after restart.

**Missing controls (phase 2).**

- One writer lock per build in Postgres: a row with owner, kind and expiry, taken by a conditional UPDATE.
- Every writer route checks the lock: start, retry, rebuild, check, fix, sync, export, storefront-password, delete, chat confirm, Undo and restore. The scheduler checks it at launch. `queued` counts as busy.
- Chat holds in their own table, with a run row that the sweep uses to tell whether the run is alive.
- Pass the engine cap per chat run explicitly. Use a distinct usage tag, ledger path and session-slot key.
- Boot order: restore every `applying` snapshot before `factoryScheduler.boot()`.

**Confidence.** High from source.

---

## T9. Monthly plans: upgrade farming and grant races (rank 9, phase 3)

**Attacker.** Customer A, who pays a little for a lot.

**Path and impact.**

1. **Upgrade farming.** The design grants "the difference in credits" when the proration invoice is paid. Stripe prorates the charge, but the plan text does not prorate the grant. On the last day of a cycle, Starter → Agency costs about 1/30 of $230 (≈ $7.67) and grants 28,000 credits ($280 of list value, ≈ $93 of AI at ×3). A downgrade at period end, then repeat each month.
2. **Plan read from the current subscription.** The existing `invoice.paid` handler fetches the subscription as it is now and derives the grant from it (`cloud/src/billing/stripe.ts:626-633`, `:396-400`). If credits copy this pattern, a plan change between payment and webhook processing (Stripe retries for days) grants the wrong plan's credits.
3. **$0 and negative invoices.** Coupons, trials and downgrade prorations make invoices with `amount_paid = 0`. A grant on every `invoice.paid` gives free credits.
4. **Double grant.** Checkout grants for sessions and `invoice.paid` with `billing_reason = subscription_create` can both fire (`cloud/src/billing/stripe.ts:336-342` skips create only for renewal records). Without one shared reference, the first month is granted twice.
5. **Expiry under an open hold.** A hold checks the total free balance (`cloud/src/credits.ts:98-114`). If plan credits expire while a hold is open, the settle drives the balance below zero.

**Does the design stop it?** No. Item 1 comes from the design text.

**Missing controls (phase 3).**

- Compute credits from the invoice: line price ids × quantity, `amount_paid > 0`, and an allowlist of `billing_reason`. Grant in proportion to the money paid.
- Upgrades: reset the billing anchor (the customer pays the full new price now), or prorate the credit grant.
- One grant reference, `plan-invoice:<invoice id>`, for the checkout path and the webhook path.
- Lock the customer-portal configuration to the plan prices, quantity 1, and no promotion codes unless credits scale with money paid.
- Holds reserve credits from named lots. Expiry never takes credits that an open hold reserves.

**What already holds.** Signature check with a 300-second window (`cloud/src/billing/stripe-api.ts:87-92`). One application per event id (`cloud/src/billing/stripe.ts:686-698`). Objects read back from Stripe, not from the event body (`:626-633`). Top-ups bound to `metadata.account_id = client_reference_id` (`:479`). Reuse these for plans.

---

## T10. Approve-to-push TOCTOU, symlinks and snapshots in the shared folder (rank 10, phase 2)

**Attacker.** Customer A through A's build runs (Bash), or any customer's build run (noted item 4).

**Path.**

1. The confirm checks file hashes. The snapshot comes later. The apply writes later again. Validation and push read the files again. Any same-user process can change a file between these steps.
2. The engine checks the real path, then writes, which follows a symlink at write time (`engine/src/tools/fs.ts:28-45`, `:121-138`). A file swapped for a link in between sends the write to another customer's folder.
3. The design puts snapshots and images in `factory/chat/…` inside the build folder. Build runs can change them, so Undo pushes changed bytes.
4. Existing read routes follow symlinks: `/jobs/:id/code` (`server/factory/routes.ts:732-767`), `/reports/*` (`:832-838`), `/screenshots/*` (`:860-866`). `safeResolve` checks the path text only (`:130-135`). New image and snapshot routes built the same way would serve any file the app user can read.

**Impact.** Unapproved bytes on the draft theme. Writes into other customers' folders. An Undo that installs content nobody approved. File disclosure through the web app.

**Does the design stop it?** Partly. It has server-made hashes and an atomic `proposed → confirmed`. It has no no-follow rule, no private copy and no hash check on restore.

**Missing controls (phase 2).**

- Apply in a scratch folder that the server makes: regular files only (checked with `lstat`), no links. Copy back with `O_NOFOLLOW` and an exclusive create.
- Hash at confirm = hash at snapshot = hash at validation = hash of the pushed bytes. Push from memory.
- Store snapshots and images outside the build folder, for example `<builds>/.factory/chat/<account>/<job>/`. Keep their hashes in Postgres and check them before a restore.
- Every new route that serves a file opens it with no-follow and checks that it is a regular file.

---

## T11. Server-side validators can run code from the workspace (rank 11, phase 2)

**Attacker.** Customer A (writes files through a build run, including `npm install`, which is allowed).

**Path.** The design adds `shopify theme check` before each push. Theme Check reads `.theme-check.yml` from the theme root, which can `extends` or `require` modules. The Node version also looks for check packages named `theme-check-*` in `node_modules` near the root. The workspace root is writable by build runs. The server already runs one workspace script, `qa/snapshot.mjs` (`server/factory/convergence.ts:107-119`).

**Impact.** Code execution in a server-started process, with whatever environment it gets.

**Does the design stop it?** No.

**Missing controls (phase 2).** Run schema parsing and Theme Check on the scratch copy from T10, which holds only theme folders. Pass a server-owned config file. Start it with `buildSpawnEnv()` inside bwrap, with no network.

**Confidence.** Medium. **Validate locally** against the Theme Check version you install. No Theme Check package is in this repo today.

---

## T12. The new image pipeline adds a decoder attack surface (rank 12, phase 2)

**Attacker.** Customer A, or a third party who made the image.

**Path.** The design re-encodes uploads and strips metadata. No image library is in `package.json` today, so this adds one (for example sharp with libvips, libpng and libwebp). Decoder bugs have been exploited in the wild (libwebp, 2023). A 7 MB PNG can declare billions of pixels.

**Impact.** Memory exhaustion of the shared server, or code execution in the decoder.

**Missing controls (phase 2).** Check magic bytes (PNG, JPEG, WebP only). Check the pixel count from the header before decoding (`limitInputPixels`). Decode in a child process with memory and time limits, inside bwrap. Keep only the first frame. Patch the library on a schedule.

---

## T13. Free operations exhaust shared capacity (rank 13, phase 1 and phase 2)

**Attacker.** Customer A, against every other customer.

**Path.** Preview, Undo, restore and check cost no credits in the design. Each preview starts headless Chrome. The app and every build, engine and browser share one service limit (`MemoryMax=5G`, `TasksMax=512` in `deploy/app/manasites-app.service`). Pushes pause 550 ms per file and do not retry on 429 (`server/factory/theme-sync.ts:115`). Build stores and their app credentials are shared by all download builds.

**Impact.** Slow or failed builds for other customers. Rate limits on Manasites' build stores.

**Missing controls (phase 1 and phase 2).** A global browser pool with a cap. Per-account rate limits for Refresh, Undo, restore and propose. A queue for screenshots. Free operations count toward a daily per-account limit.

---

## T14. Workspace files steer the browser and the password (rank 14, now and phase 1)

**Attacker.** Customer A.

**Path.**

1. `POST /jobs/:id/storefront-password` trims the value but keeps inner newlines. It writes the value into `TARGET_SITE_INFO.txt` with a regex `replace` that also expands `$` patterns (`server/factory/routes.ts:576-591`).
2. The engine browser builds its allow-list, its loopback ports and its password host from that file, `job.json` and `qa/state/theme.json` (`engine/src/tools/browser-policy.ts:53-103`, `:133-147`).
3. A value such as `x` + newline + `target site:` + newline + `http://127.0.0.1:8800` adds the Cloud's port to the allow-list.
4. The password page is rendered by a theme. Typing the password into it lets theme JavaScript read it.

**Impact.** The engine browser opens local services (this adds to noted item 3). In phase 1, if the preview reuses `readTargets`, the server types the password into a host that A chose. For build stores, that is the shared password from T4.

**Missing controls.**

- Now: reject control characters in the password field. Write `TARGET_SITE_INFO.txt` from a template function, not a regex.
- Phase 1: the preview target module reads only the database: the store host normalized to `*.myshopify.com`, and the theme id.
- Phase 1: unlock the store with a direct POST to `/password` through the browser context's request API, so no theme JavaScript sees the value.

---

## T15. Plan text, second confirm and the "yes" binding (rank 15, phase 2)

**Attacker.** A third party through injected content.

**Path and impact.**

- The plan card shows model prose. Injected prose can carry links or instructions ("enter your Shopify staff password at …"). This is social engineering, not XSS (XSS is noted item 6).
- If the proposal marks its own category (delete, global, large), injected text can skip the second confirm.
- A typed "yes" confirms "the one open proposal". A second tab can replace that proposal after the user read the first one.
- Chat text sent as the start of the prompt is expanded as a slash command (`engine/src/prompt.ts:77-87`).

**Missing controls (phase 2).**

- Render plan prose as plain text. Remove URLs, except Shopify hosts.
- The server computes the second-confirm category from the paths: `layout/`, `config/`, `*-group.json`, deletes, and the file count.
- The client sends the id of the card that the user saw with every confirm, typed "yes" included.
- Start every engine prompt with server text, and turn off slash-command expansion for chat runs.

---

## Evidence for items already noted

**Item 4 (no sandbox): concrete escalation paths.**

- `cat /proc/$PPID/environ` passes the Bash check. The parser lets `$PPID` through (`engine/src/shell.ts:36-47`), and `cat` arguments are not checked (`engine/src/permissions.ts:92-137`). The engine deletes `ANTHROPIC_API_KEY` from `process.env` (`engine/src/cli.ts:62-64`), but `/proc/<pid>/environ` still shows the environment from process start. So the claim "never passed to the commands the Bash tool runs" (`engine/src/cli.ts:6-7`; `engine/src/tools/bash.ts:30-38`) does not hold.
- The app server gets its secrets through `EnvironmentFile=` and runs as the same user as every build (`deploy/app/manasites-app.service`). Its `/proc/<pid>/environ` is readable by every build. This exposes `APP_ENCRYPTION_KEY` and `DATABASE_URL` (all stored Shopify secrets), `SESSION_SECRET` (every mint key, so T1 from outside), and `MANASITES_CLOUD_ADMIN_TOKEN` (credits for any account through the Cloud on `127.0.0.1:8800`).
- `find -exec`, GNU `sed -n` with the `e` or `w` command, and `cp` to absolute paths are code-execution or write-anywhere tools even without `node` (`templates/factory/workspace/.claude/settings.json.tpl:17`, `:26`, `:32`).
- Caddy's admin API listens on `localhost:2019` with no authentication (`deploy/Caddyfile:15-17`). `curl` is allowed for builds (`settings.json.tpl:43`). One `curl -X POST localhost:2019/load …` replaces the front door for `app.manasites.com` and captures every customer's session cookie.
- Cheap interim controls: move the Caddy admin API to a Unix socket that only the caddy user can open. Give the engine its AI key through a pipe, not the environment (Yama ptrace scope 1 stops a Bash child from reading its parent's memory). Run the Bash tool's commands inside bwrap with a new PID namespace and only the build folder writable.

**Item 3 (browser reaches localhost).** The engine browser checks only main-frame navigations (`engine/src/tools/browser-session.ts:210-217`). Every files-only build serves its upload on `127.0.0.1:<port>`, and the server checks only the `Host` header, which an iframe sends correctly (`server/factory/local-reference.ts:184-194`). So one customer's page can show another customer's uploaded site.

**Item 2 (symlinks).** The same follow-the-link pattern is in `/jobs/:id/code`, `/reports/*` and `/screenshots/*` (T10). `scrubSecrets` does not mask the mint key (`server/factory/runner.ts:23`).

**Item 1 (engine file root).** The key in `job.json` is the input to T1, and T1 makes it usable from the internet.

## Answers to the brief's questions

- **Can a customer reach another customer's build folder or preview port?** Through a chat run, no, if the engine's root is a scratch copy (`engine/src/tools/fs.ts:28-45` already confines paths by real path; Glob can still list names through a link). Through a build run, yes (item 4). Through the web app, yes by symlinks (item 2 evidence). Preview ports: yes from any local process and from browser subframes (item 3 evidence).
- **Can a run call the mint-token route?** A build run, yes: `curl` to `127.0.0.1:8797` with the key from `job.json`. A chat run, no: it has no tool that sends a POST with a header. More important: the route is reachable from the internet (T1).
- **Can the plan's hash check be raced?** Yes, while the hashes are checked in the shared folder and the push reads the files again (T6, T10).
- **Does `config/settings_data.json` or Liquid run code on our server?** Liquid, no. Shopify renders it, and no Liquid engine is in `package.json`. But theme JavaScript runs in our Chromium without a sandbox (T7). Validators can load workspace code (T11). JSON settings can carry script (T5). Remote edits to `settings_data.json` are invisible to the change check (T6).
- **Do concurrent chat and build runs break the locks?** Yes, in six ways (T8).

## What the design and the code already get right

- Hashes made by the server, an atomic confirm, and no Shopify token in the model's process.
- Hold references per run, idempotent per account (`cloud/src/credits.ts:98-114`). The balance check runs inside one SQLite transaction.
- Images sent as base64, not through the provider's Files API. SVG rejected.
- Zip extraction refuses links (`server/factory/safe-unzip.ts`). Hosted intake previews always use the locked-down reference mode (`server/factory/routes.ts:1850`).
- The Stripe webhook path: signature, event dedupe, and objects read back from Stripe (T9).

## Controls the build plan must add

### Now, existing code

1. Block `/api/factory/jobs/*/mint-token` at Caddy. Move the mint to a listener Caddy cannot reach. (T1)
2. Use a random mint key per run, revoked at run end. Require an active run and, for download builds, the current lease. (T1)
3. On build-store release, clear the job's store credentials. Do not write the build-store password into the build folder. (T1, T4)
4. Require the build-store lease for `POST /sync` and `POST /export` on download builds. Read the theme id from the database. (T4)
5. Reject negative, non-finite or oversized `usd` lines. Settle from the runner's parsed stream or a server-side AI proxy, not from the JSONL file. (T2)
6. Move the Caddy admin API to a Unix socket with caddy-only access. (item 4 evidence)
7. Give the engine its AI key through a pipe, not the environment. Plan a separate user, or bwrap with its own PID namespace, for Bash commands, browsers and QA scripts. (item 4 evidence, T7)
8. Open every file that a route serves with no-follow, and check that it is a regular file. (T10, item 2)
9. Reject control characters in the storefront password. Write `TARGET_SITE_INFO.txt` from a template function. (T14)

### Phase 1: preview pictures

1. A preview target module that reads only the database: the store host normalized to `*.myshopify.com`, and the theme id. (T4, T14)
2. Unlock the password page with a direct POST through the browser context, never by typing into a theme page. (T14)
3. A guard on every request (subframes, fetch, WebSocket, service workers): store origin and Shopify CDN hosts only; loopback, private and link-local addresses blocked. (item 3, T7)
4. Take the build-store lease for each capture on a download build. Refuse when another build holds the store. (T4)
5. `chromiumSandbox: true` in a container or separate user. Otherwise bwrap. A fresh context per capture. Downloads, permissions and pop-ups denied. (T7)
6. A global browser pool cap and a per-account limit for Refresh. (T13)
7. Store screenshots outside the build folder. Write them with an exclusive create. Serve them with no-follow. (T10)

### Phase 2: chat

1. An engine `--mode propose|apply` with a fixed tool list. It ignores `.claude/settings.json`, never adds WebFetch, Agent, Bash or browser tools, and turns off slash-command expansion. (T3, T15)
2. Validate the proposal on the server before storing it: theme-folder paths, file types, counts, sizes, no dot files or links, actions consistent with file state. (T3)
3. Run propose and apply in a scratch copy of the theme folders plus resized images. Copy back with `lstat` and `O_NOFOLLOW`. (T3, T10)
4. A content gate on the apply output, with a second confirm that shows the exact lines and the new hosts. (T5)
5. Server-computed second-confirm categories. Plain-text plan prose without links. Every confirm carries the id of the card the user saw. (T15)
6. A push function with the exact key list, pushing validated bytes from memory, the theme id from the database, a three-way remote check, and a role check before each PUT. `settings_data.json` as a merge or a second confirm. (T6)
7. One Postgres writer lock per build. All writer routes and the scheduler check it. `queued` counts as busy. Recovery runs before `scheduler.boot()`. (T8)
8. Chat holds in their own table, with liveness. An explicit cap per run. Distinct ledger, usage tag and session-slot key. Charges from the trusted meter. (T2, T8)
9. Snapshots and images outside the build folder. Hashes in Postgres, checked before each restore. (T10)
10. Theme Check and the schema parse on the scratch copy only, with a server-owned config, `buildSpawnEnv()`, inside bwrap. (T11)
11. Images: magic bytes, a pixel limit before decode, decode in a limited child process, first frame only. (T12)
12. Rate limits for propose, Undo and restore. (T13)

### Phase 3: monthly plans

1. Credits from the invoice: line prices × quantity, `amount_paid > 0`, a `billing_reason` allowlist, in proportion to money paid. (T9)
2. Upgrades: reset the billing anchor, or prorate the credit grant. (T9)
3. One grant reference, `plan-invoice:<invoice id>`, for the checkout path and the webhook path. (T9)
4. A customer-portal configuration locked to the plan prices, quantity 1, no free promotion codes. (T9)
5. Holds reserve named lots. Expiry never takes reserved credits. (T9)

### Phase 4: live stream

1. A new module, not a reuse of `server/browser.ts`. The server picks every URL. `https:` on the store host only. No client `navigate`, `qa`, `install`, `headless` or `open-*` messages. (T7)
2. One context per build and session. No persistent profile. No extensions. Pipe transport, never `--remote-debugging-port`. Sandbox on, in a separate user or container. (T7)
3. WebSocket authentication: session cookie, build ownership, the exact `Origin`, and one stream per build. Idle timeout and a global cap. (T7, T13)
4. Downloads, the file chooser, permissions, pop-ups and clipboard denied. (T7)
5. Take the build-store lease for the whole session on download builds. (T4)

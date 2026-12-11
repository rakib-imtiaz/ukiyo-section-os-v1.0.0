# Manasites hosted mode (Manasites online)

The same Manasites web app, run as a service for many customers: **sign in → start a build → watch it
→ download the theme zip**, or, if the customer connects a store (optional), the build goes straight into
that store as a draft. One switch turns it on; without it the desktop app and the internal edition
behave exactly as before. Plan and status of the store-optional work: `docs/STORE-OPTIONAL-PLAN.md`.

```
browser ──cookie tb_session──▶ app server (MANASITES_HOSTED=1)            Manasites Cloud
                               ├─ /api/hosted/*   sign-in, credits ───────▶ /v1/web/*  (service token)
                               ├─ /api/factory/*  account-scoped builds      accounts, web sessions,
                               └─ scheduler → Manasites Engine (Claude API)   credit ledger + holds
```

## Run it locally

```bash
npm run hosted:dev      # Cloud :8810 + app server :8797 + web app :5187 + demo website :5197
```

Open **http://127.0.0.1:5187**. Sign in with any email — the 6-digit code is printed in that
terminal as `[cloud] … sign-in code` (no email is sent without `RESEND_API_KEY`). New accounts get
$15 of demo credits. The start banner prints the admin token and a ready-made "add credits" command.

The local demo uses **no real AI and no Shopify**: builds run Manasites Engine on a scripted stand-in
model (`scripts/hosted/demo-model.json`, ~20 seconds, about $3.90 of credits), and every route that
would contact a store (connection test, theme sync, token mint, check runs) answers "Local demo"
instead. Checking a build against the website is off in the demo for the same reason. Data lives in
`.hosted-dev/` (gitignored) — delete it to start fresh; Ctrl+C stops everything.

**Card payments in the demo (dev only, 2026-12-06):** `HOSTED_DEV_FAKE_STRIPE=1 npm run hosted:dev`
starts the Cloud with the test suite's fake Stripe API and a fake test key
(`scripts/hosted/cloud-fake-stripe.ts`). Stripe's Checkout and customer portal pages become stand-in
pages on the Cloud port (`/dev/fake-checkout/<id>`, `/dev/fake-portal/<id>`: "Pay" or "Cancel", then
back to the app). Then the payment-pilot screens can be clicked through with no Stripe account and
no network: the test-mode note, Add credits, "Save this card", auto-recharge, Manage billing and the
"Test" marks. The pilot limits are on ($10 and $25, at most $25 a top-up, $50 of test credits per
account). It refuses to run with `NODE_ENV=production`. `HOSTED_DEV_DIR=<folder>` puts the demo data
in another folder (default `.hosted-dev/`).

`npm run hosted:qa` clicks through the whole flow in headless Chromium on a fresh data folder
(sign in, connect a store, budget, build from the demo website, live progress and cost, sign out,
a second account that sees nothing) and saves screenshots plus `results.json` to `_qa/hosted/`.

## What a customer gets

| Screen | What it does |
|---|---|
| Sign in | Two tabs: **Sign in** and **Create account** (direct links: `https://app.manasites.com/?signup=1` and `…/#signup`). Both are email → 6-digit code; "Continue with Google" shows when the server has its Google keys (below). A new email creates its account at the first sign-in when sign-up is **open** (the default; admin Settings → Web app, or `CLOUD_WEB_SIGNUP`). **Invite only**: a new account needs a valid invite code. **Closed**: no new accounts, and invite codes are refused. "Create account" asks the server which mode is on and what a new account gets (`GET /api/hosted/signup-info`): open = "Get $X free credit to try a build", invite = an invite-code field, closed = "Sign-ups are closed. Ask for an invite." |
| Welcome card | On Builds, for an account on the free web plan that never bought credits (`GET /api/hosted/welcome`): its free credit, three steps (start a build, choose how you get it: theme zip or your connected store, review the theme) and "Buying more credit": payments are coming soon; ask `MANASITES_SUPPORT_EMAIL` (no address set = "Manasites support adds credit for you on request"). "Hide" is remembered per account in that browser. |
| Header | Account email, free credits (and what running builds hold), Sign out. |
| Stores | Optional. "Connect your store (optional)": with a store, the build goes into it as a draft and sets up pages, menus and products; without one, the customer downloads the theme zip. The `*.myshopify.com` address + the custom app's Client ID and Client Secret (the keys the factory already uses). Saved per account, encrypted; the secret is never sent back and the Client ID only as `••••last4`. |
| New build | The existing wizard: name, website link and/or project `.zip`, the "is this your website?" picture, then **"How do you want the theme?"**: **Download a theme zip** (default, no store needed: straight to review, `delivery: 'download'`, no store fields sent) or **Send it to my Shopify store** (pick a connected store, its keys, review). Review, start. |
| Build page (download build) | No Storefront / Admin / Themes links (its store is a Manasites build store), the header reads "website → theme zip", and the finish box leads with **Download theme (.zip)** + the setup pack, then the Shopify import steps. While no build store is free the build waits as "Waiting to start · All build slots are busy right now". |
| Builds | The existing build list and build panel: live activity, live code, progress — plus **cost so far** against the budget. |
| Settings | Credits and their history (since 2026-12-08 no Build engine card and no budget card: one line shows the starting budget for new builds), **Add credits** by card, **Auto-recharge** (with a saved card), **Billing** → "Manage billing" (Stripe's customer portal). In Stripe test mode: a test-mode note and "Test" on test credit lines. |

Hidden or switched off online: the terminal, the built-in browser, developer mode, local folder
pickers, Easy-mode store creation and the key-fetching bots (they drive the server's own Chrome and
create real stores), the global queue controls, the operator's AI-account and usage screens, QA
self-test. These routes don't exist in hosted mode (404), whatever the UI shows.

## Accounts and separation

- Accounts live only in Manasites Cloud. The app server keeps an opaque web-session token in an
  httpOnly cookie (`tb_session`, SameSite=Lax, Secure in production) and asks the Cloud whose it is
  (cached 15 s, so a sign-out or a revoked account takes effect within that). Sign-out ends the
  session in the Cloud and clears the cookie. Requests that change something must come from the
  app's own origin (`APP_URL`, `MANASITES_HOSTED_ORIGINS`).
- **Keep me signed in on this device** (sign-in page, code step; on by default, the last choice is kept
  in the browser). On: a long Cloud session (`CLOUD_WEB_REMEMBER_DAYS`, 180, max 365) and a cookie that
  lasts as long. Off: a 1-day Cloud session and a browser-session cookie (gone when the browser closes).
  Google sign-in is always "on". **Sliding renewal:** when a remembered session is used with less than
  half its life left, the Cloud gives it a full life again (at most once a day) and answers
  `renewed: true`; the app server then sets the cookie again (`resolveSession` gets the response).
  Compatible both ways: an older web app sends no `remember` and gets the old 30-day session
  (`CLOUD_WEB_SESSION_DAYS`, never renewed); this web app with an older Cloud sets the cookie to the
  expiry the Cloud gave. The last used email is filled in (browser storage `manasites-hosted-email`).
- **Email checks at sign-in.** The page shows "Did you mean …@gmail.com?" under the email field for a
  near miss of a common domain (`src/hosted/emailTypo.ts`, one tap fixes it, never blocks), and the
  code step has "Wrong email? Change it". The Cloud refuses a code for a domain that can't take mail
  (no MX and no A/AAAA record, or no such domain): 400 `BAD_EMAIL_DOMAIN`, "We can't send email to
  @<domain>. Check the address for a typo." (shown under the field). A failed or slow (3 s) DNS
  lookup never blocks. On in production; `CLOUD_EMAIL_DOMAIN_CHECK=1|0` switches it
  (`cloud/src/email-domain.ts`, answers cached 1 hour).
- Every build, saved store, upload and preview carries its account. Every `/api/factory` route
  checks the session account; another account's build or store answers **404** exactly like one
  that doesn't exist. Lists only ever contain the account's own rows; the scheduler status only its
  own running builds; the build JSON carries no server paths or account ids.
- Each account has its own folder: `<builds folder>/accounts/<account>/` (builds) and `…/_intake/`
  (uploads). A build may only take a project from its own account's uploads.
- Two accounts may connect the same store with their own keys (one row each). A store that
  already has an active build answers 409 without naming another account's build.
- Links are fetched from our servers, so links to this machine or a private network are refused
  (`MANASITES_HOSTED_ALLOW_PRIVATE_URLS=1` allows them for local demos only; ignored in production).
  The "is this your website?" picture uses a throw-away headless browser, never the operator's
  signed-in profile. That browser and the "does it answer?" check go through a checking proxy
  (`server/hosted/safe-net.ts`): every request and every redirect is checked after DNS, and a private
  address is refused (SEC-08).
- No live link (2026-11-29): a build may compare against its uploaded files instead
  (`server/factory/local-reference.ts`). A plain HTML/CSS zip is served as it is on 127.0.0.1 for
  the build; no customer code runs. A JS project (React, Vite …) is built only inside bubblewrap
  (`bwrap`: no network, the app's secrets and other builds hidden). Without a working `bwrap` the web
  version refuses JS projects without a link, at upload, intake and the picture step. Zips are
  unpacked in Node with no `..`, absolute paths or links, and size limits (60k files / 1 GB).
- Tests: `tests/hosted.test.ts` (account A vs B: list, read, start, change, delete builds and
  stores, borrow uploads/folders/saved stores, previews, settings; credits) and
  `cloud/tests/web.test.ts` (web sessions, credits, credit packs).

## Credits

- A balance per account in the Cloud, in US dollars (`credit_ledger`: append-only, idempotent by
  reference). Added by the admin, by the sign-up grant (`CLOUD_SIGNUP_CREDITS_USD`), by Stripe
  credit packs (the landing page's Starter / Growth / Agency: `STRIPE_CATALOG` entries with
  `credits`; a full refund or a dispute takes the pack back; docs/launch-setup/08-stripe.md), or by
  Lemon Squeezy credit packs (`LEMONSQUEEZY_VARIANT_CREDITS=variantId:usd,…` or the admin
  `variantCredits` setting; a full refund takes the pack back).
- **Welcome credits** (admin Settings → "Free credits, new web accounts") go to a person **once**: the
  Cloud records the email key in `signup_grants` (migration 8: lower case, "+tag" dropped, Gmail
  dots and googlemail.com folded), so a Gmail dot/plus variant, a second invite or a deleted and
  re-created account gets no second grant. Other credits (admin, invite codes, packs) are not limited.
- **A build never holds more than is free:** with $5 free and a $10 budget, the build gets $5
  (`effectiveBudget`, server/hosted/accounts.ts); the New build review says so. Under $1 free, a new
  build or run is refused (402 `INSUFFICIENT_CREDITS`, "Ask Manasites support to add credits").
- **The owner changes an account's credits** in Admin → Customers → the customer → Credits (add or
  remove, with a note the customer sees). Works for web accounts (tests/hosted-signup.test.ts).
- **Each build has its own budget** (since 2026-12-08): the **Cost and budget** pop-up
  (`src/hosted/BudgetDialog.tsx`) opens on Start building, on a Draft's Start, on "stopped at its
  budget", on "could not start" and on the cost meter. `POST /api/factory/jobs` takes `budgetUsd`
  (+ `rememberBudget`); `PUT /api/hosted/jobs/:id/budget` changes it (a running run keeps its hold;
  the new budget applies from the next run). Budgets live in the settings row `hosted_budgets` (job id
  → credits; no database change). Builds without one, made before, use the account's **starting
  budget** (default `MANASITES_HOSTED_BUDGET_USD` = $10; the pop-up's "Use as my starting budget" box
  changes it). `GET /api/hosted/quote` without `pages` gives the range of a typical 5–8 page site.
  The budget is the most one build may charge. Queueing a run (new build, Start, Resume, Rebuild, Fix) only **checks** the credits
  (402 `INSUFFICIENT_CREDITS` when less than $1 is free, before anything is created). When the run
  **starts**, it places a **hold** in the Cloud for the budget minus what the build was already
  charged (never more than is free). A build waiting in the queue holds nothing. If the credits are
  gone by the time its turn comes, the build leaves the queue with the reason (draft: Start; ran
  before: Resume). Manasites Engine's cap for the run is the hold ÷ markup.
- **Builds at the same time** (`server/hosted/build-slots.ts`, set on Admin → AI engine): a build
  starts only when its account runs fewer builds than its plan's number (Solo 1, Studio 2, Agency 3,
  web credits 1, owner/admin 3), the server runs fewer than its number (3), and a build store is free
  (download builds). The card of a waiting build says why: "Waiting — your plan runs 1 build at a
  time" or "Waiting for a free build slot (2nd in line)".
- When the run ends (done, blocked, paused, cancelled) the Cloud charges **engine cost ×
  markup** (`CLOUD_CREDIT_MARKUP`, default 2; admin `creditMarkup` wins), never more than the hold,
  and frees the rest. **A run that ends as `failed` costs nothing** (since 2026-12-06): the app
  settles it with `waive: "platform_failure"` (server/hosted/billing.ts `waiveFor`), the Cloud
  charges $0, frees the hold and writes the audit line `credits.waived` with the engine cost (the AI
  usage still shows on the Usage page). A run that stops at its budget, or that the customer stops,
  is charged as before. "Check" runs use no AI and hold nothing. A sweep every minute settles anything
  missed; holds left open by a dead server stop counting after 48 hours (not charged).
- The build list and the progress card show each build's cost so far (charged runs + the running
  run at the markup), updated live.
- **Card top-ups** (docs/launch-setup/08-stripe.md): Settings → Credits and the credits button in the
  header have **Add credits** (Stripe Checkout, then back to Settings). A top-up started from a build
  or the new-build wizard remembers that page for the browser tab; Settings then offers "Back to your
  build". The out-of-credits messages (review step, start error, a build blocked for credits) show
  an **Add credits** form in place (or "Request credits in Settings" while card payments are off).
- **Cost estimate** (since 2026-12-11; plan and backtest: `_deliverables/2026-12-11_cost-estimate-plan/`).
  Credits only reach the browser: never AI prices or the markup.
  - **At upload:** `server/factory/site-features.ts` scans the zip (routes, page files, sections, code
    size, 3D) and saves the result in `intake.json`. `GET /api/hosted/quote?intake=<id>` (or `?pages=N`,
    or nothing for a typical site) answers "about $X · at most $Y" (`server/hosted/estimate.ts`,
    `quote.ts`). The review step and the "Cost and budget" pop-up show it.
  - **After planning:** the plan's pages and bands give a closer estimate (`afterPlanning` in
    `server/hosted/estimate-flow.ts`). While the pages build, the cost meter shows "$X used · about $Y
    to go" and the fix-round line (`GET /jobs/:id` → `job.estimate`).
  - **Owner switches** (Admin → Settings → Cost estimate; DB key `hosted_estimate_settings`). Both are
    OFF by default:
    - *Budget from the estimate:* a build holds its own "at most"; the customer picks no budget. A
      customer with less free credit than "at most" is asked to add credits first. If the plan is
      bigger than the upload showed, the build stops once with "Your website is bigger than we
      counted" (Continue = Resume, which raises the budget to the new "at most"). Page steps get an AI
      cap of 3 × their estimate (at least $1).
    - *"At most" is a promise* (needs the first switch): the engine may use up to 90% of the held
      credits (not 50%), so Manasites pays when a build costs more; at the limit the build pauses for
      the owner's check (`hostedEngineCap` in `holds.ts`).
  - **Log and calibration:** every start, plan, run end and alert goes to
    `<workspaceRoot>/.factory/estimates.jsonl`. `server/hosted/calibration.ts` compares real with
    estimated per site. From 5 finished sites it corrects "about"; from 9 it sets "at most" at the 90%
    level. A drift alarm shows when the last 10 builds move outside 0.85–1.15×. Admin → Settings →
    Cost estimate shows the table and the alerts (`GET /api/hosted/admin/estimates`).
- **Auto-recharge** (Settings → Credits): after a run settles, if the free credits are below the
  customer's low mark, the Cloud charges the saved card off-session to bring them up to the refill
  amount (limits per payment, per day and per month). A failed payment turns it off and emails.
- **Manage billing**: `POST /api/hosted/billing-portal` → the Cloud opens a Stripe customer-portal
  session that returns to `APP_URL/#settings`. Shown once the account has a Stripe customer.
- Web routes added 2026-12-06 (all need a signed-in session): `POST /api/hosted/billing-portal`,
  `GET` and `PUT /api/hosted/auto-recharge` (`enabled`, `lowUsd`, `targetUsd`, `consent`,
  `removeCard`), `GET /api/hosted/quote?pages=N`; `POST /api/hosted/topups` takes `saveCard`.

```bash
A="Authorization: Bearer $ADMIN_TOKEN"; C=http://127.0.0.1:8810
curl -H "$A" "$C/v1/admin/accounts?email=someone@example.com"                     # → account id, credits
curl -H "$A" -H 'Content-Type: application/json' -d '{"amountUsd":20,"note":"Launch promo"}' $C/v1/admin/accounts/<id>/credits
curl -H "$A" $C/v1/admin/accounts/<id>/credits                                    # balance + history
curl -H "$A" -H 'Content-Type: application/json' -d '{"creditMarkup":2.5,"variantCredits":{"12345":25}}' $C/v1/admin/settings
```

### Build chat credits

- Each chat request is two AI engine runs: a plan (cap $0.25 of AI) and, after **Apply**, the change
  (cap $1.00 of AI). Each run holds cap × markup from the account's free credits (never more than is
  free), and is settled when it ends. A run that fails with no AI cost is not charged. Owner accounts
  hold nothing.
- The chat has its own spend record per build (`<build id>-chat`), so it never uses the build's budget.
  The Usage page shows the calls as `chat:plan` and `chat:apply`.
- The chat history, the Undo copies and the run logs are files in `<builds>/.factory/chat/<build id>/`
  (outside the build folder, so the AI engine cannot change them).

### Build card pictures (since 2026-12-08)

- `GET /api/factory/jobs/:id/thumb` returns a 720 px JPEG of the website's home page (owner of the
  build only, like every `/jobs/:id` route). Code: `server/factory/thumbs.ts`.
- **Source 1:** the newest check picture of the home page (`qa/screenshots/factory/<round>/_home/react-desktop.png`),
  scaled down. No network.
- **Source 2:** when no check ran yet, one capture of the website (1440 px wide, top 2600 px) through
  the safe proxy (SEC-08). Never for uploaded files or local addresses.
- Cache: `<builds>/.factory/thumbs/<build id>.jpg`. A failed try writes `<build id>.fail` and is not
  retried for 1 hour. One picture is made at a time. Deleting the build deletes its picture.
- No AI cost. The browser is the same one the checks use (`QA_BROWSER_CHANNEL` picks an installed
  Chrome, for example on a PC without Playwright's Chromium).

## Settings

Setting names are `MANASITES_*` since 2026-11-29. The old `THEMEBOT_*` (and `VIBEPORT_*`) names
still work as a fallback; when both are set, the `MANASITES_*` value wins (even an empty one).
The web app sends `X-Manasites-Session` / `X-Manasites-Client-IP` to the Cloud; the Cloud also
accepts the old `X-ThemeBot-*` headers.

Since 2026-12-06 the stored and sent ids say Manasites too. Old values are still read:
- the engine id `manasites` (was `themebot`): the build-engine setting, the API's `engine` field, usage
  log lines. A saved setting `themebot` reads as `manasites`.
- the engine's log fields `manasites_*` and its result block `manasites` (were `themebot_*` /
  `themebot`). Build logs from before still show correctly (`engine/src/engine-names.ts`).
- the Stripe mark `metadata.product = "manasites"` (was `"vibeport"`; both count as ours).
- the extension port `manasites-connect` (was `vibeport-connect`; the extension answers both, and the
  web app tries the old name once when an old extension closes the new one).

Server paths: today the web app uses `/etc/vibeport-app/app.env`. After the server move
(`deploy/RENAME-SERVER.md`) it is `/etc/manasites-app/app.env`.

App server (hosted):

| Variable | Meaning |
|---|---|
| `MANASITES_HOSTED=1` | The switch. Turns on hosted mode; never set by the desktop app. |
| `MANASITES_CLOUD_URL` | Manasites Cloud (required; `https://` in production). In hosted mode it is used for web sessions and credits — not desktop passes. |
| `MANASITES_HOSTED_SERVICE_TOKEN` | The Cloud's `HOSTED_SERVICE_TOKEN` (required). |
| `MANASITES_ENGINE_API_KEY` | Manasites' Anthropic key — the only key hosted builds bill (never one saved in an operator screen). |
| `MANASITES_HOSTED_BUDGET_USD` | Default "Budget per build" for accounts that never set their own (10). The admin Settings page overrides it (stored in `app_settings` as `hosted_default_budget`). |
| `MANASITES_HOSTED_DEMO=1` | Local demo: no store contact, checking off. Refused in production. |
| `MANASITES_CHAT_FAKE_AI=1` | Build chat: a scripted AI engine plans and applies (no AI call, no credits). Tests and the local demo only; ignored in production. |
| `MANASITES_HOSTED_ALLOW_PRIVATE_URLS=1` | Local demo: allow localhost/private links. Ignored in production. |
| `MANASITES_HOSTED_DEV=1` | Required to run hosted mode when `NODE_ENV` is not `production` (local demos and tests; `npm run hosted:dev` sets it). Without it the server does not start (SEC-14). |
| `MANASITES_HOSTED_UNSANDBOXED_BUILDS=1` | **Unsafe, local testing only.** Builds uploaded JS projects without bubblewrap: the customer's build script runs as the app user and could read the app's secrets. Default off. Ignored in production. |
| `MANASITES_HOSTED_ORIGINS` | Extra browser origins allowed to send changes (comma-separated). |
| `MANASITES_ADMIN_EMAILS` | **Super admins** (the owner): the **Usage** page (`#usage`) and the whole **Admin** console (`#admin`), and their builds are owner builds (no credits, owner build slots). Everyone else gets the unknown-route 404. |
| `MANASITES_STAFF_EMAILS` | **Admins** set on the server (comma-separated), merged with the list on Admin → Settings → **Team** (app `hosted_staff_emails`). Admins see only Purchases, Invite codes and Build stores and pay for builds like customers. See "Console roles" below. |
| `MANASITES_CLOUD_ADMIN_TOKEN` | The Cloud's `ADMIN_TOKEN`, for the owner's **Admin** console (`/api/hosted/admin/*` → Cloud `/v1/admin/*`, docs/ADMIN-CONSOLE.md). Server-side only, never sent to a browser. Without it the console answers 503 "admin token not configured". On the server: copy it from `/etc/themebot-cloud/cloud.env` into `/etc/vibeport-app/app.env` with a command, never shown. |
| `MANASITES_BUILD_MODEL`, `MANASITES_FIX_MODEL` | `opus`, `sonnet` or `haiku`: the highest model the build steps / the fix rounds may use. Online the defaults are `sonnet` (every page; helpers pick Haiku themselves) and `opus` (fix rounds only). A step that asks for more gets the cap. |
| `MANASITES_HOSTED_STEP_BUILDS` | On by default: a build runs as short AI sessions, one per step (getting ready, planning, theme setup, store setup, one per page, one check per page, wrap-up), from the recipe in `cloud/recipe` in this process (`server/factory/step-service.ts`; step history in `factory/steps-build.json`). At most 2 steps run side by side. `off` goes back to one long `/clone-theme` session. A build that started as one session before this was on stays on it until a Rebuild. |
| `MANASITES_AI_DAILY_CAP_USD`, `MANASITES_AI_MONTHLY_CAP_USD` | Starting spend limits for the whole service (the admin Settings page overrides them). At the limit, new build runs are refused (429 `SPEND_LIMIT`) until the next UTC day/month. |
| `MANASITES_AI_ACCOUNT_DAILY_CAP_USD` | AI dollars one account's builds may use per UTC day (default 25; `0` = no cap). Over it, new builds of that account are refused (429 `SPEND_LIMIT`); a build that carries on still runs. Owner accounts have no account cap (SEC-12). Hosted start-up warns when no daily or monthly service limit is set. |
| `FACTORY_CONCURRENCY` | The default for builds the whole server runs at the same time (no value: 3). Admin → AI engine → **Builds at the same time** overrides it, together with the number per plan (`server/hosted/build-slots.ts`). |
| `MANASITES_ENGINE_USAGE_LOG` | The AI usage log (default `<FACTORY_WORKSPACE_ROOT>/.factory/ai-usage.jsonl`): one line per priced AI response, tagged with build / step / model. Since SEC-04 (2026-12-06) the runner writes it from the engine's `manasites_cost` lines; the engine never gets this setting. |
| `MANASITES_LEDGER_DIR` | Where each build's AI ledger is kept (SEC-04). Default online: `<MANASITES_DATA_DIR>/ledgers`, outside the builds folder; the runner writes it, never the engine. A build with a ledger in the old place (`<FACTORY_WORKSPACE_ROOT>/.factory/engine-ledger`) has its total carried over once. |
| `MANASITES_PREVIEWS_PER_DAY`, `MANASITES_UPLOADS_PER_DAY` | Link previews and project uploads one account may start per UTC day (defaults 30 and 20; `0` = no daily count). One preview and one upload at a time per account. Over a limit: 429 in plain words (SEC-16, `server/hosted/limits.ts`). The counts are in memory and start again at a restart. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | "Continue with Google" (server/hosted/google.ts). Both unset = no button, and `/api/hosted/auth/google/*` answers 404. In `/etc/vibeport-app/app.env`, never in the repo. Redirect URI to register at Google: `https://app.manasites.com/api/hosted/auth/google/callback` (built from `APP_URL`). |
| `HOSTED_DEV_FAKE_STRIPE=1`, `HOSTED_DEV_DIR` | `npm run hosted:dev` only (dev): the fake Stripe Cloud with stand-in Checkout and portal pages, and the demo data folder. See "Run it locally". |
| `MANASITES_SUPPORT_EMAIL` | The address the welcome card gives for "more credit" (none = no address shown). manasites.com has no mail (MX) records yet, so set it only once that mailbox receives mail. |
| `GOOGLE_OAUTH_AUTH_URL`, `GOOGLE_OAUTH_TOKEN_URL` | Tests and local demos only (a fake Google); ignored in production. |
| `APP_URL`, `DATABASE_URL`, `APP_ENCRYPTION_KEY`, `SESSION_SECRET`, `API_KEY_PEPPER` | As before (production requires them; the Shopify OAuth app variables are not needed in hosted mode). |

Manasites Cloud: `HOSTED_SERVICE_TOKEN` (32+ characters in production; unset = `/v1/web` answers
503), `CLOUD_WEB_SIGNUP` (`open`, or `invite`; `closed` is read as `invite`, as it always let invite
codes in), `CLOUD_SIGNUP_CREDITS_USD` (0), `CLOUD_CREDIT_MARKUP` (2), `CLOUD_WEB_SESSION_DAYS` (30, sessions of
web apps that don't send `remember`), `CLOUD_WEB_REMEMBER_DAYS` (180, max 365), `CLOUD_EMAIL_DOMAIN_CHECK` (on in production),
`LEMONSQUEEZY_VARIANT_CREDITS`. Card payments (Stripe):
`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_CATALOG`, `STRIPE_ALLOW_TEST_MODE`,
`STRIPE_SUCCESS_URL`, `STRIPE_CANCEL_URL`, `STRIPE_SITE_ORIGINS` (docs/launch-setup/08-stripe.md).
Routes: see `cloud/src/web.ts`, `cloud/src/billing` and docs/DESKTOP.md.

### What the owner changes on the admin Settings page (`#admin/settings`)

Env values are the defaults; a value saved on the page wins. Nothing on the page shows a secret.

| Setting | Stored in | Default (env) | Range |
|---|---|---|---|
| Minimum app version | Cloud `minAppVersion` | `MIN_APP_VERSION` (0.0.0) | like 1.2.3 |
| Web sign-up | Cloud `webSignup` | `CLOUD_WEB_SIGNUP` (open) | open, invite, closed |
| Free credits, new web accounts | Cloud `signupCreditsUsd` | `CLOUD_SIGNUP_CREDITS_USD` (0) | $0–100 |
| Credit markup | Cloud `creditMarkup` | `CLOUD_CREDIT_MARKUP` (3 since 2026-12-05; was 2) | 1–20 |
| Default budget per build | app `hosted_default_budget` | `MANASITES_HOSTED_BUDGET_USD` (10) | $1–500 |
| AI cap per day / month | app `hosted_spend_limits` | `MANASITES_AI_*_CAP_USD` (none) | > $0 or none |
| Builds at the same time: server, Solo, Studio, Agency, web, owner (Admin → AI engine) | app `hosted_build_slots` | `FACTORY_CONCURRENCY` (3), then 1 / 2 / 3 / 1 / 3 | 1–10 |

Read-only on the page: builds at the same time (set on Admin → AI engine), the Stripe catalog (plans,
users, billing, price ids), Stripe key test/live/missing and webhook set/missing, the mail sender
(`MAIL_FROM`), and the desktop timings (check-in every 5 min, pass 15 min, seat freed after 15 min).
Owner routes on this server: `GET /api/hosted/admin/app-settings`, `PUT /api/hosted/admin/app-settings
{ defaultBudgetUsd }` (null = back to the env), and `PUT /api/hosted/admin/limits` for the caps.

### Console roles (`server/hosted/roles.ts`)

| Role | Who | Sees | Billing |
|---|---|---|---|
| Super admin | `MANASITES_ADMIN_EMAILS` | Everything: the whole console, Usage, Team | Owner builds |
| Admin | Team list + `MANASITES_STAFF_EMAILS` | Purchases, Invite codes, Build stores | Like a customer |
| Customer | everyone else | no console | Credits |

- **Deny by default.** `ADMIN_ROUTES` in `roles.ts` lists every `/api/hosted/admin` route an admin may
  call: `GET /purchases` (and its CSV), `GET|POST /invites`, `POST /invites/:id/revoke`,
  `PATCH|DELETE /invites/:id`, `GET|POST /build-stores`, `PATCH|DELETE /build-stores/:id`,
  `POST /build-stores/:id/reset`. `adminGate` (mounted in front of every admin router) gives an admin
  the unknown-route answer (404 `{ "error": "Not available." }`, the same as any route that doesn't
  exist) on everything else. A new admin route is super-admin-only until it is listed. Customers get
  the same answer on every admin route.
- An admin's answers carry no "who in the team did it" (`by`, `createdBy`, `revokedBy`, `actor`, the
  CSV `by` column). Recording a payment by hand stays super-admin-only (it is on the customer page).
- Team (Admin → Settings → Team, super admin only): `GET/POST /api/hosted/admin/team`,
  `DELETE /api/hosted/admin/team/:email`. Checks: a valid email (422), not a super admin (422), not on
  the list yet (409); an env admin can't be removed here (422). One history line per change (also in
  the app audit table, `team.added` / `team.removed`). The role counts on the next request.
- `/api/hosted/me` says `role` (`super_admin` | `admin`; left out for customers). `isOwner` stays
  "super admin".
- The browser: the admin's console chunk holds only the three pages; the super admin's pages and menu
  are separate chunks (`admin/SuperAdminApp.tsx`, `admin/superNav.tsx`) that only a super admin
  loads. Any other `#admin/…` address sends an admin to Purchases without a message.

### Google sign-in

Authorization-code flow on the app server, switched off until both keys are set:

1. `GET /api/hosted/auth/google/start[?invite=MS-…]` makes a random `state` (also in an httpOnly
   cookie, 10 minutes), a `nonce` and a PKCE verifier (S256), and sends the browser to Google
   (`scope=openid email`).
2. `GET /api/hosted/auth/google/callback` checks the state against the cookie (one use), swaps the
   code at Google's token endpoint with the client secret and the verifier, and checks the ID token:
   `iss` is Google, `aud` is our client id, `exp` is in the future, `email_verified` is true, `nonce`
   matches. (The token comes straight from Google over TLS as the answer to our own request, so its
   signature is not checked again: OpenID Connect Core 3.1.3.7.)
3. The Cloud signs the verified address in (`POST /v1/web/auth/verified-email`, service token): an
   existing account by that email joins; a new one follows the sign-up mode (open; invite with the
   code carried through `?invite=`; closed refuses), with the welcome credits once per person.
4. Session cookie → `/#builds`. A failure → `/#signin?google=<reason>` and the page says why.

Owner setup (Google Cloud console → APIs & Services): an OAuth consent screen (External, app name
Manasites, scopes `openid` + `email`), then Credentials → OAuth client ID → Web application with the
redirect URI above. Put the two values in `/etc/vibeport-app/app.env` and restart the web app. Needs
the Cloud deploy that adds `/v1/web/auth/verified-email`.

Cloud routes for the sign-up path (`cloud/src/web.ts`): `GET /v1/web/signup` → `{ mode, creditsUsd }`
(the app falls back to the admin settings with `MANASITES_CLOUD_ADMIN_TOKEN` while the Cloud is older),
`POST /v1/web/auth/verified-email`.

Postgres: migration `007_hosted_accounts.sql` adds `account_id` to builds and saved stores and
makes saved stores unique per (account, store).

## The desktop app

Settings → Building now has **Build engine** (Claude Code / Manasites Engine) and **Budget per
build** (the per-build Claude API cap of Manasites Engine). The build panel shows the engine's cost
so far when a build ran on Manasites Engine. "Also look at the pages in a browser" needs the one-time
Claude-in-Chrome setup only on Claude Code — Manasites Engine (and so every hosted build) checks in
its own headless browser.

## Not done yet (before real customers)

- **Sandboxes:** builds still run as processes on the app server. Next: a Docker sandbox per build
  on worker servers (own filesystem, CPU/memory limits, egress firewall — which also closes the
  DNS-rebinding gap of the link check). Until then hosted mode is for trusted testers only.
- **Shopify one-click connect app** (OAuth) instead of pasting custom-app keys.
- **Marketing site** with sign-up and Lemon Squeezy credit-pack checkout.
- Recipe: hosted builds run the step recipe (`cloud/recipe`) in the app server itself, with no
  watermark. Serving the steps from the Cloud per account (watermarks, recipe off the worker) comes
  with the sandboxes.
- Fairer queueing between customers (today: one first-come queue, limited per account by plan and
  per server, `server/hosted/build-slots.ts`), email
  receipts, a usage page, account deletion / data export, Postgres-backed sessions cache for more
  than one app server.

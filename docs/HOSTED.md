# Manasites hosted mode (Manasites online)

The same Manasites web app, run as a service for many customers: **sign in → start a build → watch it
→ download the theme zip**, or, if the customer connects a store (optional), the build goes straight into
that store as a draft. One switch turns it on; without it the desktop app and the internal edition
behave exactly as before. Plan and status of the store-optional work: `docs/STORE-OPTIONAL-PLAN.md`.

```
browser ──cookie tb_session──▶ app server (THEMEBOT_HOSTED=1)            Manasites Cloud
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

`npm run hosted:qa` clicks through the whole flow in headless Chromium on a fresh data folder
(sign in, connect a store, budget, build from the demo website, live progress and cost, sign out,
a second account that sees nothing) and saves screenshots plus `results.json` to `_qa/hosted/`.

## What a customer gets

| Screen | What it does |
|---|---|
| Sign in | Two tabs: **Sign in** and **Create account** (direct links: `https://app.manasites.com/?signup=1` and `…/#signup`). Both are email → 6-digit code; "Continue with Google" shows when the server has its Google keys (below). A new email creates its account at the first sign-in when sign-up is **open** (the default; admin Settings → Web app, or `CLOUD_WEB_SIGNUP`). **Invite only**: a new account needs a valid invite code. **Closed**: no new accounts, and invite codes are refused. "Create account" asks the server which mode is on and what a new account gets (`GET /api/hosted/signup-info`): open = "Get $X free credit to try a build", invite = an invite-code field, closed = "Sign-ups are closed. Ask for an invite." |
| Welcome card | On Builds, for an account on the free web plan that never bought credits (`GET /api/hosted/welcome`): its free credit, three steps (start a build, choose how you get it: theme zip or your connected store, review the theme) and "Buying more credit": payments are coming soon; ask `THEMEBOT_SUPPORT_EMAIL` (no address set = "Manasites support adds credit for you on request"). "Hide" is remembered per account in that browser. |
| Header | Account email, free credits (and what running builds hold), Sign out. |
| Stores | Optional. "Connect your store (optional)": with a store, the build goes into it as a draft and sets up pages, menus and products; without one, the customer downloads the theme zip. The `*.myshopify.com` address + the custom app's Client ID and Client Secret (the keys the factory already uses). Saved per account, encrypted; the secret is never sent back and the Client ID only as `••••last4`. |
| New build | The existing wizard: name, website link and/or project `.zip`, the "is this your website?" picture, then **"How do you want the theme?"**: **Download a theme zip** (default, no store needed: straight to review, `delivery: 'download'`, no store fields sent) or **Send it to my Shopify store** (pick a connected store, its keys, review). Review, start. |
| Build page (download build) | No Storefront / Admin / Themes links (its store is a Manasites build store), the header reads "website → theme zip", and the finish box leads with **Download theme (.zip)** + the setup pack, then the Shopify import steps. While no build store is free the build waits as "Waiting to start · All build slots are busy right now". |
| Builds | The existing build list and build panel: live activity, live code, progress — plus **cost so far** against the budget. |
| Settings | Build engine (always Manasites Engine online), **Budget per build**, credits and their history. |

Hidden or switched off online: the terminal, the built-in browser, developer mode, local folder
pickers, Easy-mode store creation and the key-fetching bots (they drive the server's own Chrome and
create real stores), the global queue controls, the operator's AI-account and usage screens, QA
self-test. These routes don't exist in hosted mode (404), whatever the UI shows.

## Accounts and separation

- Accounts live only in Manasites Cloud. The app server keeps an opaque web-session token in an
  httpOnly cookie (`tb_session`, SameSite=Lax, Secure in production) and asks the Cloud whose it is
  (cached 15 s, so a sign-out or a revoked account takes effect within that). Sign-out ends the
  session in the Cloud and clears the cookie. Requests that change something must come from the
  app's own origin (`APP_URL`, `THEMEBOT_HOSTED_ORIGINS`).
- Every build, saved store, upload and preview carries its account. Every `/api/factory` route
  checks the session account; another account's build or store answers **404** exactly like one
  that doesn't exist. Lists only ever contain the account's own rows; the scheduler status only its
  own running builds; the build JSON carries no server paths or account ids.
- Each account has its own folder: `<builds folder>/accounts/<account>/` (builds) and `…/_intake/`
  (uploads). A build may only take a project from its own account's uploads.
- Two accounts may connect the same store with their own keys (one row each). A store that
  already has an active build answers 409 without naming another account's build.
- Links are fetched from our servers, so links to this machine or a private network are refused
  (`THEMEBOT_HOSTED_ALLOW_PRIVATE_URLS=1` allows them for local demos only; ignored in production).
  The "is this your website?" picture uses a throw-away headless browser, never the operator's
  signed-in profile.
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
- **Budget per build** (Settings, default `THEMEBOT_HOSTED_BUDGET_USD` = $10) is the most one build
  may charge. Starting a run (new build, Start, Resume, Rebuild, Fix) places a **hold** in the Cloud
  for the budget minus what the build was already charged; the Cloud refuses it (402
  `INSUFFICIENT_CREDITS`) when the free balance (balance − holds) is smaller — before anything is
  created. Manasites Engine's cap for the run is the hold ÷ markup.
- When the run ends (done, blocked, paused, cancelled, failed) the Cloud charges **engine cost ×
  markup** (`CLOUD_CREDIT_MARKUP`, default 2; admin `creditMarkup` wins), never more than the hold,
  and frees the rest. "Check" runs use no AI and hold nothing. A sweep every minute settles anything
  missed; holds left open by a dead server stop counting after 48 hours (not charged).
- The build list and the progress card show each build's cost so far (charged runs + the running
  run at the markup), updated live.

```bash
A="Authorization: Bearer $ADMIN_TOKEN"; C=http://127.0.0.1:8810
curl -H "$A" "$C/v1/admin/accounts?email=someone@example.com"                     # → account id, credits
curl -H "$A" -H 'Content-Type: application/json' -d '{"amountUsd":20,"note":"Launch promo"}' $C/v1/admin/accounts/<id>/credits
curl -H "$A" $C/v1/admin/accounts/<id>/credits                                    # balance + history
curl -H "$A" -H 'Content-Type: application/json' -d '{"creditMarkup":2.5,"variantCredits":{"12345":25}}' $C/v1/admin/settings
```

## Settings

App server (hosted):

| Variable | Meaning |
|---|---|
| `THEMEBOT_HOSTED=1` | The switch. Turns on hosted mode; never set by the desktop app. |
| `THEMEBOT_CLOUD_URL` | Manasites Cloud (required; `https://` in production). In hosted mode it is used for web sessions and credits — not desktop passes. |
| `THEMEBOT_HOSTED_SERVICE_TOKEN` | The Cloud's `HOSTED_SERVICE_TOKEN` (required). |
| `THEMEBOT_ENGINE_API_KEY` | Manasites' Anthropic key — the only key hosted builds bill (never one saved in an operator screen). |
| `THEMEBOT_HOSTED_BUDGET_USD` | Default "Budget per build" for accounts that never set their own (10). The admin Settings page overrides it (stored in `app_settings` as `hosted_default_budget`). |
| `THEMEBOT_HOSTED_DEMO=1` | Local demo: no store contact, checking off. Refused in production. |
| `THEMEBOT_HOSTED_ALLOW_PRIVATE_URLS=1` | Local demo: allow localhost/private links. Ignored in production. |
| `THEMEBOT_HOSTED_UNSANDBOXED_BUILDS=1` | **Unsafe, local testing only.** Builds uploaded JS projects without bubblewrap: the customer's build script runs as the app user and could read the app's secrets. Default off. Ignored in production. |
| `THEMEBOT_HOSTED_ORIGINS` | Extra browser origins allowed to send changes (comma-separated). |
| `THEMEBOT_ADMIN_EMAILS` | Accounts that see the owner's **Usage** page (`#usage`) and the **Admin** console (`#admin`): AI cost of every build and call, charges, margin, CSV, spend limits. Everyone else gets 404. |
| `THEMEBOT_CLOUD_ADMIN_TOKEN` | The Cloud's `ADMIN_TOKEN`, for the owner's **Admin** console (`/api/hosted/admin/*` → Cloud `/v1/admin/*`, docs/ADMIN-CONSOLE.md). Server-side only, never sent to a browser. Without it the console answers 503 "admin token not configured". On the server: copy it from `/etc/themebot-cloud/cloud.env` into `/etc/vibeport-app/app.env` with a command, never shown. |
| `THEMEBOT_BUILD_MODEL`, `THEMEBOT_FIX_MODEL` | `opus`, `sonnet` or `haiku`: the highest model the build steps / the fix rounds may use. Online the defaults are `sonnet` (every page; helpers pick Haiku themselves) and `opus` (fix rounds only). A step that asks for more gets the cap. |
| `THEMEBOT_HOSTED_STEP_BUILDS` | On by default: a build runs as short AI sessions, one per step (getting ready, planning, theme setup, store setup, one per page, one check per page, wrap-up), from the recipe in `cloud/recipe` in this process (`server/factory/step-service.ts`; step history in `factory/steps-build.json`). At most 2 steps run side by side. `off` goes back to one long `/clone-theme` session. A build that started as one session before this was on stays on it until a Rebuild. |
| `THEMEBOT_AI_DAILY_CAP_USD`, `THEMEBOT_AI_MONTHLY_CAP_USD` | Starting spend limits for the whole service (the admin Settings page overrides them). At the limit, new build runs are refused (429 `SPEND_LIMIT`) until the next UTC day/month. |
| `FACTORY_CONCURRENCY` | Builds that run at the same time (2); the rest wait in the queue. Shown read-only on the admin Settings page. |
| `THEMEBOT_ENGINE_USAGE_LOG` | The AI usage log (default `<FACTORY_WORKSPACE_ROOT>/.factory/ai-usage.jsonl`): one line per priced AI response, tagged with build / step / model. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | "Continue with Google" (server/hosted/google.ts). Both unset = no button, and `/api/hosted/auth/google/*` answers 404. In `/etc/vibeport-app/app.env`, never in the repo. Redirect URI to register at Google: `https://app.manasites.com/api/hosted/auth/google/callback` (built from `APP_URL`). |
| `THEMEBOT_SUPPORT_EMAIL` | The address the welcome card gives for "more credit" (none = no address shown). manasites.com has no mail (MX) records yet, so set it only once that mailbox receives mail. |
| `GOOGLE_OAUTH_AUTH_URL`, `GOOGLE_OAUTH_TOKEN_URL` | Tests and local demos only (a fake Google); ignored in production. |
| `APP_URL`, `DATABASE_URL`, `APP_ENCRYPTION_KEY`, `SESSION_SECRET`, `API_KEY_PEPPER` | As before (production requires them; the Shopify OAuth app variables are not needed in hosted mode). |

Manasites Cloud: `HOSTED_SERVICE_TOKEN` (32+ characters in production; unset = `/v1/web` answers
503), `CLOUD_WEB_SIGNUP` (`open`, or `invite`; `closed` is read as `invite`, as it always let invite
codes in), `CLOUD_SIGNUP_CREDITS_USD` (0), `CLOUD_CREDIT_MARKUP` (2), `CLOUD_WEB_SESSION_DAYS` (30),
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
| Credit markup | Cloud `creditMarkup` | `CLOUD_CREDIT_MARKUP` (2) | 1–20 |
| Default budget per build | app `hosted_default_budget` | `THEMEBOT_HOSTED_BUDGET_USD` (10) | $1–500 |
| AI cap per day / month | app `hosted_spend_limits` | `THEMEBOT_AI_*_CAP_USD` (none) | > $0 or none |

Read-only on the page: builds at the same time (`FACTORY_CONCURRENCY`), the Stripe catalog (plans,
users, billing, price ids), Stripe key test/live/missing and webhook set/missing, the mail sender
(`MAIL_FROM`), and the desktop timings (check-in every 5 min, pass 15 min, seat freed after 15 min).
Owner routes on this server: `GET /api/hosted/admin/app-settings`, `PUT /api/hosted/admin/app-settings
{ defaultBudgetUsd }` (null = back to the env), and `PUT /api/hosted/admin/limits` for the caps.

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
(the app falls back to the admin settings with `THEMEBOT_CLOUD_ADMIN_TOKEN` while the Cloud is older),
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
- Fair queueing between customers (today one shared queue, `FACTORY_CONCURRENCY`), email
  receipts, a usage page, account deletion / data export, Postgres-backed sessions cache for more
  than one app server.

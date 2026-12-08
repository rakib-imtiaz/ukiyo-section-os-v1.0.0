# Existing Manasites credits, cost-metering and payment code (for a credit top-up plan)

All paths are relative to `C:/patrick_workspace/SHOPIFY_APP/themebot-desktop`. Citations are `file:line` in
the working tree as read on 2026-12-05 (read-only; no server, Stripe or .env access). "Local" means the
code is in this folder; whether the server runs the same code was not checked (see the Gaps).

## 1. Credits ledger: storage, units, charging, markup, running out

### Takeaway
Credits live in the **Cloud** (SQLite) as an **append-only ledger of signed micro-dollars** (balance = SUM),
idempotent by a unique `ref`, plus a **holds** table. A build run **holds** its budget when it starts and
is **charged once when the run ends**: engine AI cost × markup (default **×2**), capped at the hold. The
engine stops itself at hold ÷ markup, so a run can't spend past its hold; there is no per-call charge.

### Cited Findings
**Tables and migrations (cloud/src/db.ts)**
- Migrations are append-only, tracked by `PRAGMA user_version` — `cloud/src/db.ts:3`, `cloud/src/db.ts:475-480`.
- Migration 4 creates `credit_ledger` (`id`, `account_id`, `amount_micros INTEGER`, `kind TEXT`, `ref TEXT UNIQUE`, `note`, `created_at`) and `credit_holds` (`account_id`, `ref`, `amount_micros`, `status IN ('open','settled','released','expired')`, `charged_micros`, `note`, `created_at`, `settled_at`, PK `(account_id, ref)`) — `cloud/src/db.ts:247-287`.
- `credit_ledger.kind` has no CHECK constraint (free text) — `cloud/src/db.ts:268`.
- Migration 5 adds `credit_holds.engine_micros` (the real AI cost of the run) — `cloud/src/db.ts:288-295`.
- Migration 6 adds Stripe columns on `accounts` and the `stripe_checkouts` table (`session_id` PK, `kind IN ('subscription','license','credits')`, `credits_micros`, `payment_intent_id`, `reversed_at`, `reversed_reason`) — `cloud/src/db.ts:296-330`.
- Migration 7 adds `purchases` (one row per money event, `amount_cents`, `currency`, `kind IN ('new','renewal','license','credits','refund','dispute','manual','comp')`, `status IN ('paid','refunded','disputed','pending','failed')`, `ref UNIQUE`) and `invite_codes.credits_usd` (0–500) — `cloud/src/db.ts:331-432`, `cloud/src/db.ts:390`.
- Migration 8 adds `signup_grants` (welcome credits once per email key) — `cloud/src/db.ts:433-448`.
- The hourly prune deletes `webhook_events` older than 90 days and marks holds older than 2 days `expired` — `cloud/src/db.ts:572`, `cloud/src/db.ts:576`.

**Units and functions (cloud/src/credits.ts)**
- Header: balance in USD, append-only ledger of signed micro-dollars; grant / hold / settle / release lifecycle; holds left open stop counting after `HOLD_TTL_MS` and are not charged — `cloud/src/credits.ts:1-12`.
- `HOLD_TTL_MS = 48 h`; `toMicros(usd)` = round(usd × 1,000,000); `toUsd` rounds to cents for display — `cloud/src/credits.ts:16-20`.
- Ledger kinds: `'grant' | 'adjust' | 'signup' | 'purchase' | 'refund' | 'charge'` — `cloud/src/credits.ts:22`.
- `creditSummary` → `{ balanceUsd, heldUsd, availableUsd = balance − open holds, markup }` — `cloud/src/credits.ts:41-45`.
- `addCredits` inserts with `ON CONFLICT (ref) DO NOTHING`; a repeat with the same ref returns false; `signup` entries also pass `claimSignupGrant` (once per email key). No lower bound on the balance — `cloud/src/credits.ts:53-66`.
- `placeHold`: in a DB transaction; idempotent per (account, ref); refuses with **402 `INSUFFICIENT_CREDITS`** when `available < amount`; its message says "ask Manasites support to add credits" — `cloud/src/credits.ts:77-97` (message at `:91`).
- `settleHold`: charge = `min(hold, engineUsd × creditMarkup)`; writes a negative `charge` ledger row with ref `hold:<account>:<ref>`; idempotent — `cloud/src/credits.ts:99-119` (formula at `:110`).
- `releaseHold`: nothing charged — `cloud/src/credits.ts:121-129`.
- `usageReport` returns per-run AI cost, charge and margin, plus `creditsIn` by ledger kind — `cloud/src/credits.ts:172-216`.

**Markup**
- `creditMarkup(ctx)`: admin setting `creditMarkup` (1–20) wins over env — `cloud/src/credits.ts:26-30`.
- Env `CLOUD_CREDIT_MARKUP`, default **2**, clamped 1–20 — `cloud/src/config.ts:51-55`, `cloud/src/config.ts:219`.
- Admin API `POST /v1/admin/settings { creditMarkup }` checks 1–20 — `cloud/src/admin.ts:264-267`.
- An owner build falls back to markup 2 if the Cloud does not answer — `server/hosted/billing.ts:83`.
- UI text: "$40.00 of credits = up to $20.00 of AI work" — `src/hosted/CreditsPill.tsx:20-23`, `src/factory/NewJobWizard.tsx:138-141`.
- Open TODO: "markup ×2 → ×3, default 'Budget per build' $10 → about $75 (needs a deploy)" — `TODO.md:265`.

**How a build is charged (web app side, server/hosted/)**
- Lifecycle: queueing only checks credits; **the hold is placed when the run starts** (scheduler → `build-slots.ts holdAtLaunch` → `placeRunHold`); settle when the run ends; a sweep every minute settles anything missed; "Check" runs hold nothing; owner builds skip the Cloud hold — `server/hosted/billing.ts:1-18`, `server/hosted/build-slots.ts:10-12`, `server/hosted/build-slots.ts:147-171`.
- Hold amount = "Budget per build" − what this build was already charged, clamped to free credits (`effectiveBudget`); refused (402) if under `MIN_RUN_USD` = $1 — `server/hosted/billing.ts:66-78`, `server/hosted/accounts.ts:71-82`.
- Hold ref is `job-<jobId>-run-<n>`; run numbers are never reused — `server/hosted/billing.ts:112-115`.
- The web app stores which hold belongs to which run in an app-DB settings row `hosted_holds`, and per-build totals in `hosted_charges` (serialized in-process) — `server/hosted/holds.ts:1-7`, `server/hosted/holds.ts:28-37`.
- Engine cap for the run = `ledgerBefore + hold ÷ markup` — `server/hosted/holds.ts:83-88`; used by `buildEngineSelection` in hosted mode — `server/factory/runner.ts:172-176`.
- Settle sends `engineUsd = engine ledger total − ledgerBefore`; on Cloud 404 the hold is forgotten (charged 0); other failures keep the hold for the sweep — `server/hosted/billing.ts:150-174`.
- `startBilling` settles on scheduler idle plus a 60 s sweep — `server/hosted/billing.ts:213-223`.

**Budgets and limits (running out)**
- "Budget per build" is in **credits**, default `MANASITES_HOSTED_BUDGET_USD` = $10, max $500, min $1 — `server/hosted/config.ts:5`, `server/hosted/config.ts:33`, `server/hosted/config.ts:43`, `server/hosted/accounts.ts:30-62`.
- Admin default budget setting `hosted_default_budget` — `server/hosted/accounts.ts:41-57`, routes `server/hosted/routes.ts:205-229`.
- `BUDGET_USED` (402) when the build's budget is spent: "Raise 'Budget per build' in Settings, then press Resume" — `server/hosted/billing.ts:70`, `server/hosted/billing.ts:76`.
- When the cap is reached mid-run the engine refuses the next request (`BudgetExceeded`), the session ends with outcome `budget`, and the build stops keeping what it built — `engine/src/cost.ts:124-129`, `server/factory/runner.ts:268`, `server/factory/runner.ts:675`.
- Before each session start the runner refuses if the ledger is already at the cap — `server/factory/runner.ts:423-425`.
- Parallel sessions of one build can pass the cap by one request at most (session reserves) — `server/factory/runner.ts:234-247`.
- Server-wide AI spend limits per day / month (admin setting or `MANASITES_AI_DAILY_CAP_USD` / `MANASITES_AI_MONTHLY_CAP_USD`); a build that already spent passes the daily limit but not the monthly one; 429 `SPEND_LIMIT` — `server/hosted/usage.ts:9-11`, `server/hosted/usage.ts:56-118`.
- Owner raised daily limit $20 → $50 and a client budget to $45 for overnight tests (review open) — `TODO.md:26`.
- Builds at the same time per plan (web credits 1, owner 3) — `server/hosted/build-slots.ts:1-8`, `server/hosted/build-slots.ts:23-29`.

### Inferences
- There is no per-AI-call debit. The per-call meter exists (section 2), but money moves only at hold (start) and settle (end). A top-up during a run does not raise that run's cap; the build stops at `budget` and the customer must press Resume (a new hold for budget − charged).
- Because settle caps the charge at the hold (`credits.ts:110`), any engine overrun past the cap (one request, `runner.ts:234-247`) is paid by Manasites, not the customer.
- Settle reads the markup **at settle time** (`credits.ts:110`), while the engine cap used the markup saved in the hold at start (`holds.ts:86-87`). If an admin changes the markup during a run, the charge uses the new value (still capped at the hold).
- `placeHold` runs inside a synchronous SQLite transaction, so two holds for one account can't both pass the balance check.

### Gaps
- Whether the live server runs migrations 6–9 and the hold-at-start code (`TODO.md:156` and `TODO.md:163` say "local, not deployed" on 2026-11-29) could not be checked read-only.

## 2. Cost meter: how AI usage is priced and how it links to credits

### Takeaway
The hosted engine prices **every API response** with `engine/src/models.ts` rates, reserves the worst case
before sending, and appends to a **per-build ledger file** (enforces the cap) and the server-wide
**`ai-usage.jsonl`** (reporting and spend limits). Credits link to it only through the run total that
`settleRun` sends to the Cloud. `server/factory/engines.ts PRICES` is a separate estimate table for Claude
Code / desktop sessions.

### Cited Findings
- Cost meter design: prices `usage` as the API bills it (iterations, compaction, cut-off requests); budget is per build, shared by all sessions through a ledger file; worst case reserved before sending — `engine/src/cost.ts:1-16`.
- `ledgerTotal(file)` sums the `usd` of every line — `engine/src/cost.ts:105-122`.
- `CostMeter.reserve` / `reserveFor` refuse a request that does not fit (`BudgetExceeded`) — `engine/src/cost.ts:148-224`.
- Each priced response is appended to the build ledger and to the usage log (with tags) — `engine/src/cost.ts:298-307`.
- The one model + price table for the engine (Opus 5.5 $4/$20, Sonnet 5.5 $2/$10, Haiku 5.5 $0.10/$0.50 with a long-prompt card; OpenRouter models; unknown models billed at the highest rates) — `engine/src/models.ts:1-23`, `engine/src/models.ts:61-91`, `engine/src/models.ts:106-110`, `engine/src/models.ts:138-142`.
- Per-build ledger path: `<workspace>/.factory/engine-ledger/<jobId>.jsonl` (outside the build folder, so a rebuild can't reset it) — `server/factory/runner.ts:184-188`.
- Usage log: `<workspace>/.factory/ai-usage.jsonl` (or `MANASITES_ENGINE_USAGE_LOG`), passed to the engine with tags — `server/factory/runner.ts:190-194`, `server/factory/runner.ts:445`; engine gets `--max-budget-usd` and `--ledger` — `server/factory/runner.ts:453`.
- `server/hosted/usage.ts` reads the usage log for the owner's Usage page and spend limits, and joins Cloud charges to builds by the `job-<id>-run-<n>` ref — `server/hosted/usage.ts:1-11`, `server/hosted/usage.ts:32-52`, `server/hosted/usage.ts:184-195`.
- `server/factory/engines.ts PRICES`: API list prices per model prefix, "an estimate — subscription plans are not billed per token" — `server/factory/engines.ts:223-252`.
- `session-usage.ts`: desktop step usage is the customer's own AI spend, "never our cost" — `server/factory/session-usage.ts:1-7`, `server/factory/session-usage.ts:30-49`.
- A test keeps the engine table and the dashboard table in agreement — `engine/tests/models-cost.test.ts:30`.
- CLAUDE.md rule: every AI call must be visible on the Usage page; manual calls get an "internal" line — `CLAUDE.md:51-54`.

### Inferences
- A per-call debit ("pay as you go" from the balance) would need the Cloud to see each call. Today only the web app sees calls (local files). The simplest top-up design keeps hold/settle and adds money to the balance; it does not need the meter to change.

### Gaps
- Meter accuracy versus the provider's console is an open validation item (V2), not measured in code — `_deliverables/2026-12-02_pricing/Manasites-Web-Pricing-Evidence-2026-12-02.md:539`.

## 3. Credit requests, admin grants, free trial and promo credits

### Takeaway
Customers can **ask** for credits ($1–$500); the owner approves on Admin → Credit requests, which **grants
free credits** through the Cloud admin API. Admins can also add or remove credits per customer, attach
credits to invite codes and new customers, and set welcome credits. Approving **charges nothing**: a
`TODO(stripe)` marks where payment should go. There is no separate "promo" ledger kind.

### Cited Findings
**Credit requests (web app)**
- Routes and rule: customer `GET/POST /api/hosted/credit-requests`; owner `GET /api/hosted/admin/credit-requests`, `POST …/:id/approve|decline`; "No Stripe yet: approving grants the credits for free" — `server/hosted/credit-requests.ts:1-11`.
- Stored as one JSON array in the app settings row `hosted_credit_requests`, max 2,000 kept, writes serialized in-process — `server/hosted/credit-requests.ts:31-50`.
- Limits: $1–$500 (`MAX_REQUEST_USD`), one open request at a time (409 `REQUEST_OPEN`), 5 per day (429) — `server/hosted/credit-requests.ts:32-34`, `server/hosted/credit-requests.ts:62-65`, `server/hosted/credit-requests.ts:89-96`.
- Approve calls Cloud `POST /v1/admin/accounts/:id/credits { amountUsd, note }` with `MANASITES_CLOUD_ADMIN_TOKEN` (503 if not set), 15 s timeout — `server/hosted/credit-requests.ts:103-119`.
- `TODO(stripe): charge through Stripe here before granting (test mode first; metadata.product = "vibeport")` — `server/hosted/credit-requests.ts:150-151`.
- Double-click guard is an in-memory `deciding` Set plus the status check — `server/hosted/credit-requests.ts:135-145`.

**Admin grants (Cloud)**
- `POST /v1/admin/accounts/:id/credits { amountUsd, note? }`: ±$10,000, kind `grant` (positive) or `adjust` (negative), **no `ref`** — `cloud/src/admin.ts:146-160`.
- Admin UI: Customer → Credits tab calls that route — `src/hosted/admin/CustomerPage.tsx:292-303`, `src/hosted/admin/api.ts:139`.
- New customer with `creditsUsd` (≤ $10,000), ref `admin-create:<account>` — `cloud/src/admin-console.ts:303-324`.
- "Record a payment" (`POST /v1/admin/purchases`) writes a `purchases` row only; it adds **no** credits — `cloud/src/admin-console.ts:448-475`.

**Free trial / welcome credits**
- On first sign-in an open-mode account gets `signupCredits` once, ref `signup:<account>`, kind `signup` — `cloud/src/web.ts:195-196`.
- Once per person by email key (`signup_grants`) — `cloud/src/credits.ts:61-62`, `cloud/src/db.ts:433-448`, `docs/HOSTED.md:106-109`.
- Env `CLOUD_SIGNUP_CREDITS_USD` default 0; admin `signupCreditsUsd` setting wins — `cloud/src/config.ts:218`, `cloud/src/admin.ts:244-248`.
- Owner task: set $5 in Admin → Settings — `TODO.md:239`; the pricing evidence recommends $3 — `_deliverables/2026-12-02_pricing/Manasites-Web-Pricing-Evidence-2026-12-02.md:493`.

**Promo-like credits**
- Invite codes carry `credits_usd` (0–500), granted once per (code, account), ref `invite:<codeId>:<account>` — `cloud/src/db.ts:390`, `cloud/src/invites.ts:213`.
- Stripe Checkout allows promotion codes (`allow_promotion_codes: true`) — `cloud/src/billing/routes.ts:68`.
- Owner decision open: should a 100%-off promo or a Stripe free trial grant access? Today only a paid checkout does — `TODO.md:260`.

**Owner builds**
- Accounts in `MANASITES_ADMIN_EMAILS` skip credits (local hold only; still logged and counted in server caps) — `server/hosted/billing.ts:16-18`, `server/hosted/billing.ts:122-134`.

### Inferences
- The admin grant has no `ref`, so it is not idempotent. If the 15 s call times out after the Cloud wrote the grant, the request stays "open" and a second approve adds the credits again.
- Credit requests live in one settings row with a process-local lock, so a second app server would break the lock.

### Gaps
- Whether approving works on the server depends on `MANASITES_CLOUD_ADMIN_TOKEN` being set there (`TODO.md:163` "approving needs THEMEBOT_CLOUD_ADMIN_TOKEN on the server"); not checked.

## 4. Stripe code, docs and live status (and Lemon Squeezy)

### Takeaway
A full Stripe integration is **built and tested locally but not deployed**: Checkout sessions for catalog
keys (subscriptions, licenses and **credit packs**), a thanks-page confirm route, a signed webhook with an
event inbox, re-reading every object from Stripe, refunds and disputes, and a `purchases` record.
It is built for the **landing page** (guest buyer, account found by email), not for a signed-in top-up
inside the web app. It has no custom amounts, no saved cards, no auto-recharge and no tax setting.

### Cited Findings
**Wiring and routes**
- Mounted at `/v1/webhooks/stripe` (raw body, before the JSON parser) and `/v1/billing/*` — `cloud/src/app.ts:5-7`, `cloud/src/app.ts:79-81`.
- `GET /v1/billing/catalog`, `GET /v1/billing/checkout/:key[?email=]` (303 to Stripe), `POST /v1/billing/confirm {sessionId}`, `POST /v1/webhooks/stripe` — `cloud/src/billing/routes.ts:1-9`.
- Checkout params: `line_items: [{ price, quantity: 1 }]`, `client_reference_id: item.key`, `metadata { product: "vibeport", catalog_key }`, `allow_promotion_codes: true`, `customer_email` only if `?email=` given, `payment_intent_data.metadata` and `customer_creation: 'always'` for payment mode — `cloud/src/billing/routes.ts:60-74`.
- No `automatic_tax`, `tax_id_collection`, `price_data`, `adjustable_quantity`, `setup_future_usage` or account id in the params — `cloud/src/billing/routes.ts:60-74` (absence).
- The checkout route is a public GET link, rate-limited 30 per 10 min per IP — `cloud/src/billing/routes.ts:99-112`.
- Confirm route re-reads the session and applies it in a transaction (same function as the webhook) — `cloud/src/billing/routes.ts:114-152`.
- Webhook: 503 if `STRIPE_SECRET_KEY` or `STRIPE_WEBHOOK_SECRET` missing; HMAC signature check with 300 s tolerance and two secrets during a roll; a Stripe read-back failure answers 502 so Stripe retries — `cloud/src/billing/routes.ts:157-179`, `cloud/src/billing/stripe-api.ts:71-89`.
- REST client without SDK, pinned API version `2024-06-20`; headers are only `Authorization`, `Stripe-Version`, `Content-Type` (**no `Idempotency-Key`**) — `cloud/src/billing/stripe-api.ts:1-11`, `cloud/src/billing/stripe-api.ts:41-69`.

**Grants, idempotency, shared account**
- Rules: grants only from data read back from Stripe; one paid session grants once (`stripe_checkouts` row in the same transaction); each event applied once (`webhook_events`, source `stripe`); only Manasites objects count (catalog price, stored ids, `metadata.product = "vibeport"`) — `cloud/src/billing/stripe.ts:1-32`, `cloud/src/billing/stripe.ts:78-81`.
- `applyPaidSession`: requires `status complete` + `payment_status paid`, exactly one line item, a catalog price, matching mode, a customer email; skips a payment already refunded or disputed — `cloud/src/billing/stripe.ts:284-325`.
- **Credit pack grant**: USD = `creditsUsd × quantity`; account found **by email** (created on plan `web` if new); ledger kind `purchase`, ref `stripe-session:<id>` — `cloud/src/billing/stripe.ts:274-282`, `cloud/src/billing/stripe.ts:300-305`.
- Event handling: `checkout.session.completed/async_payment_succeeded`, `…async_payment_failed/expired` (record only), `customer.subscription.*`, `invoice.paid`, `charge.refunded`, `charge.dispute.created`; everything else "not handled" — `cloud/src/billing/stripe.ts:468-532`.
- Inbox: duplicate events answered as "already applied"; replayable (config) outcomes are not marked delivered — `cloud/src/billing/stripe.ts:534-566`.
- Refund / dispute of a credit pack: **full** refund or any dispute takes the whole pack back once (ledger kind `refund`, ref `stripe-reversal:<session>`); partial refunds take nothing back — `cloud/src/billing/stripe.ts:433-447`.
- `purchases` rows for checkouts, renewals, refunds (by newly refunded amount) and disputes, each with a unique ref — `cloud/src/billing/stripe.ts:315-322`, `cloud/src/billing/stripe.ts:347-383`, `cloud/src/purchases.ts:1-12`, `cloud/src/purchases.ts:50-65`.
- Currency is recorded from the session (`currencyOf`), default `usd` — `cloud/src/purchases.ts:45-48`, `cloud/src/purchases.ts:59`.

**Catalog and config**
- Catalog format: `{ "starter": { "price": "price_…", "credits": 100 } }` is a one-time credit pack in USD (≤ 100,000); one price sells one thing; admin `stripeCatalog` setting wins per key — `cloud/src/billing/catalog.ts:1-18`, `cloud/src/billing/catalog.ts:23-34`, `cloud/src/billing/catalog.ts:50-54`, `cloud/src/billing/catalog.ts:89-102`.
- Config: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_CATALOG`, `STRIPE_ALLOW_TEST_MODE`, success / cancel URLs, `STRIPE_SITE_ORIGINS` — `cloud/src/config.ts:36-44`.
- Default success URL is the **landing page** `thanks.html?session_id={CHECKOUT_SESSION_ID}`; production site `https://manasites.com` — `cloud/src/config.ts:134-149`.
- Startup warnings for a test key in production, no webhook secret, empty catalog — `cloud/src/billing/stripe.ts:119-136`.

**Docs: docs/launch-setup/08-stripe.md**
- Status table: code built and tested 2026-11-25 (31 tests with a fake Stripe); **not deployed**; webhook endpoint **not registered**; live mode **not yet** — `docs/launch-setup/08-stripe.md:10-16`.
- Purchase flow via landing page → Checkout → thanks page → confirm; webhook does the same — `docs/launch-setup/08-stripe.md:18-29`.
- Proposed packs: Starter $99 → $100 credits, Growth $299 → $330, Agency $899 → $1,080 — `docs/launch-setup/08-stripe.md:66-68`, `docs/launch-setup/08-stripe.md:96-98`.
- Webhook events to subscribe — `docs/launch-setup/08-stripe.md:99-106`; going live only after "deploy" — `docs/launch-setup/08-stripe.md:150-157`.

**Why it is not live (TODO.md)**
- Code done 2026-11-25; still open: a real test-mode purchase, then the deploy — `TODO.md:257`.
- Owner to create test-mode prices and send price ids — `TODO.md:258`; register the webhook endpoint — `TODO.md:259`.
- Owner to put a Stripe **test** key in the secrets file (Claude may not open it) — `TODO.md:293`, `TODO.md:328`.
- Owner to apply for Stripe Managed Payments (Stripe as merchant of record, global tax) — `TODO.md:256`.
- "Manage billing" customer portal not built — `TODO.md:262`.
- Keep one Stripe account (Ukiyo Productions brand); statement text `MANASITES`; "payments processed by Ukiyo Productions" line — `TODO.md:374-377`.
- Console error from the catalog request while Stripe isn't live — `TODO.md:386`.
- Request-credits → later Stripe invoice/checkout — `TODO.md:149`.
- Pricing model undecided (decision cards 1–12; option D: per-site prices + packs as prepaid balance) — `TODO.md:133`, `_deliverables/2026-12-02_pricing/Manasites-Web-Pricing-Evidence-2026-12-02.md:24`, `…:484`.
- Owner decision open on how customers add credits before payments exist — `TODO.md:221`.

**Lemon Squeezy (still in place)**
- Dropped as a vendor on 2026-11-19 (no new sign-ups, shuts down 2027-03-31) — `TODO.md:255`, `docs/launch-setup/08-stripe.md:3-4`.
- Code remains: webhook at `/v1/webhooks/lemonsqueezy` with X-Signature HMAC and `webhook_events` — `cloud/src/app.ts:5`, `cloud/src/webhooks.ts:4`, `cloud/src/webhooks.ts:493-503`.
- Credit packs by variant (`LEMONSQUEEZY_VARIANT_CREDITS` or admin `variantCredits`), ref `ls-order:<id>`; a full refund takes the pack back and "the balance may go below zero" — `cloud/src/credits.ts:131-145`, `cloud/src/webhooks.ts:34-37`, `cloud/src/webhooks.ts:387-411`.
- Kept on purpose as external ids: `metadata.product = "vibeport"`, Lemon Squeezy variant slugs — `CLAUDE.md:11-13`.

### Inferences
- The credit-pack path can serve preset top-up packs almost as is. Two things block an in-app top-up: (1) the grant goes to the account that owns the **Checkout email**, not the signed-in account; (2) the success URL returns to the landing page, not the web app.
- "Any amount" is close: `grantCredits` already multiplies by `quantity` (`stripe.ts:275`, `:304`), so a $1 unit price with an adjustable quantity would work without new grant code. Today the quantity is fixed at 1 (`routes.ts:65`).
- Auto-recharge needs new code: a saved payment method per account (`setup_future_usage`), off-session PaymentIntents, handlers for `payment_intent.succeeded` / `payment_intent.payment_failed` (not in the switch at `stripe.ts:476-531`), and an `Idempotency-Key` header in the client (missing at `stripe-api.ts:47-55`).

### Gaps
- `docs/launch-setup/08-stripe.md:15`, `:22-24`, `:45-46` still name `getvibeport.com` URLs, and `TODO.md:338` says the config defaults to getvibeport.com; but `cloud/src/config.ts:135-149` now defaults to `manasites.com`. The doc and TODO look stale; the server's real values are unknown.
- Whether Stripe Checkout lets the buyer edit a prefilled `customer_email` is a Stripe behaviour question (no web research in this scope).

## 5. UI: where credits are shown

### Takeaway
Customers see credits in a **header pill** (free + held), a **Settings → Credits** card with history and
the request form, a **welcome card**, the **new-build review**, and a live **cost meter** on the build page.
Every place says payments are not in the app yet. Admins have Credit requests, a per-customer Credits tab,
Purchases and the Usage page. The landing page has hidden buy buttons that turn on from the catalog.

### Cited Findings
**Customer (web app)**
- `src/hosted/CreditsPill.tsx`: pill shows available and held — `:89-92`; popover with balance, hold explanation — `:95-103`; request status — `:26-31`, `:104`; buttons "Request credits" and "Credit history" — `:105-112`.
- `src/hosted/SettingsPage.tsx`: Budget per build card — `:62-69`; Credits card: "You can't buy credits in the app yet: ask for more below and Manasites adds them" — `:76`; balance / held / free — `:81`; request form — `:91-94`; ledger with kind labels (`purchase` = "Credit pack", `refund` = "Credit pack refunded", `charge` = "Build") — `:10`, `:102`.
- `src/hosted/WelcomeCard.tsx`: shown to free web accounts that never bought credits; "Buying more credit: Payments are coming soon" + support email — `:1-4`, `:44-48`; server side `GET /api/hosted/welcome` hides it after a `purchase` ledger row — `server/hosted/routes.ts:155-166`.
- `src/factory/NewJobWizard.tsx`: "credits = up to $X of AI work" — `:138-141`; out-of-credit line "Press the credits button at the top, then 'Request credits'" — `:150`.
- `src/factory/CostMeter.tsx`: "Spent X of Y credits", AI cost next to it, forecast, amber warning at 80% with "Raise budget" — `:1-3`, `:30`, `:40`, `:45`, `:48-51`.
- Server messages: `INSUFFICIENT_CREDITS` (web app) — `server/hosted/billing.ts:49-52`; (Cloud) — `cloud/src/credits.ts:91`.
- `/api/hosted/me` returns credits, holds and the latest credit request for the pill — `server/hosted/routes.ts:3-8`, `server/hosted/routes.ts:87-93`.
- The web app caches session credits for 15 s and updates them after holds and charges — `server/hosted/session.ts:15`, `server/hosted/session.ts:55-65`, `server/hosted/session.ts:76`.

**Admin**
- `src/hosted/admin/CreditRequestsPage.tsx`: list, approve (with amount) or decline — `:1-3`, `:77`.
- `src/hosted/admin/CustomerPage.tsx`: Credits fact — `:63`; Credits tab add/remove — `:292-303`; Purchases tab "Record a payment" — `:258`.
- `src/hosted/admin/PurchasesPage.tsx` (49 lines) lists purchases (Cloud `GET /v1/admin/purchases`) — `cloud/src/admin-console.ts:411-446`.
- `src/hosted/UsagePage.tsx`: owner Usage page (AI cost per build, charged, margin, limits) — `:1-3`.

**Landing page**
- `site/main.js` turns hidden `data-checkout` buttons into links to `/v1/billing/checkout/<key>` when the catalog answers; it passes **no email** — `site/main.js:144-182` (link at `:165`).

### Inferences
- A "Buy credits" button fits next to "Request credits" in `CreditsPill.tsx:108-111` and `SettingsPage.tsx:91-94`; the "payments are coming soon" texts at `SettingsPage.tsx:76` and `WelcomeCard.tsx:44-48` must change.

### Gaps
- `docs/UI_CONTEXT.md` (every page of the web app) was not read in detail for this task.

## 6. Tests that cover credits and billing

### Takeaway
Credits and Stripe have broad tests with a fake Stripe. Nothing tests custom amounts, auto-recharge, a
signed-in top-up bound to an account id, dispute wins, or a negative balance after a refund of spent credits.

### Cited Findings
- `cloud/tests/stripe.test.ts` (fake Stripe `cloud/tests/fake-stripe.ts`): signature — `:33-52`; checkout links incl. credit pack — `:66-95`; paid checkouts incl. "a credit pack creates a web account with the credits" — `:145`; "never grant twice" — `:161`; webhook + confirm once in either order — `:172`; shared-account foreign objects — `:195-196`; test mode refused in production — `:228`; credit pack refund once, partial no, later dispute not twice — `:327`; dispute takes a pack back — `:341`; refunded before applied grants nothing — `:348`; admin `stripeCatalog` — `:422`.
- `cloud/tests/web.test.ts`: admin grants and take-backs — `:93`; hold needs free balance, settle = cost × markup capped at hold — `:105`; admin markup wins, holds stop counting after 48 h — `:130`; per-run AI cost and report — `:156`; Lemon Squeezy credit packs and refunds — `:194-217`.
- `cloud/tests/webhooks.test.ts` (Lemon Squeezy): idempotent — `:95`; refunds — `:123`.
- `cloud/tests/admin-console.test.ts`: purchases from Stripe credit pack / renewal once each — `:278`; refunds and disputes as negative rows, retries add nothing — `:311`; invite credits — `:425`; welcome-credit settings — `:578`.
- `cloud/tests/signup-once.test.ts`: welcome credits once per person — `:44`.
- `tests/hosted.test.ts`: "a build holds its budget while it runs and is charged engine cost × markup" — `:247-248`; owner usage, CSV, spend limits — `:293`.
- `tests/build-slots.test.ts`: queued build holds nothing; hold at start; refusal when turn comes; Cloud down → stays queued — `:195`, `:218`, `:230`.
- `tests/hosted-ai-engine.test.ts`: credit requests approve flow — `:260-261`; no admin token → clear failure — `:297`; owner builds skip credits — `:308-309`.
- `tests/hosted-signup.test.ts`: welcome card + budget limited to free credits — `:157`; admin raises/lowers credits, under $1 no build — `:176`.
- `tests/hosted-ui.test.ts`: credits words (hold text, budget worth, request status) — `:252-264`.
- `engine/tests/models-cost.test.ts`: prices and the shared build budget — `:16-61`, `:132-133`.

### Inferences
- New top-up tests can reuse `cloud/tests/fake-stripe.ts` and the app-level injection `stripeFetch` (`cloud/src/app.ts:52-53`).

### Gaps
- Test results were not run in this read-only pass (`npx vitest run` not executed).

## 7. Gaps and risks for adding top-ups

### Takeaway
The ledger is a sound base (append-only, unique refs, transactional holds, webhook inbox). The main risks
are account binding by email, refunds that can push balances negative, unhandled dispute outcomes,
non-idempotent admin grants, discounts that still grant full credits, and missing tax and auto-recharge.

### Cited Findings
- **Double credit on webhook retries:** protected three times — `webhook_events` by event id (`cloud/src/billing/stripe.ts:544-562`), `stripe_checkouts` PK `session_id` checked in the same transaction (`cloud/src/billing/stripe.ts:291-292`, `cloud/src/db.ts:309`), and ledger ref `stripe-session:<id>` unique (`cloud/src/billing/stripe.ts:279`, `cloud/src/db.ts:269`).
- **Account binding:** credit pack grants go to `accountByEmail(Checkout email)` or a new `web` account — `cloud/src/billing/stripe.ts:276-279`, `cloud/src/billing/stripe.ts:300-301`; `client_reference_id` holds the catalog key, not an account id — `cloud/src/billing/routes.ts:66`.
- **Negative balances:** `addCredits` has no floor — `cloud/src/credits.ts:58-66`; a full refund / dispute removes the whole pack even if it was spent — `cloud/src/billing/stripe.ts:444-446`; Lemon Squeezy comment "The balance may go below zero" — `cloud/src/webhooks.ts:405`; admin `adjust` can remove up to $10,000 — `cloud/src/admin.ts:154-157`. A negative balance only blocks new holds (`cloud/src/credits.ts:89-92`).
- **Partial refunds:** take no credits back — `cloud/src/billing/stripe.ts:440`.
- **Disputes:** only `charge.dispute.created` is handled; there is no handler for a won dispute (`charge.dispute.closed` / funds reinstated) — `cloud/src/billing/stripe.ts:518-531`, `docs/launch-setup/08-stripe.md:101-104`.
- **Promotion codes:** `allow_promotion_codes: true` with a fixed `creditsUsd` per pack — `cloud/src/billing/routes.ts:68`, `cloud/src/billing/stripe.ts:275`; a 100%-off session (not `paid`) grants nothing — `cloud/src/billing/stripe.ts:290`, `TODO.md:260`.
- **Admin grant idempotency:** no ref on `POST /v1/admin/accounts/:id/credits` — `cloud/src/admin.ts:157`; credit-request approve has a 15 s timeout and an in-memory guard only — `server/hosted/credit-requests.ts:113`, `server/hosted/credit-requests.ts:136-145`.
- **Races:** `placeHold` and `applyPaidSession` run in DB transactions — `cloud/src/credits.ts:84`, `cloud/src/billing/routes.ts:134`, `cloud/src/billing/stripe.ts:559`. The web app's hold map and credit requests are serialized only within one process — `server/hosted/holds.ts:31-37`, `server/hosted/credit-requests.ts:40-50`.
- **Revenue leaks around charging:** holds older than 48 h expire uncharged — `cloud/src/credits.ts:11-12`, `cloud/src/db.ts:576`; a Cloud 404 at settle charges 0 — `server/hosted/billing.ts:168-171`; overrun past the hold is not charged — `cloud/src/credits.ts:110`.
- **Tax:** no tax fields on Checkout — `cloud/src/billing/routes.ts:60-74`; Managed Payments is an open owner task — `TODO.md:256`; the pricing evidence lists Stripe Tax +0.5% and Managed Payments +3.5% — `_deliverables/2026-12-02_pricing/Manasites-Web-Pricing-Evidence-2026-12-02.md:338-349`.
- **Currency:** credits are US dollars only (`cloud/src/credits.ts:1-2`); the purchase row records the session currency but the credits come from the catalog in USD regardless — `cloud/src/billing/stripe.ts:275`, `cloud/src/billing/stripe.ts:318`.
- **Auto-recharge:** no saved-card, off-session charge, or customer portal code — `cloud/src/billing/routes.ts:60-74`, `TODO.md:262`; no `Idempotency-Key` in the Stripe client — `cloud/src/billing/stripe-api.ts:47-55`.
- **Pricing direction conflicts with a pure top-up:** the pricing evidence says not to sell credits at "AI cost × 2" to the public and to keep packs as a prepaid balance that pays per-site prices — `_deliverables/2026-12-02_pricing/Manasites-Web-Pricing-Evidence-2026-12-02.md:24`, `…:420-422`; the owner has not decided — `TODO.md:133`.
- **Budget vs credit confusion:** "$10 budget = $5 of AI" caused a build to stop early — `TODO.md:83-84`; equal-cents start refusal bug open — `TODO.md:160`.
- **Deploy rule:** Cloud deploys, migrations and anything with real money need the owner's explicit OK — `CLAUDE.md:43`.

### Inferences
- A safe top-up design should: create Checkout from the signed-in web app through the service-token Cloud API; put the account id in `metadata` / `client_reference_id`; grant to that id (not the email); return to the web app; keep ref `stripe-session:<id>`.
- Add a ref (e.g. the credit-request id) to admin grants so a retry is a no-op.
- Decide a refund rule for spent credits (clamp at the unspent balance, or allow negative and block builds) and handle won disputes.
- Decide whether promo discounts reduce the credits granted (e.g. grant `amount_total` in USD instead of the catalog amount).
- Auto-recharge needs a threshold setting per account, a trigger point (for example before `placeHold` or after `settleHold` when `availableUsd` drops below the threshold), saved cards, and new webhook events.

### Gaps
- The live server state (deployed code, migration level, env values for markup, signup credits, catalog) could not be read.
- `docs/PROJECT-LOG.md` and `docs/LAUNCH_DECISIONS.md` were only searched by keyword; `LAUNCH_DECISIONS.md` had no credit lines.
- `server/billing.ts` is Shopify app-subscription billing (`appSubscriptionCreate`), not credits — `server/billing.ts:1-25`; not relevant to top-ups.

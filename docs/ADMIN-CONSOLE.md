# Manasites admin console — spec (2026-11-28)

The owner asked for one place to add and onboard customers, see what each one bought (what, when, how,
how much), run invite codes for early users, hand out the installers, and do the admin chores. Format and
look follow the Manahouse "Agency console" (`C:\patrick_workspace\manahouse_os\local-system\frontend\src\
pages\agency\*`, `components\agency\*`, `components\access\*`), translated into the Manasites Matchmark
style (`src/matchmark.css`, `src/factory/ui.tsx`).

## Architecture

```
Browser (owner)  ──►  web app  /api/hosted/admin/*        (session + owner email gate + same-origin)
                          │   adds  Authorization: Bearer ADMIN_TOKEN, X-Admin-Email: <owner email>
                          ▼
                    Cloud  /v1/admin/*                      (ADMIN_TOKEN; SQLite)
```

- The browser never sees ADMIN_TOKEN. The web app server reads it from env `THEMEBOT_CLOUD_ADMIN_TOKEN`
  (same value as the Cloud's `ADMIN_TOKEN`; on the server it is copied from `/etc/themebot-cloud/cloud.env`
  into `/etc/vibeport-app/app.env` by a command, never shown).
- Owner gate: `requireOwner` (`server/hosted/routes.ts`), i.e. `THEMEBOT_ADMIN_EMAILS`. Non-owners get 404.
- Every admin write sends `X-Admin-Email`; the Cloud stores it as the actor in `audit.detail.by`.
- Local dev (`npm run hosted:dev`): the dev script sets both tokens so the console works on 127.0.0.1.

## Cloud: new tables (one migration, append-only, `cloud/src/db.ts`)

- **purchases** — one row per money event. `id pur_…`, `account_id`, `at` (ms), `source`
  (`stripe|lemonsqueezy|manual`), `kind` (`new|renewal|license|credits|refund|dispute|manual|comp`),
  `item` (catalog key or free text, e.g. `studio-monthly`), `plan`, `seats`, `amount_cents` (int, negative for
  refunds), `currency` (`usd`), `method` (`card|invoice|bank|cash|free|other`), `status`
  (`paid|refunded|disputed|pending|failed`), `livemode` (0/1), `stripe_session_id`, `stripe_invoice_id`,
  `stripe_payment_intent_id`, `stripe_subscription_id`, `stripe_customer_id`, `ref` UNIQUE (idempotency, e.g.
  `stripe-invoice:<id>`), `note`, `by` (admin email or `stripe`).
  Filled by: Stripe checkout apply (amount_total/currency from the session), `invoice.paid` renewals,
  refunds/disputes (negative rows), Lemon Squeezy order webhooks, and the admin "Record a payment" form.
  Backfill: existing `stripe_checkouts` rows → `purchases` with `amount_cents` NULL (unknown) and a note.
- **invite_codes** — `id inv_…`, `code` UNIQUE (format `MS-XXXX-XXXX`, alphabet without 0/O/1/I/L;
  `normalizeCode()` accepts lower case, spaces, missing dashes), `label` (who it's for), `note` (team only),
  `plan` (`desktop_solo|desktop_studio|desktop_agency|web`), `seats`, `days` (access length, 1–365),
  `credits_usd` (web credits granted, 0–500), `max_uses` (1–50), `uses`, `expires_at` (code expiry),
  `created_by`, `created_at`, `revoked_at`, `revoked_by`.
- **invite_redemptions** — `code_id`, `account_id`, `email`, `at`. Claiming a use is atomic
  (`UPDATE … SET uses = uses + 1 WHERE id = ? AND uses < max_uses AND revoked_at IS NULL AND expires_at > ?`).
- **account_notes** — `id`, `account_id`, `body`, `by`, `at`. Plus `accounts.tags` TEXT (comma list) and
  `accounts.name` TEXT (person/company), `accounts.company` TEXT.

## Cloud: admin API additions (`cloud/src/admin.ts`, all `Bearer ADMIN_TOKEN`)

Paging contract for every list: `?q=&status=&limit=50&offset=0&sort=` → `{ items, total, offset, limit,
counts: { <chip>: n } }`, limit max 200.

- `GET  /v1/admin/overview` → `{ needsYou: [{kind, accountId, email, text}], counts: {customers, active,
  trial, expiringSoon, openInvites}, revenue: {last30Cents, mrrCents, currency}, latest: [audit rows] }`.
  needsYou kinds: billing_conflict, expiring_7d, payment_failed, invite_used_today, new_signup_today.
- `GET  /v1/admin/customers` (paged; q matches email/name/company/tags; status chips: all, active, trial,
  expiring, inactive, web, desktop) → rows `{ id, email, name, company, plan, seats, devicesActive, status,
  expiresAt, source, createdAt, lastSeenAt, totalPaidCents, creditsUsd, tags }`.
- `GET  /v1/admin/customers/:id` → `{ account, devices, purchases, credits: {balance, ledger}, builds (last
  20), notes, invite (if joined by code), audit (last 50) }`.
- `POST /v1/admin/customers` `{ email, name?, company?, plan, seats, days?, creditsUsd?, tags?, note? }` →
  create (or 409 if the email exists). Writes audit `customer.created`.
- `PATCH /v1/admin/customers/:id` `{ name?, company?, plan?, seats?, expiresAt?, tags?, status? }`.
- `POST /v1/admin/customers/:id/extend` `{ days }`; existing revoke/restore/credits/devices release stay.
- `POST /v1/admin/customers/:id/notes` `{ body }`; `DELETE /v1/admin/notes/:noteId`.
- `GET  /v1/admin/purchases` (paged; chips: all, new, renewal, refund, manual; `from`,`to`; `format=csv`).
- `POST /v1/admin/purchases` `{ accountId, item, amountUsd, currency?, method, at?, note? }` (manual record).
- `GET  /v1/admin/invites` (paged; chips: open, used, expired, revoked, all) → rows with computed `state`.
- `POST /v1/admin/invites` `{ label, note?, plan, seats, days, creditsUsd?, maxUses, validDays }` → row +
  `link` (`https://app.manasites.com/#signin?code=MS-…`).
- `POST /v1/admin/invites/:id/revoke`.
- `GET  /v1/admin/downloads` / `PUT /v1/admin/downloads` — setting `downloads` = `{ windows: {url, version},
  macArm: {url, version}, macIntel: {url, version}, note }` (URLs the owner pastes; hosting comes later).
- `GET  /v1/admin/activity` (paged audit; filters `account`, `action` prefix, `from`, `to`).

## Cloud: redeeming a code

- Public: `GET /v1/invites/:code/check` (rate-limited 30/h/IP) → `{ ok, plan, days, seats, creditsUsd }` or
  `{ ok:false, reason: used|expired|revoked|unknown }`. Never leaks who it's for (no label). When the web app
  server proxies it, send `Authorization: Bearer HOSTED_SERVICE_TOKEN` + `X-ThemeBot-Client-IP`, so the limit
  counts per browser, not per app server.
- Web sign-in: `POST /v1/web/auth/start` and `/verify` accept an optional `inviteCode`. On verify with a
  valid code: create the account if new (even when `CLOUD_WEB_SIGNUP=closed`), apply plan/seats,
  `expires_at = now + days` (or extend), grant credits (ledger kind `grant`, ref `invite:<codeId>:<acc>` —
  the code id, not the code), write `invite_redemptions`, a `purchases` row `kind=comp, method=free,
  amount 0`, and audit `invite.redeemed`. An existing account may redeem once per code.
- Desktop: no change (it needs an existing account with a desktop plan, which the code gives).

## Cloud API — as built (2026-11-28)

Details the sections above leave open. The UI should follow these.

- **Actor:** `X-Admin-Email` is optional. Absent → the actor is `admin`. Present but not a valid email of
  at most 200 characters → `400 BAD_REQUEST`. Existing admin writes (accounts, revoke/restore, credits,
  settings, device release) now record `by` too.
- **Paging:** `sort` is a field name, with `-` in front for descending (customers: `created`, `email`,
  `expires`, `paid`, `seen`, `plan`; purchases: `at`, `amount`, `email`; invites: `created`, `expires`,
  `label`, `uses`; activity: `at`). Default: newest first. A bad `status`, `sort`, `limit` (< 1) or `offset`
  → 400. `counts` has every chip for the same `q` and filters, whatever `status` is.
- **Customer status** (one word, for the dot): `inactive` (not usable: switched off or past its end date)
  → `expiring` (ends within 7 days) → `trial` (plan contains "trial", or Stripe `trialing`, or Lemon Squeezy
  `on_trial`) → `active`. Chips: `active` = usable (includes trial and expiring), `trial` and `expiring` =
  usable and that, `inactive` = not usable, `web` = plan `web`, `desktop` = any other plan.
- **Tags:** responses give an array (`["vip","early"]`). Requests take an array or a comma text; stored
  lower case.
- `POST /customers` → `201 { customer }` (a list row). `409 EXISTS { accountId }` if the email exists.
  `days` is optional (no end date when left out), 1–3650. `creditsUsd` 0–10000.
- `PATCH /customers/:id` and `POST /customers/:id/extend` → `{ customer }`. Extend runs from the later of
  now and the end date. A customer with no end date → `409 NO_END_DATE`. `status` in PATCH is
  `active|inactive` (same as restore/revoke).
- `GET /customers/:id` also returns `runs` (last 20 web build runs: `ref, build, status, heldUsd, chargedUsd,
  startedAt, endedAt`). `account.status` is the one-word status above; `account.revoked` is true when the
  account is switched off (show Restore then). `account` also has the fields of the old account view
  (`usable`, `lemonSqueezy`, `stripe`, `billingConflicts`, `credits`).
- `POST /customers/:id/notes` → `201 { note: { id, body, by, at } }`. Body 1–2000 characters.
- **Purchases list:** chips `new` = kinds new, license, credits; `renewal`; `refund` = refund, dispute;
  `manual` = manual, comp. Extra filter `account=<id>`. Extra field `sumCents` (live-mode money only).
  Rows: `{ id, at, accountId, email, source, kind, item, plan, seats, amountCents, currency, method, status,
  livemode, ref, note, by, stripe: { sessionId, invoiceId, paymentIntentId, subscriptionId, customerId },
  stripeUrl }`. `amountCents` is null when unknown (backfilled rows). `format=csv` gives every matching row
  (amount in dollars; cells that start with = + - @ get a leading `'`).
- `POST /purchases` → `201 { purchase }`. `amountUsd` −100000…100000; a negative amount is recorded as
  `kind=refund, status=refunded`. `at` may be in the past, not in the future. Notes are kept on one line.
- **Invites:** rows `{ id, code, link, label, note, plan, seats, days, creditsUsd, maxUses, uses, expiresAt,
  state, createdBy, createdAt, revokedAt, revokedBy, redemptions: [{ accountId, email, at }] }`.
  `POST /invites` → `201 { invite, link }`; `label` is required (1–120). Revoke → `{ invite }`; revoking
  again changes nothing. The link base is env `CLOUD_APP_URL` (default `https://app.manasites.com`).
- `GET /downloads` also returns `updatedAt`. `PUT` replaces the whole setting; URLs must be `https://`
  (plain http only for localhost outside production); versions look like `1.2.3`.
- **Activity rows:** `{ id, at, actor, by, action, accountId, email, detail }`. Extra filter `q` (action,
  email, detail). `counts` is `{ all }`.
- **Overview:** "today" means the last 24 hours. `revenue.last30Cents` counts live-mode rows only.
  `mrrCents` is an estimate: the latest paid amount of each Stripe subscription an active account follows
  (an item whose key says year/annual counts a twelfth).
- **Web sign-in with a code:** `start` with an invalid code → `400 INVITE_INVALID { reason }` (no email sent);
  with a valid one → `{ ok, expiresInSec, invite: { plan, days } }`, and a code is emailed even to a new
  email or an account without access. `verify` → adds `invite: { applied: true, plan, days, accessUntil }`,
  or `{ applied: false, reason: 'already_redeemed' }` when this account already used that code (it then
  just signs in). A code that ran out between start and verify → `400 INVITE_INVALID { reason }`; the email
  code is not spent. An existing account keeps more seats if it has them, keeps a desktop plan over a `web`
  code, and keeps "no end date". An account whose access only ran out is switched back on.
- **Revoked accounts and codes:** a code never switches back on an account an admin revoked on purpose.
  The marker is `accounts.revoked_at` / `revoked_by` (migration 7): set by `POST /accounts/:id/revoke` and by
  `PATCH /customers/:id {status:'inactive'}`, cleared by restore and `{status:'active'}`. Billing (a
  subscription that ended, a refund) never sets it. Existing revokes are backfilled from the audit log (a
  revoke not followed by a restore). Verify on such an account → `400 INVITE_INVALID { reason:
  'account_revoked', message: "This account can't use invite codes. Contact support." }`, checked after
  the email code, so only the address's owner learns it. Customer detail shows `account.revoked`,
  `revokedAt`, `revokedBy`.
- **Purchases from payments:** Stripe checkout → `amount_total`/`currency` of the session (`kind` new,
  license or credits); `invoice.paid` → `renewal` with `amount_paid` (the subscription's first invoice is
  skipped: the checkout row covers it); refunds → negative `refund` rows by what was newly refunded (partial
  refunds add up); disputes → a negative `dispute` row (never more than what was not refunded yet). The
  original row's status becomes `refunded` (full refund) or `disputed`. Lemon Squeezy: `order_created`
  (paid) → `total`; `subscription_payment_success` with `billing_reason=renewal` → `renewal`;
  `order_refunded` → negative row. Every row has a unique `ref`, so webhook retries write nothing twice.

## Web app (server + UI)

- Server: `server/hosted/admin.ts` — proxy for the routes above under `/api/hosted/admin/*` with
  `requireOwner` + `requireSameOrigin` on writes; 15 s timeout; passes JSON and CSV through.
- Sign-in page: "Have an invite code?" link → a code field (prefilled from `#signin?code=` in the URL),
  checked live via the public check route, sent with start/verify.
- Admin UI (`src/hosted/admin/*`), hash routes `#admin`, `#admin/customers`, `#admin/customers/<id>`,
  `#admin/purchases`, `#admin/invites`, `#admin/activity`, `#admin/security`, `#admin/settings`;
  owner-only nav item "Admin".
  - **Home**: "Needs you" rows, KPI tiles (customers, active, revenue last 30 days, open invites), latest
    activity.
  - **Customers**: state chips with counts, search, table (Customer, Plan, Users, Computers, Status, Expires,
    Paid total, Joined, row menu), "New customer" primary button, "Export CSV".
  - **Customer detail**: breadcrumb, H1 + status pill, facts strip (Plan, Users, Computers, Expires, Paid
    total, Credits), tabs in the hash: Plan & access (change plan/users/expiry, extend, revoke/restore),
    Computers (release a seat), Purchases (+ Record a payment), Credits (+ add/remove), Builds, Notes,
    Activity. Onboarding box: "Send the installers" with the download links + a copyable message.
  - **Purchases**: chips, date range, table (When, Customer, What, Amount, How, Status, Stripe link), CSV.
  - **Invite codes**: "New invite code" dialog (who it's for, plan, users, access days 7/14/30/Other, web
    credits, uses, valid days, private note) → link card to copy; table (Code, For, Plan, Days, Uses,
    State, Created) with Copy link / Revoke; redemptions expand under the row.
  - **Activity**: feed (When, Who, What, Customer), filters, "Load more".
  - **Security** (`SecurityPage.tsx`): sharing flags from `GET /v1/admin/security/flags` (proxied as
    `GET /api/hosted/admin/security/flags?hours=`), window chips 24 h / 7 days / 30 days; table Account
    (link to the customer), Level (worst flag), What we saw (each flag's message), Plan, When. Empty state
    "Nothing looks shared". Nothing is blocked from here.
  - **Settings**: see "Settings page — as built" below.
- Look: Matchmark tokens; Manahouse patterns — PageHeader (H1 + count pill + one sentence + ≤1 primary
  action), dense 40 px table rows with hairlines and tabular numbers, status = dot + word, left-aligned empty
  states (title, why, one action), confirm dialogs for destructive actions (typed email for revoke), toasts.

## Settings page — as built (2026-11-28)

One page for both products. Cards in this order, each with its own Save where something is editable.

| Card | Editable | Read-only |
|---|---|---|
| Desktop app (agencies) | Minimum app version | Plans (catalog), timings |
| Web app (cloud) | Sign-up, free credits, markup, default budget, AI caps | Builds at the same time |
| Plans & payments | — | Stripe key, webhook, test payments, catalog |
| Downloads | Installer links, versions, extra line | — |
| Email | — | Sender, sending mode |

- Desktop plans table: plan, users, billing (subscription, or one-time with days), catalog key. Timings:
  check-in every 5 min, pass 15 min, seat freed after 15 min with no check-in.
- Web app: sign-up Open / Invite only / Closed (one line each), free credits for new web accounts
  ($0–100), credit markup (1–20), default budget per build ($1–500), AI cap per day / month (empty =
  none). One Save sends only what changed (Cloud settings, app-settings, limits).
- Plans & payments: Stripe key test/live/missing/invalid, webhook set/missing, test payments
  accepted/ignored, catalog (key, what it gives, billing, price id + Copy). "Open Stripe" links to
  `dashboard.stripe.com/test/products` (test key) or `/products` (live key).
- Email: the sender (`MAIL_FROM`), by email (Resend) or console; a note that @manasites.com needs the
  Resend domain verified.

Sign-up modes (Cloud, `src/signup.ts`): **open** = any new email gets a web account; **invite** = a new
account needs a valid invite code (env `CLOUD_WEB_SIGNUP=closed` has always meant this and is read as
`invite`); **closed** = no new web accounts, and `start` with any invite code answers `400 INVITE_INVALID
{ reason: 'signup_closed' }` (the same for every email, so it reveals no account). A switch to closed
between start and verify refuses at verify; the code use is not spent.

Cloud `GET /v1/admin/settings` adds (older fields stay): `minAppVersionSource`, `envMinAppVersion`,
`creditMarkupSource`, `envCreditMarkup`, `webSignup`, `webSignupSource` (`env|admin`), `envWebSignup`,
`signupCreditsUsd`, `signupCreditsSource`, `envSignupCreditsUsd`, `downloads`, `catalog: [{ key, kind,
plan, seats, days, creditsUsd, priceId }]`, `stripeStatus: { secretKey: test|live|missing|invalid,
webhookSecret: set|missing, allowTestMode }`, `mail: { from, sending: email|console }`, `timings: {
heartbeatMinutes, passMinutes, seatReleaseMinutes }`. No secret value is ever in the answer (tested).
`POST /v1/admin/settings` also takes `webSignup` (`open|invite|closed`, null = env) and `signupCreditsUsd`
(0–100, null = env); both are checked before anything is saved and audited (`settings.updated` with
`by`). The web app proxy lets `minAppVersion`, `creditMarkup`, `webSignup`, `signupCreditsUsd` through.

Web app server (owner only): `GET /api/hosted/admin/app-settings` → `{ limits: { dailyUsd, monthlyUsd,
source, env }, defaultBudgetUsd, defaultBudgetSource, envDefaultBudgetUsd, maxBudgetUsd, concurrency,
concurrencyFromEnv }`; `PUT /api/hosted/admin/app-settings { defaultBudgetUsd }` (1–500, null = env);
the caps save through the existing `PUT /api/hosted/admin/limits`.

## Not in this round

Two-step login for admins (TODO), staff roles beyond the owner list, "open the customer's workspace as
staff", email notifications, hosted installer files with signed links.

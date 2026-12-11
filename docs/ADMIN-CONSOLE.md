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

- The browser never sees ADMIN_TOKEN. The web app server reads it from env `MANASITES_CLOUD_ADMIN_TOKEN`
  (same value as the Cloud's `ADMIN_TOKEN`; on the server it is copied from `/etc/themebot-cloud/cloud.env`
  into `/etc/vibeport-app/app.env` by a command, never shown; after the server move the files are
  `/etc/manasites-cloud/cloud.env` and `/etc/manasites-app/app.env`).
- Role gate (since 2026-11-29, `server/hosted/roles.ts`): **super admin** = `MANASITES_ADMIN_EMAILS` (the whole
  console); **admin** = the Team list + `MANASITES_STAFF_EMAILS` (only Purchases, Invite codes, Build stores).
  Anyone else, and an admin on any other route, gets the unknown-route 404. See "Roles — as built" below.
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
  The public copy is `GET /v1/downloads` (no sign-in; CORS for STRIPE_SITE_ORIGINS; cached 5 min): the
  three `{url, version}` and `updatedAt`, never the `note`. The landing page's `download.html` reads it.
  A public link is safe: the app does nothing until someone signs in on an account with a seat.
- `GET  /v1/admin/activity` (paged audit; filters `account`, `action` prefix, `from`, `to`).

## Cloud: redeeming a code

- Public: `GET /v1/invites/:code/check` (rate-limited 30/h/IP) → `{ ok, plan, days, seats, creditsUsd }` or
  `{ ok:false, reason: used|expired|revoked|unknown }`. Never leaks who it's for (no label). When the web app
  server proxies it, send `Authorization: Bearer HOSTED_SERVICE_TOKEN` + `X-Manasites-Client-IP`, so the limit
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
- Admin UI (`src/hosted/admin/*`), hash routes `#admin`, `#admin/customers`, `#admin/customers/<id>`, `#admin/builds`,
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

## Roles — as built (2026-11-29)

Owner decision 2026-11-29: Patrick (the client) gets an **Admin** role. He must not even know the other
pages exist.

| | Super admin (owner) | Admin (Patrick) |
|---|---|---|
| Set by | `MANASITES_ADMIN_EMAILS` on the server | Settings → **Team**, or `MANASITES_STAFF_EMAILS` |
| Pages | all | Purchases, Invite codes, Build stores |
| Header pill | "Super admin" | "Admin" |
| Builds | owner builds (no credits) | like a customer (credits, plan build slots) |

**Server allow list** (`ADMIN_ROUTES` in `roles.ts`, deny by default; paths under `/api/hosted/admin`):

| Route | Admin |
|---|---|
| `GET /purchases` (also `?format=csv`) | yes |
| `GET /invites`, `POST /invites`, `POST /invites/:id/revoke`, `PATCH /invites/:id`, `DELETE /invites/:id` | yes |
| `GET /build-stores`, `POST /build-stores`, `PATCH /build-stores/:id`, `POST /build-stores/:id/reset`, `DELETE /build-stores/:id` | yes |
| everything else: `/overview`, `/customers*`, `/accounts/*`, `/devices/*`, `/notes/*`, `POST /purchases`, `/downloads`, `/activity`, `/settings`, `/security/*`, `/usage*`, `/limits`, `/app-settings`, `/insights/*`, `/ai/*`, `/credit-requests/*`, `/team*`, and any new route | no: 404 `{ "error": "Not available." }`, byte for byte the answer of a route that doesn't exist |

- `adminGate` runs in front of every admin router (`mount.ts`); `requireConsole` guards the two shared
  routers (the Cloud proxy `admin.ts` and `admin-build-stores.ts`); `requireOwner` guards the rest.
- What an admin does not see on the three pages: the customer link (names are plain text), "made by"
  on invite codes, the actor fields and the CSV `by` column (taken out on the server), the "record a
  payment on the customer's page" hint, the open credit requests count, and the Usage link. His own
  actions still reach the Cloud audit with his email (`X-Admin-Email`), so the super admin sees them on
  Activity.
- Browser: `AdminApp.tsx` (lazy chunk) holds only the three pages for an admin; `SuperAdminApp.tsx` and
  `superNav.tsx` (the super admin's pages, menu labels and "Super admin" label) are separate chunks that
  only a super admin loads. Any other `#admin/…` address takes an admin to `#admin/purchases` with no
  message. The shared API client for the three pages is `staff-api.ts`; `api.ts` adds the rest.
- **Team** (Settings, first card): the super admins (from the server, not removable), the admins (Team
  list: Remove; env: "Set on the server"), an "Add an admin" field (valid email, no duplicates, not a
  super admin) and the change history. Stored in app settings `hosted_staff_emails` and
  `hosted_staff_history`; routes `GET/POST /api/hosted/admin/team`, `DELETE /api/hosted/admin/team/:email`.
- Tests: `tests/hosted-roles.test.ts` (roles, allow list, actor fields, Team, billing, cookie),
  `tests/admin-roles-ui.test.ts` (rendered menu and pages as an admin).

## Settings page — as built (2026-11-28)

**Cost estimate card** (since 2026-12-11, between Web app and Plans & payments; `SettingsPage.tsx` `EstimatePanel`):
- Two Off/On switches, both **Off** by default: **Budget from the estimate** and **“At most” is a promise** (the second needs the first). Turning one on asks first. Saved with `PUT /api/hosted/admin/app-settings { estimate }`.
- A drift alarm when the last 10 builds cost outside 0.85–1.15× the estimate.
- Facts: builds measured (sites), real ÷ estimate (after planning), off by (after planning), above “at most”, correction (“Fixed” until 5 finished sites).
- A table of the last builds: about, at most, after planning, real, real ÷ about, with “above at most” and “hit the limit” marks; 10 rows, then “Show all”. Then up to 5 alerts. Data: `GET /api/hosted/admin/estimates` (`server/hosted/calibration.ts`).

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

## Builds & usage — as built (2026-11-28)

Owner's ask: "how many stores are created by which account and also what are in build queue, token
used, basically all the higher level build info so that we can give away some free gifts to those
users". Then: "this should be applicable for agencies and cloud, all versions, for all".

**Page** `#admin/builds` (`src/hosted/admin/BuildsPage.tsx`, menu item "Builds & usage"):
- Totals strip: accounts, stores (web · desktop), builds (finished · failed · now), AI tokens (in · out),
  AI cost (web, ours; desktop on their own AI), credits spent (+ paid).
- **Build queue now**: web builds running and waiting (queue position) and desktop builds running, with
  account, build, store, stage, started, elapsed, AI cost so far. Refreshes every 15 s.
- **Accounts** table, one row per account: account + version pill (Web / Desktop / Both), stores (web
  connected · desktop built for), builds (finished · failed under it), now (running · queued), last build
  (+ builds in 30 days), AI tokens in / out, AI cost (web: ours; desktop: "their AI", estimated), credits
  spent, paid, best match score, "Give credit". A totals row on top. Search (email, name, company), chips
  (All, Web, Desktop, Both, Active 30 days, Building now, No builds) with counts, sortable headers, 50 a
  page, **Top users** menu (most builds, most spent = paid total, most active in 30 days), **Export CSV**
  (every matching row; cells starting with = + - @ get a leading `'`).
- **Give credit** opens the customer's Credits tab (the existing add/remove credits form; no new money path).
- Customer page → Builds tab: **Stores** (web connected + desktop built for) and **All builds** (date,
  build, version, store, status, match, tokens in / out, AI cost, credits charged) above the existing lists.
- Numbers that aren't known show "—": desktop tokens from an app older than this change, desktop numbers
  while the Cloud is older than this change (a callout says so; web numbers stay complete).

**Web app server** `server/hosted/admin-insights.ts`, mounted at `/api/hosted/admin/insights` (owner only,
like every admin route: signed out 401, anyone else 404; `Cache-Control: no-store`):
- `GET /accounts?q=&filter=&sort=&limit=&offset=&format=csv&fresh=1` → `{ items, total, offset, limit, sort,
  filter, counts, totals, generatedAt, desktopKnown, cloudNote }`. Sorts: builds, finished, failed, running,
  queued, last, stores, tokens, cost, owncost, credits, paid, score, active30, email, created (`-` = high first).
- `GET /queue` → `{ items: [{ kind web|desktop, id, accountId, email, build, store, state running|queued,
  stage, detail, position, startedAt, elapsedSec, lastSeenAt, aiCostUsd, tokensIn, tokensOut, ownAccount }],
  generatedAt, cloudNote }`.
- `GET /accounts/:id` → `{ web: { stores, builds }, desktop: { total, stores, builds } | null, cloudNote }`.
- Sources: web builds and stores from this server's database (`account_id`); web AI tokens and cost from
  `ai-usage.jsonl`, read **incrementally** (only bytes added since the last read; a shorter or new file
  starts over; checked at most every 10 s); accounts, credits, paid and desktop numbers from the Cloud.
  Rows are cached 15 s. With an older Cloud (no insights route) it falls back to `/v1/admin/customers` +
  the credits report, desktop unknown. No client ids, secrets, folders, prompts or website links in answers.

**Cloud** `cloud/src/admin-insights.ts`, `ADMIN_TOKEN`, mounted before `/v1/admin`:
- `GET /v1/admin/insights/accounts` → every account with `desktop` (builds, done, failed, running, stopped,
  last30, lastBuildAt, stores, tokensIn/Out, cacheRead/Write, aiCostUsd, buildsWithUsage, bestScore) and
  `web` (runs, last30, chargedUsd, aiCostUsd, heldUsd, lastRunAt), plus devices and paidCents. Grouped
  queries, no per-account loop (1,000 accounts tested).
- `GET /v1/admin/insights/accounts/:id` → desktop stores and the newest 100 desktop builds (name, store,
  app version, state, steps done, open steps, QA rounds, best score, tokens, AI cost), web runs per web build.
- `GET /v1/admin/insights/queue` → desktop builds in progress (status running, news within 2 hours).
- A desktop build "running" with no news for 2 hours counts as **stopped** (the app closed mid-build).
- Desktop store = the build's `storeHost` (the app has always sent it); match score = best `qa_rounds`
  score of the build (rounds are kept 90 days).
- New table **`build_step_usage`** (`build_id, account_id, step_id, session_key, model, input_tokens,
  output_tokens, cache_read_tokens, cache_write_tokens, cost_micros, cost_estimated, at`; key `(build_id,
  session_key)`), created at start with `CREATE TABLE IF NOT EXISTS` (like `qa_rounds`), so a result sent
  twice counts once.
- `POST /v1/builds/:id/result` and `/next` `finished[]` take an optional `usage: { session, model, input,
  output, cacheRead, cacheWrite, costUsd, estimated }`. Old apps send none: nothing changes for them.

**Desktop app**: the runner keeps each AI session's tokens (`server/factory/session-usage.ts`: the final
result's per-model totals and its own cost, else the running totals priced at list prices = estimated) as
`RunResult.usage`; `convergence.ts` sends it with every step and fix result (and keeps it with results
delivered late). On the desktop the AI runs on the customer's own account: these numbers are their
spend, labelled "their AI", never our cost.

**Going live:** web app deploy (page + server); Cloud deploy (routes + the new table; owner OK); a new
desktop installer for desktop token numbers (counts, stores, scores and the queue work without it).

## Not in this round

Two-step login for admins (TODO), staff roles beyond the owner list, "open the customer's workspace as
staff", email notifications, hosted installer files with signed links.

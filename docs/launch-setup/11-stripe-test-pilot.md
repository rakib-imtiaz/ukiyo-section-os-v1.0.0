# 11 — Stripe test mode for the pilot users (plan, 2026-12-06)

**Goal:** the pilot users test every payment function on the live site (app.manasites.com and
manasites.com) with Stripe **test cards**. No real money moves. Later, one switch moves it to live mode.

**No keys or secrets in this file.** Keys go in the owner's secrets file and the server's `cloud.env`.

## Status today (checked 2026-12-06)

| Part | Code | Live |
|---|---|---|
| Plan checkout (landing page) + webhooks | Done (2026-11-25) | Off: the live Cloud has no Stripe key (`/v1/billing/catalog` answers `enabled: false`) |
| Customer "Add credits" (top-ups), refunds, disputes | Done (2026-12-05) | Not deployed |
| Test-mode guards (D1 limits, D2 note, D4 landing page and invited emails only) | Done (2026-12-06) | Not deployed |
| "Add credits" on the out-of-credits message, quote before a build, no charge for builds that fail on our side | Done (2026-12-06) | Not deployed |
| Auto-recharge | Done (2026-12-06) | Not deployed |
| "Manage billing" (cancel, change card, invoices) | Done (2026-12-06) | Not deployed |
| Go-live clean-up (D3) | Done (2026-12-06): admin route, dry run first | — |
| `deploy/push-stripe-test-env.ps1` | Done (2026-12-06), tested on fake files only | The owner runs it |

The live Cloud is the 2026-11-29 build. The Cloud deploy also ships every other Cloud change since then
(billing, "Keep me signed in", QA and build-recipe changes). Database: the 2026-11-29 deploy brought the
live database to version 9 (`06-deploy.md`). Step 1 adds **migration 10** (additive: a `test` column on
`credit_ledger`, set for rows from test sessions; new tables `auto_recharge` and
`auto_recharge_attempts`). Its deploy needs the owner's OK.

## Step 1 — built 2026-12-06 (local, fake Stripe, no key)

What is in the code now (details in `08-stripe.md`):
- **D1:** in test mode, presets $10 and $25 and at most $25 a top-up unless the owner sets them;
  at most $50 of test credits per account (`STRIPE_TEST_CREDIT_LIMIT_USD`), checked at Checkout start
  and again when the payment applies. "Test" marks in the ledger, Settings, the Admin console and the
  Usage report.
- **D2:** "Add credits" (Settings and the credits button) shows "Test mode: no real money is taken"
  with the test card, any future date and any CVC, and how much of the $50 is left.
- **D4:** the catalog says `testMode`; the landing page keeps "Coming soon" unless opened with
  `?pilot=1` (remembered for the tab), and then names the test card. A test purchase never creates an
  account: one for an email without an account is held (`GET /v1/admin/billing/test-held`), applied
  after the admin invites the email and Stripe sends the event again.
- **Phase 2:** "Add credits" on the out-of-credits messages (new-build review, a build that stopped
  for credits), a credit estimate on the review step, and no charge for a run that ends "failed".
- **Manage billing**, **auto-recharge** and the **D3 clean-up** (dry run first, draft emails).
- **Local demo:** `HOSTED_DEV_FAKE_STRIPE=1 npm run hosted:dev` runs the demo in test mode with a
  fake Stripe (no account, no network), with stand-in Checkout and portal pages.

### Choices made in step 1 (the safest simple option; change any of them)

1. **The test limit counts test purchases** (top-ups and auto-recharge), not the credits left:
   refunds don't give the room back.
2. **Auto-recharge refills to an amount** ("refill to"), within the top-up min and max. One payment at a
   time, at most 2 a day and $200 a month per account (settings).
3. **A failed auto-recharge is not retried.** A decline, or a bank that wants the customer to confirm
   (3-D Secure), turns auto-recharge off and sends one email. There is no "confirm the payment" screen.
4. **"Remove card" forgets the card on our side only.** The card stays in Stripe's customer portal,
   where the customer can delete it.
5. **Only a run that ends as "failed" is free** (the engine could not start, an unexpected error,
   scaffolding or the reference step failed). Stops the customer can act on (budget, credits, paused,
   cancelled, blocked) are charged as before. A failed run that is settled only when the build is
   started again is charged (rare).
6. **The estimate** (since 2026-12-11): "about $X · at most $Y" of credits, from the zip scan of the
   upload (else the page count, else a typical site). It doesn't change what a build holds unless the
   owner turns on "Budget from the estimate" (Admin → Settings → Cost estimate; off by default). See
   `docs/HOSTED.md`, "Cost estimate".
7. **Stripe always returns to Settings.** After "Add credits" on a build, Settings shows "Back to your
   build" once.
8. **Desktop-plan subscribers** use the web app: sign in at app.manasites.com with the email they paid
   with, then Settings → Manage billing. The desktop app gets no billing screen.
9. **The clean-up moves test-plan accounts to the web plan** (active, no end date) and keeps their other
   credits. It is an admin route, not a button in the Admin console (a one-time task).
10. **Held D4 purchases are not applied by themselves:** the admin invites the email, then resends the
    event in Stripe (or the buyer opens the thanks page again).
11. **The estimate shows only for an uploaded project.** A build from a link has no page count before
    it plans, so the review shows no estimate (no guessed number).
12. **Test-mode emails say "[Test]"** in the subject, with "Test mode: no real money was taken." first
    (top-up and auto-recharge receipts).

### UI check (2026-12-06, local demo with the fake Stripe)

`HOSTED_DEV_FAKE_STRIPE=1 npm run hosted:dev`, signed in as `owner@manasites.test`, headless Chrome at
1440 px and 390 px. Screenshots in `_deliverables/2026-12-06_stripe-test-pilot/`:
`01`–`03` the test-mode note in Settings and the credits button; `04`–`05` a $25 top-up through the
stand-in Checkout, with "Save this card" (balance $15 → $40, "Test" badge); `06`–`08` auto-recharge
turned on with the consent box, then the Billing card; "Manage billing" went to the stand-in portal
and back to Settings; `09` the Admin customer page (test credits named, "Test" pill); `10`–`11` the
landing page: public "Card checkout soon", and the pilot view with `?pilot=1` (kept for the tab);
`12`–`13` the review estimate ("$5.00 to $11.00 of credits for 7 pages"); `14` "Back to your build"
after a top-up from the wizard. Fixed during the check: the credit history row on a phone (the date
moves under the label) and the consent box (shown only when something changes).

### Open after step 1

- ~~The owner's Stripe setup (below) and the key script.~~ Done 2026-12-06.
- ~~Step 2: the end-to-end test with the real test key.~~ Done 2026-12-06 (below), except the webhook
  flows, which move to step 4.

## Step 2 — local test with the real test key (2026-12-06)

The owner started `scripts/hosted/dev-stripe-test.ps1` (key `rk_test_…L9bo`; the webhook secret is not
used and the `manasites-cloud` webhook is disabled). Claude clicked through in the owner's Chrome as
`pilot-a@manasites.test` and `owner@manasites.test`, with Stripe test cards only. No AI ran: the
build demo has no build store, so the build stayed queued, and Claude made the same hold and settle
calls that a finished build makes ($5 held, $2 charged). Screenshots `01`–`19` are in
`_deliverables/2026-12-06_stripe-test-pilot/local-real-stripe/`.

| Flow | Result | Shots |
| --- | --- | --- |
| Top-up $10, card 4242, save card | ✅ +$10 (Checkout showed BDT) | 01–03 |
| Declined card | ✅ refused, no credits | 04 |
| 3-D Secure card, USD | ✅ +$10 after the challenge | 05–06 |
| Auto-recharge on (low $40, refill $50) | ✅ consent shown, saved | 07 |
| Build settles → auto-recharge | ✅ $17 off-session, balance $50 | 08–09 |
| $50 test limit | ✅ "$13.00 more", Pay button off | 10 |
| Manage billing, and back | ✅ | 11 |
| Landing `?pilot=1` → Solo monthly | ✅ `desktop_solo`, paid to 5 Jan 2027 | 12–14 |
| Admin refund, $4 of a top-up | ✅ by the API; ⚠️ no button | 15–16 |
| Cancel in the portal | ✅ ends 5 Jan 2027, no new charge | 17–19 |
| Go-live clean-up, dry run | ✅ would remove $33, end the plan | — |

### Findings

1. **No refund button in the Admin console.** The route works (`POST /v1/admin/accounts/:id/topups/:session/refund`,
   also through the app server), but no page calls it. This plan says the owner refunds in Admin.
   Fix: a "Refund unused credits" action per credit purchase on the customer's Purchases tab.
2. **A refund reaches Purchases only through the webhook** (`charge.refunded`). Locally the webhook is
   off, so Purchases showed "Refunds 0" while the credits and Stripe were right. Check in step 4.
3. **USD Checkout offers more than cards:** Cash App Pay, US bank debit, Klarna and Amazon Pay (the
   account's dynamic payment methods). Bank debit settles days later and needs the webhook. Pay-later
   is a poor fit for prepaid credits. Fix: set `payment_method_types` to card and Link for top-ups in
   code. Don't change the shared account's settings (Manahouse uses them).
4. **Checkout and the portal say "Ukiyo Productions"**, the shared account's name, not Manasites.
   Pilots can be confused. For the pilot: say it in the pilot guide. For live: a Manasites account.
5. **Adaptive Pricing shows BDT first** to a Bangladesh visitor (`BDT 10,232.54` for $79). Credits
   stay in USD and were correct. For live, decide if top-ups should show exact USD only.
6. **Test-limit room doesn't come back after a refund** (choice 1, by design): still "$13.00 more"
   after the $4 refund.
7. **Admin "Expires" is 8 days after the paid-through date** (5 Jan → 13 Jan 2027, the 7-day grace
   in local time). Correct, but say "includes 7 days grace" if owners ask.
8. **Not tested here (needs the webhook on the server):** webhook delivery, a dispute, a refund from
   the Stripe Dashboard and the "Refunds" row on Purchases. They move to step 4.

Cleaned up: the test plan cancels itself on 5 Jan 2027 (test mode); the local data stays in
`.hosted-dev/stripe-test` (not in git); the demo is stopped.

## The two real risks, and the guards

1. **Test credits run real AI.** A test-card top-up gives real credits, and real credits run real
   builds on the product's AI key. With the markup ×3, $50 of credits is about $17 of real AI cost.
   - **Guard (settings, no code):** in test mode, presets `10,25` and at most $25 per top-up
     (`STRIPE_TOPUP_PRESETS=10,25`, `STRIPE_TOPUP_MAX_USD=25`).
   - **Guard (code):** at most $50 of test credits per account in all (D1). Test credits are marked
     "test" in the credit history and the Admin console.
2. **The landing page is public.** In test mode, any visitor could see "Subscribe" buttons. A real
   card fails in test mode, and a visitor who knows the test card gets a free desktop plan.
   - **Guard (code):** in test mode the public pricing stays "Coming soon". Pilots open
     `manasites.com/?pilot=1#pricing`. A test plan purchase works only for the email of an invited
     account (D4).

**Off switch:** empty `STRIPE_SECRET_KEY` on the server and restart the Cloud. Checkout stops at once.
Credits already given stay.

## Decisions for the owner (defaults in bold)

- **D1 — test credit limit:** **$25 per top-up, $50 per account in all.**
- **D2 — test banner:** **yes.** "Add credits" shows "Test mode: no real money. Use card
  4242 4242 4242 4242." Stripe's own page also says TEST MODE.
- **D3 — at go-live:** **remove the test credits that are left and end the test plans**, and email each
  pilot. (Optional: give pilots real welcome credits instead.)
- **D4 — landing page during the pilot:** **hidden for the public, `?pilot=1` for pilots, invited
  emails only.**
- **D5 — what to finish before the pilot:** **all of it**: phase 2 (out-of-credits "Add credits", quote
  before a build, no charge for builds that fail on our side), "Manage billing", and auto-recharge
  (phase 3).
- **D6 — tax in the test:** **off.** Stripe Tax or Managed Payments is decided before go-live.

## What the owner does in Stripe (switch the Dashboard to **Test mode** first)

1. **Developers → API keys → Create restricted key**, name `Manasites Cloud (test)`. A separate key can
   be turned off without touching Manahouse, which shares the account. Permissions:
   - Write: Checkout Sessions, Customers, Refunds, Customer portal, PaymentIntents, SetupIntents
   - Read: Charges, Disputes, Invoices, Subscriptions, PaymentMethods
   - Everything else: None
2. **Product catalog:** Solo monthly $79 and yearly $756, Studio monthly $199 and yearly $1,908
   (recurring), and the Agency license (one-time) if wanted. Top-ups need no product.
3. **Developers → Webhooks → Add endpoint:** `https://api.manasites.com/v1/webhooks/stripe`, with the 15
   events in `08-stripe.md` ("Set up in Stripe", step 2). Auto-recharge added three on 2026-12-06:
   `payment_intent.succeeded`, `payment_intent.payment_failed`, `payment_method.detached`.
4. **Settings → Billing → Customer portal:** allow "Cancel subscriptions", "Update payment methods" and
   "Invoice history", then **Save**. "Manage billing" needs this.

### Done in Stripe test mode (2026-12-06, Claude in the owner's Chrome, owner approved)

Account `acct_1TpjMc7Q8JAQGlPK` ("Ukiyo Productions", shared with Manahouse), test mode only. No
secret was revealed or read.

- **Products renamed:** `prod_Vgn6y4936aa1Ln` "Vibeport Desktop Solo" → **Manasites Solo**;
  `prod_Vgn7vHDlMj6ULC` "Vibeport Desktop Studio" → **Manasites Studio**. Descriptions now say
  Manasites and no longer promise "Unlimited builds".
- **Prices** (yearly ones added today; the monthly ones are from 2026-11-24):

  | Catalog key | Price | Id |
  | --- | --- | --- |
  | `solo-monthly` | $79 / month | `price_1UfPWm7Q8JAQGlPKIiLp4Xxe` |
  | `solo-yearly` | $756 / year | `price_1UjQ5s7Q8JAQGlPK3ktNlWo5` |
  | `studio-monthly` | $199 / month | `price_1UfPXB7Q8JAQGlPKpdMdvL3Y` |
  | `studio-yearly` | $1,908 / year | `price_1UjQ6s7Q8JAQGlPKSVfCfxHE` |

  No Agency license price (optional; not made).
- **Webhook:** destination `manasites-cloud`, id `we_1UjQAA7Q8JAQGlPK47nkmETh`,
  `https://api.manasites.com/v1/webhooks/stripe`, the 15 events, API version `2024-06-20` (the same as
  the code and as Manahouse's endpoint). Its signing secret stays hidden until the owner reveals it.
  The owner put the key (`rk_test_…L9bo`) and the secret (`whsec_…H2H1`) in the secrets file the
  same day (`-Check` passed).
  **Disabled on 2026-12-06 (owner's choice) until the Cloud deploy**, so local test payments don't
  queue events that would replay to the live Cloud. **Deploy step: enable it again** (webhook page →
  ⋯ → Enable) right after the Cloud has the key and the secret, then send one test event.
- **Customer portal:** the 3 options were already on (Manahouse set them); nothing changed. Cancel
  happens at the end of the billing period.

**Catalog for the server** (`STRIPE_CATALOG`, or the admin `stripeCatalog` setting):

```json
{
  "solo-monthly":   { "price": "price_1UfPWm7Q8JAQGlPKIiLp4Xxe", "plan": "desktop_solo",   "seats": 1 },
  "solo-yearly":    { "price": "price_1UjQ5s7Q8JAQGlPK3ktNlWo5", "plan": "desktop_solo",   "seats": 1 },
  "studio-monthly": { "price": "price_1UfPXB7Q8JAQGlPKpdMdvL3Y", "plan": "desktop_studio", "seats": 3 },
  "studio-yearly":  { "price": "price_1UjQ6s7Q8JAQGlPKSVfCfxHE", "plan": "desktop_studio", "seats": 3 }
}
```

The Stripe products may still carry `metadata.product = "vibeport"`. That is fine: the Cloud knows
its products by the price ids in the catalog. Since 2026-12-06 the sessions, subscriptions and
payments it makes get `"manasites"`, and old ones with `"vibeport"` still count as ours (see `CLAUDE.md`).

## What the owner sends

**In the chat (not secret):**
- The test **price ids** (`price_…`): Solo monthly, Solo yearly, Studio monthly, Studio yearly, Agency.
- "Defaults OK" for D1–D6, or the changes.
- Later: the word **deploy** (Cloud, web app, landing page), after Claude's local test report.

**Never in the chat (secrets)**, as two lines in `%USERPROFILE%\.vibeport\secrets.env`:
- `STRIPE_SECRET_KEY=rk_test_…` (the restricted key from step 1)
- `STRIPE_WEBHOOK_SECRET=whsec_…` (the endpoint's signing secret from step 3)

`deploy/push-stripe-test-env.ps1` (ready 2026-12-06) copies only these two lines to the server's
`cloud.env` over SSH and prints them masked. It refuses live keys, keeps the file's owner and mode,
keeps the old file as `/root/cloud.env.before-stripe-test-<time>`, and restarts nothing. The owner
runs it:
1. `! powershell -ExecutionPolicy Bypass -File deploy\push-stripe-test-env.ps1 -Check` (reads and
   masks only; sends nothing).
2. `! powershell -ExecutionPolicy Bypass -File deploy\push-stripe-test-env.ps1`
3. Restart the Cloud after the Cloud deploy, with the command the script prints
   (`systemctl restart themebot-cloud` before the server move, `manasites-cloud` after it). The
   script finds the right `cloud.env` by itself (`-Layout auto`; since 2026-12-06).

Claude never opens the secrets file or sees a key.

## Claude's work, in order

1. **Build (local, fake Stripe, no key needed):** the test-mode guards (D1, D2, D4), phase 2, "Manage
   billing", auto-recharge, the go-live clean-up tool (D3), and `push-stripe-test-env.ps1`.
   `npx tsc --noEmit` and `npx vitest run` pass.
2. **Local end-to-end test with the test key (this PC, no real money, no AI cost):** every flow in the
   pilot list below, the webhook through the Stripe CLI (if the owner allows that download), refund,
   dispute, auto-recharge. Report with screenshots.
3. **Deploy (after "deploy"):** back up the Cloud database and the web-app database; deploy the Cloud
   (migration 10); set the server settings (catalog, `STRIPE_ALLOW_TEST_MODE=1`, presets, limits); the
   owner runs the key script; deploy the web app (includes the build map), then the landing page.
4. **Live check with a test card**, on Claude's own test account (no client account, no build run):
   one top-up, one plan, one refund, the webhook log. Then remove that test data. From step 2 also:
   a dispute (test card `4000 0000 0000 0259`), a refund from the Stripe Dashboard, and the
   "Refunds" row on Admin → Purchases.
5. **Pilot guide:** a one-page PDF in `_deliverables/` with the test cards, what to try and how to
   report a problem, plus a short message the owner can send to the pilots.
6. **Records:** `06-deploy.md`, `08-stripe.md`, `PROJECT-LOG.md`, `TODO.md`.

## What the pilots test

| Function | How |
|---|---|
| Add credits (preset, own amount) | Settings → Credits, card `4242 4242 4242 4242` |
| Declined card | `4000 0000 0000 9995` |
| Card that asks for 3-D Secure | `4000 0025 0000 3155` |
| Out of credits during a build | "Add credits" on the message, then the build goes on |
| Quote before a build | Shown before "Start build" |
| Auto-recharge | Settings → Credits: turn on, set the amount and the low mark |
| Desktop plan (Solo, Studio) | `manasites.com/?pilot=1#pricing` |
| Manage billing | Settings: cancel, change card, invoices |
| Refund | Ask support; the owner refunds in the Admin console |
| Credit history and emails | Settings → Credits, inbox |

Disputes pause the account, so only Claude tests them (card `4000 0000 0000 0259`), not the pilots.

## Going live later (separate "deploy")

1. Live restricted key, live webhook endpoint and secret, live price ids.
2. Empty `STRIPE_ALLOW_TEST_MODE`, normal presets and limits, landing page buttons public.
3. Run the D3 clean-up. Email the pilots.
4. Tax (Managed Payments or Stripe Tax), receipts on, the lawyer's check of `10-credit-terms-draft.md`.
5. One small real top-up, then refund it.

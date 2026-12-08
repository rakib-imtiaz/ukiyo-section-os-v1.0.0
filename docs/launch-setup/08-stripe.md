# 08 — Card payments (Stripe)

**Why:** Lemon Squeezy takes no new sign-ups and shuts down 2027-03-31, so Stripe replaces it. The
Lemon Squeezy code still works, but Stripe is the main path now.

**No keys or secrets in this file.** They go in the password manager and in the server's
`/etc/themebot-cloud/cloud.env`. The owner's local test key lives in
`%USERPROFILE%\.vibeport\secrets.env`, outside every project folder.

| | |
|---|---|
| Code | Built and tested on this PC 2026-11-25 (`cloud/src/billing/`, `cloud/tests/stripe.test.ts`, with a fake Stripe). In-app credit top-ups added 2026-12-05 (`cloud/src/billing/topups.ts`, `cloud/tests/topups.test.ts`). Test-mode pilot guards, "Manage billing", auto-recharge and the go-live clean-up added 2026-12-06 (`cloud/src/billing/auto-recharge.ts`, `test-cleanup.ts`, `cloud/tests/stripe-pilot.test.ts`; 64 Stripe tests in all). Plan for the pilot: `11-stripe-test-pilot.md` |
| Deployed | ❌ Not yet. Needs the owner's "deploy" (Cloud, then the web app) |
| Stripe account | Shared with Manahouse. Test-mode products being created by the owner (2026-11-25) |
| Webhook endpoint | ❌ Not registered yet. URL to use: `https://api.manasites.com/v1/webhooks/stripe` |
| Tax | ❌ Not chosen. Decision 10: Stripe Managed Payments if Stripe accepts the account, else Stripe Tax (`STRIPE_AUTOMATIC_TAX=1`) |
| Live mode | ❌ Not yet. Do a test purchase first |

## How a credit top-up works (web app, since 2026-12-05)

Credits are bought **inside the web app only**, by a signed-in account (decision 5). The landing page
has no credit-pack buttons, and the old credit-pack links answer `410 BUY_IN_APP`.

1. The customer opens **Settings → Credits** (or the credits button at the top), picks a preset
   ($25 / $50 / $100 / $250) or types any whole-dollar amount from $10 to $1,000, ticks the box
   "Make these credits usable now…" (decision 11; **Pay** stays off until it is ticked), and presses
   **Pay**. The consent text, terms and emails are in `10-credit-terms-draft.md` (draft for a lawyer).
2. The web app server calls the Cloud (`POST /v1/web/topups`) with the customer's session. The Cloud:
   - refuses a start without the ticked box (`400 START_NOW_NEEDED`);
   - checks the account is not paused by a dispute, and at most 10 starts per 10 minutes;
   - makes (once) a Stripe Customer for the account and stores its id;
   - makes a Checkout Session in payment mode: one line `Manasites credits` with the amount in cents,
     `client_reference_id` = the account id, metadata `{product: manasites, kind: topup, account_id,
     credits_usd, start_now: yes}`, the terms line above Stripe's Pay button, and, when tax is on,
     automatic tax and a tax id field for businesses.
3. Stripe sends the buyer back to `<CLOUD_APP_URL>/?topup=<session id>#settings` (or
   `?topup=cancelled`). The page asks the Cloud to confirm it once (`POST /v1/web/topups/confirm`),
   shows "Credits added", and takes `?topup=` out of the address.
4. The Cloud reads the session back from Stripe. If it is paid, it adds the credits to the account in
   the session's metadata, never to the email typed on Stripe's page. The amount comes from the line's
   price before tax, so tax never turns into credits. The webhook does the same; whichever comes first
   applies it, and a session never grants twice (ledger ref `stripe-session:<session id>`). The first
   one also emails the account "$X of credits added" (the consent and the refund rule, in writing).
5. One dollar paid (before tax) gives one dollar of credits. A build is charged the AI engine's cost ×
   the markup (`CLOUD_CREDIT_MARKUP`, default 3). A run that fails on our side (the build ends as
   "failed") is not charged: the web app settles it with `waive: platform_failure`, and the Admin
   console's audit shows `credits.waived` (the AI cost stays in the Usage report).

**Save the card (optional).** Under the consent box, "Save this card for auto-recharge" (unticked by
default). Ticked, the Checkout Session also gets `payment_intent_data.setup_future_usage=off_session`
and metadata `save_card: yes, consent_version`. When the top-up applies, the Cloud keeps the card's
payment method id, brand, last 4 and issuing country (`auto_recharge` table). Nothing is charged until
the customer turns auto-recharge on.

**Auto-recharge (top-ups phase 3).** Settings → Credits: on/off, a low mark ($5–$1,000, default $10) and
"refill to" (at least low + $10, default $50). Turning it on needs the consent box each time
(`consent_version auto-recharge-2026-12-06`, text in `10-credit-terms-draft.md`). After a build run
settles, if the free credits are below the low mark, the Cloud charges the saved card off-session
(`POST /v1/payment_intents` with `off_session`, `confirm`, metadata `{product: manasites, kind:
auto_recharge, account_id, attempt_id, credits_usd}`, idempotency key `recharge:<attempt id>`). The
amount brings the free credits up to "refill to", within the top-up min and max.
- **Limits:** one payment at a time; `STRIPE_AUTO_RECHARGE_PER_DAY` payments per UTC day (default 2);
  `STRIPE_AUTO_RECHARGE_MONTHLY_USD` per calendar month (default $200); in test mode the $50 test limit
  too (reached = auto-recharge turns off). No auto-recharge for a paused (disputed) account or a card
  issued in India (RBI e-mandate rules: those customers add credits by hand).
- **Success:** credits added once (ledger ref `stripe-pi:<payment intent>`, note "Auto-recharge"),
  a receipt email, and a purchase row, so a refund or dispute works as for a top-up.
- **Failure** (declined, or the bank wants the customer to confirm): no retry. Auto-recharge turns off,
  Settings says why in plain words, and the customer gets one email. A payment Stripe still processes
  waits for `payment_intent.succeeded` or `payment_intent.payment_failed`.
- **Remove card** (Settings) forgets the card on our side and turns auto-recharge off. The card also
  stays in Stripe's customer portal, where the customer can delete it (`payment_method.detached` then
  makes us forget it too).

**Manage billing.** Settings → Credits → Billing → **Manage billing** opens Stripe's customer portal
(`POST /v1/billing_portal/sessions`, return to `<CLOUD_APP_URL>/#settings`) for an account with a
Stripe customer: invoices, saved cards, and cancelling a desktop plan. Accounts that never paid by card
don't see the button (`409 NO_BILLING`). **Desktop-plan subscribers** reach it the same way: they sign
in to the web app (app.manasites.com) with the email they paid with, then Settings → Manage billing.
The desktop app has no billing screen.

**Test mode (the pilot, `11-stripe-test-pilot.md`).** When `STRIPE_SECRET_KEY` is a test key:
- Top-up presets default to $10 and $25, at most $25 a top-up (the owner can still set both).
- Each account may buy at most `STRIPE_TEST_CREDIT_LIMIT_USD` of test credits in all (default $50,
  counted as test purchases, refunds not subtracted). Checked when Checkout starts (`409 TEST_LIMIT`)
  and again when the payment applies; a payment over the limit is held for the admin, not applied.
- Test entries are marked `test` in the ledger, the customer's credit history ("Test" badge), the
  Admin console and the Usage report (`creditsIn.test`).
- "Add credits" shows "Test mode: no real money is taken" with card `4242 4242 4242 4242`.
- The receipt emails start with "[Test] " and the line "Test mode: no real money was taken." (top-ups
  and auto-recharge). Live-mode emails don't have them.
- The catalog says `testMode: true`, so the landing page keeps its prices "Coming soon" unless opened
  with `?pilot=1` (remembered for the browser tab).
- A test purchase never creates an account. A test payment for an email with no account is held:
  `GET /v1/admin/billing/test-held` lists it with the reason. Invite the email, then resend the event
  in the Stripe Dashboard (or open the thanks page again): it applies then.

**Refunds (decision 9: unused credits, within 14 days).** In the Admin console, a super admin refunds a
top-up (`POST /v1/admin/accounts/<id>/topups/<session>/refund`, optional `amountUsd`). The Cloud takes
the credits back first, capped at what is free and not yet taken back, then asks Stripe for the refund
with the same id as its idempotency key. If Stripe refuses it, the credits go back. A refund made in
the Stripe Dashboard takes back the same share of credits (refund ÷ amount paid), and never more than
once.

**Disputes (decision 12).** A dispute takes back all the credits that are left from that payment and
**pauses the account**: no top-ups and no new builds (`403 ACCOUNT_PAUSED`). If the dispute is won, the
credits come back and the pause ends. If it is lost, the account stays paused until a super admin
clears it (`POST /v1/admin/accounts/<id>/clear-dispute`).

## How a landing-page purchase works (desktop plans and licenses)

1. The landing page asks the Cloud what is on sale (`GET /v1/billing/catalog`). Only those buttons
   become "Buy" links. With no answer, the page stays as it was ("Coming soon", web packs open the app).
2. A buy link opens `https://api.manasites.com/v1/billing/checkout/<key>`. The Cloud makes a Stripe
   Checkout Session and sends the buyer to Stripe's payment page.
3. After paying, Stripe sends the buyer to `manasites.com/thanks.html?session_id=…`. That page asks
   the Cloud to confirm (`POST /v1/billing/confirm`).
4. The Cloud reads the session back from Stripe. If it is paid, the Cloud creates or updates the
   account for the buyer's email. The webhook does the same; whichever comes first applies it, and a
   session never grants twice.
5. Renewals, plan changes, cancellations, refunds and disputes arrive later through the webhook.

**The Stripe account is shared with Manahouse.** Events for Manahouse objects arrive here too. The
Cloud acts only on its own objects: a price in the catalog, a session, subscription, customer or
payment it stored, and the mark `metadata.product = "manasites"` that it puts on every session,
subscription and payment it creates. Objects made before 2026-12-06 carry the old mark `"vibeport"`:
they still count as ours. Every other mark (for example Manahouse's) does not. Everything else is
answered 200 and recorded in the audit log as "not a Manasites object". It never grants or takes away
anything for those. (Code: `STRIPE_PRODUCT_TAG` and `OLD_STRIPE_PRODUCT_TAGS` in
`cloud/src/billing/stripe.ts`.)

## Settings (Cloud)

| Variable | Meaning |
|---|---|
| `STRIPE_SECRET_KEY` | Stripe secret key (`sk_test_…` for test mode, `sk_live_…` for real money; a restricted `rk_…` key works too). Empty = card checkout off |
| `STRIPE_WEBHOOK_SECRET` | The webhook endpoint's signing secret (`whsec_…`). Two, comma-separated, while Stripe rolls the secret. Empty = the webhook answers 503 (purchases still work through the thanks page; renewals and refunds don't) |
| `STRIPE_CATALOG` | What each buy key sells (format below). The admin setting `stripeCatalog` wins per key |
| `STRIPE_ALLOW_TEST_MODE` | `1` = production also applies test-mode payments. Default: production ignores them (dev always applies them) |
| `STRIPE_SUCCESS_URL` | Where Stripe sends the buyer after paying. Default `https://manasites.com/thanks.html?session_id={CHECKOUT_SESSION_ID}` (dev: `http://127.0.0.1:5199/thanks.html?…`). Keep `{CHECKOUT_SESSION_ID}` in it |
| `STRIPE_CANCEL_URL` | Where "Back" on Stripe's page goes. Default `https://manasites.com/#pricing` (dev: `http://127.0.0.1:5199/#pricing`) |
| `STRIPE_SITE_ORIGINS` | Pages allowed to call the catalog and confirm routes from a browser (comma-separated). Default: the origins of the two URLs above |
| `CLOUD_APP_URL` | The web app's address. Top-ups come back to `<it>/?topup=…#settings`. Default `https://app.manasites.com` (the local demo sets `http://127.0.0.1:5187`) |
| `STRIPE_TOPUP_PRESETS` | The preset buttons, whole dollars, comma-separated, at most 6. Default `25,50,100,250` |
| `STRIPE_TOPUP_MIN_USD` / `STRIPE_TOPUP_MAX_USD` | The smallest and largest amount a customer may type. Default `10` / `1000` |
| `STRIPE_AUTOMATIC_TAX` | `1` = Stripe Tax adds tax in Checkout (asks for the address). Needs Stripe Tax set up first. Default off |
| `STRIPE_TAX_CODE` | Optional tax code for the credits line (`txcd_…`, 8 digits). The research suggests `txcd_10105002` (cloud-based service, business use); Stripe says not to use `txcd_10000000` for US sales |
| `CLOUD_CREDIT_MARKUP` | Credits charged per dollar of AI engine cost. Default `3` since 2026-12-05 (decision 2); the admin setting `creditMarkup` wins |
| `STRIPE_TEST_CREDIT_LIMIT_USD` | Test mode only: the most test credits one account may buy in all. Default `50` (D1) |
| `STRIPE_AUTO_RECHARGE_PER_DAY` | Auto-recharge payments per account per UTC day. Default `2` |
| `STRIPE_AUTO_RECHARGE_MONTHLY_USD` | Auto-recharge dollars per account per calendar month. Default `200` |
| `STRIPE_TEST_NEW_ACCOUNTS` | Dev and tests only (production ignores it): `1` lets a test-mode purchase create an account. Off = held for the admin (D4) |

In test mode (a `sk_test_`/`rk_test_` key) the defaults of `STRIPE_TOPUP_PRESETS` and
`STRIPE_TOPUP_MAX_USD` are `10,25` and `25`.

At start the Cloud warns when production has a test key, no webhook secret, an empty catalog, or
`STRIPE_ALLOW_TEST_MODE=1`, and lists catalog entries it could not read.

The Cloud pins Stripe API version `2024-06-20` for its own calls (the same as Manahouse on this
account). The webhook endpoint may use any version.

## The catalog

One JSON object, key → what it sells. The keys are the names the landing page uses.

```json
{
  "solo-monthly":   { "price": "price_…", "plan": "desktop_solo",   "seats": 1 },
  "solo-yearly":    { "price": "price_…", "plan": "desktop_solo",   "seats": 1 },
  "studio-monthly": { "price": "price_…", "plan": "desktop_studio", "seats": 3 },
  "studio-yearly":  { "price": "price_…", "plan": "desktop_studio", "seats": 3 },
  "agency-license": { "price": "price_…", "plan": "desktop_studio", "seats": 3, "days": 365 }
}
```

- **Subscription** (`plan` + `seats`): a recurring Stripe price. Stripe decides the end date.
- **One-time license** (`plan` + `seats` + `days`): a one-time price. It runs for `days`, counted from
  the current end date if the account is still active, else from the purchase. The landing page has
  no button for it yet; the link is `https://api.manasites.com/v1/billing/checkout/agency-license`.
- **Credit pack** (`credits`, US dollars): no longer sold by link (since 2026-12-05 its link answers
  `410 BUY_IN_APP` and the catalog leaves it out). Credits are bought in the web app (top-ups above),
  which need no Stripe product or price. A credit-pack entry may stay in the catalog so that refunds
  and disputes of packs bought earlier still work.
- Keys: lowercase letters, digits, `-` or `_`. One price sells one thing only. The plan `web` can't
  be sold as a plan (sell credit packs instead).
- The prices on the landing page are plain text. When a Stripe price changes, change the page too.

On the server, put the JSON on one line in single quotes:
`STRIPE_CATALOG='{"solo-monthly":{"price":"price_…","plan":"desktop_solo","seats":1},…}'`

Change it without a restart (admin API; each call replaces the whole override, `null` removes a key
of `STRIPE_CATALOG`, `{}` clears the override):

```bash
A="Authorization: Bearer $ADMIN_TOKEN"; C=https://api.manasites.com
curl -H "$A" -H 'Content-Type: application/json' -d '{"stripeCatalog":{"solo-monthly":{"price":"price_…","plan":"desktop_solo","seats":1}}}' $C/v1/admin/settings
curl -H "$A" $C/v1/admin/settings     # "stripe": configured, key mode, webhook, the catalog in force, problems
```

## Set up in Stripe (test mode first)

1. **Products and prices** (Product catalog): Solo monthly $79 and yearly $756 (recurring), Studio
   monthly $199 and yearly $1,908 (recurring), and any one-time license. Copy each **price id**
   (`price_…`) into the catalog. Credit top-ups need no product: the Cloud sends the amount itself.
2. **Webhook** (Developers → Webhooks: add an endpoint, or "destination"):
   - URL: `https://api.manasites.com/v1/webhooks/stripe`
   - Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
     `checkout.session.async_payment_failed`, `checkout.session.expired`, `invoice.paid`,
     `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`,
     `charge.dispute.created`, `charge.dispute.closed`, `charge.refund.updated`, `refund.failed`,
     and for auto-recharge (added 2026-12-06): `payment_intent.succeeded`,
     `payment_intent.payment_failed`, `payment_method.detached` (15 events in all).
   - Copy the endpoint's **signing secret** (`whsec_…`) into `STRIPE_WEBHOOK_SECRET`.
   - Test mode and live mode each need their own endpoint and secret.
3. **Failed renewals** (Stripe's billing settings for failed payments): choose what Stripe does when
   all retries fail. "Cancel the subscription" ends access through `customer.subscription.deleted`.
   While Stripe retries (`past_due`), access runs to the last paid period end + 7 days.
4. **Tax** (decision 10): ask Stripe for **Managed Payments** first. If Stripe doesn't accept the
   account, set up **Stripe Tax** (registrations where needed), then set `STRIPE_AUTOMATIC_TAX=1`.
5. **Statement descriptor** (Settings → Business → Public details): "MANASITES", so card statements
   name the product and buyers don't dispute a charge they don't recognise.
6. **Customer portal** (Settings → Billing → Customer portal): allow "Cancel subscriptions", "Update
   payment methods" and "Invoice history", then **Save**. "Manage billing" needs it (test mode and live
   mode are set up apart).
7. **Restricted key permissions** for the Cloud: write Checkout Sessions, Customers, Refunds, Customer
   portal, PaymentIntents; read Charges, Disputes, Invoices, Subscriptions, PaymentMethods.

## What each event does

| Event | Effect |
|---|---|
| `checkout.session.completed`, `…async_payment_succeeded` | Paid session → account created or updated (plan, seats, end date) or credits added. Unpaid → nothing |
| `invoice.paid` | Moves the paid-through date to the new period end; access ends 7 days after it |
| `customer.subscription.updated` | Status, plan/seats from the new price, cancel date. Never extends the end date by itself |
| `customer.subscription.deleted` | Desktop access ends. An account with web credits left keeps the web plan |
| `charge.refunded` | Credits (top-up or pack): the refunded share taken back, each part once. License or subscription: full refunds only take the days back or end access; partial refunds change nothing |
| `charge.dispute.created` | Credits: all that is left taken back and the account paused. License: days taken back. Subscription: access ends |
| `charge.dispute.closed` | Won (or warning closed): the credits come back and the pause ends. Lost: the account stays paused until an admin clears it |
| `refund.failed`, `charge.refund.updated` (failed) | The credits taken back for that refund are given back, once |
| `…async_payment_failed`, `…expired` | Recorded only |
| `payment_intent.succeeded` | Auto-recharge payments only (metadata `kind: auto_recharge`): credits added once (if the answer to our own call did not do it already). Checkout payments are ignored here: `checkout.session.completed` covers them |
| `payment_intent.payment_failed` | Auto-recharge only: the attempt fails, auto-recharge turns off, one email |
| `payment_method.detached` | A saved card removed in Stripe: forgotten here, auto-recharge off |

If a buyer's email already has a plan that a new purchase can't simply replace (for example an admin
grant with no end date), the purchase is **held**: the admin view lists it under `billingConflicts`,
and the admin adopts or dismisses it (`POST /v1/admin/accounts/<id>/billing-conflicts`).

## Test on this PC (test mode, no webhook needed)

1. If another local Cloud runs on port 8800, stop it first: the local landing page calls
   `http://127.0.0.1:8800`.
2. In PowerShell, load the Stripe lines of your secrets file into this window (nothing is printed),
   set the catalog with your test price ids, and start the Cloud:
   ```powershell
   Get-Content $env:USERPROFILE\.vibeport\secrets.env | ForEach-Object { if ($_ -match '^(STRIPE_[A-Z_]+)=(.*)$') { Set-Item "env:$($Matches[1])" $Matches[2] } }
   $env:STRIPE_CATALOG = '{"starter":{"price":"price_…","credits":100},"solo-monthly":{"price":"price_…","plan":"desktop_solo","seats":1}}'
   npm run cloud:dev
   ```
3. In a second window: `npm run site:dev`, then open http://127.0.0.1:5199/#pricing. The buttons for
   the keys in your catalog say "Buy …" / "Subscribe …".
4. Pay with a Stripe test card: `4242 4242 4242 4242`, any future date, any CVC, any postcode. Other
   cards: `4000 0000 0000 9995` (declined), `4000 0025 0000 3155` (asks for 3-D Secure),
   `4000 0000 0000 0259` (paid, then disputed).
5. The thanks page should say "Payment received". Check the account (the dev admin token is printed
   when the Cloud starts):
   `curl -H "Authorization: Bearer <admin token>" "http://127.0.0.1:8800/v1/admin/accounts?email=<your email>"`
6. Renewals and refunds need the webhook. Locally, the Stripe CLI can forward it:
   `stripe listen --forward-to http://127.0.0.1:8800/v1/webhooks/stripe` prints a `whsec_…`; set it as
   `STRIPE_WEBHOOK_SECRET` and restart the Cloud. Then refund the test payment in the Stripe Dashboard.
   (`stripe trigger` events don't carry the Vibeport mark, so the Cloud ignores them.)

### Test a top-up on this PC

1. Load the Stripe lines of your secrets file into this PowerShell window (as in step 2 above), then
   start the web app demo: `npm run hosted:dev`. It sets `CLOUD_APP_URL` to the local web app.
2. Open http://127.0.0.1:5187, sign in with any test email (the code is in the demo's log), open
   **Settings → Credits**, choose $25 and press **Pay**.
3. Pay with `4242 4242 4242 4242`. Stripe sends you back to Settings, which says "Credits added", and
   the balance goes up by $25.
4. Refund it from the Admin console (sign in as `owner@manasites.test`) or in the Stripe Dashboard
   (needs the webhook forwarding of step 6 above). The credits go down by the refunded share.

**With no Stripe key at all (dev only):** `HOSTED_DEV_FAKE_STRIPE=1 npm run hosted:dev` runs the
Cloud on the test suite's fake Stripe, with stand-in Checkout and portal pages on the Cloud port
(`docs/HOSTED.md`, "Run it locally"). Outside production the Cloud accepts Stripe page addresses on
`http://127.0.0.1:` for these stand-ins; in production it accepts only `https://` addresses.

## Go-live clean-up of the test pilot (D3)

Run it once, when the live key replaces the test key. **Dry run first**; it changes nothing:

```bash
A="Authorization: Bearer $ADMIN_TOKEN"; C=https://api.manasites.com
curl -s -H "$A" -H 'Content-Type: application/json' -X POST $C/v1/admin/billing/test-cleanup -d '{"dryRun":true}'
```

It lists, per account: the test credits left, what it would remove (never more than is free), a test
plan that ends (the account goes to the web plan, active, its other credits stay), a test-only Stripe
customer and saved test card it forgets, and a draft email (`draft`). Accounts with a build running are
skipped (run it again later). Then the real run, with the emails:

```bash
curl -s -H "$A" -H 'Content-Type: application/json' -X POST $C/v1/admin/billing/test-cleanup \
  -d '{"dryRun":false,"confirm":"remove test data","sendEmails":true}'
```

A second run removes nothing twice. It never touches live-mode payments, plans or credits. Held test
payments: `curl -s -H "$A" $C/v1/admin/billing/test-held`.

## Going live (only after the owner says "deploy")

1. Server `cloud.env`: `STRIPE_SECRET_KEY` (live key), `STRIPE_WEBHOOK_SECRET` (live endpoint),
   `STRIPE_CATALOG` (live price ids). Leave `STRIPE_ALLOW_TEST_MODE` empty.
2. Deploy the Cloud, then the landing page (`--site`; it adds `thanks.html`).
3. Check `https://api.manasites.com/v1/billing/catalog` lists the keys, and the pricing buttons say
   "Buy …" on https://manasites.com.
4. Deploy the web app (`--app`). Signed in on https://app.manasites.com, Settings → Credits shows
   **Add credits**. Make one small real top-up, then refund it from the Admin console.
5. Record the deploy in `06-deploy.md` and the project log.

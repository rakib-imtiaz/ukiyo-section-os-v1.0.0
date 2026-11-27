# 08 — Card payments (Stripe)

**Why:** Lemon Squeezy takes no new sign-ups and shuts down 2027-03-31, so Stripe replaces it. The
Lemon Squeezy code still works, but Stripe is the main path now.

**No keys or secrets in this file.** They go in the password manager and in the server's
`/etc/themebot-cloud/cloud.env`. The owner's local test key lives in
`%USERPROFILE%\.vibeport\secrets.env`, outside every project folder.

| | |
|---|---|
| Code | Built and tested on this PC 2026-11-25 (`cloud/src/billing/`, `cloud/tests/stripe.test.ts`, 31 tests with a fake Stripe) |
| Deployed | ❌ Not yet. Needs the owner's "deploy" (Cloud + landing page) |
| Stripe account | Shared with Manahouse. Test-mode products being created by the owner (2026-11-25) |
| Webhook endpoint | ❌ Not registered yet. URL to use: `https://api.getvibeport.com/v1/webhooks/stripe` |
| Live mode | ❌ Not yet. Do a test purchase first |

## How a purchase works

1. The landing page asks the Cloud what is on sale (`GET /v1/billing/catalog`). Only those buttons
   become "Buy" links. With no answer, the page stays as it was ("Coming soon", web packs open the app).
2. A buy link opens `https://api.getvibeport.com/v1/billing/checkout/<key>`. The Cloud makes a Stripe
   Checkout Session and sends the buyer to Stripe's payment page.
3. After paying, Stripe sends the buyer to `getvibeport.com/thanks.html?session_id=…`. That page asks
   the Cloud to confirm (`POST /v1/billing/confirm`).
4. The Cloud reads the session back from Stripe. If it is paid, the Cloud creates or updates the
   account for the buyer's email. The webhook does the same; whichever comes first applies it, and a
   session never grants twice.
5. Renewals, plan changes, cancellations, refunds and disputes arrive later through the webhook.

**The Stripe account is shared with Manahouse.** Events for Manahouse objects arrive here too. The
Cloud acts only on its own objects: a price in the catalog, a session, subscription, customer or
payment it stored, and the mark `metadata.product = "vibeport"` that it puts on every session,
subscription and payment it creates. Everything else is answered 200 and recorded in the audit log as
"not a Vibeport object". It never grants or takes away anything for those.

## Settings (Cloud)

| Variable | Meaning |
|---|---|
| `STRIPE_SECRET_KEY` | Stripe secret key (`sk_test_…` for test mode, `sk_live_…` for real money; a restricted `rk_…` key works too). Empty = card checkout off |
| `STRIPE_WEBHOOK_SECRET` | The webhook endpoint's signing secret (`whsec_…`). Two, comma-separated, while Stripe rolls the secret. Empty = the webhook answers 503 (purchases still work through the thanks page; renewals and refunds don't) |
| `STRIPE_CATALOG` | What each buy key sells (format below). The admin setting `stripeCatalog` wins per key |
| `STRIPE_ALLOW_TEST_MODE` | `1` = production also applies test-mode payments. Default: production ignores them (dev always applies them) |
| `STRIPE_SUCCESS_URL` | Where Stripe sends the buyer after paying. Default `https://getvibeport.com/thanks.html?session_id={CHECKOUT_SESSION_ID}` (dev: `http://127.0.0.1:5199/thanks.html?…`). Keep `{CHECKOUT_SESSION_ID}` in it |
| `STRIPE_CANCEL_URL` | Where "Back" on Stripe's page goes. Default `https://getvibeport.com/#pricing` (dev: `http://127.0.0.1:5199/#pricing`) |
| `STRIPE_SITE_ORIGINS` | Pages allowed to call the catalog and confirm routes from a browser (comma-separated). Default: the origins of the two URLs above |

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
  "agency-license": { "price": "price_…", "plan": "desktop_studio", "seats": 3, "days": 365 },
  "starter":        { "price": "price_…", "credits": 100 },
  "growth":         { "price": "price_…", "credits": 330 },
  "agency":         { "price": "price_…", "credits": 1080 }
}
```

- **Subscription** (`plan` + `seats`): a recurring Stripe price. Stripe decides the end date.
- **One-time license** (`plan` + `seats` + `days`): a one-time price. It runs for `days`, counted from
  the current end date if the account is still active, else from the purchase. The landing page has
  no button for it yet; the link is `https://api.getvibeport.com/v1/billing/checkout/agency-license`.
- **Credit pack** (`credits`, US dollars): a one-time price. It adds web credits and never changes
  plan, seats or dates.
- Keys: lowercase letters, digits, `-` or `_`. One price sells one thing only. The plan `web` can't
  be sold as a plan (sell credit packs instead).
- The prices on the landing page are plain text. When a Stripe price changes, change the page too.

On the server, put the JSON on one line in single quotes:
`STRIPE_CATALOG='{"starter":{"price":"price_…","credits":100},…}'`

Change it without a restart (admin API; each call replaces the whole override, `null` removes a key
of `STRIPE_CATALOG`, `{}` clears the override):

```bash
A="Authorization: Bearer $ADMIN_TOKEN"; C=https://api.getvibeport.com
curl -H "$A" -H 'Content-Type: application/json' -d '{"stripeCatalog":{"starter":{"price":"price_…","credits":100}}}' $C/v1/admin/settings
curl -H "$A" $C/v1/admin/settings     # "stripe": configured, key mode, webhook, the catalog in force, problems
```

## Set up in Stripe (test mode first)

1. **Products and prices** (Product catalog): Solo monthly $79 and yearly $756 (recurring), Studio
   monthly $199 and yearly $1,908 (recurring), Starter $99, Growth $299, Agency $899 (one-time), and
   any one-time license. Copy each **price id** (`price_…`) into the catalog.
2. **Webhook** (Developers → Webhooks: add an endpoint, or "destination"):
   - URL: `https://api.getvibeport.com/v1/webhooks/stripe`
   - Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
     `checkout.session.async_payment_failed`, `checkout.session.expired`, `invoice.paid`,
     `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`,
     `charge.dispute.created`.
   - Copy the endpoint's **signing secret** (`whsec_…`) into `STRIPE_WEBHOOK_SECRET`.
   - Test mode and live mode each need their own endpoint and secret.
3. **Failed renewals** (Stripe's billing settings for failed payments): choose what Stripe does when
   all retries fail. "Cancel the subscription" ends access through `customer.subscription.deleted`.
   While Stripe retries (`past_due`), access runs to the last paid period end + 7 days.

## What each event does

| Event | Effect |
|---|---|
| `checkout.session.completed`, `…async_payment_succeeded` | Paid session → account created or updated (plan, seats, end date) or credits added. Unpaid → nothing |
| `invoice.paid` | Moves the paid-through date to the new period end; access ends 7 days after it |
| `customer.subscription.updated` | Status, plan/seats from the new price, cancel date. Never extends the end date by itself |
| `customer.subscription.deleted` | Desktop access ends. An account with web credits left keeps the web plan |
| `charge.refunded` (full) / `charge.dispute.created` | Credit pack taken back once; a license's days taken back; a subscription's access ends. Partial refunds change nothing |
| `…async_payment_failed`, `…expired` | Recorded only |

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

## Going live (only after the owner says "deploy")

1. Server `cloud.env`: `STRIPE_SECRET_KEY` (live key), `STRIPE_WEBHOOK_SECRET` (live endpoint),
   `STRIPE_CATALOG` (live price ids). Leave `STRIPE_ALLOW_TEST_MODE` empty.
2. Deploy the Cloud, then the landing page (`--site`; it adds `thanks.html`).
3. Check `https://api.getvibeport.com/v1/billing/catalog` lists the keys, and the pricing buttons say
   "Buy …" on https://getvibeport.com.
4. Record the deploy in `06-deploy.md` and the project log.

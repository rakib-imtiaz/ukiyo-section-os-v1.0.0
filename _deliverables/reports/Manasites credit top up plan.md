# Manasites Already Holds Most Top-Up Plumbing

Yes. Manasites can sell prepaid credits through Stripe, with preset packs, any amount and, later, auto-recharge. Most of the backend exists. The Cloud keeps an **append-only ledger of signed micro-dollars, with a unique `ref` on every row**. It **holds credits when a build run starts** and **charges AI engine cost × markup when the run ends** (`cloud/src/credits.ts:1-12`, `cloud/src/credits.ts:99-119`). A full **Stripe Checkout flow for credit packs**, with signed webhooks, an event inbox, refunds and disputes, was **built and tested on 2026-11-25 but is not deployed** (`docs/launch-setup/08-stripe.md:10-16`). Four gaps block an in-app top-up: the credits go to the **Checkout email, not the signed-in account**; the buyer returns to the landing page; each pack has a fixed amount; and there is **no saved card, no auto-recharge, no `Idempotency-Key` and no tax setting**. Keep the own ledger, because Stripe's billing credits need a subscription and apply only at invoice time. Ship manual top-ups first (about **9–11 developer days**), then build quotes and failed-build rules (3–5 days), then auto-recharge (6–9 days), then reconciliation (2–3 days). At today's ×2 markup, a 10-page site uses **$15.60** of credits and a 7-page site **$4.22**; at ×3 they use $23.40 and $6.33. Sell the credits as non-transferable service credits for business buyers, with no cash-out; a lawyer must confirm the US, EU and UK points.

**Words in this report.** A *top-up* is any purchase that adds credits. *Auto-recharge* is a top-up that Manasites starts with a saved card. A *build* has one or more *runs* (start, then each Resume). A *hold* reserves credits when a run starts. A *charge* takes credits when the run ends. A *payment* is money from a card through Stripe.

## The Cloud ledger and the unshipped Stripe code cover most of the work

The credit core is sound. Migration 4 creates `credit_ledger` (signed `amount_micros`, `kind`, `ref TEXT UNIQUE`) and `credit_holds` (`open`, `settled`, `released`, `expired`) (`cloud/src/db.ts:247-287`). `addCredits` inserts with `ON CONFLICT (ref) DO NOTHING`, so a repeat with the same ref adds nothing (`cloud/src/credits.ts:53-66`). `placeHold` runs in a SQLite transaction and refuses with **402 `INSUFFICIENT_CREDITS`** when free credits are too low (`cloud/src/credits.ts:77-97`). `settleHold` charges **min(hold, engine cost × markup)** and is idempotent (`cloud/src/credits.ts:99-119`). The web app holds the "Budget per build" when the run starts, caps the AI engine at hold ÷ markup, and settles when the run ends, with a sweep every minute (`server/hosted/billing.ts:1-18`, `server/hosted/holds.ts:83-88`). So the AI engine cannot spend past its hold. This hold-then-settle design is already the "reserve an estimate, pay only for use" pattern that ledger vendors build on: TigerBeetle posts "at most the pending amount" and voids the rest ([Jepsen](https://jepsen.io/analyses/tigerbeetle-0.16.11)), and Blnk holds "inflight" money that later commits or voids ([Blnk GitHub](https://github.com/blnkfinance/blnk)).

The Stripe code is also close. It has `GET /v1/billing/checkout/:key`, `POST /v1/billing/confirm` and a signed `POST /v1/webhooks/stripe` (`cloud/src/billing/routes.ts:1-9`). Every grant uses data read back from Stripe, not from the browser (`cloud/src/billing/stripe.ts:1-32`). **Double credit is blocked three times**: by event id in `webhook_events`, by the `stripe_checkouts` primary key in the same transaction, and by the unique ledger ref `stripe-session:<id>` (`cloud/src/billing/stripe.ts:279`, `cloud/src/billing/stripe.ts:544-562`). A full refund or a dispute takes the pack back once, and each money event writes a `purchases` row (`cloud/src/billing/stripe.ts:433-447`, `cloud/src/purchases.ts:1-12`). The grant code already multiplies credits by quantity (`cloud/src/billing/stripe.ts:275`), and 31 tests cover it with a fake Stripe (`docs/launch-setup/08-stripe.md:10-16`, `cloud/tests/fake-stripe.ts`).

The gaps are in who gets the credits and how money enters, not in the ledger.

| Need | Today | Change |
|---|---|---|
| Ledger with unique refs | Yes | Add refs to admin grants |
| Hold and charge per run | Yes | Save markup in the hold |
| Preset packs | Yes, landing page | Move into the web app |
| Any amount | No, quantity 1 | Server-set amount |
| Grant to signed-in account | No, by email | Account id in metadata |
| Return to web app | No | New success URL |
| Saved card, auto-recharge | No | New tables, PaymentIntents |
| `Idempotency-Key` | No | Add header |
| Tax | No | Stripe Tax or Managed Payments |
| Won disputes, partial refunds | No | New handlers |

The live server state is unknown. On 2026-11-29 the TODO still listed migrations 6–9 and the hold-at-start code as "local, not deployed" (`TODO.md:156`, `TODO.md:163`). Today customers can only **ask** for credits, and approving a request **grants them for free** (`server/hosted/credit-requests.ts:1-11`, `server/hosted/credit-requests.ts:150-151`). Every week without top-ups is a week of free credits or lost sales.

## Competitors sell credits at $0.20–$0.30, and none found refunds failed runs

AI app builders sell an abstract credit and charge a variable number per action. Coding tools and model vendors sell dollar credits at token rates. Emergent sells top-ups from **250 credits for $50 up to 10,000 for $2,000, both $0.20 per credit**; top-ups **never expire** and work on the free plan ([Emergent: Managing credit usage](https://help.emergent.sh/managing-credit-usage); [Emergent cancellation and refunds](https://help.emergent.sh/cancellation-refunds)). Lovable sells **50 credits for $15 ($0.30)** on Pro, in packs from 50 to 10,000, only to Pro and Business admins, with a **12-month expiry** ([Lovable credit top-ups](https://docs.lovable.dev/introduction/credit-top-ups)). Replit lets users "choose an amount", and those credits expire after **6 months** ([Replit managing spend](https://docs.replit.com/billing/managing-spend)). Vercel v0 uses dollar credits, and purchased credits expire after 1 year ([v0 docs: pricing](https://v0.app/docs/pricing)). Base44 has **stopped selling top-ups** and points users to plan upgrades ([Base44 credit top-ups](https://docs.base44.com/Account-and-billing/credit-top-ups)).

| Product | Unit | Smallest top-up | Expiry | Auto top-up |
|---|---|---|---|---|
| Emergent | $0.20 credit | $50 | Never | Only for its LLM key |
| Lovable | $0.30 credit | $15 | 12 months | Yes |
| Replit | Dollars | Any amount | 6 months | Yes |
| v0 | Dollars | Not listed | 1 year | Not documented |
| ChatGPT/Codex | Credits | Packs or custom | 12 months | Yes |
| Base44 | Credits | Stopped | n/a | n/a |

Auto top-up is standard at the larger players and always has a monthly cap. Lovable publishes the most exact rules: a saved card, a threshold of 25, 50 or 100 credits (default 25), a top-up amount (default 100), a **monthly limit (default 400 credits)**, a warning at 80%, and **no retry for 7 days after a card decline** ([Lovable credit top-ups](https://docs.lovable.dev/introduction/credit-top-ups)). OpenAI uses a **minimum balance and a target balance** and buys only enough to reach the target ([OpenAI credits](https://help.openai.com/en/articles/12642688-using-credits-for-flexible-usage-in-chatgpt)). Grok Build keeps auto top-up **off by default** ([Grok Build: overages](https://docs.grok.com/build/agents-window/help/account-and-billing/overages)). No product found gives bonus credits on bigger top-up packs.

Customers complain most about unpredictable spend and paying for failed AI work. After Replit's Agent 3 launch, users reported $1,000 in one week against $180–$200 a month before ([The Register](https://www.theregister.com/2025/09/18/replit_agent3_pricing/)). A v0 user reported $300 of credits spent on one project with persistent errors and no automatic refund ([Vercel community](https://community.vercel.com/t/v0-persistent-errors-and-billing-issues-with-credits-not-refunding/38339/5)). Lovable charges a stopped build for work done ([Lovable plans and credits](https://docs.lovable.dev/introduction/plans-and-credits)) but gives 10 free fixes per account ([Lovable FAQ](https://docs.lovable.dev/introduction/faq)). Replit dropped its flat $0.25 per checkpoint for effort-based pricing ([Replit effort-based pricing recap](https://replit.com/blog/effort-based-pricing-recap)).

This matters for Manasites in two ways. First, the cost spread argues against a flat per-page price: 10 pages is 1.4× the pages of 7 pages, but **3.7× the AI cost** ($7.80 against $2.11). Two data points are too few to set a safe per-page price. Second, Manasites can do what competitors do not: quote a range from the page count before the build, hold the top of the range, charge only what the AI engine used, and **charge nothing when a build fails on Manasites' side**. The hold-and-settle code already does the first three. The steelman for subscriptions is real (Base44 moved to plans for steady revenue). But a Manasites customer usually converts one site and stops, so a pay-per-build balance fits that use better than a monthly plan. This is an inference; the usage data will show if it holds.

## One backend flow serves packs, any amount and auto-recharge

### Buying a top-up: web app → Cloud → Stripe Checkout → ledger

1. The customer presses **Add credits** in the credits pill or in Settings → Credits. The dialog shows preset packs and an amount field. The web app checks the amount and calls the Cloud. Use a narrow service route, not the admin token that credit requests use today (`server/hosted/credit-requests.ts:103-119`).
2. A new Cloud route (for example `POST /v1/billing/topups`) checks the amount again (minimum, maximum, whole dollars) and rate-limits per account. It finds or creates the Stripe Customer for the account, in the Stripe columns that migration 6 added to `accounts` (`cloud/src/db.ts:296-330`).
3. The route creates a Checkout Session with `mode=payment`, `customer`, `client_reference_id=<account id>`, `metadata {product: "vibeport", account_id, kind: "topup"}`, one line item, a success URL in the web app with `{CHECKOUT_SESSION_ID}`, and an `Idempotency-Key`. A preset uses its catalog price. Any amount uses `price_data.unit_amount`, set by the server. `client_reference_id` takes up to 200 characters and exists for this reconciliation. If the Customer has an email, Checkout prefills it and **the buyer can't edit it** ([Create a Checkout Session](https://docs.stripe.com/api/checkout/sessions/create)). Stripe also tells you to protect this endpoint "with access controls and limits on repeated creation" (same page).
4. The customer pays on the Stripe-hosted page. Hosted Checkout keeps Stripe's automatic CAPTCHA against card testing ([Card testing](https://docs.stripe.com/disputes/prevention/card-testing)).
5. Stripe sends the customer back. The web app calls the existing `POST /v1/billing/confirm`. The `checkout.session.completed` webhook also arrives. Both run the same `applyPaidSession` in one transaction, so the grant happens once (`cloud/src/billing/routes.ts:114-152`). Stripe recommends fulfilment from both paths and says the function "might be called multiple times, possibly concurrently" ([Fulfill orders](https://docs.stripe.com/checkout/fulfillment?ui=full-page)).
6. `applyPaidSession` reads the session back, checks `payment_status = paid`, and writes ledger kind `purchase` with ref `stripe-session:<id>` and a `purchases` row. Change one thing: take the account from `metadata.account_id` and the credit amount from the line item read back from Stripe. Keep the email path only for landing-page sales.
7. The web app clears its 15-second credit cache (`server/hosted/session.ts:15`), so the pill shows the new balance at once.

Stripe offers two other ways to sell "any amount". A "customer chooses price" Price (`custom_unit_amount`) works, but allows **one line item, quantity 1 and no promotion codes** ([Pay what you want](https://docs.stripe.com/payments/checkout/pay-what-you-want)). A $1 unit price with `adjustable_quantity` (maximum up to 999,999) also works and supports automatic tax ([Adjustable quantity](https://docs.stripe.com/payments/checkout/adjustable-quantity?ui=full-page)); the grant code already multiplies by quantity. The server-set amount is the most flexible of the three. Stripe's minimum card payment is $0.50 ([Supported currencies](https://docs.stripe.com/currencies)), far below any sensible top-up.

### Spending credits during a build stays as it is

The spend path needs no new design. A queued build only checks credits; the run holds its budget when it starts; the AI engine stops at hold ÷ markup; the run settles to the real cost (`server/hosted/build-slots.ts:147-171`, `server/hosted/billing.ts:150-174`). Four changes make it fit top-ups:

- **Make the 402 at run start the sales moment.** When `placeHold` refuses, show "Add credits" with the amount this build needs, then start the run.
- **Show a quote before the build.** Base it on page count and past builds in `ai-usage.jsonl`. Hold the top of the range, not a fixed $10 budget. The $10 default with ×2 markup gives only $5 of AI work and already stopped a build early (`TODO.md:83-84`).
- **A top-up during a run does not raise that run's cap.** The run stops with outcome `budget` and the customer presses Resume (`server/factory/runner.ts:268`). Say this in the UI.
- **Save the markup in the hold.** Today `settleHold` reads the markup at settle time, but the AI engine cap used the markup from the start (`cloud/src/credits.ts:110`, `server/hosted/holds.ts:86-87`).

### Auto-recharge charges a saved card off-session

1. **Consent.** During a top-up, an unticked box "Save this card for auto-recharge" sets `payment_intent_data.setup_future_usage=off_session` ([Save during payment (Checkout)](https://docs.stripe.com/payments/checkout/save-during-payment)). Stripe requires terms that state the agreement, the timing (for example "unscheduled top-ups") and how the amount is set, plus "explicit consent" and a kept record ([Save during payment (Payment Intents)](https://docs.stripe.com/payments/advanced/save-during-payment)). Store the consent text version and the time.
2. **Trigger.** After `settleHold` and before `placeHold`, the Cloud compares free credits to the threshold. It continues only if auto-recharge is on, a card is saved, no attempt is in flight, the monthly cap has room, the account is not frozen, and the card is not issued in India.
3. **Payment.** The Cloud writes an attempt row, then calls `POST /v1/payment_intents` with `customer`, `payment_method`, `amount`, `currency=usd`, `off_session=true`, `confirm=true`, `metadata {product, account_id, attempt_id, kind: "auto_recharge"}` and `Idempotency-Key: recharge:<attempt id>`. Stripe saves the first result for a key, "including `500` errors", and keys can be removed after 24 hours ([Idempotent requests](https://docs.stripe.com/api/idempotent_requests)).
4. **Success.** On `succeeded`, grant with ref `stripe-pi:<id>`. The `payment_intent.succeeded` webhook does the same once. Credit auto-recharges only from events with `metadata.kind = "auto_recharge"`, because Checkout payments also fire `payment_intent.succeeded`.
5. **Needs action.** On `authentication_required`, Stripe says to "notify your customer to return to your application and complete the payment" ([Error codes](https://docs.stripe.com/error-codes)). Mark the attempt, email the customer, and show a banner that confirms the same PaymentIntent on-session.
6. **Decline.** Retry once after some hours, then pause and ask for a new card. Do not loop: retry spikes "can look like card testing" ([Card testing](https://docs.stripe.com/disputes/prevention/card-testing)).
7. **Amount.** Use "refill to target" (OpenAI's model), which suits builds that use $4–$24 of credits. Metronome sets a $5 minimum threshold and a target at least $10 above it ([Metronome: prepaid balance thresholds](https://docs.metronome.com/guides/customers-billing/optimize-customer-experience/prepaid-balance-thresholds)).

**India-issued cards cannot use auto-recharge.** Stripe "doesn't support e-mandates for India off-session payments with `PaymentIntents` or `SetupIntents`", and without a mandate "the payment will be declined" ([India off-session payments](https://docs.stripe.com/india-recurring-payments)). Hide the option when `card.country = IN`.

### Refunds and disputes reverse credits through the same ledger

- **Refund unused credits.** An admin action computes refundable = min(top-up amount, free credits). It writes the negative ledger row first, then calls `POST /v1/refunds` with `payment_intent`, `amount` and an idempotency key equal to the ledger ref. If `refund.failed` arrives, it gives the credits back. Stripe keeps its processing fee on refunds ([Refunds](https://docs.stripe.com/refunds)).
- **Partial refunds.** Today they take back no credits (`cloud/src/billing/stripe.ts:440`). Change this to take back the refunded amount.
- **Disputes.** Stripe debits the amount plus a **$15 dispute fee that is not refunded**, and "you can't issue a refund outside the dispute process while the dispute is open"; cardholders usually have 120 days ([How disputes work](https://docs.stripe.com/disputes/how-disputes-work); [Stripe pricing](https://stripe.com/pricing)). On `charge.dispute.created`, keep today's rule (take the whole pack back, even if the balance goes negative), and also freeze top-ups, auto-recharge and new builds. On a won dispute (`charge.dispute.funds_reinstated`), restore the credits with a new ledger row.
- **No auto-recharge during reversals.** A refund that drops the balance under the threshold can start a new top-up payment ([Lago KB](https://knowledge.getlago.com/articles/1054289714-refunding-prepaid-credits-triggers-repeated-charges-when-a-threshold-top-up-rule-is-active)).
- **Early fraud warnings.** About 40% of Visa and Mastercard warnings become fraud disputes if not refunded, and Stripe says refunding is "most worthwhile on charges at or below your dispute fee" ([How disputes work](https://docs.stripe.com/disputes/how-disputes-work)). Refund top-ups of $20 or less on `radar.early_fraud_warning.created`.

### Webhook events to subscribe

| Event | Action |
|---|---|
| `checkout.session.completed` | Grant top-up (exists) |
| `checkout.session.async_payment_succeeded` | Grant top-up (exists) |
| `payment_intent.succeeded` | Grant auto-recharge (new) |
| `payment_intent.payment_failed` | Pause auto-recharge (new) |
| `charge.refunded` | Take back refunded part (change) |
| `charge.dispute.created` | Take back and freeze (extend) |
| `charge.dispute.funds_reinstated` | Restore credits (new) |
| `refund.failed` | Give credits back (new) |
| `radar.early_fraud_warning.created` | Refund small top-ups (new) |

Stripe retries live events "for up to three days", does not keep their order, and sometimes sends "two separate Event objects" for one change ([Webhooks](https://docs.stripe.com/webhooks)). The unique ledger ref is the real guard, and the code already has it. Do not use Stripe's billing credits for the balance: they apply only to "subscription items that use metered prices", only when an invoice is finalized, and cannot be "stored value" ([Billing credits](https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits)). Stripe Billing also costs 0.7% of volume ([Stripe pricing](https://stripe.com/pricing)). Stripe's Metronome credit checkout is a private preview that needs a Metronome contract ([Sell prepaid usage credits with Checkout](https://docs.stripe.com/payments/checkout/metronome-credit-purchases)).

## Tax, accounting and law limit expiry, refunds and auto-recharge

### Tax: choose between Managed Payments and Stripe Tax

The checkout code sets no tax fields today (`cloud/src/billing/routes.ts:60-74`). There are two routes:

- **Stripe Managed Payments.** Stripe becomes the merchant of record and handles "sales tax, VAT, and GST compliance in more than 80 countries", plus fraud and disputes. It works with Checkout, but **does not support "advanced integrations with the Payment Intents API"** ([Managed Payments](https://docs.stripe.com/payments/managed-payments)). The internal pricing evidence lists its fee as +3.5% (`_deliverables/2026-12-02_pricing/Manasites-Web-Pricing-Evidence-2026-12-02.md:338-349`). It fits manual top-ups. It probably blocks off-session auto-recharge; check with Stripe before you choose it.
- **Stripe Tax.** Set `automatic_tax[enabled]=true` on Checkout and use the AI tax code `txcd_10105002` (cloud-based, business use). Stripe says not to use `txcd_10000000` for US sales ([Tax for AI](https://docs.stripe.com/tax/ai)). It costs 0.5% per transaction ([Stripe pricing](https://stripe.com/pricing)). Manasites must register and file itself (US states by threshold, EU OSS, UK). EU B2B reverse charge needs the buyer's tax ID through `tax_id_collection` ([Tax for AI](https://docs.stripe.com/tax/ai)). Auto-recharge payments need a separate tax calculation or a Stripe Invoice.

Tax the top-up at purchase. Stripe's own credit-checkout example does this ([Sell prepaid usage credits with Checkout](https://docs.stripe.com/payments/checkout/metronome-credit-purchases)). Grant credits equal to the amount before tax. Turn on Stripe's "Successful payments" and "Refunds" receipt emails. `invoice_creation` gives PDF invoices for B2B VAT, but Stripe prices it separately ([Receipts](https://docs.stripe.com/receipts?payment-ui=checkout)).

### Accounting: paid credits are a debt until a build uses them

Cash for prepaid AI credits "is a contract liability (i.e., deferred revenue) and not yet revenue", and "the revenue recognition trigger is consumption, not purchase" ([Aprio](https://www.aprio.com/insights-events/revenue-recognition-for-ai-companies-asc-606-tokens-tax-ins-article-tech/)). Unused credits ("breakage") become revenue in step with use only if the company can estimate them. Otherwise they become revenue when use becomes "remote", often at expiry ([PwC Viewpoint 7.4](https://viewpoint.pwc.com/dt/us/en/pwc/accounting_guides/revenue_from_contrac/revenue_from_contrac_US/chapter_7_options_to_US/74unexercised_rights_US.html); [Deloitte Roadmap 8.8](https://dart.deloitte.com/USDART/home/codification/revenue/asc606-10/roadmap-revenue-recognition/chapter-8-step-5-determine-when/8-8-customers-unexercised-rights-breakage)). If unclaimed-property law can claim the balance, it stays a liability. Whether AI credits are subject to that law "is a genuinely open question" ([Aprio](https://www.aprio.com/insights-events/revenue-recognition-for-ai-companies-asc-606-tokens-tax-ins-article-tech/)).

The ledger makes this cheap, if two rules hold. Rule 1: spend free credits (welcome, invite, admin grants) before paid credits. Rule 2: sell no bonus packs at launch, so one paid credit always equals $1 paid. Then, per account, paid credits used = max(0, total charges − total free grants), and deferred revenue = paid credits not yet used. `usageReport` already sums credits in by ledger kind (`cloud/src/credits.ts:172-216`). Ask the accountant how to book welcome credits; no source in this research covers free promotional credits. Every night, check that each paid Stripe payment has exactly one grant row, and each refund or dispute has one reversal row. This is Stripe's own "every ID … has a matching Ledger event" rule at small scale ([Stripe engineering blog](https://stripe.dev/blog/ledger-stripe-system-for-tracking-and-validating-money-movement)). Stripe's payout reconciliation report matches each bank payout to its payments ([Stripe payout reconciliation report](https://docs.stripe.com/reports/payout-reconciliation)).

### Law: keep credits closed-loop, business-facing and refundable where law requires

All points below need a lawyer's confirmation.

- **US gift-card rules.** Regulation E covers cards sold "primarily for personal, family, or household purposes" and excludes cards that are "Reloadable and not marketed or labeled as a gift card". Where it applies, funds can't expire within five years ([CFPB: 12 CFR 1005.20](https://www.consumerfinance.gov/rules-policy/regulations/1005/20/)). California makes it unlawful to sell a gift certificate with an expiry date ([California Civil Code §1749.5](https://california.public.law/codes/ca_civ_code_section_1749.5)). Never use the word "gift", and never let users send credits to others.
- **Money transmission.** FinCEN excludes closed-loop prepaid access of no more than $2,000 per day ([FinCEN](https://www.fincen.gov/news/news-releases/fincen-issues-prepaid-access-final-rule)). State laws exempt stored value redeemable "only for goods or services provided by the issuer" ([Texas SB 895](https://capitol.texas.gov/tlodocs/88R/billtext/html/SB00895H.htm)), and California reads this narrowly ([California DFPI](https://dfpi.ca.gov/rules-enforcement/laws-and-regulations/opinion-letters-by-law-subject/opinion-letter-stored-value)). Allow no cash-out, no transfers between users and no third-party purchases with credits. Cap each account's top-ups well under $2,000 per day.
- **EU consumers.** A trader can end the withdrawal right for digital content once supply starts, with consent ([EUR-Lex: Directive 2011/83/EU](https://eur-lex.europa.eu/eli/dir/2011/83/2022-05-28/eng)). On 2026-07-09 the CJEU held that a dynamic offer that adapts to the user is a "digital service", so "the right of withdrawal cannot be excluded" ([CURIA press release No 97/26](https://curia.europa.eu/site/upload/docs/application/pdf/2026-07/cp260097en.pdf)). An AI build that adapts to prompts likely counts. A consumer who withdraws within 14 days pays only "in proportion to what has been provided" (Art. 14(3), same EUR-Lex text). So refund unused credits on withdrawal within 14 days.
- **EU expiry.** Germany's top court held invalid a Netflix clause that delayed cancellation until a prepaid voucher balance was used up. Law firms expect strict review of clauses that cut off prepaid balances with no fair compensation ([MTR Legal](https://www.mtrlegal.com/en/bgh-rules-netflix-cancellation-with-voucher-credit-as-invalid/)). Expiry of paid credits carries real risk in Germany.
- **UK.** Consumers lose the cancel right for digital content only with express consent and acknowledgement ([legislation.gov.uk: reg 37](https://www.legislation.gov.uk/uksi/2013/3134/regulation/37)). The DMCC subscription regime is expected in 2027 and adds renewal reminders and cooling-off periods ([DWF](https://dwfgroup.com/en/news-and-insights/insights/2026/10/dmcca-subscription-contracts-regime-preparing-for-the-new-restrictions)). Auto-recharge might count as a subscription under it.
- **Country carve-outs.** In Japan, OpenAI and Anthropic credits expire after 180 days or six months; in Canada and Taiwan, Anthropic credits do not expire ([OpenAI Service Credit Terms](https://openai.com/policies/service-credit-terms/); [Anthropic Consumer Credit Terms](https://www.anthropic.com/legal/consumer-credit-terms)).
- **Terms wording.** Both large AI vendors say credits are not money and have no cash value, are non-refundable "except where required by law", are non-transferable, and use the earliest-expiring credits first. Anthropic's auto-reload clause authorizes recurring charges "until you opt out" (same two sources). EU consumer authorities ask for the real-money price next to every credit amount ([European Commission: CPC key principles](https://commission.europa.eu/document/8af13e88-6540-436c-b137-9853e7fe866a_en)). Dollar credits meet this rule with no extra work.

## Build in four phases, manual top-ups first

Rough effort is in developer days (one developer working with Claude, tests included). It does not count the owner's waiting time, Stripe review or a lawyer. Cloud deploys, migrations and anything with real money need the owner's explicit "deploy" (`CLAUDE.md:43`).

| Phase | Scope | Days |
|---|---|---|
| 0 | Decisions and Stripe setup (owner) | 1–2 |
| 1 | Manual top-ups in the web app | 9–11 |
| 2 | Quotes and failed-build rule | 3–5 |
| 3 | Saved card and auto-recharge | 6–9 |
| 4 | Reconciliation and finance report | 2–3 |

**Phase 0: owner work before code.**
1. Make the decisions in the next section.
2. Confirm what the server runs today (migration level, hold-at-start code, markup and welcome-credit settings).
3. Create test-mode prices and register the test webhook endpoint (`TODO.md:258-259`).
4. Put the Stripe test key in the secrets file (`TODO.md:293`).
5. Apply for Managed Payments, or choose Stripe Tax (`TODO.md:256`).

**Phase 1: manual top-ups (preset and any amount).**
1. Add an `Idempotency-Key` to every Stripe POST in `cloud/src/billing/stripe-api.ts` (0.5 day).
2. Add the Cloud top-up route: account-bound Checkout, Stripe Customer per account, server-set amount, web-app success URL (2 days).
3. Change `applyPaidSession` to grant to `metadata.account_id` and to read credits from the Stripe line item (1 day).
4. Add the web-app proxy route and the "Add credits" dialog in `src/hosted/CreditsPill.tsx` and `src/hosted/SettingsPage.tsx`. Replace the "payments are coming soon" text in `SettingsPage.tsx:76` and `WelcomeCard.tsx:44-48` (2 days).
5. Fix refunds and disputes: take back partial refunds, restore won disputes, freeze an account on a dispute, add a "refund unused credits" admin action (1.5 days).
6. Add a ref (the credit-request id) to admin grants (0.5 day).
7. Turn on tax: Stripe Tax fields, or the Managed Payments setting (0.5–1 day).
8. Write tests with `cloud/tests/fake-stripe.ts`; run `npx tsc --noEmit` and `npx vitest run` (1.5 days).
9. Draft the credit terms, the checkout consent text and the receipt settings for the lawyer (0.5 day).
10. Make one test-mode purchase end to end. After the owner says "deploy", deploy the Cloud and make one small real purchase (0.5 day).

**Phase 2: quotes and charge rules.**
1. Show a quote range from page count before the build. Hold the top of the range.
2. Turn the 402 at run start into an "Add credits" prompt.
3. Add the failed-build rule in settle: release the hold when the failure is Manasites' fault.
4. Save the markup in the hold.
5. Add a low-balance banner. Email needs a mail path; this research did not check if the web app sends email.

**Phase 3: saved card and auto-recharge.**
1. Add the opt-in "save card" box and store the consent record.
2. Add a migration for auto-recharge settings and an attempts table.
3. Add the trigger after settle and before hold, the off-session PaymentIntent, and the success, needs-action and decline paths.
4. Handle the new webhooks. Add the monthly cap, the 80% warning and the 7-day pause after a decline.
5. Exclude India-issued cards. Add tax for off-session payments.
6. Let customers remove saved cards (Checkout `payment_method_remove`, or Checkout in setup mode).
7. Test with Stripe's test cards (`4000 0027 6000 3184` needs authentication on every payment) ([Save during payment (Payment Intents)](https://docs.stripe.com/payments/advanced/save-during-payment)).

**Phase 4: reconciliation and finance.**
1. Run the nightly check (one grant per payment, one reversal per refund or dispute).
2. Add a monthly report of paid credits used, paid credits outstanding, free credits used, and Stripe fees, for the accountant.

**Later, only if needed:** credit lots with expiry, more currencies, and local payment methods (Emergent routes payments through Razorpay, PagBrasil and others by region, [Emergent: Managing credit usage](https://help.emergent.sh/managing-credit-usage)).

The order follows risk. Phase 1 first, because the code is near done and free admin grants are the only way to get credits today. Phase 2 next, because quotes and the failed-build rule cut refund requests before more money flows. Auto-recharge comes last, because it carries the most legal and payment risk (consent, card authentication, India, the UK 2027 regime) and the least benefit: Manasites builds are separate jobs, not a constant stream of AI calls.

## Twelve decisions for the owner and the business partner

These numbers frame the pricing decisions. They use the two measured builds and Stripe's US card fee of 2.9% + 30¢ ([Stripe pricing](https://stripe.com/pricing)).

| Markup | 7-page site | 10-page site | AI cost share |
|---|---|---|---|
| ×2 (today) | $4.22 | $15.60 | 50% |
| ×2.5 | $5.28 | $19.50 | 40% |
| ×3 | $6.33 | $23.40 | 33% |

| Top-up | Card fee | Fee share |
|---|---|---|
| $10 | $0.59 | 5.9% |
| $25 | $1.03 | 4.1% |
| $50 | $1.75 | 3.5% |
| $100 | $3.20 | 3.2% |

International cards add 1.5 points and currency conversion adds 1 point; Stripe Tax adds 0.5% (same source). One lost dispute on a $25 top-up that paid for a 10-page site at ×3 costs about $49: $25 returned, a $15 fee, $7.80 of AI engine cost and the $1.03 card fee.

- **1. Charging rule and credit unit.** Options: (a) dollar credits, charged at AI engine cost × markup with a quote and a cap; (b) abstract credits like Lovable's; (c) a fixed price per site, paid from the balance (option D in the pricing evidence, `_deliverables/2026-12-02_pricing/Manasites-Web-Pricing-Evidence-2026-12-02.md:24`). **Suggested default: (a).** It needs no ledger change and meets the EU price-display rule. Remove the "= up to $X of AI work" text, because it shows the markup (`src/hosted/CreditsPill.tsx:20-23`). Revisit (c) when more builds show the cost spread per page.
- **2. Markup.** Today ×2; the TODO proposes ×3 (`TODO.md:265`). **Suggested default: ×3,** because it pays for failed-build releases, overruns, disputes and welcome credits, and keeps a 10-page site under $25.
- **3. Packs and minimum top-up.** **Suggested default:** presets $25, $50, $100 and $250; any amount from $10 to $1,000. A $25 pack covers one 10-page site at ×3. The $10 floor keeps card fees under 6%. The older proposal ($99, $299, $899 packs with bonus credits, `docs/launch-setup/08-stripe.md:66-68`) fits agencies but is large for a first build.
- **4. Bonus credits and promotion codes.** Today Checkout allows promotion codes but grants the full pack (`cloud/src/billing/routes.ts:68`). **Suggested default:** no bonus packs and no promotion codes on top-ups at launch. Give promotions as invite-code credits instead. This keeps one paid credit equal to $1 paid.
- **5. Where people buy and who can buy.** **Suggested default:** only signed-in web accounts with a verified email, inside the web app. Turn off the guest landing-page buy links for now. Login is one of Stripe's card-testing defences ([Card testing](https://docs.stripe.com/disputes/prevention/card-testing)), and it removes the email-binding risk.
- **6. Expiry.** Options: never (Emergent), 12 months (Lovable, OpenAI, Anthropic), 6 months (Replit). **Suggested default: paid credits never expire at launch.** This avoids the California and German expiry risks and needs no expiry code. The cost: no breakage revenue until a lawyer and an accountant approve an expiry rule.
- **7. Auto-recharge defaults (Phase 3).** **Suggested default:** off by default; threshold $10; refill to $50; monthly cap $200; warning at 80%; a 7-day pause after a decline; one attempt in flight; not offered for India-issued cards.
- **8. Failed-build rule.** **Suggested default:** if a build fails because of Manasites (server, AI engine or platform error), charge nothing. If the customer stops it or it reaches its budget, charge for AI engine work done. No competitor found refunds failed runs automatically, so this is a trust advantage. The cost is up to $7.80 of AI per failed 10-page build.
- **9. Refund of unused paid credits.** **Suggested default:** refund unused paid credits on request within 14 days for every buyer (this covers EU and UK consumers). After that, refund only for a billing error, a confirmed service failure, or where law requires. Refund the full amount paid; Stripe keeps its fee.
- **10. Tax route.** **Suggested default:** apply for Managed Payments and use it for Phase 1 if Stripe accepts. Before Phase 3, ask Stripe whether it allows off-session auto-recharge. If not, move to Stripe Tax with your own registrations.
- **11. Buyer type.** **Suggested default:** market to businesses and add a "buying for my business" line at checkout. Still run the EU and UK consumer flow (unticked "start now" consent box and a confirmation email), because the facts decide who is a consumer, not the box.
- **12. Dispute policy.** **Suggested default:** on a dispute, take the credits back, freeze top-ups and builds, and keep the account frozen if the dispute is lost. Refund early fraud warnings on top-ups of $20 or less. Emergent suspends accounts that dispute before they contact support ([Emergent cancellation and refunds](https://help.emergent.sh/cancellation-refunds)).

## Fourteen risks in the current code to fix before real money

1. **Credits go to the Checkout email.** A credit pack grants to the account with that email, or creates a new `web` account (`cloud/src/billing/stripe.ts:276-279`, `:300-301`). `client_reference_id` holds the catalog key, not an account id (`cloud/src/billing/routes.ts:66`).
2. **The buyer returns to the landing page.** The default success URL is `thanks.html` on manasites.com (`cloud/src/config.ts:134-149`).
3. **No `Idempotency-Key` on Stripe calls** (`cloud/src/billing/stripe-api.ts:41-69`). A retry after a timeout can create a second session today, and a second card payment once auto-recharge exists.
4. **Refunds and disputes can push balances negative.** A full refund or dispute removes the whole pack, even if the customer spent it (`cloud/src/billing/stripe.ts:444-446`). `addCredits` has no floor (`cloud/src/credits.ts:58-66`). This is acceptable for disputes if new builds stay blocked; it is wrong for refunds that Manasites starts.
5. **Partial refunds take back nothing** (`cloud/src/billing/stripe.ts:440`).
6. **Won disputes are not handled.** Only `charge.dispute.created` has a handler (`cloud/src/billing/stripe.ts:518-531`).
7. **Promotion codes still grant the full pack** (`cloud/src/billing/routes.ts:68`, `cloud/src/billing/stripe.ts:275`).
8. **Admin grants have no ref.** If the 15-second approve call times out after the Cloud wrote the grant, a second approve adds the credits again (`cloud/src/admin.ts:157`, `server/hosted/credit-requests.ts:113`).
9. **Locks live in one process.** Credit requests and the hold map are serialized only inside one web-app process (`server/hosted/credit-requests.ts:40-50`, `server/hosted/holds.ts:31-37`). A second app server would break them.
10. **Revenue leaks at settle.** Holds older than 48 hours expire uncharged; a Cloud 404 at settle charges 0; any overrun past the hold is Manasites' cost (`cloud/src/credits.ts:11-12`, `cloud/src/credits.ts:110`, `server/hosted/billing.ts:168-171`).
11. **Markup changes mid-run.** Settle reads the markup at settle time, not the one used to cap the AI engine (`cloud/src/credits.ts:110`, `server/hosted/holds.ts:86-87`).
12. **No tax and US dollars only.** Checkout has no tax fields, and credits come from the catalog in USD whatever the payment currency (`cloud/src/billing/routes.ts:60-74`, `cloud/src/billing/stripe.ts:275`, `:318`).
13. **Guest checkout is a public link.** It is rate-limited only per IP, 30 per 10 minutes (`cloud/src/billing/routes.ts:99-112`). Small guest packs invite card testing.
14. **Docs and server state disagree.** `docs/launch-setup/08-stripe.md` still names getvibeport.com URLs while the code defaults to manasites.com, and the live migration level is unknown (`TODO.md:156`, `TODO.md:163`). The Stripe client also pins API version `2024-06-20` (`cloud/src/billing/stripe-api.ts:1-11`). That works today, but newer features, such as card-on-file usage indicators, need a newer version. The `2026-09-30.endive` version removed `payment_method_types` from Checkout ([Stripe changelog](https://docs.stripe.com/changelog)), so test before any upgrade.

The double-credit protection is not on this list. Three separate guards already stop a webhook retry or a confirm-and-webhook race from granting twice.

## Conclusion

The real work is not the payment. It is the moment a build cannot start. Today a customer who runs out of credits gets a 402 and a "Request credits" form that hands out credits for free. The hold-and-settle design already gives Manasites what competitors lack: a cap the customer agrees to, a charge for real use only, and a clean place to say "this build needs $X more". If Manasites adds a quote range and a no-charge rule for its own failures, it answers the two complaints that hurt Lovable, Replit and v0 most. Auto-recharge is the feature that looks most like the competitors, but it adds the most risk and the least value for a product that sells separate builds.

The money risk is also not where it first looks. Double credit is already well guarded. The exposure is in disputes on small spent top-ups (about $49 lost on one disputed $25 top-up), in free credits that leak through untagged admin grants and promotion codes, and in revenue lost at settle. Two simple rules (free credits spend first, one paid credit equals $1 paid) keep the accounting a sum over the existing ledger. They also postpone the hardest legal question, expiry, until a lawyer has looked at it. The open unknowns: what the server runs today, whether Managed Payments allows auto-recharge, and how AI engine cost varies by page count across more than two builds.

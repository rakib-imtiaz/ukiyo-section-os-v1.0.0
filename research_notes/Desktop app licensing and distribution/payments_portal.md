# Payment providers and customer portal for a subscription Electron desktop app (as of 2026-11-19)

Scope note: about 17 tool calls. Fee and policy facts come from official pages fetched on 2026-11-19 unless marked. Many web-search summaries were competitor blogs (Dodo Payments, Fungies); they are marked as weak.

## 1. Stripe vs merchants of record (fees, tax, license keys, webhooks, payouts, trials, dunning, chargebacks)

### Takeaway
Stripe now sells its own merchant-of-record (MoR) product, "Managed Payments", at 3.5% on top of normal card fees. Lemon Squeezy is closing on 2027-03-31, so it is not a safe base. Paddle (5% + 50¢) and Polar (4% + 40¢ legacy, 5% + 50¢ new) are the main independent MoR options. Only Polar has built-in license keys with device activations. The owner is in the US, so Stripe, Paddle and Polar can all pay out to the owner without any Bangladesh problem.

### Cited Findings

**Stripe (standard, the owner is the seller of record)**
- Card fee 2.9% + 30¢ domestic, +1.5% international cards, +1% for currency conversion. Billing pay-as-you-go is 0.7% of recurring volume. Stripe Tax: 0.5% per transaction for no-code integrations (Billing, Checkout, Payment Links), or $0.50 per transaction for API integrations, only where you are registered to collect. Dispute received fee $15. — [Stripe pricing](https://stripe.com/pricing)
- Entitlements API: you attach Features (with a unique `lookup_key`) to Products. Stripe fires `entitlements.active_entitlement_summary.updated` when a customer subscribes, upgrades, downgrades or cancels, and when a subscription is canceled automatically after failed payments. The summary has at most 10 entries in the webhook; use List Active Entitlements for the full list. Stripe recommends persisting entitlements internally, and using the List API at app startup or to reconcile after a missed webhook. Stripe's pricing page lists no separate Entitlements price. — [Stripe Entitlements docs](https://docs.stripe.com/billing/entitlements?dashboard-or-api=api)
- Trials: the new Trial Offer API needs Stripe API version 2026-09-30.endive or later and flexible billing mode. It does not work with Payment Links, pricing tables or Elements; Stripe-hosted Checkout only for invited accounts (private preview). A 0 USD trial gives status `trialing`. After a trial with no payment method you pick `create_invoice` (default), `cancel` or `pause`. `customer.subscription.trial_will_end` fires 3 days before the end by default. — [Stripe trial offers](https://docs.stripe.com/billing/subscriptions/trials)
- Stripe customer portal supports view/cancel/reactivate for trial-offer subscriptions, not update/pause/resume. — [Stripe trial offers](https://docs.stripe.com/billing/subscriptions/trials)

**Stripe Managed Payments (Stripe as MoR)**
- Fee: 3.5% per successful transaction on top of standard Stripe processing fees; no setup fee or monthly minimum. Covers global indirect tax, fraud, disputes, transaction-level support. Billing is a separate, optional product. — [Stripe Managed Payments](https://stripe.com/managed-payments), [Stripe pricing](https://stripe.com/pricing)
- Eligible seller countries include US, CA, GB, most of EU, AU, HK, JP, SG. Bangladesh is not on the list. Access depends on an eligibility review; Connect platforms are not supported. Software, SaaS, and "downloadable software - business use" tax codes are eligible. Professional services (consulting, development, tech support) are not. Customers from 195+ countries, except China, Cuba, Iran, North Korea, Russia, Syria and a few territories. Dispute-rate and risk history are checked. — [Managed Payments eligibility](https://docs.stripe.com/payments/managed-payments/eligibility)
- Not supported: Elements/Payment Intents flows, creating a subscription outside Checkout/Payment Links, one-off invoices, invoice items on the customer, third-party tax tools, custom domains on checkout. — [Managed Payments overview](https://docs.stripe.com/payments/managed-payments), [How it works](https://docs.stripe.com/payments/managed-payments/how-it-works)
- Customer sees Link as the merchant ("Sold through Link"; statement descriptor `LINK.COM* ...`). Stripe sends receipts, invoices, refund notices, trial-start and trial-ending emails. Customers can view orders, cancel/update subscriptions, update payment method on link.com. You can add the Stripe Customer Portal on your own site. Stripe may refund within 60 days in some cases, and may refund without your approval if you do not answer a support request within 48 hours. Stripe handles disputes and may accept ones it thinks it will lose; the $15 received fee still applies. On refunds, the tax in some jurisdictions is kept and taken from your balance. Customer data-deletion requests cancel the subscription and delete related Stripe objects. — [How it works](https://docs.stripe.com/payments/managed-payments/how-it-works)
- Tax coverage: 80+ countries (includes US, CA, GB, EU, AU, IN, JP, SG, KR, TR, ZA and others; the full list is on the tax page). In uncovered countries you stay responsible; Stripe Tax is the only compatible tax tool and has no extra calculation fee on Managed Payments transactions. — [Managed Payments tax compliance](https://docs.stripe.com/payments/managed-payments/tax-compliance)
- Launch timing is stated inconsistently by third parties (one says April 2025 narrow start, others say preview Feb 2026 and GA April 2026). Treat as: available now with an eligibility review; no official GA date was verified. — [Lemon Squeezy 2026 update](https://www.lemonsqueezy.com/blog/2026-update) for the waitlist/public sign-up wording

**Lemon Squeezy**
- Lemon Squeezy is "no longer accepting new sign-ups and will shut down on March 31, 2027." Stripe Managed Payments is its successor; Managed Payments access is by waitlist, with public sign-up planned. No migration steps are on that page. Post dated 2026-01-28 (page fetched 2026-11-19; the shutdown wording suggests it was edited later). — [Lemon Squeezy 2026 update](https://www.lemonsqueezy.com/blog/2026-update)
- Lemon Squeezy's old fee 5% + 50¢ appears only in competitor blogs; not verified on an official page. — weak source: [Dodo Payments review](https://dodopayments.com/blogs/lemonsqueezy-review)

**Paddle**
- Pay-as-you-go 5% + 50¢ per checkout transaction; no monthly or hidden fees. Includes checkout, subscriptions, tax and compliance, fraud protection, chargeback handling, billing support. Products under $10 and complex businesses can ask for custom pricing. — [Paddle pricing](https://www.paddle.com/pricing)
- Paddle Billing has no built-in license keys; developers use webhooks plus their own backend or a third-party tool (Cryptlex, Glassfy). The old SDK trial/licensing flow was Paddle Classic only. Not re-verified on Paddle's own Billing docs. — [Eternal Storms blog, 2024-12-18](https://blog.eternalstorms.at/2024/12/18/selling-outside-of-the-mac-app-store-part-ii-lets-meddle-with-paddle/), [Cryptlex Paddle integration](https://mintlify.com/cryptlex/third-party-integrations/integrations/paddle)

**FastSpring**
- Pricing is revenue share, volume-based, quote only; no minimum volume. It collects and remits VAT and sales tax as MoR. The page shows no license-key, payout-country or chargeback-fee details. — [FastSpring pricing](https://fastspring.com/pricing/)

**Polar.sh**
- Fees (official page): Starter free plan 5% + 50¢; Pro $20/mo 3.8% + 40¢; Growth $100/mo 3.6% + 35¢; Scale $400/mo 3.4% + 30¢. "Early Member" (orgs created before 2026-05-27) 4% + 40¢ plus 0.5% for subscriptions. International cards +1.5%. Payouts via Stripe: $2/month active, 0.25% + $0.25 per payout, 0.25%-1% currency conversion. Dispute fee $15 per dispute, any outcome, non-refundable. — [Polar fees](https://polar.sh/docs/merchant-of-record/fees)
- Built-in license keys: activation limits per key (for example devices), activate-before-validate, customers can deactivate instances in the Polar customer portal, key rotation, validation endpoint `/v1/customer-portal/license-keys/validate`, per-key usage quota. For subscriptions the key stays valid while the subscription is active and is revoked when it ends; check `status`, not `expires_at`. — [Polar license keys](https://polar.sh/docs/features/benefits/license-keys)
- Payouts go through Stripe Connect Express; Bangladesh and the US are both on the payout list. Customers worldwide except Cuba, Russia, Iran, North Korea, Syria. — [Polar supported countries](https://polar.sh/docs/merchant-of-record/supported-countries)
- A claim that Polar raised its rate 25% in May 2026 is consistent with the official Starter vs Early Member split above. — [Polar fees](https://polar.sh/docs/merchant-of-record/fees)

### Inferences
- Rough cost on a $20/month sale, US card: Stripe standard about $0.88 (2.9% + 30¢) + 0.7% Billing = about $1.02, but the owner also pays tax work. Managed Payments adds 3.5% = about $0.70 more (about $1.72, 8.6%). Paddle 5% + 50¢ = $1.50 (7.5%). Polar Starter 5% + 50¢ = $1.50 (+1.5% international). These are my calculations from the published rates, not provider quotes.
- Lemon Squeezy should be ruled out for a new build because of the 2027-03-31 shutdown.
- If the app needs device-limited keys and no licensing server, Polar is the only listed option that ships it; with Paddle or Stripe the team builds a license service.
- Managed Payments cannot create subscriptions outside Checkout/Payment Links, which limits in-app upgrade flows to creating a new Checkout Session or using the Customer Portal.

### Gaps
- Official Lemon Squeezy current fee and chargeback terms (page does not state; shutdown makes it moot).
- FastSpring fee percent, license keys and payout countries (quote only).
- Paddle payout countries and Bangladesh status (Paddle page did not list; moot if the US owner is the account holder). Paddle Billing license-key support not re-checked on developer.paddle.com.
- Whether Managed Payments works with the Entitlements API; docs fetched do not say.
- Dunning/failed-payment retry details per provider: not researched (Stripe Smart Retries, Paddle retries). Treat as open.
- Stripe-registered-in-Bangladesh restriction was only in one secondary blog; not needed here because the owner is a US entity.

## 2. Tax: what the owner handles with Stripe vs a merchant of record

### Takeaway
With normal Stripe, the US owner is the seller. Stripe Tax calculates, but registering and filing are separate work (EU/UK VAT from first sale for non-EU sellers, US state sales tax by state rules). A merchant of record, including Stripe Managed Payments in 80+ countries, registers, collects, files and remits for the listed countries.

### Cited Findings
- A business outside the EU may need to register to collect VAT "from your first sale" in an EU country. Options: domestic registration in each country (some require a tax representative), or the non-Union One Stop Shop (OSS) scheme, one return, no tax representative needed. Digital services are generally taxed in the customer's country. The 10,000 EUR small-seller option applies only to EU-based businesses. B2B with a valid EU VAT ID is reverse charge. Stripe Tax calculates and alerts you; automated non-Union OSS filing in Ireland is offered for eligible businesses, with partners (Taxually, Marosa, HOST) for others. — [Stripe Tax, EU](https://docs.stripe.com/tax/supported-countries/european-union)
- Stripe Tax pricing, see section 1. Stripe Tax only monitors thresholds and helps registration; you stay liable if you do not register. — [Stripe pricing](https://stripe.com/pricing), [Managed Payments tax compliance](https://docs.stripe.com/payments/managed-payments/tax-compliance)
- Under Managed Payments, Stripe calculates, collects, registers, files, remits and issues tax invoices in the covered countries, including US, UK, EU. Exceptions: you stay responsible in countries not on the list. — [Managed Payments tax compliance](https://docs.stripe.com/payments/managed-payments/tax-compliance)
- Paddle, FastSpring and Polar all state they act as MoR and handle tax. — [Paddle pricing](https://www.paddle.com/pricing), [FastSpring pricing](https://fastspring.com/pricing/), [Polar fees](https://polar.sh/docs/merchant-of-record/fees)

### Inferences
- The tax code matters in the US: Stripe's list separates "downloadable software - business use" and "SaaS - electronic download" (personal/business). An Electron app with a cloud backend likely fits `txcd_10103101` or `txcd_10105004`-style codes; the owner's tax adviser should choose.
- For a small team, MoR removes the largest compliance chore (EU/UK VAT from first sale plus many US states) for 3.5-5% extra.

### Gaps
- UK VAT specifics (threshold, registration for non-UK sellers): not fetched.
- US state sales tax rules on SaaS and downloaded software by state (nexus thresholds, which states tax SaaS): not researched; ask a tax adviser or use Stripe Tax threshold monitoring.
- Full list of countries Polar/Paddle/FastSpring cover for tax: not verified.

## 3. Webhook-driven entitlements pattern

### Takeaway
Use the provider's webhook as the only thing that changes the account plan. Verify the signature, store the event id, update an `account` plan record, and let the app read that record at its next license check. Keep a grace period on the app side. Stripe's own docs recommend persisting entitlements and reconciling with the List API.

### Cited Findings
- Stripe Entitlements webhook `entitlements.active_entitlement_summary.updated` fires on subscribe, upgrade, downgrade, cancel, and auto-cancel after failed payments; revoked features disappear from `entitlements.data`. Use the List Active Entitlements API on startup, for authorization checks, or to reconcile after a missed webhook; persist entitlements internally. — [Stripe Entitlements](https://docs.stripe.com/billing/entitlements?dashboard-or-api=api)
- Trial events: `customer.subscription.deleted` or `customer.subscription.paused` fire when a trial ends without a payment method (depending on `missing_payment_method`); `customer.subscription.updated` on trial-to-paid transitions; `trial_will_end` 3 days before by default. — [Stripe trial offers](https://docs.stripe.com/billing/subscriptions/trials)
- Under Managed Payments, a refund or customer data-deletion request can cancel a subscription without your action, and Stripe may refund after 48 hours of no reply, so refund and cancel webhooks must revoke access. — [How it works](https://docs.stripe.com/payments/managed-payments/how-it-works)
- Polar keys: status turns revoked when the subscription ends; validate each app session. — [Polar license keys](https://polar.sh/docs/features/benefits/license-keys)
- Paddle Billing: developers verify the webhook, then generate signed licenses on their own backend. — [Eternal Storms blog](https://blog.eternalstorms.at/2024/12/18/selling-outside-of-the-mac-app-store-part-ii-lets-meddle-with-paddle/)

### Inferences (design guidance, not provider claims)
- Flow: Checkout -> webhook -> verify signature -> insert event id in a `processed_events` table (idempotency; skip if seen) -> upsert `subscription` row (status, plan, current_period_end, seats) -> app's next license check reads it and returns a short-lived signed token (for example 24-72 hours) so the app also works offline.
- Make handlers idempotent and order-safe: compare `created` or re-fetch the subscription instead of trusting event order.
- Map states: `active/trialing` = full access; `past_due` = grace (for example 7 days, matching the retry window) with a banner; `canceled/unpaid/paused` = read-only or locked at period end; refund = revoke now; plan change = update plan at the webhook and apply proration in the provider.
- Reconcile daily with a list call so a lost webhook cannot leave a user locked or unlocked.

### Gaps
- No provider-published grace-period guidance found; the numbers above are my suggestion.
- Stripe retry (Smart Retries) schedule not fetched.

## 4. Customer portal design

### Takeaway
Good software portals show: products and licenses, downloads (current and previous versions), billing and orders, user and seat management for admins, and device/session control. I could confirm this only for Autodesk and Polar; JetBrains, Adobe and indie examples were not found.

### Cited Findings
- Autodesk Account: view products, download current and previous versions, see updates; admins get user management and billing/orders tabs. Only one active session is allowed at a time, and the fix for device-limit errors is "Sign out from other devices." — [Autodesk account basics](https://www.autodesk.com/uk/support/account/manage/use/explore), [Autodesk activation help](https://www.autodesk.com/support/download-install/troubleshoot/issues/activation)
- Polar customer portal (purchases page): view and copy the license key, see expiry and usage, deactivate device activations, rotate a compromised key. — [Polar license keys](https://polar.sh/docs/features/benefits/license-keys)
- Link (Managed Payments): customers can see order history, cancel or update subscriptions, update payment method and billing address on link.com; you may add Stripe Customer Portal on your site. — [How it works](https://docs.stripe.com/payments/managed-payments/how-it-works)
- Stripe Customer Portal can view and cancel trial-offer subscriptions but not update, pause or resume them. — [Stripe trial offers](https://docs.stripe.com/billing/subscriptions/trials)

### Inferences
- Minimum portal for this app: sign-in (email magic link or OAuth), plan and renewal date, "Manage billing" button into Stripe Customer Portal (or Link / Polar portal) for card, invoices and cancel, download buttons per OS (Windows, macOS arm64/x64, Linux) with version and release notes, device list with last seen and "Sign out this device" (revokes that device's refresh token), seats page for team plans (invite, remove), upgrade/downgrade and a "delete account" path. Using the provider portal for billing saves most of the build.

### Gaps
- JetBrains account, Adobe account and indie portal screenshots/feature lists: no usable source found in this pass.
- Device-limit numbers per plan at Autodesk/Adobe/JetBrains: not found.

## 5. Trials: card up front vs no card vs free tier

### Takeaway
Card-up-front trials convert far better per trial but start fewer trials. Numbers come from vendor blogs; treat them as indicative.

### Cited Findings
- First Page Sage (86 SaaS companies, Q1 2022-Q3 2025): opt-in (no card) trial-to-paid 18.2%; opt-out (card required) 48.8%. Visitor-to-trial 8.5% opt-in vs 2.5% opt-out. No-card gives more paying customers from the same traffic. — via search summary of [First Page Sage data as cited by Userpilot/others](https://userpilot.com/blog/free-trial-conversion-rate/) (secondary; I did not open First Page Sage itself)
- ChartMogul 2026 numbers (8.9% opt-in, 31.4% opt-out) appear only second-hand; ChartMogul's report not verified. — [mean.ceo trial statistics](https://blog.mean.ceo/?p=11198) (secondary)
- Userpilot ranges: no card good 4-6%, great 10-15%; card required good 25-35%, great 50-60% (visitor-to-paid basis). — [Userpilot](https://userpilot.com/blog/free-trial-conversion-rate/)

### Inferences
- A desktop app with a local free tier or no-card trial plus an in-app upgrade prompt fits the opt-in numbers; a card-up-front trial suits a high-intent paid-ads audience. Stripe supports both (0 USD trial offer without a card, or Checkout with a card). Free trial with Managed Payments sends mandatory trial emails from Link.

### Gaps
- No primary-source benchmark (ProfitWell/Paddle, OpenView, ChartMogul) opened. Dates for these studies are as stated above.
- Desktop-app-specific trial conversion: not found.

## 6. Pricing patterns for professional desktop tools

### Takeaway
No cited source was found for yearly discount size, per-seat norms or credit add-ons in this pass.

### Cited Findings
- Stripe supports per-seat quantity, metered/usage prices and item-level trials for add-ons ("AI packs"), so credits or add-ons can sit on the same subscription. — [Stripe trial offers](https://docs.stripe.com/billing/subscriptions/trials) (item-level trials and usage-based trial prices)
- Polar licence keys support a per-key usage quota that you increment on validation, which suits credit-style usage. — [Polar license keys](https://polar.sh/docs/features/benefits/license-keys)

### Inferences
- Common practice (my general knowledge, unverified here): yearly at roughly 15-20% off monthly, per-seat team plans with minimum seats, and credit packs as separate one-time purchases. Verify with a published benchmark before quoting.
- Managed Payments does not allow one-off invoices or invoice items on the customer, so credit packs must be separate Checkout purchases.

### Gaps
- Published yearly-discount, per-seat and credit-add-on benchmarks (ProfitWell, OpenView, ChartMogul): not researched.

## 7. Reuse the existing Stripe account (Manahouse) vs a new setup / MoR

### Takeaway
Reusing the US owner's Stripe account is technically fine, but I would use a separate Stripe account or at least a separate product set, because Managed Payments eligibility, dispute rate and tax settings apply to the whole account. I found no Stripe doc that answers this directly.

### Cited Findings
- Managed Payments eligibility is reviewed per account and requires an acceptable dispute rate and no prior risk issues; ineligible products must stop using it. It can be applied "selectively by market, product, or transaction" while the existing setup stays in place elsewhere. — [Managed Payments eligibility](https://docs.stripe.com/payments/managed-payments/eligibility), [Stripe Managed Payments](https://stripe.com/managed-payments)
- Managed Payments does not support Connect platforms/Express accounts. — [Managed Payments eligibility](https://docs.stripe.com/payments/managed-payments/eligibility)
- With an independent MoR (Paddle, Polar), the customer, tax and payout records live in the MoR, not in the owner's Stripe account. Polar pays out through Stripe Connect Express (US and Bangladesh on its list). — [Polar supported countries](https://polar.sh/docs/merchant-of-record/supported-countries)

### Inferences
- Same account: one dashboard, one payout, but Manahouse's credits ledger, taxes and dispute record mix with the desktop app. A separate Stripe account (legal entity decision for the owner) keeps ledgers and dispute rates apart.
- If a MoR is used instead: the credits ledger stays in Manahouse; the desktop app's subscription state comes from MoR webhooks into the app's own account database. Customers see a different merchant name ("Sold through Link", Paddle or Polar), and the owner gets no raw card/customer data.
- A Bangladesh-based developer needs no Stripe account of his own if the US owner holds the account; Stripe-in-Bangladesh limits do not apply.

### Gaps
- Whether Managed Payments can be switched on per product inside an account that already runs Billing for Manahouse with Elements: docs list Elements flows as unsupported for Managed Payments transactions, so Manahouse must stay on its current flow. Not tested.
- Legal and tax advice about entity and registration is outside this research.

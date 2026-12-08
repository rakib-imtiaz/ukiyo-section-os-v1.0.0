# Stripe prepaid credit top-up ("recharge") mechanics, late 2026

Research date: 2026-12-05. All Stripe docs were read as served on that date. The API reference examples use `Stripe-Version: 2026-11-18.endive`, which is the newest GA version. Features marked "preview" need a `.preview` API version. Fee figures are Stripe's US list prices. Parameter names are quoted from the docs. If a name was not confirmed in this pass, the Gaps list says so.

## 1. Checkout Sessions in payment mode: preset packs, customer-chosen amount, quantity, user id, existing Customer

### Takeaway
Use a Checkout Session with `mode=payment`. For preset packs, use one one-time Price per pack, or `price_data` with a server-set `unit_amount`. For a customer-chosen amount, you have three options:
1. A Price with `custom_unit_amount`. Stripe shows the amount input, but you get only one line item, quantity 1, and no discounts.
2. Your own amount input. Validate the amount on your server, then pass it as `price_data.unit_amount`.
3. A per-unit "credit" price with `adjustable_quantity`.

Pass your user id in `client_reference_id` (max 200 characters) and `metadata`. Pass the existing Stripe Customer in `customer`.

### Cited Findings
**API version and breaking changes to know first**
- The API reference examples send `Stripe-Version: 2026-11-18.endive`. — [Create a Checkout Session](https://docs.stripe.com/api/checkout/sessions/create)
- The changelog lists these versions:
  - Endive: 2026-11-18, 2026-10-28, 2026-09-30.
  - Dahlia: 2026-03-25 to 2026-08-26.
  - Clover: 2025-11-17 to 2026-02-25.
  — [Stripe changelog](https://docs.stripe.com/changelog)
- **Breaking change:** `2026-03-25.dahlia` says "Updates Checkout Session UI mode enum values". The current `ui_mode` values are `hosted_page` (the default), `embedded_page`, `form` and `elements`. — [Changelog](https://docs.stripe.com/changelog); [Create a Checkout Session](https://docs.stripe.com/api/checkout/sessions/create)
- **Breaking change:** `2026-09-30.endive` "Removes the payment method types parameter from Checkout Sessions" and also "from Payment Intents and Setup Intents". Checkout now has `allowed_payment_method_types`, which "acts as a filter on the dynamically computed set of eligible payment methods", and `excluded_payment_method_types`. Older tutorials that pass `payment_method_types: ['card']` will fail on endive. — [Changelog](https://docs.stripe.com/changelog); [Create a Checkout Session](https://docs.stripe.com/api/checkout/sessions/create)
- **Deprecated:** `2026-09-30.endive` deprecates the Payment Request Button. This is a breaking change. — [Changelog](https://docs.stripe.com/changelog)
- The embedded Checkout example loads `https://js.stripe.com/endive/stripe.js` and calls `stripe.createEmbeddedCheckoutPage({ fetchClientSecret })`. — [Save payment details during payment (Checkout)](https://docs.stripe.com/payments/checkout/save-during-payment)
- The Checkout Session create page says: "Validate requests on your server and protect your application's Session-creation endpoint with access controls and limits on repeated creation." — [Create a Checkout Session](https://docs.stripe.com/api/checkout/sessions/create)

**Preset packs and inline prices**
- `line_items` takes `price` (a Price ID) or `price_data` (for example `price_data[currency]`, `price_data[product_data][name]`, `price_data[unit_amount]`). — [Save during payment](https://docs.stripe.com/payments/checkout/save-during-payment)
- On inline pricing, Stripe says: "you can't reuse or update inline prices, and they're only available through the API." — [Pay what you want](https://docs.stripe.com/payments/checkout/pay-what-you-want)
- Payment mode allows a maximum of 100 line items. — [Create a Checkout Session](https://docs.stripe.com/api/checkout/sessions/create)

**Customer-chosen amount (`custom_unit_amount`)**
- `custom_unit_amount` is "Required unless unit_amount is provided". It "provides configuration for the amount to be adjusted by the customer during Checkout Sessions and Payment Links". Its child fields are:
  - `enabled` (required).
  - `maximum`: "The maximum unit amount the customer can specify".
  - `minimum`: "Must be at least the minimum charge amount".
  - `preset`: "The starting unit amount which can be updated by the customer".
  — [Create a price](https://docs.stripe.com/api/prices/create?query=custom_unit_amount)
- Stripe lists these pay-what-you-want limitations: "You can't add any other line items and the quantity can only be 1." "You can't use promotion codes or discounts with them." "They don't support recurring payments or optional items." — [Pay what you want](https://docs.stripe.com/payments/checkout/pay-what-you-want)
- In the Dashboard, the pricing model is called **Customer chooses price**. You can add a suggested price and limits. — [Pay what you want](https://docs.stripe.com/payments/checkout/pay-what-you-want)

**Adjustable quantity**
- `line_items[].adjustable_quantity` has `enabled`, `minimum` and `maximum`. "By default, an item's minimum adjustable quantity is `0` and the maximum adjustable quantity is `99`. You can specify a value of up to `999999` for `adjustable_quantity.maximum`." The docs example uses `price_data` with `tax_behavior=exclusive` and `automatic_tax[enabled]=true`. — [Adjustable quantity](https://docs.stripe.com/payments/checkout/adjustable-quantity?ui=full-page)
- To get the final quantities after payment, read the Checkout line items endpoint. Stripe says: "You can use `checkout_session.metadata` and `price.metadata` to store and later reference your internal order and item ids." — [Adjustable quantity](https://docs.stripe.com/payments/checkout/adjustable-quantity?ui=full-page)

**Minimum charge amounts**
- Minimums are 0.50 USD, 0.50 EUR, 0.30 GBP and 0.50 INR. "Charges requiring conversion into your account's default settlement currency must meet the equivalent minimum of the settlement currency." — [Supported currencies](https://docs.stripe.com/currencies)

**Your user id and the Stripe Customer**
- `client_reference_id`: "A unique string to reference the Checkout Session. This can be a customer ID, a cart ID, or similar, and can be used to reconcile the session with your internal systems. The maximum length is 200 characters." `metadata` is a key-value map on the Session. — [Create a Checkout Session](https://docs.stripe.com/api/checkout/sessions/create)
- `customer` is the "ID of an existing Customer". In payment mode, Checkout prefills from the most recent saved card. If the Customer has a valid email, Checkout prefills it and the customer can't edit it. "You can set `payment_intent_data.setup_future_usage` to have Checkout automatically attach the payment method to the Customer you pass in for future reuse." — [Create a Checkout Session](https://docs.stripe.com/api/checkout/sessions/create)
- `customer_account` is the alternative for Accounts v2. It "Has the same behavior as `customer`". — [Create a Checkout Session](https://docs.stripe.com/api/checkout/sessions/create)
- Accounts v2 "is generally available for Connect users, and in public preview for other Stripe users". Stripe recommends customer-configured Accounts "for most use cases". — [Save during payment](https://docs.stripe.com/payments/checkout/save-during-payment)
- `customer_creation` takes `always` or `if_required` and "Can only be set in `payment` and `setup` mode". With `if_required`, Stripe creates a Customer only for subscription mode, or for payment mode with post-purchase invoices. `customer_email` has a maximum of 800 characters. — [Create a Checkout Session](https://docs.stripe.com/api/checkout/sessions/create)
- `expires_at` can be "anywhere from 30 minutes to 24 hours after Checkout Session creation". The default is 24 hours. — [Create a Checkout Session](https://docs.stripe.com/api/checkout/sessions/create)
- `2026-10-28.endive` "Adds payment intent data configuration when updating Checkout Sessions". This was read from the changelog title only. — [Changelog](https://docs.stripe.com/changelog)

### Inferences
- **Preset packs:** create one Product with one one-time Price per pack (for example $5, $10, $20, $50). Put `credits=<n>` in `price.metadata`. Your webhook then reads the credit count from Stripe, not from client input.
- **Customer-chosen amount:** build your own amount input. This keeps one code path, allows promo codes, and avoids the "quantity 1, no discounts" limits. Clamp the amount on the server (for example $5 to $500), then pass it as `price_data.unit_amount`. `custom_unit_amount` is the no-UI fallback.
- **Simplest "any amount" option:** use a "1 credit unit" Price with `adjustable_quantity` (for example min 5, max 500). It works with discounts and with automatic tax.
- Create the Stripe Customer when the user signs up or makes their first top-up. Store its id. Always pass `customer`, so that every saved card attaches to one Customer.
- Use v1 Customers, because they are GA. Accounts v2 is in public preview for non-Connect users.
- Pin `2026-11-18.endive` in the SDK. Do not copy pre-2026 snippets that use `payment_method_types` or the old `ui_mode` values.

### Gaps
- It is not confirmed whether `price_data` accepts `custom_unit_amount`. The docs present inline pricing and pay-what-you-want as separate options.
- The child fields of `payment_intent_data` were not expanded in this pass. Only `payment_intent_data.setup_future_usage` and `payment_intent_data.receipt_email` are confirmed from the docs. `payment_intent_data.metadata` very likely exists, but verify it before you use it.
- The exact old-to-new `ui_mode` mapping in the 2026-03-25 changelog entry was not read.

## 2. Saving the card and charging it off-session for auto-recharge (consent, SCA, EU/UK/India, retries, card updates)

### Takeaway
1. In the first Checkout top-up, set `payment_intent_data.setup_future_usage=off_session` and pass `customer` (or `customer_creation=always`).
2. For each auto-recharge, create a PaymentIntent with `customer`, `payment_method`, `off_session=true` and `confirm=true`.
3. If the error is `authentication_required`, ask the customer to come back and confirm the same PaymentIntent on-session.
4. Get explicit consent for "unscheduled top-ups" and keep a record of it.

India-issued cards cannot do off-session PaymentIntents, because Stripe supports e-mandates only on Subscriptions. Turn off auto-recharge for those cards.

### Cited Findings
**Saving the card in Checkout**
- "By default, payment methods used to make a one-time payment with Checkout aren't available for future use." The docs example passes `customer_creation=always` and `payment_intent_data[setup_future_usage]=off_session`. — [Save during payment (Checkout)](https://docs.stripe.com/payments/checkout/save-during-payment)
- Cards saved with `setup_future_usage` get `allow_redisplay` = `limited`, so Checkout doesn't prefill them later. `saved_payment_method_options.payment_method_save=enabled` shows an optional checkbox and saves the card with `allow_redisplay: always`. That option needs a Customer or a customer-configured Account. `saved_payment_method_options.payment_method_remove=enabled` lets customers remove saved cards. — [Save during payment (Checkout)](https://docs.stripe.com/payments/checkout/save-during-payment)
- On terms, Stripe says: "We recommend using custom text to link out to any relevant terms regarding the usage of saved payment information." It also tells you to contact your legal and privacy team before you use `setup_future_usage`, and links the EDPB card-storage guidance. — [Save during payment (Checkout)](https://docs.stripe.com/payments/checkout/save-during-payment)
- To save a card without a payment, use Checkout in `setup` mode. — [Save during payment (Checkout)](https://docs.stripe.com/payments/checkout/save-during-payment)

**Consent and compliance**
- Stripe's compliance list says to add terms that state:
  - "The customer's agreement allowing you to initiate a payment or a series of payments on their behalf for specified transactions."
  - "The anticipated timing and frequency of payments (for example, if the charges are for scheduled installments, subscription payments, or unscheduled top-ups)."
  - "How you determine the payment amount."
  The list also says: "Use a saved payment method for only the purpose stated in your terms. Collect explicit consent from the customer for this specific use. … Keep a record of your customer's written agreement to your terms." — [Save during payment (Payment Intents)](https://docs.stripe.com/payments/advanced/save-during-payment)

**Charging the saved card later**
- List the Customer's cards with `GET /v1/payment_methods` and `customer=…&type=card`. — [Save during payment (Payment Intents)](https://docs.stripe.com/payments/advanced/save-during-payment)
- To charge off-session, create a PaymentIntent with `amount`, `currency`, `customer` (or `customer_account`), `payment_method`, `off_session=true` and `confirm=true`. The example also sends `automatic_payment_methods[enabled]=true` and a `return_url`. On `off_session`, Stripe says: "Stripe requests exemptions using customer information from a previous on-session transaction. If the conditions for exemption aren't met, the `PaymentIntent` might throw an error." — [Save during payment (Payment Intents)](https://docs.stripe.com/payments/advanced/save-during-payment)

**Errors and recovery**
- `authentication_required`: "The payment requires authentication to proceed. If your customer is off session, notify your customer to return to your application and complete the payment." — [Error codes](https://docs.stripe.com/error-codes)
- Stripe's recovery pattern is to confirm the original failed PaymentIntent on-session, using its client secret with `stripe.confirmPayment`. Stripe's example reuses the last payment method only when the code is `authentication_required`. Otherwise it collects a new payment method. This comes from search-result summaries of Stripe pages; the full page was not fetched. — [Set up future card payments](https://docs.stripe.com/payments/save-and-reuse-cards-only); [Error codes](https://docs.stripe.com/error-codes)
- `card_decline_rate_limit_exceeded`: "This card has been declined too many times. You can try to charge this card again after 24 hours." — [Error codes](https://docs.stripe.com/error-codes)

**Test cards**
- `4000 0025 0000 3155` needs authentication at setup only. `4000 0027 6000 3184` needs authentication at setup and for each later payment. `4000 0000 0000 9995` is declined at setup. — [Save during payment (Payment Intents)](https://docs.stripe.com/payments/advanced/save-during-payment)

**Card updates**
- The saved-payment-method feature in the Payment Element lists "Automatically update lost or expired cards when customers replace them". — [Save during payment (Payment Intents)](https://docs.stripe.com/payments/advanced/save-during-payment)

**Card-on-file usage indicators (new)**
- These fields were added to `payment_method_options.card`:
  - `setup_credential_usage`: declares the intended use when you save a card on a SetupIntent, or on a PaymentIntent with `setup_future_usage`.
  - `stored_credential_usage`: set it "when you charge a saved card off-session". The value comes back on the Charge.
- The dedicated changelog entry is labeled `2026-09-30.preview`. The main changelog lists "Adds support for specifying card-on-file usage when saving or charging cards" under `2026-10-28.endive`. "Existing integrations are not affected unless they adopt these parameters." — [Changelog entry](https://docs.stripe.com/changelog/endive/2026-09-30/add-card-on-file-usage-indicators); [Changelog](https://docs.stripe.com/changelog)

**India-issued cards**
- Stripe says:
  - "While the regulation refers to 'recurring' payments, networks and Stripe treat *any* off-session, merchant-initiated transaction as in scope."
  - "Customers must be alerted at least 24 hours before charges take place." Payments over 15,000 INR need AFA every time.
  - "**Stripe doesn't support e-mandates for India off-session payments with `PaymentIntents` or `SetupIntents`. To manage mandates for off-session payments, use Subscriptions.**"
  - "Without a mandate for an off-session payment, the payment will be declined."
  - With an e-mandate, Stripe waits 26 hours before it charges the card, and the PaymentIntent stays `processing`.
  — [India off-session payments](https://docs.stripe.com/india-recurring-payments)

**Retries**
- "Excessive retries (dunning) of payments can look like card testing if they come in extreme spikes with low success rate. … Make sure that you don't keep retrying cards set up on fraudulent customers after a card testing attack." — [Card testing](https://docs.stripe.com/disputes/prevention/card-testing)

### Inferences
**Auto-recharge state machine**
1. If balance < threshold, your system checks: auto-recharge on, no recharge "in flight", and the daily cap not reached.
2. It creates the PaymentIntent with an idempotency key tied to the recharge-attempt row (for example `recharge:<attempt_uuid>`) and metadata `{user_id, attempt_id, kind: "auto_recharge"}`.
3. It adds credits only on `payment_intent.succeeded`.

**Failure handling**
- If the error is `authentication_required`, set the attempt to `needs_action`. Send an email and an in-app banner. The banner links to a page that calls `stripe.confirmPayment` with that PaymentIntent's client secret.
- If the error is `card_declined` or `expired_card`, try once more after some hours. Then pause auto-recharge and ask for a new card.
- Do not retry in a loop. Stripe warns that retry spikes look like card testing.

**Regions**
- EU/UK: the first top-up goes through Checkout on-session (with 3DS where needed). This gives Stripe the history it needs to request exemptions later. Still expect some `authentication_required` errors.
- India: if `payment_method.card.country == "IN"`, hide or disable auto-recharge and allow manual top-ups only. The only Stripe path for India is a Subscription, which does not fit variable-amount, unscheduled top-ups.

**Consent text**
- Put the consent in Checkout `custom_text` and in your own toggle. For example: "I authorise Manasites to charge this card $X whenever my credit balance falls below Y credits, up to Z times per month. I can turn this off at any time in Settings." Store a timestamped record of the consent.

**Card on file**
- Adopt `setup_credential_usage` and `stored_credential_usage` when they are GA in your pinned version. They describe "unscheduled" top-up transactions to the card networks.

### Gaps
- The enum values for `setup_credential_usage` and `stored_credential_usage` were not read. It is also not confirmed whether Checkout Sessions accept them through `payment_intent_data`.
- No Stripe page fetched in this pass gave UK-specific SCA rules. Assume the EU behaviour, and verify.
- The full Stripe page for the on-session recovery step was not fetched. The pattern comes from search summaries of Stripe docs.
- Exact wording for the Checkout `custom_text` field (`custom_text.submit` and others) was not expanded.

## 3. Webhooks: which events to fulfil on, signatures, retries and ordering, idempotent fulfilment, idempotency keys

### Takeaway
- For Checkout top-ups, fulfil on `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Retrieve the Session again with `line_items` expanded, and credit only if `payment_status != 'unpaid'`.
- For auto-recharges, fulfil on `payment_intent.succeeded`.
- Verify every event with the raw body and the `Stripe-Signature` header.
- Events can arrive late, more than once, and out of order. Make the credit write idempotent on the Stripe object id, and send an `Idempotency-Key` on every POST.

### Cited Findings
**Fulfilment for Checkout**
- Stripe says your `fulfill_checkout` function must:
  1. "Correctly handle being called multiple times with the same Checkout Session ID."
  2. Accept a Session ID.
  3. "Retrieve the Checkout Session from the API with the line_items property expanded."
  4. "Check the payment_status property to determine if it requires fulfillment."
  5. Fulfil the line items.
  6. "Record fulfillment status for the provided Checkout Session."
  It also says: "your `fulfill_checkout` function might be called multiple times, possibly concurrently". — [Fulfill orders](https://docs.stripe.com/checkout/fulfillment?ui=full-page)
- The handler fulfils on `checkout.session.completed` or `checkout.session.async_payment_succeeded`. "You might also want to listen for and handle `checkout.session.async_payment_failed` events." — [Fulfill orders](https://docs.stripe.com/checkout/fulfillment?ui=full-page)
- "You can't rely on triggering fulfillment only from your checkout landing page." Stripe also recommends that you fulfil from the landing page (using `{CHECKOUT_SESSION_ID}` in `success_url`), because webhooks can be delayed. — [Fulfill orders](https://docs.stripe.com/checkout/fulfillment?ui=full-page)
- "Checkout waits up to 10 seconds for your server to respond to the webhook event delivery before redirecting your customer." Stripe does not do this for organization-level endpoints. — [Fulfill orders](https://docs.stripe.com/checkout/fulfillment?ui=full-page)

**Delivery, retries and ordering**
- In live mode, Stripe retries delivery "for up to three days with an exponential back off". In a sandbox it retries three times over a few hours. You can resend manually from the Dashboard for up to 15 days, or with the CLI for up to 30 days. — [Webhooks](https://docs.stripe.com/webhooks)
- "Stripe doesn't guarantee the delivery of events in the order that they're generated. … Don't use `created` to determine event order or whether you've already processed an event. Track event IDs to identify duplicate deliveries instead." — [Webhooks](https://docs.stripe.com/webhooks)
- On duplicates: "log the event IDs you've processed". Also: "In some cases, two separate Event objects are generated and sent. To identify these duplicates, use the ID of the object in `data.object` along with the `event.type`." — [Webhooks](https://docs.stripe.com/webhooks)
- Return 2xx quickly, before complex logic. Use an asynchronous queue. Exempt the route from CSRF checks. — [Webhooks](https://docs.stripe.com/webhooks)

**Signature verification and endpoint setup**
- Verify with the raw body, the `Stripe-Signature` header and the `whsec_` secret. "Any manipulation to the raw body of the request causes the verification to fail." Only `v1` HMAC-SHA256 signatures are valid. Ignore the debug entries `secret`, `destination` and `payload`. — [Webhooks](https://docs.stripe.com/webhooks)
- The libraries have "a default tolerance of 5 minutes" for timestamps. "Don't use a tolerance value of `0`." Stripe also recommends IP allowlisting. You can roll a secret with up to 7 days of overlap. Endpoints need TLS 1.2 or 1.3. — [Webhooks](https://docs.stripe.com/webhooks)
- You can register up to 16 event destinations. The payload format is **Thin** (recommended) or **Snapshot**. Use snapshot "if a third-party tool requires the complete `Event` object payload or you need `previous_attributes` without an additional API call". `2026-09-30.endive` "Makes thin events for API v1 resources generally available". — [Webhooks](https://docs.stripe.com/webhooks); [Changelog](https://docs.stripe.com/changelog)
- The event's API version is your account's version at the time of the event. Stripe can't change Event objects after it creates them. — [Webhooks](https://docs.stripe.com/webhooks)

**Idempotency keys**
- Send the `Idempotency-Key` header, up to 255 characters. Stripe suggests V4 UUIDs, and says: "Avoid using sensitive data … as idempotency keys." For API v1, Stripe saves the first response, "including `500` errors". "you can remove keys from the system automatically after they're at least 24 hours old." "The idempotency layer compares incoming parameters to those of the original request and errors if they're not the same." Use keys on POST only. — [Idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- Stripe does not save a result if validation fails or a concurrent request conflicts, so you can retry those requests. The error `idempotency_key_in_use` means "your integration is making duplicate requests simultaneously". — [Idempotent requests](https://docs.stripe.com/api/idempotent_requests); [Error codes](https://docs.stripe.com/error-codes)
- Stripe's customer-balance guide shows the intended pattern: "Use a unique idempotency key for each intended application … If a request times out, retry that same request with the same key." — [Customer invoice balance](https://docs.stripe.com/billing/customer/balance)

### Inferences
**Pick one crediting event per flow.** A Checkout payment also creates a PaymentIntent, which also fires `payment_intent.succeeded`.
- Checkout top-ups: credit only from `checkout.session.*`. Use a unique ledger key `stripe_checkout_session_id`.
- Auto-recharges: credit only from `payment_intent.succeeded` where `metadata.kind = "auto_recharge"`. Use a unique ledger key `stripe_payment_intent_id`.

**Make the write idempotent in the database.**
- Store processed `event.id` values in a `stripe_events` table, but treat that as an optimisation only.
- The real guard is a UNIQUE constraint on the Stripe object id in the credit-ledger table. Write the ledger row and the balance update in one transaction. This covers the "two separate Event objects" case.

**Read amounts from Stripe.** In the queue worker, retrieve the Session or PaymentIntent from the API. Do not trust the webhook payload or the client for amounts or credits.

**Card-only shortcut.** If you allow cards only, the async events will not fire. Keep the handler anyway, because Link and wallets can still appear.

### Gaps
- It was not verified whether `checkout.session.completed` is available as a thin event, or only as a snapshot event.
- The full event-type catalogue page was not fetched.

## 4. Stripe's own credit features versus keeping our own credit ledger

### Takeaway
None of Stripe's core balance features fits pay-as-you-go top-ups without a subscription:
- **Billing credits** (`billing.credit_grant`) apply only to subscription invoices with metered prices and Meters. They apply only when the invoice is finalized.
- **The customer invoice balance** offsets invoices only.
- **The cash balance** holds bank-transfer funds only.

Stripe's managed option for prepaid wallets with auto-recharge is **Metronome**, which is now a Stripe product. Its Checkout credit-purchase flow is a private preview. For a small team, the recommendation is your own ledger, with Stripe used only to move money.

### Cited Findings
**Billing credits: purpose and eligibility**
- "Billing credits are prepaid or promotional usage credit allocated through credit grants. They aren't the customer invoice balance … or a cash balance, which holds bank transfer funds." — [Billing credits](https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits)
- "You can only apply credit grants to subscription items that use metered prices and report usage through Meters." — [Billing credits](https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits)
- You can't apply credit grants to "One-off invoices that weren't created by a subscription", to licensed-price lines, or to legacy Usage Records. — [Billing credits](https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits)
- "Credits apply to invoices only at the time of finalization." Grants apply "after discounts, but before taxes and the customer invoice balance". — [Billing credits](https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits)

**Billing credits: limits and side effects**
- "Customers can have up to 100 unused credit grants at a time." — [Billing credits](https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits)
- "Issuing a Credit Note doesn't refund credit grants applied to an invoice." "Refunding a payment doesn't restore billing credit grants applied to its invoice." — [Billing credits](https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits); [Refunds](https://docs.stripe.com/refunds)
- Prohibited uses: "You can't issue billing credits as gift cards". "You can't offer billing credits as stored value." You can't let customers use them with third parties, and you can't link them to digital wallets. — [Billing credits](https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits)
- The ledger is "an immutable, append-only ledger". The Credit Balance Summary gives a ledger balance and an available balance. — [Billing credits](https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits)

**Customer invoice balance and cash balance**
- The invoice balance makes "Credit and debit adjustments to future invoices". It "doesn't apply to invoices created by Checkout Sessions with invoice_creation enabled". — [Customer invoice balance](https://docs.stripe.com/billing/customer/balance)
- The cash balance holds "Bank transfer funds". "The `customer_balance` payment method uses this balance". — [Customer invoice balance](https://docs.stripe.com/billing/customer/balance)

**Billing fee**
- Billing costs "0.7%" of Billing volume on pay-as-you-go, or "Starting at $620.00" per month on a 1-year contract. — [Stripe pricing](https://stripe.com/pricing)

**Metronome**
- Metronome's self-serve models include "Prepaid credit wallets with usage burn-down", "Auto-recharge when balances drop below a threshold", and "Payment-gated credit purchases where credits release only on successful payment". — [How Metronome works with Stripe](https://docs.stripe.com/billing/how-metronome-works-with-stripe)
- Threshold billing ("Auto-recharge when credit balance drops below a threshold") has "No direct analog" in Stripe Billing. — [How Metronome works with Stripe](https://docs.stripe.com/billing/how-metronome-works-with-stripe)
- For Checkout, Metronome "Requires custom integration". Metronome invoices use Stripe invoice payment flows, not Checkout. — [How Metronome works with Stripe](https://docs.stripe.com/billing/how-metronome-works-with-stripe)
- "Sell prepaid usage credits with Checkout" is a private preview. It needs `Stripe-Version: 2026-09-30.preview` and an existing Metronome contract.
  - The item uses `items[0][type]=metronome_commit`, with `commit_options` (preset `options[].access_amount`, `custom_amount[enabled|minimum|maximum]`, `discount_tiers`).
  - Stripe says: "Don't grant credits when you receive `checkout.session.completed` … Wait for the `commit.create` webhook from Metronome."
  - Unsupported features include customer-applied promo codes and creating Metronome customers or contracts.
  — [Sell prepaid usage credits with Checkout](https://docs.stripe.com/payments/checkout/metronome-credit-purchases)
- The Stripe Sessions 2026 recap (29 April 2026) says Billing users can "track credit balances", get low-balance alerts, and "configure automatic credit top-ups", powered by Metronome. Its roadmap lists "[Q2, private preview] Configure discounts on payment-gated and auto-recharge credits". The roadmap "is not a commitment to deliver". — [Everything we announced at Sessions 2026](https://stripe.com/blog/everything-we-announced-at-sessions-2026)
- Some vendors that compete with Stripe say Stripe has no native prepaid credit system and that the top-up loop is assembly work. These sources are biased. — [Kanopy Labs](https://kanopylabs.com/blog/stripe-billing-vs-orb-vs-metronome-usage-based-billing); [Polar](https://polar.sh/perspectives/billing-platforms-that-auto-top-up-customer-credit-balances)

### Inferences
**Stripe Billing credits: pros**
- A hosted, immutable ledger with expiry and priority rules.
- Visible in the Dashboard, and tied into invoices and Revenue Recognition.

**Stripe Billing credits: cons**
- Every user needs a subscription with a metered price and Meter events.
- Credits apply only when a period invoice is finalized, so they can't gate AI usage in real time.
- Each top-up would be a grant, so a frequent small top-up user could reach the 100-unused-grants limit.
- Refunds and credit notes don't restore grants.
- You pay 0.7% on Billing volume on top of card fees.

**Metronome: pros**
- Real prepaid wallets, payment-gated commits and threshold auto-recharge, built by Stripe.

**Metronome: cons**
- It adds a separate platform with its own pricing.
- The Checkout purchase flow is a private preview on a preview API version.
- It is built around contracts and enterprise use. It is more than a small team needs now.

**Own ledger: pros**
- Real-time balance for gating usage.
- Any unit (credits, not cents).
- No Billing fee.
- Works with Checkout payment mode and off-session PaymentIntents.
- Full control of refund and dispute clawbacks.

**Own ledger: cons**
- You build and test the ledger, idempotency and reconciliation yourself.
- You own deferred-revenue accounting.
- Balances don't show in the Stripe Dashboard.

**Recommendation for a small team**
- Keep an append-only `credit_ledger` table in your database, with signed amounts, `source_type` and a unique `stripe_ref`. Add a cached balance column, updated in the same transaction.
- Use Stripe Checkout (payment mode) plus saved cards and off-session PaymentIntents.
- Look at Metronome again if pricing becomes multi-dimensional or enterprise contracts appear.
- Follow Stripe's own billing-credits rules in your terms: credits are not stored value or gift cards, and can't be transferred or used with third parties. This is prudent, but it is not legal advice.

### Gaps
- Metronome pricing for self-serve customers was not found in Stripe docs.
- No Stripe-native (non-Metronome) auto top-up for Billing credits was found.
- A search snippet mentions a `billing.alert.triggered` event for custom alert thresholds. Its use for credit balances was not verified.

## 5. Refunds of unused credits, disputes (and blocking credits), Radar and card testing on small top-ups

### Takeaway
- **Refunds:** refund unused credits with partial refunds (`POST /v1/refunds` with `payment_intent` and `amount`). Stripe keeps its original processing fee.
- **Disputes:** a dispute debits the amount plus a $15 non-refundable fee, and you can't refund while it is open. Claw back credits on `charge.dispute.created`.
- **Early fraud warnings:** Stripe's own analysis says refunding them is worth it on charges at or below the dispute fee, which covers $5 to $20 packs.
- **Card testing:** to stop card testing on small top-ups, use Checkout (it has CAPTCHA built in), require login, and add rate limits.

### Cited Findings
**Refunds**
- "Stripe's processing fees from the original transaction aren't returned." "You can issue more than one refund against a charge, but you can't refund a total greater than the original charge amount." For a partial refund, pass `amount` in the smallest currency unit with `payment_intent`. — [Refunds](https://docs.stripe.com/refunds)
- Refunds come from your available balance. If the balance is short, card refunds stay pending. "If your balance is still insufficient 45 days after you create the refund, the refund fails with a `failure_reason` of `insufficient_funds`." — [Refunds](https://docs.stripe.com/refunds)
- Refund events:
  - `refund.created`: Stripe recommends you listen "At a minimum".
  - `refund.updated`.
  - `refund.failed`.
  - `charge.refunded`: "including partial refunds".
  - `charge.dispute.funds_reinstated`.
  - `charge.refund.updated` is deprecated.
  — [Refunds](https://docs.stripe.com/refunds)
- "If you're using Stripe Tax APIs to record sales, you must record refunds." — [Refunds](https://docs.stripe.com/refunds)
- "Refunds issued shortly after the original charge appear in the form of a reversal". The glossary note says "Stripe doesn't withhold any fees for payment reversals". — [Refunds](https://docs.stripe.com/refunds)
- Error codes for disputed charges: `charge_disputed` ("The charge you're attempting to refund has been charged back") and `refund_disputed_payment` ("You can't refund a disputed payment."). — [Error codes](https://docs.stripe.com/error-codes)

**Disputes**
- When a dispute opens, Stripe "debits your Stripe balance for the disputed amount plus a dispute fee". "You can't issue a refund outside the dispute process while the dispute is open." — [How disputes work](https://docs.stripe.com/disputes/how-disputes-work)
- Timing:
  - Cardholders usually have 120 days to dispute.
  - You have 7 to 21 days to respond.
  - The issuer takes 60 to 75 days to decide.
  - The full cycle takes 2 to 3 months.
  - A single payment can get more than one dispute.
  — [How disputes work](https://docs.stripe.com/disputes/how-disputes-work)
- US fees: dispute received fee $15.00. Dispute countered fee $15.00, "refunded for won disputes". Appeal fee $15.00, not refunded. Smart Disputes costs 30% of the disputed amount when you win. — [Stripe pricing](https://stripe.com/pricing)
- "For businesses outside Mexico, the dispute received fee is non-refundable." — [How disputes work](https://docs.stripe.com/disputes/how-disputes-work)
- Early fraud warnings arrive as `radar.early_fraud_warning.created`. "If you don't refund the charge, about 40% of Visa and Mastercard EFWs become fraud disputes." "Stripe's analysis suggests that refunding EFWs is most worthwhile on charges at or below your dispute fee. It's likely not worthwhile to refund EFWs on charges more than 35% higher than your dispute fee." — [How disputes work](https://docs.stripe.com/disputes/how-disputes-work)
- Inquiries have statuses that start with `warning_`, such as `warning_needs_response`. — [How disputes work](https://docs.stripe.com/disputes/how-disputes-work)

**Card testing**
- "Card testers create small amount payments, which cardholders are less likely to notice". Card setup is "a method preferred by fraudulent actors". — [Card testing](https://docs.stripe.com/disputes/prevention/card-testing)
- "We recommend using Stripe Checkout to take advantage of the automated CAPTCHA based protection." Stripe also recommends passing the IP address, email, name and billing address. — [Card testing](https://docs.stripe.com/disputes/prevention/card-testing)
- Other mitigations:
  - "requiring login or session validation before they can make a payment".
  - Rate limits.
  - "Limit the number of cards that can be added to an account".
  - Radar custom velocity rules, "if your plan supports this feature".
  — [Card testing](https://docs.stripe.com/disputes/prevention/card-testing)
- Radar pricing: "Starting at $0.05" per screened transaction on pay-as-you-go. Radar for Fraud Teams is priced separately. — [Stripe pricing](https://stripe.com/pricing)
- The Sessions 2026 recap says: "Upgraded Checkout fraud intervention models with targeted CAPTCHAs" (now available). — [Sessions 2026](https://stripe.com/blog/everything-we-announced-at-sessions-2026)

### Inferences
**Refunding unused credits**
- Track each purchase as a "lot" in the ledger, and spend lots FIFO.
- To refund:
  1. Compute the unused credits in that lot and convert them to money at the lot's price.
  2. In one transaction, debit those credits and write a `refund_pending` row.
  3. Call `POST /v1/refunds` with `payment_intent`, `amount` and an idempotency key equal to the ledger row id.
  4. If you get `refund.failed`, give the credits back.
- Stripe keeps its fee, so decide whether your policy refunds net or gross.

**Blocking credits on a dispute**
- On `charge.dispute.created`, debit the unspent credits from that lot. Let the balance go negative if needed.
- Freeze auto-recharge and new top-ups for that user, and flag the account.
- If the dispute is won, restore the credits. If it is lost, keep the account blocked according to your policy.

**Early fraud warnings**
- Auto-refund EFWs on packs of $20 or less. This follows Stripe's guidance of "at or below the $15 fee, up to ~35% above it".

**Card-testing defence for small top-ups**
- Allow top-ups only for logged-in accounts with a verified email.
- Keep the minimum pack at $5 or more.
- Allow at most N Checkout Sessions per user per hour and per IP per day.
- Allow at most 2 or 3 saved cards per account.
- Use hosted or embedded Checkout, not a custom Elements form, so the CAPTCHA stays active.

### Gaps
- Not re-read from the event-types page in this pass: `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed` and `charge.dispute.funds_withdrawn`. Only `charge.dispute.funds_reinstated` and `radar.early_fraud_warning.created` were confirmed in the fetched pages.
- Exact Radar rule syntax for velocity rules was not fetched. The Radar rules reference and "Radar 101" guide have it.
- It is not clear whether the $0.05 Radar fee applies to accounts on standard pricing.

## 6. Tax (Stripe Tax for digital/AI services worldwide) and Stripe fees on small packs

### Takeaway
- Turn on Checkout `automatic_tax[enabled]=true`. Give each item an AI or SaaS product tax code (for example `txcd_10105001` for consumer cloud AI). Never use the generic `txcd_10000000` for US sales.
- Register where you must: US states by threshold, EU OSS, and the UK.
- Stripe does not say whether prepaid credits are taxed at purchase or at use. Stripe's own Metronome credit-purchase flow calculates tax on the purchase.
- Off-session auto-recharges need their own tax calculation.
- At 2.9% + 30¢, a $5 pack loses about 9% to card fees, against about 4.4% for $20. One $15 dispute costs three $5 packs.

### Cited Findings
**Product tax codes**
- AI product tax codes:
  - `txcd_10105001`: "AIaaS - Cloud Based - Personal Use".
  - `txcd_10105002`: "Cloud Based - Business Use".
  - `txcd_10105003` and `txcd_10105004`: cloud plus a downloaded component, for personal and business use.
  - Adjacent codes: `txcd_10103000` (SaaS, personal), `txcd_10103001` (SaaS, business) and `txcd_10102000` (PaaS, business).
  — [Tax for AI](https://docs.stripe.com/tax/ai)
- "Don't use General - Electronically Supplied Services (`txcd_10000000`) for US sales." — [Tax for AI](https://docs.stripe.com/tax/ai)

**Regional rules**
- US: "Some states tax all digital services, others exempt them, and many distinguish between personal and business use." California software tax changes start on 1 January 2027. Exemption certificates go through the EXEMPTAX app. — [Tax for AI](https://docs.stripe.com/tax/ai)
- EU: use a domestic registration or One Stop Shop (OSS). "If your business is outside the EU, you can select any EU country." For cross-border B2B, a reverse charge needs the customer's tax ID. Checkout has a `tax_id_collection` parameter. — [Tax for AI](https://docs.stripe.com/tax/ai); [Create a Checkout Session](https://docs.stripe.com/api/checkout/sessions/create)
- Stripe recommends separate products when one SaaS product can be bought for personal or business use. In Checkout, pass a `tax_code` for each line item, or set a preset tax code in the Dashboard. This comes from search-result summaries of the Stripe pages. — [Tax for digital products](https://docs.stripe.com/tax/digital-products); [Product tax codes](https://docs.stripe.com/tax/tax-codes)
- With `automatic_tax`, `billing_address_collection=auto` "will collect the minimum number of fields required for tax calculation". — [Create a Checkout Session](https://docs.stripe.com/api/checkout/sessions/create)

**Tax on credit purchases**
- Stripe's Metronome credit-purchase example taxes the credit purchase at Checkout. It uses `automatic_tax[enabled]=true`, `price_configuration[tax_behavior]=exclusive` and `tax_details[tax_code]=txcd_10103000`. — [Sell prepaid usage credits with Checkout](https://docs.stripe.com/payments/checkout/metronome-credit-purchases)
- The private-preview "Redeem credits" guide says credits reduce the Session total after tax. This comes from a search-result summary. — [Redeem credits](https://docs.stripe.com/payments/advanced/credits)

**Tax on off-session PaymentIntents**
- The Sessions 2026 recap mentions "Single-parameter tax calculation for Payment Intents API users", with no status label. — [Sessions 2026](https://stripe.com/blog/everything-we-announced-at-sessions-2026)
- The error `payment_intent_automatic_tax_incomplete` says: "When `automatic_tax[enabled]=true`, you must provide enough location information to accurately determine tax rates for the customer to confirm the PaymentIntent". — [Error codes](https://docs.stripe.com/error-codes)

**Managed Payments (Stripe as merchant of record)**
- Managed Payments makes Stripe the merchant of record for digital products. It handles "sales tax, VAT, and GST compliance in more than 80 countries", plus fraud, disputes and support. It works with Checkout and Payment Links. It does not support "advanced integrations with the Payment Intents API", Connect, or third-party tax integrations. — [Managed Payments](https://docs.stripe.com/payments/managed-payments)

**Stripe fees (US list prices)**
- Card fees: "2.9% + 30¢". International cards: "+1.5%". Currency conversion: "+1%". Manually entered cards: "+0.5%". — [Stripe pricing](https://stripe.com/pricing)
- Stripe Tax: "0.5%" per transaction where you're registered (no-code integration), or "$0.50" per transaction on the API integration, plus 5¢ per calculation call above 10. Invoicing Starter: "0.4%" per paid invoice. — [Stripe pricing](https://stripe.com/pricing)

### Inferences
**Card-fee share by pack size (computed, US domestic)**

| Pack | Fee | Share |
|---|---|---|
| $5 | $0.445 | 8.9% |
| $10 | $0.59 | 5.9% |
| $20 | $0.88 | 4.4% |
| $50 | $1.75 | 3.5% |

- An international card with currency conversion adds 2.5 points: $5 → about 11.4%, $20 → about 6.9%.
- Stripe Tax at 0.5% and any Radar fee come on top of this.
- **Suggestion:** set a $10 minimum for custom amounts, or $5 with a small bonus on larger packs. Charge in USD only at first, to avoid the 1% conversion fee.

**Tax timing (not stated by Stripe)**
- The default approach is to tax at purchase with Checkout automatic tax. This matches Stripe's Metronome example. Confirm with a tax advisor whether any jurisdiction treats prepaid usage credits as tax-at-redemption.

**Auto-recharge tax**
- Off-session PaymentIntents don't get Checkout's automatic tax. You have two options:
  - Call the Stripe Tax Calculation API before you create the PaymentIntent, then record the transaction. Use the customer address saved from the first Checkout.
  - Collect auto-recharges through Stripe Invoices with `automatic_tax`, which also gives a PDF invoice.

**Managed Payments**
- It would remove the tax registration and filing work. But it does not support Payment Intents "advanced integrations", so custom off-session auto-recharge probably does not fit. Verify this before you choose it.

### Gaps
- No UK VAT page was fetched. UK support in Stripe Tax is assumed from the "supported countries" page but was not read.
- It is not clear whether Checkout `automatic_tax` is billed at the 0.5% "no-code" rate or the $0.50 "API" rate.
- The Managed Payments fee was not found. Its support for saved cards, off-session charges and `custom_unit_amount` was not checked. The eligibility page was not read.
- The parameter name for the new "single-parameter" PaymentIntent tax feature was not verified.
- Non-US fee schedules were not collected.
- One search summary says that in Stripe Tax a refund does not reduce total tax collected, but a credit note does. This was not verified on a fetched page.

## 7. Customer portal, invoices and receipts for one-time payments

### Takeaway
Turn on automatic email receipts in the Dashboard. If customers need an itemized invoice PDF for a top-up (for example EU/UK B2B VAT), set `invoice_creation[enabled]=true` on the Checkout Session. Stripe prices this separately from Invoicing. Off-session auto-recharge PaymentIntents get receipts, not invoices, unless you charge them through the Invoices API.

### Cited Findings
**Receipts**
- To send automatic receipts, go to Settings > Business > Customer emails and turn on **Successful payments** and **Refunds**. Automatic receipts are sent in live mode only. Stripe uses "the payment's receipt email address if one is set, and otherwise uses the email address of the payment's Customer". — [Receipts](https://docs.stripe.com/receipts?payment-ui=checkout)
- `payment_intent_data.receipt_email` on a Checkout Session, or `receipt_email` on a PaymentIntent, sends a receipt "even if **Successful payments** is turned off". — [Receipts](https://docs.stripe.com/receipts?payment-ui=checkout)
- The Charge has a `receipt_url`. "links to receipts expire after 30 days". Receipts must show your legal business name, support address, support email and privacy policy URL. — [Receipts](https://docs.stripe.com/receipts?payment-ui=checkout)

**Paid invoices for one-time payments**
- `invoice_creation[enabled]=true` gives the customer an emailed invoice summary with PDF links. You can set `invoice_creation.invoice_data`:
  - `description`
  - `metadata`
  - `account_tax_ids`
  - `custom_fields`
  - `rendering_options[amount_tax_display]`
  - `footer`
  Listen for `invoice.paid` if you need the invoice in code. — [Receipts](https://docs.stripe.com/receipts?payment-ui=checkout)
- "Invoice creation for one-time payments through the Checkout Sessions API is not an Invoicing feature, and is priced separately." — [Receipts](https://docs.stripe.com/receipts?payment-ui=checkout)
- With `customer_creation=if_required`, Stripe creates a Customer for "`payment` mode Sessions with post-purchase invoices enabled". — [Create a Checkout Session](https://docs.stripe.com/api/checkout/sessions/create)
- The customer invoice balance "doesn't apply to invoices created by Checkout Sessions with invoice_creation enabled". — [Customer invoice balance](https://docs.stripe.com/billing/customer/balance)

### Inferences
- Show top-up history in your own app, using your ledger plus each Charge's `receipt_url`, so customers don't need the Stripe portal.
- Turn on `invoice_creation` only if B2B customers ask for VAT invoices, or turn it on for all if the separate fee is small.
- If auto-recharges must produce invoices, charge them as Stripe Invoices (an invoice item, then an invoice paid with the saved payment method). Stripe Invoicing costs 0.4% per paid invoice (Starter). This also gives `automatic_tax` on the invoice.

### Gaps
- It was not researched whether the Stripe customer portal (billing portal) lists one-time Checkout invoices or payment-mode receipts.
- The price of Checkout `invoice_creation` was not read. The support article "pricing-for-post-payment-invoices-for-one-time-purchases-via-checkout-and-payment-links" has it.

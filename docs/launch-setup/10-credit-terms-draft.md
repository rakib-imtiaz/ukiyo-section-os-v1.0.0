# 10 — Credit terms, checkout consent and receipts (DRAFT for a lawyer)

**Status:** draft, 2026-12-05; auto-recharge, failed-build and pilot text added 2026-12-06.
**Not legal advice and not checked by a lawyer.** A lawyer must check
this text for the US, the EU and the UK before card payments go live. The facts behind it are in
`_deliverables/reports/Manasites credit top up plan.md` (section on legal limits) and its notes.

The rules below come from the owner's 12 decisions of 2026-12-05 (`TODO.md`). The code already does
what this text says (`cloud/src/billing/topups.ts`, `cloud/src/billing/stripe.ts`, `cloud/src/mailer.ts`).
If a lawyer changes a rule, the code must change too.

## Questions for the lawyer

1. Are Manasites' buyers consumers or businesses? We sell to businesses (store owners), but anyone
   can sign up. Is a line "Manasites is sold for business use" enough, or do we need a checkbox?
2. Is a Manasites build a "digital service" (the CJEU test of 2026-07-09) or "digital content"? Our
   flow assumes a digital service: a consumer who cancels within 14 days pays for what was used.
3. Is the "start now" box below enough for the EU (Directive 2011/83/EU, Art. 14(3) and 16) and the UK
   (Consumer Contracts Regulations 2013, regs 36 and 37)? May Pay stay off until it is ticked?
4. Is the confirmation email below a good enough "durable medium" confirmation?
5. Paid credits never expire. Does that create unclaimed-property (escheat) duties in US states? If
   yes, what records and reports do we need?
6. Auto-recharge (phase 3, **built 2026-12-06**, text below): is it a "subscription contract" under
   the UK DMCC Act regime (expected 2027)? What notices and cancellation steps does it need? Is the
   consent box below enough for a card-on-file (merchant-initiated) charge under card network rules
   and the EU/UK rules? Does each payment need its own 14-day cancellation right?
7. Tax: do we use Stripe Managed Payments (Stripe is the seller of record) or our own Stripe Tax
   registrations? How does that change these terms?
8. The payment pilot (D2, `11-stripe-test-pilot.md`): pilots pay with Stripe's test card, so no real
   money moves. Do the test credits, the test plan and the go-live removal of them need any text
   beyond the notes below?

## Draft terms: "Manasites credits"

1. **What credits are.** Credits are a prepaid right to use Manasites services. They pay for AI
   engine work on your builds. Credits are not money. They have no cash value, and they are not a
   bank account, stored-value account or payment instrument.
2. **Price.** One US dollar paid (before tax) gives one dollar of credits. Tax is added where the law
   asks for it. A build is charged for the AI engine work it uses.
3. **Who can buy.** Only a signed-in Manasites account can buy credits, inside the Manasites web app.
   The credits go to that account.
4. **Use.** Credits work only in your Manasites account and only for Manasites services. You can't
   transfer, sell or gift them.
5. **No expiry.** Paid credits don't expire. Free credits (for example welcome credits) may expire on
   the date we show when we give them.
6. **Refunds.** Within 14 days of buying, you can ask for a refund of the credits you have not used.
   Credits already used for builds are not refunded. We also refund where the law requires it, or for
   a billing error that we confirm. To ask, contact Manasites support.
7. **Failed builds.** If a build fails because of a fault on Manasites' side, we don't charge credits
   for it. (Phase 2; **built 2026-12-06**: a run that ends as "failed" is settled at no charge. A run
   that stops at its budget or that you stop yourself is charged for what it used.)
7a. **Auto-recharge (optional).** You can save a card and turn on auto-recharge. Then, when a build
   leaves your free credits below the low mark you chose, we charge the saved card enough to bring
   them up to the refill amount you chose. There are limits per payment, per day and per month, and
   we show them before you turn it on. Each payment buys credits on these same terms. You can turn
   it off, or remove the card, at any time in Settings → Credits. If a payment fails, we turn
   auto-recharge off and email you.
8. **Card disputes.** If you dispute a payment with your bank, we take back the credits from that
   payment that are still unused, and we pause new top-ups and new builds on your account until the
   dispute ends. If the dispute ends in your favour, we give the credits back and end the pause.
9. **Closing your account.** If you close your account, ask for a refund of eligible credits first.
   [Lawyer: what happens to paid credits that are left?]
10. **Consumers in the EU and the UK.** You have a right to cancel within 14 days of buying. When you
    buy, you ask us to make the credits usable straight away. If you cancel within 14 days, we refund
    the credits you have not used, and you pay for the credits already used.
11. **Changes.** We may change these terms. Changes apply to credits bought after the change.

## Checkout consent (built)

The **Add credits** form in the web app has an unticked box. **Pay** stays off until it is ticked:

> Make these credits usable now. I understand that if I cancel within 14 days, I get a refund only
> for the credits I have not used.

The Cloud refuses a top-up without it (`400 START_NOW_NEEDED`) and stores `start_now=yes` on the
Stripe Checkout Session and in the audit log (`billing.topup_started`).

Stripe's payment page shows this line above the Pay button (`custom_text.submit.message`):

> Credits pay for AI engine work on your Manasites builds. They have no cash value, can't be
> transferred and don't expire. You can ask for a refund of unused credits within 14 days of buying
> them.

The form also says: "You pay on a secure Stripe page, then come back here. One dollar paid gives one
dollar of credits; tax may be added where the law asks for it. Credits don't expire, and you can ask
for a refund of unused credits within 14 days."

**Not built yet:** a link to the full terms next to the box. Add it when the terms page exists.

## Confirmation email (built)

The Cloud sends this once per paid top-up, to the account's email (never the email typed on Stripe's
page), after the credits are added:

- **Subject:** "$25.00 of credits added to your Manasites account" (test mode: "[Test] " in front)
- **Body:**
  - Test mode only, first: "Test mode: no real money was taken. These are test credits for the
    payment pilot."
  - "$25.00 of credits are on your Manasites account now. Builds use them for AI engine work."
  - "You asked us to make these credits usable straight away. Credits have no cash value, can't be
    transferred and don't expire."
  - "Within 14 days of buying, you can ask for a refund of the credits you have not used. Credits
    already used for builds are not refunded. To ask, contact Manasites support."
  - "If you didn't buy these credits, contact Manasites support."

## Auto-recharge consent and emails (built 2026-12-06, FOR THE LAWYER)

All text below is in the code. **A lawyer must check it before auto-recharge is used with real
money.** If the lawyer changes the consent text, also change `AUTO_RECHARGE_CONSENT_VERSION` in
`cloud/src/billing/auto-recharge.ts` (now `auto-recharge-2026-12-06`), so the stored version shows
which text each customer agreed to.

**1. Save the card (Add credits form, unticked, optional).** Text (`SAVE_CARD_TEXT`,
`src/hosted/CreditsPill.tsx`):

> Save this card for auto-recharge. Stripe keeps the card. We charge it only after you turn on
> auto-recharge in Settings → Credits. You can remove the card there at any time. (Optional.)

When it is ticked, the Checkout Session asks Stripe to keep the card for later off-session payments
(`setup_future_usage=off_session`). The Cloud stores the card (brand, last 4, country), the consent
version and the time. Auto-recharge stays **off**.

**2. Turn it on (Settings → Credits → Auto-recharge).** The box is unticked, and **Save** stays off
until it is ticked. It shows again each time the customer turns auto-recharge on or changes the
amounts. Text (`autoRechargeConsent`, `src/hosted/AutoRecharge.tsx`; the amounts are filled in):

> I let Manasites charge my saved card when my free credits fall below $10.00 after a build: enough
> to bring them up to $50.00, at most $25.00 a payment, 2 payments a day and $200.00 a month. Each
> payment buys credits on the same terms as Add credits. I can turn this off at any time.

The Cloud refuses "on" without the box (`400 CONSENT_NEEDED`) and stores the version and time
(audit `billing.auto_recharge_on`). Cards issued in India are refused (`CARD_NOT_SUPPORTED`): their
rules need an e-mandate, which we don't support.

**3. Receipt email (each successful auto-recharge payment):**

- **Subject:** "Auto-recharge: $25.00 of credits added" (test mode: "[Test] " in front)
- **Body:**
  - "Your free credits fell below your low mark, so we charged your saved card $25.00 and added
    $25.00 of credits to your Manasites account." (test mode: "Test mode: no real money was taken."
    in front)
  - "Credits have no cash value, can't be transferred and don't expire. Within 14 days of a payment,
    you can ask for a refund of the credits from it that you have not used."
  - "To change the amounts or turn auto-recharge off, open Settings → Credits in the Manasites web
    app."
  - "If you didn't turn on auto-recharge, contact Manasites support."

**4. Failure email (a payment fails or the bank asks to confirm it; auto-recharge turns off):**

- **Subject:** "Auto-recharge is off: a card payment did not go through"
- **Body:**
  - "We tried to charge your saved card $25.00 for credits (auto-recharge), but the payment did not go
    through. We did not take any money." (or: "…but your bank asked you to confirm the payment. We
    did not take any money.")
  - "Auto-recharge is off now. Builds that run go on with the credits you have."
  - "To add credits, open Settings → Credits in the Manasites web app and press Add credits. You can
    turn auto-recharge on again there."

**Stripe's card statement** shows the description "Manasites credits, auto-recharge ($25)".

**Not built:** a reminder email before a payment, and a yearly reminder that auto-recharge is on.
Ask the lawyer whether either is needed (question 6).

## Payment pilot notes (test mode, built 2026-12-06)

These lines show only while the Cloud has a Stripe **test** key (`11-stripe-test-pilot.md`):

- Add credits (web app): "Test mode: no real money is taken. Pay with the test card 4242 4242 4242
  4242, any future date and any CVC. Each account can buy up to $50.00 of test credits; you can buy
  $50.00 more."
- Auto-recharge card: "Test mode: the test card is charged, no real money."
- Billing card: "Test mode: the page shows test payments only."
- Landing page (only with `?pilot=1`; everyone else sees "Card checkout soon"): "Test mode: no real
  money is taken. Pay with the test card 4242 4242 4242 4242, any future date and any CVC."
- Go-live email to each pilot (D3, sent only when the admin runs the clean-up with emails on):
  "Thank you for testing payments in Manasites. The test is over, and card payments now take real
  money." Then one line for each change: the test credits removed (with the amount), the test plan
  ended, auto-recharge off and the test card no longer saved. Last: "Your account and your builds
  stay as they are. To keep building, add credits in Settings → Credits."

## Receipts (Stripe settings, owner)

1. Stripe Dashboard → Settings → Customer emails: turn on **Successful payments** and **Refunds**.
   Stripe then emails a card receipt for each top-up and each refund.
2. Settings → Business → Public details: statement descriptor **MANASITES**, and a support email and
   URL, so buyers recognise the charge.
3. Business buyers who need a VAT invoice: with Stripe Tax on (`STRIPE_AUTOMATIC_TAX=1`), Checkout
   asks for their tax id. Stripe invoices for one-time payments (`invoice_creation`) cost extra and are
   not turned on.

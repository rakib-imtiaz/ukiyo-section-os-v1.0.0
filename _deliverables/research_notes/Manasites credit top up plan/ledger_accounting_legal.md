# Prepaid AI-usage credits for Manasites: ledger design, accounting and legal limits (research as of 2026-12-05)

Scope: a small SaaS (Manasites) sells prepaid credits worldwide through Stripe. Long build jobs (1+ hour, many AI calls) spend the credits. These notes are research, not legal or accounting advice. Each legal point marks where a lawyer or accountant must confirm. "Accessed 2026-12-05" means that the page shows no date.

---

## 1. Ledger design: how to build a safe prepaid-credit ledger

### Takeaway
Use an append-only, double-entry ledger as the source of truth. Treat balances as values that you calculate from entries (a cached balance column is OK only as a locked projection). Use two-phase holds (pending, then post or void, with a timeout) for long jobs. Key every entry to an external id (Stripe event or object id, build id + step) behind a unique constraint. Keep credits in lots ("blocks" or "grants") with their own source, cost basis and expiry, and spend them in a fixed order.

### Cited Findings

**Append-only, double-entry, derived balances**
- Stripe's internal Ledger is "an immutable log of events". Stripe uses double-entry "for guaranteeing that all money in a system is fully accounted for by balancing credits and debits". Stripe calculates all account balances from the recorded events. It does not copy them from upstream systems. (Ilya Ganelin, 2024-02-16) — [Stripe engineering blog](https://stripe.dev/blog/ledger-stripe-system-for-tracking-and-validating-money-movement)
- Stripe models each producer system as a state machine. Money moves between typed accounts. Clearing (intermediate) accounts must be empty at steady state: "terminal (nonclearing) reservoirs are full, and intermediate (clearing) pipes are empty". A clearing balance that is not zero shows a missing, late or wrong event. (2024-02-16) — [Stripe engineering blog](https://stripe.dev/blog/ledger-stripe-system-for-tracking-and-validating-money-movement)
- Stripe does not edit past records. Fixes revert and reprocess earlier operations. "All operations must go through a two-phase review and commit of the data." (2024-02-16) — [Stripe engineering blog](https://stripe.dev/blog/ledger-stripe-system-for-tracking-and-validating-money-movement)
- Stripe's data-quality checks score each money flow on clearing, timeliness and completeness. For completeness, "we ensure that every ID in a producer database has a matching Ledger event". (2024-02-16) — [Stripe engineering blog](https://stripe.dev/blog/ledger-stripe-system-for-tracking-and-validating-money-movement)
- Orb's credit ledger is append-only. Entries are immutable after they are final. The balance is the sum of the remaining amounts in unexpired blocks. (accessed 2026-12-05) — [Orb docs: credit systems](https://docs.withorb.com/product-catalog/credit-systems.md)

**Holds and reservations (authorize an estimate, settle actual use, release the rest)**
- TigerBeetle uses two-phase transfers. A transfer with the `pending` flag reserves the amount. A second, separate transfer resolves it with `post_pending_transfer` or `void_pending_transfer` and a `pending_id`. The first (pending) transfer is never changed. (accessed 2026-12-05) — [TigerBeetle: two-phase transfers](https://docs.tigerbeetle.com/coding/two-phase-transfers/); [TigerBeetle transfer reference](https://docs.tigerbeetle.com/reference/transfer)
- In TigerBeetle, a post can move less than the reserved amount ("at most the pending amount"). A void returns the reserved amount. A pending transfer can also expire by itself through a `timeout` field. (Jepsen analysis of v0.16.11) — [Jepsen](https://jepsen.io/analyses/tigerbeetle-0.16.11)
- Blnk (open-source, Apache 2.0 double-entry ledger) has "inflight" transactions. The money is held but not deducted. Later the system commits or voids it. Holds can expire through `inflight_expires_at`. Balances show inflight debit and credit amounts apart from settled amounts. Blnk also has `allow_overdraft` and `overdraft_limit`. (accessed 2026-12-05) — [Blnk GitHub](https://github.com/blnkfinance/blnk); [Blnk inflight guide](https://www.mintlify.com/blnkfinance/blnk/guides/inflight-transactions); [Blnk balances](https://www.mintlify.com/blnkfinance/blnk/concepts/balances)
- Modern Treasury keeps three balances. "Pending" includes pending and posted entries. "Posted" includes only posted entries. "Available" is posted incoming minus pending and posted outgoing. (accessed 2026-12-05) — [Modern Treasury: ledger transaction status](https://www.moderntreasury.com/journal/the-ledger-transaction-status); [Modern Treasury entry schema](https://apis.io/schemas/modern-treasury/modern-treasury-ledger-entry/)
- In Modern Treasury, you can replace only pending entries. Pending balances come from posted totals plus pending entries that are not discarded. (accessed 2026-12-05) — [Modern Treasury: how to scale a ledger, part II](https://moderntreasury.com/journal/how-to-scale-a-ledger-part-ii)

**Preventing negative balances and races between parallel jobs**
- Modern Treasury lets a ledger transaction lock on a balance range (pending or posted) or on a `lock_version`. If the write would move the balance outside the range, the API rejects it with HTTP 422. (accessed 2026-12-05) — [Modern Treasury docs: lock on balance or version](https://docs.moderntreasury.com/ledgers/docs/lock-on-account-balance-or-version)
- Modern Treasury chose optimistic locking with a `lock_version` column on the account, because most ledger traffic is reads and reads must not block writes. (accessed 2026-12-05) — [Modern Treasury: designing ledgers with optimistic locking](https://moderntreasury.com/journal/designing-ledgers-with-optimistic-locking); [Modern Treasury: handle concurrency](https://docs.moderntreasury.com/ledgers/docs/handle-concurrency)

**Idempotency keyed to payment and event ids**
- Stripe: "Webhook endpoints might occasionally receive the same event more than once." Stripe tells you to log processed event ids and skip events you already logged. Sometimes Stripe sends two separate Event objects for one change. To catch these, use the `data.object` id together with `event.type`. (accessed 2026-12-05) — [Stripe webhooks docs](https://docs.stripe.com/webhooks)
- Stripe does not guarantee event order. Do not use `created` to order events or to detect duplicates. Track event ids. Stripe retries live-mode deliveries "for up to three days with an exponential back off". Return a 2xx quickly and process events in an async queue. (accessed 2026-12-05) — [Stripe webhooks docs](https://docs.stripe.com/webhooks)
- A common community pattern stores each `event.id` under a unique constraint and treats a Postgres unique violation (23505) or `ON CONFLICT DO NOTHING` as "already processed". These are third-party blog posts, not Stripe docs. — [DEV: Postgres 23505 pattern](https://dev.to/incultnitollc/the-postgres-error-code-that-makes-stripe-webhooks-idempotent-23505-2f1g)

**Refunds and chargebacks**
- Stripe Billing credits: issuing a credit note does not refund credit grants applied to an invoice. To restore credits, you must create a new credit grant. (accessed 2026-12-05) — [Stripe docs: billing credits](https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits)
- Lago knowledge base: if you remove credits through a refund credit note, the balance can drop below the auto top-up threshold and trigger a new top-up charge. Lago's workaround: turn off the threshold rule before the refund. (accessed 2026-12-05) — [Lago KB article](https://knowledge.getlago.com/articles/1054289714-refunding-prepaid-credits-triggers-repeated-charges-when-a-threshold-top-up-rule-is-active)
- Orb voids credits with a `void` ledger entry that names a `block_id` and an amount up to the block's initial balance. Orb also has increment, decrement and expiry-change entry types. (accessed 2026-12-05) — [Orb API: create ledger entry](https://docs.withorb.com/api-reference/credit/create-ledger-entry)

**Reconciliation with Stripe payouts**
- Stripe's payout reconciliation report matches each bank payout to the batch of payments and other transactions in it. It is available only with automatic payouts. (accessed 2026-12-05) — [Stripe: payout reconciliation report](https://docs.stripe.com/reports/payout-reconciliation)
- The Stripe balance report includes charges, refunds, disputes, other adjustments and fees. To list the transactions in one payout, pass the payout id to the BalanceTransaction list call. Stripe sends `payout.reconciliation_completed` when the data is ready. (accessed 2026-12-05) — [Stripe: balance report](https://docs.stripe.com/reports/balance); [Stripe: payout reconciliation](https://docs.stripe.com/payouts/reconciliation)

### Inferences
- **Core model for Manasites.** Use one journal table (immutable rows: id, account, lot_id, amount, direction, kind, external_ref, created_at) and a unique key on `(kind, external_ref)`. Kinds: `purchase_grant`, `promo_grant`, `hold`, `hold_post`, `hold_void`, `usage`, `expiry`, `refund_reversal`, `chargeback_reversal`, `adjustment`. Fix mistakes only with new reversing rows, as Stripe and Orb do.
- **Balance column.** A cached `balance` per customer is fine for fast reads, but update it in the same database transaction as the journal row. Guard it with `lock_version` or a row lock (`SELECT ... FOR UPDATE`) and a check `available >= amount`. This copies the Modern Treasury pattern.
- **Holds for 1+ hour builds.** TigerBeetle allows only one post per pending transfer. So do not reserve the full build up front and settle once. A safer pattern is "rolling holds": reserve a chunk (for example the cost of the next N AI calls). Post the real usage for each chunk. Then open the next hold. Stop the build cleanly when a new hold fails. Give every hold a timeout, so that a crashed worker does not lock credits forever. Run a sweeper that voids expired holds.
- **Idempotency keys.** Purchase grant: the Stripe PaymentIntent or Checkout Session id (not only the event id, because Stripe can send two Event objects for one change). Usage: `build_id + step_no` or the AI provider's request id. A retry of an AI call must reuse the same key.
- **Lots.** Store each grant as a lot with `source` (paid / promo / goodwill / refund-restore), `unit_cost_basis` (price paid per credit, 0 for free), `granted_at` and `expires_at`. The cost basis per lot lets finance see how much deferred revenue each spend releases.
- **Chargebacks.** On `charge.dispute.created`, void the unused part of the matching paid lot at once. If part of the lot is already spent, record a negative "debt" entry and block new builds until it is settled. Do not let an auto top-up run in the same flow (Lago pitfall).
- **Daily reconciliation.** Check these rules every night: every succeeded credit payment in Stripe has exactly one grant row; every refund and dispute has a reversal row; the sum of open holds equals the "held" clearing account; the "Stripe clearing" account nets to zero against payouts. This is the Stripe Ledger "clearing / completeness" idea at small scale.

### Gaps
- I did not read the Square "Books", Uber "LedgerStore" or Airbnb ledger write-ups in this pass. No claims from them are included.
- I did not confirm TigerBeetle's account flags for "debits must not exceed credits" from a fetched page, so the notes do not cite them.
- I found no public source on the best hold size for multi-hour AI jobs. The "rolling holds" pattern above is my design inference.

---

## 2. How usage-billing vendors model prepaid credits, burn-down, top-ups and auto-recharge

### Takeaway
All main vendors use the same core ideas: credit lots (blocks, grants, commits) with priority and expiry; a fixed spend order (priority, then soonest expiry, then other tie-breakers); threshold-based auto top-up; and a ledger of entries. Stripe Billing credits burn down at invoice time, not in real time (real-time burn-down was in private preview). So Manasites probably needs its own real-time ledger for spend control during builds, even if it uses Stripe for payments.

### Cited Findings

**Stripe Billing credits**
- A credit grant has a `priority` from 0 (highest) to 100 (lowest). The default is 50. Lower numbers apply first. If priorities are equal, grants with earlier `expires_at` apply first. Next, `promotional` grants apply before paid grants. Then effective date, then creation date. (accessed 2026-12-05) — [Stripe docs: billing credits](https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits); [Stripe API: credit grant](https://docs.stripe.com/api/billing/credit-grant)
- Credit grants apply only to subscription items with metered prices that report usage through Meters. In the current model, credits burn down when the billing period ends. A real-time burn-down version was in private preview. There is an endpoint to expire a grant early. (accessed 2026-12-05) — [Stripe docs: billing credits](https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits)
- Stripe has a docs page "Sell prepaid usage credits with Checkout" for Metronome-based credit purchases, and a page "How Metronome works with Stripe". (accessed 2026-12-05) — [Stripe docs: Metronome credit purchases](https://docs.stripe.com/payments/checkout/metronome-credit-purchases); [Stripe docs: how Metronome works with Stripe](https://docs.stripe.com/billing/how-metronome-works-with-stripe)
- Stripe completed its acquisition of Metronome. A third-party summary dates the close to 2026-01-14. — [Stripe newsroom](https://stripe.com/newsroom/news/stripe-completes-metronome-acquisition); [Sacra summary](https://sacra.com/chat/h/21143c1f-c31e-4f49-975a-acc76b3c36fb/)

**Orb**
- Credits sit in blocks. Each block has an amount and an optional expiry. Usage draws from "those expiring soonest ... first to minimize credit expiration". (accessed 2026-12-05) — [Orb docs: credit systems](https://docs.withorb.com/product-catalog/credit-systems.md)
- Auto top-ups fire when the balance falls to or below a threshold. They add a fixed amount at a set cost basis and can issue an invoice. By default the block list shows only unexpired, non-zero blocks. `include_all_blocks` adds expired and depleted blocks. (accessed 2026-12-05) — [Orb docs: prepurchase](https://docs.withorb.com/product-catalog/prepurchase); [Orb docs: credit systems](https://docs.withorb.com/product-catalog/credit-systems.md)

**Metronome**
- Prepaid commits and credits draw down before postpaid commits, even if the postpaid commit has a higher priority. Within one type, a lower priority number goes first. Tie-breakers: cost basis ($0 balances first), product and usage applicability, earlier `ending_before`, earlier `starting_on`, then number of contracts. Rollover commits go before prepaid commits and credits. (accessed 2026-12-05) — [Metronome: prioritization rules](https://docs.metronome.com/guides/pricing-packaging/apply-credits-and-commits/prioritization-rules)
- Metronome auto-recharge uses "prepaid balance thresholds". The threshold minimum is $5. The recharge target must be at least $10 above the threshold. ACH is not supported for auto-recharge (ACH is OK for one-off purchases). A discount on auto-recharge is in private beta. (accessed 2026-12-05) — [Metronome: prepaid balance thresholds](https://docs.metronome.com/guides/customers-billing/optimize-customer-experience/prepaid-balance-thresholds); [Metronome: auto-recharge options](https://docs.metronome.com/guides/customers-billing/optimize-customer-experience/auto-recharge-options)

**Lago (open source)**
- A Lago wallet tracks paid credits and granted (free) credits apart. A paid top-up creates an invoice, and the paid credits stay pending until the invoice is paid. Granted credits settle at once. (accessed 2026-12-05) — [Lago docs: top-up and void](https://docs.getlago.com/guide/wallet-and-prepaid-credits/wallet-top-up-and-void)
- Recurring top-ups trigger on an interval or on a threshold. "Fixed" adds a set amount. "Target" adds whatever brings the balance back to a set level. Recurring top-ups need Lago's premium licence. (accessed 2026-12-05) — [Lago docs](https://docs.getlago.com/guide/wallet-and-prepaid-credits/wallet-top-up-and-void); [Lago changelog](https://getlago.com/changelog/recurring-wallet-top-ups)

**OpenMeter (open source; now also documented by Kong)**
- Grants have a priority (0–255; current docs say a lower number burns first). For equal priority, the grant closest to expiry burns first, then the oldest grant. An expired or voided grant loses its remaining balance. Rollover uses min and max rollover amounts. Older OpenMeter pages describe the priority direction the other way, so check the version. (accessed 2026-12-05) — [OpenMeter docs: grants](https://openmeter.io/docs/billing/entitlements/grant); [Kong docs: consumption and expiration](https://developer.konghq.com/metering-and-billing/credits/consumption-and-expiration/); [OpenMeter launch-week blog](https://openmeter.io/blog/launchweek-2-02-balances-grants-and-rollovers)

### Inferences
- **Concepts to copy:** (1) lots with priority + expiry + cost basis; (2) spend order "priority, then soonest expiry, then oldest"; (3) a ledger entry for every change, including expiry and voids; (4) a threshold auto top-up with a "fixed" or "target" amount; (5) paid credits stay "pending" until payment succeeds.
- **Spend order choice.** Vendors differ on paid vs promotional order. Stripe and Metronome spend promotional / $0-cost credits first at equal priority. Anthropic spends the earliest-expiring credits first (section 6). Spending free credits first is customer-friendly and also lowers refund exposure on paid credits. Spending soonest-expiring first lowers complaints about lost credits.
- **Stripe Billing credits are not a real-time gate.** Because burn-down happens at period end, Manasites cannot use them to stop a build when the balance hits zero. Use Stripe Checkout / PaymentIntents for purchases and an in-house ledger for real-time spend.
- **Auto-recharge safety:** set a minimum threshold and a minimum gap (Metronome uses $5 and $10). Add a daily or monthly cap and a failure stop. Turn auto-recharge off during refunds and disputes.

### Gaps
- I did not confirm whether Stripe's real-time credit burn-down left private preview by 2026-12-05.
- I did not read Orb's full auto top-up API fields.

---

## 3. Accounting: deferred revenue, breakage and expiry (US GAAP ASC 606 / IFRS 15)

### Takeaway
Cash for prepaid credits is a contract liability (deferred revenue). It becomes revenue when the customer uses credits. Expected unused credits ("breakage") can become revenue in step with usage only if the company can estimate it reliably. A new company with no history usually waits until use is "remote" (often the expiry date). If unclaimed-property law makes you send unused balances to a state, those balances stay a liability, not revenue.

### Cited Findings
- A prepayment for AI tokens or credits "is a contract liability (i.e., deferred revenue) and not yet revenue". "The revenue recognition trigger is consumption, not purchase." (Aprio, 2026-07-10) — [Aprio: revenue recognition for AI companies](https://www.aprio.com/insights-events/revenue-recognition-for-ai-companies-asc-606-tokens-tax-ins-article-tech/)
- Breakage applies "to any situations where a reporting entity receives prepayments for future goods or services", not only to gift cards or loyalty programs. (accessed 2026-12-05) — [PwC Viewpoint 7.4: unexercised rights](https://viewpoint.pwc.com/dt/us/en/pwc/accounting_guides/revenue_from_contrac/revenue_from_contrac_US/chapter_7_options_to_US/74unexercised_rights_US.html)
- If the entity expects breakage (ASC 606-10-55-48), it recognizes expected breakage in proportion to the customer's pattern of use. Example: after 50% of rights are used, 50% of expected breakage is revenue. The estimate is updated each period through the contract liability. (accessed 2026-12-05) — [PwC Viewpoint 7.4](https://viewpoint.pwc.com/dt/us/en/pwc/accounting_guides/revenue_from_contrac/revenue_from_contrac_US/chapter_7_options_to_US/74unexercised_rights_US.html)
- If the entity does not expect to be entitled to breakage, it recognizes the breakage "when the likelihood of the customer exercising its remaining rights becomes remote". Breakage estimates follow the constraint rules in ASC 606-10-32-11 to 32-13. (accessed 2026-12-05) — [Deloitte Roadmap 8.8: breakage](https://dart.deloitte.com/USDART/home/codification/revenue/asc606-10/roadmap-revenue-recognition/chapter-8-step-5-determine-when/8-8-customers-unexercised-rights-breakage)
- If law requires the entity to remit unused amounts to a government (unclaimed property), it records a liability, not revenue (ASC 606-10-55-49). (accessed 2026-12-05) — [Deloitte Roadmap 8.8](https://dart.deloitte.com/USDART/home/codification/revenue/asc606-10/roadmap-revenue-recognition/chapter-8-step-5-determine-when/8-8-customers-unexercised-rights-breakage); [PwC Viewpoint 7.4](https://viewpoint.pwc.com/dt/us/en/pwc/accounting_guides/revenue_from_contrac/revenue_from_contrac_US/chapter_7_options_to_US/74unexercised_rights_US.html)
- For a portfolio of similar rights that do not expire, revenue for expected unused options is recognized in proportion to the pattern of use across the portfolio. (accessed 2026-12-05) — [Deloitte Roadmap 11.10](https://dart.deloitte.com/USDART/home/codification/revenue/asc606-10/roadmap-revenue-recognition/chapter-11-customer-options-for-additional/11-10-recognition-revenue-related-options)
- Aprio says young AI companies without usage history often use the conservative "remote" method. It also says "A company may not recognize breakage as revenue if the unredeemed amount is subject to escheatment." (2026-07-10) — [Aprio](https://www.aprio.com/insights-events/revenue-recognition-for-ai-companies-asc-606-tokens-tax-ins-article-tech/)
- Tax side (US): under IRC §451, tax deferral of advance payments is generally limited to one year, and GAAP deferral does not carry to the tax return by itself. In states that tax SaaS or digital services, the token sale itself may be subject to sales tax. (Aprio, 2026-07-10) — [Aprio](https://www.aprio.com/insights-events/revenue-recognition-for-ai-companies-asc-606-tokens-tax-ins-article-tech/)

### Inferences
- **Practical book-keeping for a small company:**
  1. On purchase: debit Cash (or Stripe receivable), credit Deferred revenue for the net price. Record Stripe fees as an expense.
  2. On use: move the used amount from Deferred revenue to Revenue, at the lot's cost basis per credit.
  3. On expiry: move the expired lot's remaining cost basis to Revenue (breakage), unless the balance may be escheatable, in which case keep it as a liability.
  4. On refund or chargeback: reverse the unused part from Deferred revenue to Cash / dispute loss.
- **Expiry helps accounting.** A clear expiry date gives a clean "remote" date for breakage. Without expiry, breakage needs a reliable estimate from history, which a new company does not have.
- **Bonus credits (for example "pay $100, get 110 credits").** Treat all credits in the pack as one contract. The per-credit cost basis is the price divided by all credits (100/110). Free sign-up credits with no purchase are not revenue. Their AI cost is an expense (often marketing). An accountant must confirm this treatment. I found no sourced guidance specific to bonus credits in this pass.
- **Store cost basis per lot in the ledger** (section 1). Then the monthly revenue report is a SQL sum of usage and expiry entries times cost basis.
- IFRS 15 has the same breakage model (IFRS 15 B44–B47), but I did not fetch an IFRS source in this pass (see Gaps).

### Gaps
- I did not fetch IFRS 15 paragraphs B44–B47 or a Big-4 IFRS summary. The IFRS statement above is from background knowledge and needs a source.
- I found no Big-4 source specific to bonus or free promotional credits in AI usage packs.
- Tax treatment outside the US (EU VAT on prepaid "vouchers" vs services, UK VAT) was not researched. EU VAT voucher rules (single-purpose vs multi-purpose vouchers) may matter. An accountant must confirm.

---

## 4. US legal limits: CARD Act / Regulation E, state gift-card laws, unclaimed property, FinCEN and money transmission

### Takeaway
The federal gift-card rules (Reg E §1005.20) cover cards or codes sold "primarily for personal, family, or household purposes". They exclude reloadable products not marketed as gifts, loyalty/promotional cards and products not marketed to the general public. Business-purpose, reloadable, non-gift AI credits are probably outside the rule, but a lawyer must confirm. State gift-card laws (for example California) and unclaimed-property laws are the bigger open risks. FinCEN excludes closed-loop prepaid access up to $2,000 per day. State money-transmission laws usually exempt closed-loop stored value that only the issuer redeems for its own goods or services. Do not allow cash-out, transfers between users, or spending at third parties.

### Cited Findings

**Federal gift-card rules (CARD Act, Reg E 12 CFR 1005.20)**
- "Gift certificate" and "store gift card" mean a card, code or other device issued on a prepaid basis "primarily for personal, family, or household purposes", in a specified amount, redeemable at a single merchant or affiliated group. A store gift card may be reloadable. (current regulation, accessed 2026-12-05) — [CFPB: 12 CFR 1005.20](https://www.consumerfinance.gov/rules-policy/regulations/1005/20/)
- Exclusions in §1005.20(b) include: (b)(2) "Reloadable and not marketed or labeled as a gift card or gift certificate"; (b)(3) loyalty, award or promotional gift cards; (b)(4) cards not marketed to the general public; (b)(5) paper-only; (b)(6) admission to events or venues. "Marketed or labeled" covers "directly or indirectly offering, advertising, or otherwise suggesting the potential use of a card" as a gift. — [CFPB: 12 CFR 1005.20](https://www.consumerfinance.gov/rules-policy/regulations/1005/20/)
- If the rule applies: funds may not expire earlier than five years after issuance or last load. Dormancy or inactivity fees need one year of no activity, clear disclosure on the card, and a limit of one fee per month. — [CFPB: 12 CFR 1005.20(d), (e)](https://www.consumerfinance.gov/rules-policy/regulations/1005/20/)
- Promotional cards that fall within the rule's scope must show on the front that they are issued for loyalty, award or promotional purposes, and must show the expiry date. Fees must be disclosed. — [CFPB: 12 CFR 1005.20(a)(4)(iii)](https://www.consumerfinance.gov/rules-policy/regulations/1005/20/)

**State gift-card law (example: California)**
- California Civil Code §1749.5 makes it unlawful to sell a gift certificate with an expiration date. A certificate sold without one is valid until redeemed. — [California Civil Code §1749.5](https://california.public.law/codes/ca_civ_code_section_1749.5)
- The cash-redemption threshold was $10. SB 22 (chaptered 2025, Chapter 207) appears to raise it to $15. SB 22 has a clause tied to 2026-04-01. I could not confirm the current text. — [LegiScan: CA SB 22 (2025)](https://legiscan.com/CA/text/SB22/2025)

**Unclaimed property (escheat)**
- Aprio: "Whether prepaid AI tokens are subject to escheat is a genuinely open question." The key test is "whether a token is a stored value instrument or simply consideration paid under a service contract". Some states treat prepaid service credits differently from cash-equivalent instruments. (2026-07-10) — [Aprio](https://www.aprio.com/insights-events/revenue-recognition-for-ai-companies-asc-606-tokens-tax-ins-article-tech/)
- Customer credit balances are a common reportable property type. Dormancy is commonly three to five years. (accessed 2026-12-05) — [Sovos: unclaimed property](https://sovos.com/taxapedia/?p=49); [Crowe: 10 answers on unclaimed property](https://www.crowe.com/insights/10-answers-to-common-unclaimed-property-law-questions)
- Unclaimed-property audits commonly look back 10 report years. — [Deloitte: unclaimed property compliance (PDF)](https://www2.deloitte.com/content/dam/Deloitte/us/Documents/Tax/us-tax-abandoned-unclaimed-property-compliance.pdf)

**FinCEN prepaid access**
- FinCEN's 2011 prepaid access final rule excludes closed-loop prepaid access from the "prepaid program" definition if no more than $2,000 can be associated with the device on any day. Closed loop means access to funds usable only for goods or services from a defined merchant or location (or set of locations). (Federal Register 2011-07-29) — [FinCEN news release](https://www.fincen.gov/news/news-releases/fincen-issues-prepaid-access-final-rule); [Federal Register 2011-19116](https://www.federalregister.gov/documents/2011/07/29/2011-19116/bank-secrecy-act-regulations-definitions-and-other-regulations-relating-to-prepaid-access)
- FinCEN's FAQ says arrangements giving closed-loop prepaid access to funds of $2,000 or less are excluded, and refunds required by state law are de minimis and do not lose the exclusion. (FAQ, 2016) — [FinCEN FAQ on prepaid access](https://www.fincen.gov/resources/statutes-regulations/guidance/frequently-asked-questions-regarding-prepaid-access)

**State money transmission**
- State versions of the Money Transmission Modernization Act define "closed loop stored value" as stored value "redeemable by the issuer only for goods or services provided by the issuer or its affiliate or franchisees", and exempt it. (Texas bill text; Minnesota statute 53B) — [Texas SB 895 (88R)](https://capitol.texas.gov/tlodocs/88R/billtext/html/SB00895H.htm); [Minnesota Statutes ch. 53B](https://www.revisor.mn.gov/statutes/cite/53B/full)
- California's DFPI reads the closed-loop exemption narrowly: the issuer or its affiliate must provide the goods or services. A "network credit" failed the test. — [California DFPI opinion letter: stored value](https://dfpi.ca.gov/rules-enforcement/laws-and-regulations/opinion-letters-by-law-subject/opinion-letter-stored-value)

### Inferences
- **Federal gift-card rule.** Manasites credits are bought mostly by businesses for business use, are reloadable and are not marketed as gifts. So they probably fall outside §1005.20 by the "primarily for personal, family, or household purposes" test and the (b)(2) exclusion. To keep this position: do not offer "gift credits", gift codes or "send credits to a friend". Do not use the word "gift". **A US lawyer must confirm.**
- **State gift-card laws.** Some state laws define "gift certificate" broadly. A "no expiry" state rule could reach consumer-bought credits. The risk is lower if credits are sold to businesses, are not called gift certificates, and are part of a service contract. **A US lawyer must confirm for CA and other key states.**
- **Unclaimed property.** If unused paid credits could be escheatable, an expiry clause may not stop a state claim, and breakage revenue would not be allowed. A practical defence is to keep a clean record per lot (owner, purchase date, last activity) so that you can report if needed. **Get an unclaimed-property specialist's view before you book breakage revenue.**
- **FinCEN and money transmission.** Manasites credits are closed loop if they: (1) work only for Manasites' own services; (2) cannot be cashed out (except refunds required by law); (3) cannot move between unrelated users; (4) cannot pay third parties. Keep a per-account cap well under $2,000 per day, or confirm with counsel that the cap does not matter for a service-credit balance. Features to avoid: user-to-user transfers, paying for third-party goods (for example domains or apps sold by other merchants) with credits, and cash withdrawal.

### Gaps
- I did not read the 31 CFR 1010.100(ww) text directly. I did not confirm whether the $2,000 figure changed after 2016.
- I did not check other states' gift-card laws (for example New York, Washington, Massachusetts) or which states exempt business-to-business credits.
- I found no regulator or court decision that says whether SaaS usage credits are "gift certificates" or "stored value".
- I did not confirm which MTMA bills are now in force in each state.

---

## 5. EU and UK consumer law: right of withdrawal, the waiver at checkout, unfair terms on expiry, refunds

### Takeaway
EU and UK consumer law applies when the buyer is a consumer (a person not acting for a business). For digital content, the trader can end the 14-day withdrawal right once supply starts, if the consumer gives express consent and acknowledgement and the trader confirms both on a durable medium. On 2026-07-09 the CJEU held that a dynamic, user-adaptive streaming offer is a "digital service", not "digital content". For a digital service the trader cannot exclude withdrawal, and a consumer who withdraws pays only for what they used. An AI build service is likely a "digital service". So EU consumers who withdraw within 14 days would likely get the unused part back. Long or harsh expiry and forfeiture clauses face unfair-terms risk, especially in Germany.

### Cited Findings

**EU Consumer Rights Directive 2011/83/EU (as amended by Omnibus Directive 2019/2161, in application from 2022-05-28)**
- Article 16(m): no withdrawal right for "contracts for the supply of digital content which is not supplied on a tangible medium if the performance has begun". Where the consumer must pay, this needs prior express consent, an acknowledgement that the right is lost, and the trader's confirmation. Article 8(7) requires the confirmation "on a durable medium", including "the consumer's prior express consent and acknowledgment in accordance with point (m) of Article 16". (consolidated text 2022-05-28) — [EUR-Lex: Directive 2011/83/EU consolidated](https://eur-lex.europa.eu/eli/dir/2011/83/2022-05-28/eng); [EUR-Lex: Directive 2019/2161](https://eur-lex.europa.eu/eli/dir/2019/2161/oj/eng)
- Article 16(a): for service contracts, withdrawal ends only "after the service has been fully performed", and where the consumer must pay, "only if the performance has begun with the consumer's prior express consent". — [EUR-Lex: Directive 2011/83/EU consolidated](https://eur-lex.europa.eu/eli/dir/2011/83/2022-05-28/eng)
- Article 14(3): if the consumer asked the service to start during the withdrawal period and then withdraws, the consumer pays "an amount which is in proportion to what has been provided". — [EUR-Lex: Directive 2011/83/EU consolidated](https://eur-lex.europa.eu/eli/dir/2011/83/2022-05-28/eng)
- The amended Article 2 defines "digital content" and "digital service" by reference to Directive 2019/770. Omnibus Recital 30 describes digital services as needing ongoing trader involvement (for example cloud storage, word-processing tools, social media). — [William Fry: Sky Austria commentary](https://www.williamfry.com/knowledge/world-consumer-rights-day-part-2-reshaping-online-subscription-rights-the-sky-austria-case/)

**CJEU, Case C-234/25 Sky Österreich Fernsehen (judgment 2026-07-09)**
- A streaming offer is a "digital service", not "digital content", "where the offering is of a dynamic nature which goes beyond the mere stable and, as the case may be, continuous provision of specific content". This is so in particular where the offer "is designed to adapt to the consumer's individual behaviour". The test is "the degree of the provider's involvement during the supply". (CJEU press release 97/26, 2026-07-09) — [CURIA press release No 97/26](https://curia.europa.eu/site/upload/docs/application/pdf/2026-07/cp260097en.pdf)
- "Consequently, the right of withdrawal cannot be excluded". A customer who withdraws after asking for early start "must pay appropriate compensation", calculated "in principle ... on the basis of the period of use but may also, where appropriate, be calculated on the basis of the economic value of the content viewed". (2026-07-09) — [CURIA press release No 97/26](https://curia.europa.eu/site/upload/docs/application/pdf/2026-07/cp260097en.pdf); [Covington Inside Privacy summary](https://www.insideprivacy.com/consumer-protection/cjeu-decides-when-streaming-subscriptions-are-subject-to-the-right-of-withdrawal/)

**EU CPC Network: Key Principles on in-game virtual currencies (2025-03-21)**
- The principles cover virtual currencies bought with real money. They are not legally binding, but they show how EU consumer authorities will read the law. They ask for clear pricing (including real-money prices) and say traders should avoid hiding costs or forcing consumers to buy unwanted currency. — [European Commission: CPC key principles document](https://commission.europa.eu/document/8af13e88-6540-436c-b137-9853e7fe866a_en); [Reed Smith Q&A (2025-03)](https://www.reedsmith.com/articles/qas-on-the-eu-consumer-protection-authorities-joint-guidance-paper/)
- Per Reed Smith's summary, the CPC Network says consumers cannot waive the withdrawal right for these purchases, but the right lapses once the currency is used during the withdrawal period. The Commission held a stakeholder workshop on the principles on 2025-06-03. — [Reed Smith Q&A](https://www.reedsmith.com/articles/qas-on-the-eu-consumer-protection-authorities-joint-guidance-paper/); [European Commission news 2025-06-03](https://commission.europa.eu/news-and-media/news/european-commission-hosts-stakeholders-talks-application-cpc-networks-key-principles-games-virtual-2025-06-03_en)

**Unfair terms on expiry and forfeiture (Germany as the strictest example)**
- Germany's Federal Court of Justice (BGH) held (reported April 2026) that a Netflix standard term making cancellation effective only after a prepaid voucher balance is used up unreasonably disadvantages consumers under §307 BGB. Law firms say clauses that cut off remaining amounts with no use or fair compensation will face strict review. (secondary sources; I did not read the judgment) — [MTR Legal](https://www.mtrlegal.com/en/bgh-rules-netflix-cancellation-with-voucher-credit-as-invalid/); [Jura Online (2026-04-29)](https://jura-online.de/blog/2026/04/29/kuendigung-erst-bei-aufgebrauchtem-guthaben-bgh-erklaert-netflix-klausel-fuer-unwirksam/)
- A German consumer site reports that courts have held that prepaid mobile providers may not limit the validity of prepaid credit, because keeping unused money with no counter-performance unreasonably disadvantages the customer. (secondary) — [teltarif.de](https://teltarif.de/prepaid/guthaben/gueltigkeit.html)

**UK**
- Consumer Contracts Regulations 2013, reg 37 (digital content not on a tangible medium): the consumer loses the right to cancel if supply begins after the consumer gives express consent and acknowledges that the right will be lost. If consent or acknowledgement is missing, or the trader did not send the required confirmation (reg 12(5) or 16(3)), the consumer pays nothing for the content supplied in the cancellation period (reg 37(4)). (current text, accessed 2026-12-05) — [legislation.gov.uk: reg 37](https://www.legislation.gov.uk/uksi/2013/3134/regulation/37)
- The explanatory note says regs 36 and 37 end the right to cancel when a service or digital content is supplied in the cancellation period, if the consumer acknowledged this. Lewis Silkin notes that, unlike services, the consumer fully loses the right to cancel once download or streaming of digital content starts. — [legislation.gov.uk: explanatory note](https://www.legislation.gov.uk/uksi/2013/3134/note); [Lewis Silkin (2024-08-14)](https://www.lewissilkin.com/insights/2024/08/14/digital-commerce-creative-101-ticking-the-boxes-when-selling-to-consumers)
- DMCC Act 2024 subscription-contracts regime: after the 2026-04-02 consultation response, the UK government expects it in spring 2027 (moved from autumn 2026). Some later commentary says January 2027, which I could not confirm. The regime keeps the 14-day initial cooling-off period, adds a 14-day cooling-off on auto-renewals, and needs renewal reminders. — [Hogan Lovells](https://www.hoganlovells.com/en/publications/uk-subscription-law-shakeup-new-rules-pushed-to-autumn-2026); [Osborne Clarke](https://www.osborneclarke.com/insights/uk-digital-markets-competition-and-consumers-act-subscription-contracts-regime-take-shape); [DWF (2026-10)](https://dwfgroup.com/en/news-and-insights/insights/2026/10/dmcca-subscription-contracts-regime-preparing-for-the-new-restrictions); [Lewis Silkin](https://www.lewissilkin.com/passle/102o14n)

### Inferences
- **B2B vs B2C.** These rules protect consumers. If Manasites sells only to businesses (store owners acting for their business), the withdrawal rules do not apply to those sales. A checkbox "I am buying for my business" helps, but the real facts decide. A sole trader building a shop for their business is usually not a consumer. **An EU/UK lawyer must confirm.**
- **Is an AI build a "digital service"?** A build that runs for an hour, calls AI models, and adapts to the user's prompts has a high degree of provider involvement. Under the C-234/25 test it is probably a digital service. Then the Art. 16(m) "waiver" does not work. The consumer keeps the 14-day right and pays only for what they used.
- **Practical EU/UK consumer flow:**
  1. At checkout, show an unticked box: "I ask Manasites to start supplying my credits now, during the 14-day withdrawal period. I understand that if I withdraw, I pay for the credits I have already used, and that I lose the right to withdraw once all credits are used."
  2. Send a confirmation email (durable medium) that repeats this consent and acknowledgement.
  3. If a consumer withdraws within 14 days, refund the unused paid credits. Keep the value of credits already used. The per-lot ledger makes this one query.
- **Expiry for EU consumers.** A 12-month expiry is common (section 7), but German case law is hostile to forfeiting prepaid balances with no counter-performance. Lower-risk options: no expiry for paid credits for consumers, a long expiry with email reminders, or a refund of unused paid credits on request after expiry. Promotional credits can expire freely, because the customer paid nothing. **A lawyer in the key markets must confirm.**
- **UK auto-recharge.** A threshold auto top-up might be a "subscription contract" under the DMCC regime when it starts (expected 2027). Plan for reminder notices, easy cancellation and a cooling-off on renewals. **A UK lawyer must confirm whether auto-recharge counts.**
- **Price display.** Following the CPC principles, show the real-money price next to every credit amount (for example "1,000 credits = $10"), and do not force odd pack sizes that leave unusable remainders.

### Gaps
- I did not read the full C-234/25 judgment, only the official press release. Its application to AI generation tools is my inference.
- I did not fetch the full text of UK CCR reg 36 (services). The "proportionate amount" rule for UK services is not confirmed from the primary text in these notes.
- I did not fetch the full CPC key-principles PDF. The withdrawal point comes from Reed Smith's summary.
- I did not research EU VAT voucher rules, the Digital Content Directive 2019/770 conformity rules, or UK CMA unfair-terms guidance (CMA37) on prepayment forfeiture.

---

## 6. India, Bangladesh and other country-specific card or prepaid rules

### Takeaway
For Indian cards, recurring or off-session charges (such as auto-recharge) need an RBI e-mandate. Mandate registration needs additional factor authentication (AFA). Later debits up to ₹15,000 can run without AFA. Japan's prepaid rules push AI companies to a six-month expiry there. Anthropic gives no expiry in Canada and Taiwan. I found nothing relevant about Bangladesh.

### Cited Findings
- RBI raised the AFA-free limit for recurring transactions from ₹5,000 to ₹15,000 per transaction (circular 2022-06-16). A circular of 2023-12-12 (RBI/2023-2024/88) restates the ₹15,000 rule for later recurring transactions, with conditions. — [RBI notification Id 12341 (2022)](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12341); [RBI notification Id 12570 (2023)](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12570)
- AFA is mandatory to register a card mandate, and the maximum mandate registration limit is ₹15,000 (Razorpay, secondary). — [Razorpay docs: recurring payments](https://razorpay.com/docs/announcements/rbi-card-mandate-guidelines/recurring-payments.md)
- A 2026-04-21 report says RBI consolidated the framework: ₹15,000 without OTP for recurring payments; insurance, mutual fund and credit-card bill payments up to ₹1 lakh. (secondary; not checked against RBI) — [Business Today (2026-04-21)](https://www.businesstoday.in/personal-finance/news/story/rbi-caps-recurring-payments-at-rs15000-without-otp-under-new-e-mandate-framework-526759-2026-04-21)
- Japan's Payment Services Act regulates prepaid payment instruments (registration, information duties and security deposits). The enforcement order sets six months from issuance as the period linked to the Article 4(ii) exemption. (Cabinet Order, 2024 consolidated version) — [Japanese Law Translation: Payment Services Act](https://www.japaneselawtranslation.go.jp/en/laws/view/4477/en); [Japanese Law Translation: Enforcement Order](https://www.japaneselawtranslation.go.jp/ja/laws/view/5204/en)
- OpenAI: in Japan only, credits issued on or after 2026-11-13 expire 180 days after purchase or issuance. (terms updated 2026-11-12) — [OpenAI Service Credit Terms](https://openai.com/policies/service-credit-terms/)
- Anthropic (consumer credit terms, effective 2026-11-06): in Japan, credits bought on or after 2026-09-10 expire after six months; in Canada and Taiwan, credits do not expire. — [Anthropic Consumer Credit Terms](https://www.anthropic.com/legal/consumer-credit-terms)

### Inferences
- **Auto-recharge on Indian cards.** The first charge or mandate setup needs AFA (3-D Secure). Later automatic top-ups up to ₹15,000 can run off-session under the mandate. Stripe handles e-mandates for Indian cards, but I did not read Stripe's India docs (see Gaps). Design auto-recharge so that a failed or declined Indian off-session charge falls back to an on-session payment request.
- **Japan.** Both large AI companies chose ≤6-month expiry in Japan, which matches the six-month exemption period. If Manasites sells to Japanese consumers, copy this or get local advice.
- **Canada and Taiwan.** Anthropic's "no expiry" carve-out suggests local laws limit expiry on prepaid value there. A simple global rule could be: no expiry for paid credits in markets that ban it, with a country table in the terms.

### Gaps
- I did not read Stripe's own India e-mandate docs (pre-debit notice timing, variable-amount mandates, how Stripe handles threshold top-ups).
- I did not confirm the 2026 consolidated RBI framework against an RBI primary document.
- I did not confirm the Japanese deposit amount or threshold, or the exact Canadian provincial and Taiwanese rules.
- I found no Bangladesh-specific rule that affects buying SaaS credits through Stripe. Bangladesh cards often have tight limits on international transactions, but I did not research or source this.

---

## 7. Typical terms-of-service wording AI companies use for credits

### Takeaway
Large AI companies use the same set of clauses: credits are not money and have no cash value; they are non-refundable "except where required by law"; they are non-transferable; they expire 12 months after purchase (shorter in Japan, none in some countries); the earliest-expiring credits are used first; promotional credits expire as stated; credits end when the account closes; auto-reload is a recurring card authorization until the user opts out.

### Cited Findings

**OpenAI Service Credit Terms (updated 2026-11-12)**
- "Service Credits are not legal tender or currency." Credits are "not redeemable, refundable, or exchangeable for any sum of money or monetary value (except where required by law)" and "have no equivalent value in fiat currency". — [OpenAI Service Credit Terms](https://openai.com/policies/service-credit-terms/)
- Credits expire "one year after the date of purchase or issuance if not used, unless otherwise specified at the time of purchase". "Service Credits are not refundable except where required by law." "All sales of Services, including sales of prepaid Services, are final." — [OpenAI Service Credit Terms](https://openai.com/policies/service-credit-terms/)
- "Service Credits are non-transferable". OpenAI does "not recognize any purported transfers, sales, gifts, or trades of Service Credits". "Your Service Credit balance is not a bank account, digital wallet, stored value account, or other payment device." Promo credits are not applied against transaction taxes. — [OpenAI Service Credit Terms](https://openai.com/policies/service-credit-terms/)
- OpenAI's help center says refunds of unused credits may happen for a verified billing error, confirmed unauthorized activity, or a confirmed OpenAI service failure or wrong account restriction. (accessed 2026-12-05) — [OpenAI help: prepaid billing](https://help.openai.com/en/articles/8264644-how-does-prepaid-billing-work)

**Anthropic**
- Consumer Credit Terms (effective 2026-11-06): credits "are non-refundable, except where applicable law requires a refund or in cases of fraud". Usage Credits bought on or after 2026-12-07 "expire 12 months after the date of purchase". Earlier purchases do not expire. "Anthropic will notify you by email before Usage Credits expire." "Credits with the earliest expiration date are used first." "You may not transfer or sell Credits." "Credits are not legal tender or currency of any kind and have no cash value." "Credits will also automatically expire if you close your Anthropic account". — [Anthropic Consumer Credit Terms](https://www.anthropic.com/legal/consumer-credit-terms)
- The auto-reload ("Balance Maintenance Service") clause: "you authorize Anthropic to charge the payment method designated in your account on a recurring basis" "until you opt out of the Balance Maintenance Service". — [Anthropic Consumer Credit Terms](https://www.anthropic.com/legal/consumer-credit-terms)
- Commercial Credit Terms: credits (Usage, Promotional and others) "are non-refundable". Usage Credits "expire one calendar year from the date Anthropic sends the Confirmation Notice or otherwise issues the Credits". The API help center says purchased credits expire one year from purchase, the expiry cannot be extended, and all credit purchases are non-refundable. (accessed 2026-12-05) — [Anthropic Credit Terms](https://www.anthropic.com/legal/credit-terms); [Claude help: paying for API usage](https://support.claude.com/en/articles/8977456-how-do-i-pay-for-my-api-usage)

**Lovable**
- Credits are non-refundable, not redeemable for cash, earn no interest and have no cash or stored-value equivalent. The terms say free credits lapse at the end of each monthly cycle and paid credits lapse 12 months after purchase. The pricing page gives different windows (plan credits expire two months after issue; top-ups last 12 months). The two pages conflict. (accessed 2026-12-05) — [Lovable terms](https://lovable.dev/terms); [Lovable pricing](https://lovable.dev/pricing)

### Inferences
- **Draft clause pattern for Manasites** (for a lawyer to adapt; not legal advice):
  1. "Credits are a prepaid right to use Manasites services. Credits are not money, have no cash value, and are not a bank account, stored-value account or payment instrument."
  2. "Credits are non-refundable, except where the law requires a refund, in case of a billing error that we confirm, or as stated in the withdrawal section for consumers."
  3. "You cannot transfer, sell or gift credits. Credits work only in your Manasites account and only for Manasites services."
  4. "Paid credits expire [12] months after purchase, except where local law does not allow expiry [country list]. We will email you before paid credits expire. Promotional credits expire on the date shown when we grant them."
  5. "We use promotional credits first, then the credits with the earliest expiry date."
  6. "If you close your account, unused credits end [unless the law requires a refund]."
  7. Auto-recharge: "If you turn on auto-recharge, you authorize us to charge your saved payment method [amount] each time your balance falls below [threshold], up to [cap] per [month], until you turn it off."
  8. A separate consumer section (EU/UK) with the withdrawal right and the "start now" consent text from section 5.
- **Avoid copying "non-refundable" with no exception.** OpenAI and Anthropic both add "except where required by law". In the EU/UK this matters because of the withdrawal right and unfair-terms law.
- **Trend:** Anthropic's consumer terms moved from "no expiry" to "12 months for purchases from 2026-12-07", with email notice and country exceptions. This mix (expiry + notice + country carve-outs) is the current market pattern.

### Gaps
- I did not find credit terms for Replit or Cursor in this pass.
- I did not check whether OpenAI or Anthropic EU/UK consumer terms add separate withdrawal-right text for credits. Anthropic's consumer credit terms page has none.

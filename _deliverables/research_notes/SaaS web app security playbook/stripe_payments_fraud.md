# Stripe payment security and payment fraud for a small SaaS (prepaid credits, subscriptions, saved cards, off-session auto-recharge, refunds, disputes)

Research date: 2026-12-06. Stripe documentation pages were read on that date (their code samples show API version `2026-11-18.preview`). Each incident has a date. Source quality is marked where it is weak (vendor blog, second-hand report, search snippet only).

Format of the rules: **DO / DON'T** — what to do — why — source.

---

## 1. Webhooks: signature verification, raw body handling, replay protection, idempotent event handling, out-of-order events, what breaks in practice

### Takeaway
A webhook endpoint is a public URL that can grant paid value, so it must verify the `v1` HMAC signature on the raw body, reject old timestamps, and treat each event as "at least once, in any order". Most real failures are not attacks. They are body-parsing bugs, the wrong `whsec_` secret, two code paths that both grant value, and handlers that are not atomic.

### Cited Findings

**Signature and raw body**
- DO verify each event with the official library (`constructEvent` / `parse_event_notification`) with three inputs: raw body, `Stripe-Signature` header, endpoint secret. Stripe: "Without verification, an attacker could send fake webhook events to your endpoint to trigger actions like fulfilling orders, granting account access, or modifying records." — [Stripe webhooks doc](https://docs.stripe.com/webhooks)
- DO use both protections that Stripe names: signature verification AND an IP allowlist of Stripe's webhook IP addresses. — [Stripe webhooks doc](https://docs.stripe.com/webhooks)
- DON'T let a framework parse the body before verification. "Any manipulation to the raw body of the request causes the verification to fail." Frameworks break it "by reordering keys, stripping whitespace, converting to JSON, or changing encoding". — [Stripe manage webhook endpoints](https://docs.stripe.com/events/manage-webhook-endpoints)
- DO put the webhook route before `app.use(express.json())` in Express. In Next.js Pages Router, disable `bodyParser` and read the buffer. In AWS API Gateway + Lambda, add a body mapping template to get `rawBody`. — [Stripe manage webhook endpoints](https://docs.stripe.com/events/manage-webhook-endpoints)
- DO check the secret first when verification fails. "The most common cause is using the wrong endpoint secret." The Stripe CLI secret and the Dashboard endpoint secret are different, and both start with `whsec_`. Each endpoint has its own secret, and test and live modes have different secrets. — [Stripe manage webhook endpoints](https://docs.stripe.com/events/manage-webhook-endpoints); [Stripe webhooks doc](https://docs.stripe.com/webhooks)
- DON'T trust the `secret`, `destination` or `payload` entries in the `Stripe-Signature` header. They are unsigned debug data. "An attacker can construct debug values that match a forged request." Only `t` and `v1` count. Ignore `v0` and other schemes to prevent downgrade attacks. — [Stripe webhooks doc](https://docs.stripe.com/webhooks)
- DO write header parsing that accepts unknown entries, any order, and more than one `v1` value (there are several during a secret roll). — [Stripe webhooks doc](https://docs.stripe.com/webhooks)
- DO use a constant-time compare if you verify by hand (HMAC-SHA256 over `timestamp + "." + raw body`). — [Stripe webhooks doc](https://docs.stripe.com/webhooks)
- DO exempt only the webhook route from CSRF checks (Rails, Django). — [Stripe webhooks doc](https://docs.stripe.com/webhooks)
- DO use HTTPS with a valid certificate. Stripe supports only TLS 1.2 and 1.3. A 3xx redirect response counts as a failed delivery. — [Stripe webhooks doc](https://docs.stripe.com/webhooks)

**Replay protection**
- DO keep the timestamp tolerance. Stripe libraries use a default of 5 minutes. "Don't use a tolerance value of `0`. Using a tolerance value of `0` disables the recency check entirely." Keep the server clock in sync with NTP. — [Stripe webhooks doc](https://docs.stripe.com/webhooks)
- Fact: each retry gets a new timestamp and signature, so a legitimate retry always passes the tolerance check. — [Stripe webhooks doc](https://docs.stripe.com/webhooks)
- DO roll the endpoint secret "periodically, or when you suspect a compromised secret". The old secret can stay valid for up to 7 days, and Stripe then sends one signature per active secret. — [Stripe webhooks doc](https://docs.stripe.com/webhooks)

**Duplicates and order**
- DO store processed event IDs and skip repeats. "Webhook endpoints might occasionally receive the same event more than once." — [Stripe webhooks doc](https://docs.stripe.com/webhooks)
- DO also dedupe on the business object. "In some cases, two separate Event objects are generated and sent. To identify these duplicates, use the ID of the object in `data.object` along with the `event.type`." — [Stripe webhooks doc](https://docs.stripe.com/webhooks)
- DON'T depend on event order. "Stripe doesn't guarantee the delivery of events in the order that they're generated." DON'T use `created` to order or dedupe events, because it has one-second precision. Fetch the current object from the API when an earlier event is missing. — [Stripe webhooks doc](https://docs.stripe.com/webhooks)
- DO return 2xx fast and do the work from a queue. Stripe retries failed deliveries "for up to three days with an exponential back off in live mode" (3 times in a few hours in a sandbox). Renewal spikes at the start of a month can overload a synchronous handler. — [Stripe webhooks doc](https://docs.stripe.com/webhooks)
- DO verify the signature first, then check "already processed", then return 200 for a repeat. A 200 stops more retries. — [Stripe manage webhook endpoints](https://docs.stripe.com/events/manage-webhook-endpoints)
- DO subscribe only to the event types you use. "Listening for extra events (or all events) puts undue strain on your server." — [Stripe webhooks doc](https://docs.stripe.com/webhooks)
- DO build a recovery job for an outage: list events with `delivery_success=false` and `ending_before=<last good event>`. The List Events API returns only the last 30 days. Dashboard "Resend" works for 15 days and the CLI resend for 30 days. A manual resend does not cancel the automatic retries, so the dedupe guard is necessary. — [Stripe manage webhook endpoints](https://docs.stripe.com/events/manage-webhook-endpoints); [Stripe webhooks doc](https://docs.stripe.com/webhooks)

**What breaks in practice**
- Two writers, double credit (practitioner report, post dated 14 Jan, year not shown): the checkout return handler and the webhook both processed the same payment. "The idempotency check didn't help because both systems checked before either committed." `findOne → create` is not atomic. A crash after the commit but before the 200 response caused a "duplicate credit" on the retry. The author's fix: the webhook only verifies and enqueues, one worker does all writes, and the queue job ID is the Stripe event ID. — [dev.to, "The race condition you're probably shipping right now with Stripe webhooks"](https://dev.to/belazy/the-race-condition-youre-probably-shipping-right-now-with-stripe-webhooks-mj4)
- Slow handlers: the same author saw handlers take 35 seconds in traffic spikes, which he says is past Stripe's timeout, so Stripe retried. — [dev.to, belazy](https://dev.to/belazy/the-race-condition-youre-probably-shipping-right-now-with-stripe-webhooks-mj4)
- Out-of-order callbacks gave free output (BabySea, 19 Nov 2026): a timeout refunded reserved credits, then a late success callback arrived. With a log-only "charge" step, the user would get the output for free. Their fix re-deducts under a lock. "Out-of-order events are not bugs in an async system." — [AWS Builder, "How BabySea built atomic credit settlement on Stripe and Postgres"](https://builder.aws.com/content/3MIpbExwseghv7OjMRzxICt4wqW/how-babysea-built-atomic-credit-settlement-on-stripe-and-postgres)
- Stripe can fail to create an event. "In rare cases, Stripe can fail to generate an `Event` object. When this happens, the event is irrecoverable." Stripe then sends `v2.core.health.event_generation_failure.resolved` (public preview). The fix is to poll the affected object. — [Stripe manage webhook endpoints](https://docs.stripe.com/events/manage-webhook-endpoints)
- A failing endpoint delays billing. "If Stripe fails to receive a successful response to `invoice.created`, then finalizing all invoices with automatic collection is delayed for up to 72 hours." This applies to all endpoints on the account, including those of connected third-party apps. — [Stripe subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks)
- Checkout redirect waits for your webhook. With a `success_url` and a `checkout.session.completed` endpoint, "Checkout waits up to 10 seconds for your server to respond to the webhook event delivery before redirecting your customer." — [Stripe fulfillment doc](https://docs.stripe.com/checkout/fulfillment)
- Missing risk events: "If you omit risk events, your application won't learn about disputes or fraud warnings until you check the Dashboard." Stripe lists `charge.dispute.created`, `charge.refunded` and `radar.early_fraud_warning.created`. — [Stripe subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks)
- The `webhook_write` key permission can read all event payloads. A key with `webhook_write` "can create a destination that receives `Customer` event notifications" even with no customer read permission. Stripe says to create endpoints in the Dashboard and to protect such a key "as an administrative credential". — [Stripe manage webhook endpoints](https://docs.stripe.com/events/manage-webhook-endpoints)

### Inferences
- A dedupe table alone is not enough. The "event recorded" row and the business effect (credit grant) must commit in one database transaction, or the business row needs its own unique key. The two practitioner reports show failures on both sides: a duplicate after a crash, and a "recorded but not credited" state.
- A 5-minute tolerance does not stop a replay inside 5 minutes. Only the event-ID dedupe does. Use both.
- Stripe now recommends "thin" events for new integrations. A thin handler fetches the current object from the API, which also removes most out-of-order problems. Snapshot handlers should fetch the object before they grant value.

### Gaps
- I found no dated public Stripe post-mortem of a webhook delivery outage. Stripe's own incident history was not checked.
- Stripe's delivery timeout in seconds is not in the pages I read. The "30 seconds" value comes from one practitioner post only.
- Several dev.to "postmortem" posts on duplicate payments (author "johalputt") look generic and could not be verified. They are not used here.
- An Indie Hackers post, "The Stripe webhook bug that quietly creates duplicate subscriptions", returned HTTP 403 and could not be read.

---

## 2. API keys: restricted keys and least privilege, key rotation, live vs test separation, leaked keys (real cases), Stripe's own guidance (2024–2026)

### Takeaway
Stripe now says not to use unrestricted `sk_` keys for new work. Use restricted keys (`rk_`), bind live keys to known servers with access policies, and practise rotation. The August 2026 dump of live keys from about 660 merchants shows the result of a leak: full API access, customer data, refunds and payment links.

### Cited Findings

**Stripe guidance**
- DON'T use an unrestricted secret key for new code. Stripe: "Because you can't limit their permissions, we don't recommend using secret keys for new use cases, and for existing integrations, we recommend migrating secret key usage to RAKs." — [Stripe API keys doc](https://docs.stripe.com/keys)
- DO create one restricted key per component with only the permissions it needs. Example from Stripe: a dispute-monitoring vendor gets read-only access to disputes and nothing else. Use separate keys for "receiving payments and creating payouts". — [Stripe keys best practices](https://docs.stripe.com/keys-best-practices); [Stripe support, compromised keys](https://support.stripe.com/questions/protecting-against-compromised-api-keys)
- DO attach an access policy to each live key. "Stripe recommends configuring access policies on all live mode keys." A policy can limit a key to IP addresses or CIDR ranges, or to ASNs and countries, and can block VPNs, public proxies, residential proxies and Tor. A blocked request sends you a notice. "Even if an IP address-restricted key is compromised, it cannot be used outside your environment." — [Stripe API keys doc](https://docs.stripe.com/keys); [Stripe support, compromised keys](https://support.stripe.com/questions/protecting-against-compromised-api-keys)
- DON'T put secret or restricted keys in source code, "even code that stays on your servers". "Bad actors continuously scan public repositories for Stripe API keys. Even private repositories can be exposed through development environments." Use a secrets vault, or environment variables if there is no vault. — [Stripe keys best practices](https://docs.stripe.com/keys-best-practices)
- DON'T put a secret key in a front-end environment variable. Stripe names the prefixes that bundlers expose to every visitor: `REACT_APP_`, `VITE_`, `NUXT_ENV_`. Only the publishable key (`pk_`) is safe in a browser or app. — [Stripe support, compromised keys](https://support.stripe.com/questions/protecting-against-compromised-api-keys); [Stripe API keys doc](https://docs.stripe.com/keys)
- DON'T embed secret keys in desktop or mobile apps. "Unauthorized parties can unpack applications to search for embedded keys." — [Stripe keys best practices](https://docs.stripe.com/keys-best-practices)
- DON'T show environment variables on error pages or leave debug modes on in production (Stripe names Laravel `APP_DEBUG=true`, an exposed `.env` in the web root, and outdated CMS plugins). — [Stripe support, compromised keys](https://support.stripe.com/questions/protecting-against-compromised-api-keys)
- DO add a secret scanner and a pre-commit hook. Audit code, config files and CI/CD pipelines, "including sandbox and organization API keys". If you find a key, "assume it has been exposed and compromised". — [Stripe keys best practices](https://docs.stripe.com/keys-best-practices)
- DON'T share keys in email, chat or support tickets. "Stripe never asks you for your secret API key." — [Stripe keys best practices](https://docs.stripe.com/keys-best-practices)
- DO protect the Dashboard login with passkeys or SSO. — [Stripe support, compromised keys](https://support.stripe.com/questions/protecting-against-compromised-api-keys)
- DO tag a restricted key as an agent key if an AI agent uses it. Agent-tagged keys are "automatically subject to approval rules", with defaults that cover payouts, refunds and account configuration changes. — [Stripe API keys doc](https://docs.stripe.com/keys)

**Rotation**
- DO rotate on a schedule and when a person with access leaves. "Periodic rotation confirms that you know where each key is used and that your team can replace a key on short notice." — [Stripe keys best practices](https://docs.stripe.com/keys-best-practices); [Stripe API keys doc](https://docs.stripe.com/keys)
- Fact: a Dashboard rotation keeps the old key valid for a chosen time, up to 7 days. "If you choose Now, the old key is deleted." If you create a new key by hand instead, you must expire the old key yourself. Check that its request log is at zero first. — [Stripe API keys doc](https://docs.stripe.com/keys)
- DO rotate at once after any exposure, "even if you aren't sure anyone saw it". Rotate all other keys too, and rotate again if the cause is not fixed: "Your replacement key may have been exposed in the same way as the key you replaced." Then review request logs for unknown charges, refunds and payouts, and refund fraudulent charges fast. — [Stripe keys best practices](https://docs.stripe.com/keys-best-practices); [Stripe support, compromised keys](https://support.stripe.com/questions/protecting-against-compromised-api-keys)
- Fact: a live key that you create is shown one time only. Stripe also limits a key that has not created payouts or transfers for more than 180 days. — [Stripe API keys doc](https://docs.stripe.com/keys)
- Fact: Stripe scans the internet for exposed keys. "If we find a secret key, we alert its owner and may invalidate it automatically." But "Stripe doesn't guarantee detection of all exposed or compromised keys." — [Stripe support, compromised keys](https://support.stripe.com/questions/protecting-against-compromised-api-keys); [Stripe keys best practices](https://docs.stripe.com/keys-best-practices)

**Live vs test**
- DO build in a separate sandbox. Sandbox keys start with `pk_test_`, `rk_test_`, `sk_test_`; live keys with `pk_live_`, `rk_live_`, `sk_live_`. "Objects in one mode aren't accessible to the other." — [Stripe API keys doc](https://docs.stripe.com/keys)
- DO monitor request logs so that "your developers aren't using live keys when a Sandbox key is appropriate". — [Stripe keys best practices](https://docs.stripe.com/keys-best-practices)
- DO update the webhook signing secret at go-live. Each mode and each endpoint has its own secret. — [Stripe API keys doc](https://docs.stripe.com/keys)

**Real cases**
- 18 Aug 2026: a threat actor named "Satanic" posted about 33 GB of data on a cybercrime forum. Hackread counted 669 merchant folders, 1,033 Stripe API keys (many `sk_live_`) and 688,363 customer records. Stripe itself was not breached; the keys belonged to merchants. The source of the keys is unknown. Candidates: hardcoded keys in public repos, unmasked GitHub Actions logs, exposed `.env` files, backups, infostealers (Hudson Rock found no infostealer link for the domains it checked). — [Hackread, 20 Aug 2026](https://hackread.com/hacker-leak-stripe-merchant-api-keys-customer-records/)
- 19 Aug 2026: Security Affairs reports the same dump as "live Stripe API keys for 659 merchant accounts", and reports Ransomnews research that found "over 50,000 unique keys" across public repos, GitHub Actions logs and misconfigured web servers. Of 3,000+ servers that showed Stripe strings, "about 12%" had keys that worked. GitHub repos were the largest source (hardcoded keys, committed `.env` files, keys in comments). — [Security Affairs, 19 Aug 2026](https://securityaffairs.com/197504/cyber-crime/50000-stripe-secrets-leaked-in-public-code.html)
- What a live secret key allows, per the same reports: read customers and saved payment methods, create charges and payment links, issue refunds, change webhook endpoints, change payout settings. "A secret key is not a partial credential. It's full API access." — [Security Affairs, 19 Aug 2026](https://securityaffairs.com/197504/cyber-crime/50000-stripe-secrets-leaked-in-public-code.html); [Hackread, 20 Aug 2026](https://hackread.com/hacker-leak-stripe-merchant-api-keys-customer-records/)
- Ransomnews (via Security Affairs) says some merchants rotated keys but left the old key active, and that GitHub secret scanning does not cover private repos, build logs or web servers. — [Security Affairs, 19 Aug 2026](https://securityaffairs.com/197504/cyber-crime/50000-stripe-secrets-leaked-in-public-code.html)
- A leaked key is also a carding tool. Stripe: "When your credentials are leaked or stolen, card testers can create payments and set up cards using your secret key." — [Stripe card testing doc](https://docs.stripe.com/disputes/prevention/card-testing)

### Inferences
- For this type of SaaS, three restricted keys cover most needs: (1) web app key: write on Checkout Sessions, PaymentIntents, SetupIntents, Customers; (2) worker key for off-session recharge: write on PaymentIntents, read on Customers and PaymentMethods; (3) support/refund key: write on Refunds only. No key needs payout or webhook-endpoint write permission.
- An access policy by IP is the strongest single control for a server with a fixed IP (a VPS). A stolen key is then useless from another network, and the block notice is a leak alarm.
- CI logs are a leak path that secret scanners miss. Never `echo` env vars in a workflow.
- A desktop app must call your own server for all Stripe actions. It can hold the publishable key only.

### Gaps
- No named, dated case of one specific company with `sk_live_` in a front-end bundle was found. Stripe lists the pattern as a known cause, without cases.
- The Security Affairs text says that after an active key was found, a customer list was read, a payment link was made and a $1 test charge happened "within 17 hours". The summary I read does not make clear who did this (attacker or researcher). Hackread says its own analysts did not test any key. Treat the 17-hour figure with care.
- The page I read does not state who pays for losses from a leaked key. It says only that you are "responsible for safely managing" your keys. The Stripe Services Agreement was not checked.
- The Ransomnews primary report was not read; only the Security Affairs summary.

---

## 3. Idempotency keys for charges, refunds and off-session PaymentIntents; double-charging incidents

### Takeaway
Each money-moving POST (PaymentIntent, refund, off-session recharge) needs an idempotency key that comes from the business action, is stored before the call, and is sent again on each retry. Real double charges come from retries with a new key or no key, from browser back or refresh, and from webhook handlers that run charge logic twice.

### Cited Findings
- DO send an idempotency key on create and update calls. Then "if a connection error occurs, you can safely repeat the request without risk of creating a second object or performing the update twice." All v1 `POST` requests accept keys. Keys have no effect on `GET` and `DELETE`. — [Stripe idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- Fact (v1): Stripe saves the status code and body of the first request for a key "after endpoint execution begins" and returns the same result for each retry, "including `500` errors". — [Stripe idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- Fact (v1): keys can be pruned "after they're at least 24 hours old". A reused key after that makes a new request. — [Stripe idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- Fact: the same key with different parameters returns an error. "The idempotency layer compares incoming parameters to those of the original request and errors if they're not the same." — [Stripe idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- Fact: validation failures and conflicts with a concurrent request are not saved, so you can retry them. — [Stripe idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- DO use a V4 UUID or a random string with enough entropy, maximum 255 characters. DON'T use personal data (for example an email address) as a key. — [Stripe idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- DO make the key identify "one specific action, such as 'create a payment for Order #123'", and create it "as close as possible to the point of execution". A key made at app start or page load can bind a request to a stale order. — [Stripe developer blog, "Because nobody likes being charged twice", 10 Apr 2025](https://stripe.dev/blog/because-nobody-likes-being-charged-twice)
- DON'T retry without the first key. Such retries "are treated as entirely new requests". This occurs most at the infrastructure layer (queue workers, load balancers), and when a worker crashes and the message is queued again. — [Stripe developer blog, 10 Apr 2025](https://stripe.dev/blog/because-nobody-likes-being-charged-twice)
- Double-charge causes that Stripe lists: the connection drops in checkout and the customer refreshes and pays again; the backend retries after a timeout while the first request still runs; a transient error puts the job back on the queue. — [Stripe developer blog, 10 Apr 2025](https://stripe.dev/blog/because-nobody-likes-being-charged-twice)
- Incident (reported 14 Mar 2024, fixed 16 May 2024): the open-source Evergreen library system charged patrons twice for one bill. "Navigating back in the browser caused a 2nd stripe request." Stripe's advice was an idempotency key on the PaymentIntent request. The fix used `md5_hex(sort(transaction_ids))` as the key. — [Launchpad bug 2057948](https://bugs.launchpad.net/bugs/2057948)
- Same incident, second bug: the first patch built the key from an empty string for "Pay All Charges", and that blocked later payments. The key had to cover patron ID, amount and date for that case. — [Launchpad bug 2057948](https://bugs.launchpad.net/bugs/2057948)
- Practitioner bug (16 Jun, year likely 2026): an idempotency key does not stop two different requests that race on one balance. With one credit and two uploads at the same time, "Both succeed. The user spent one credit and got two extractions." Also, a retry that arrived mid-flight started a second paid model call, because the cache was written after the call. Fix: mark the request in-flight first and return 409 to the retry. — [dev.to, "Metering a paid API without overselling"](https://dev.to/ritusmoikaushik/metering-a-paid-api-without-overselling-the-credit-ledger-behind-a-solo-saas-3jej)
- Refund facts that make double refunds costly: "Stripe's processing fees from the original transaction aren't returned", a card refund can be cancelled only in the Dashboard within 30 minutes, and total refunds cannot exceed the charge. — [Stripe refunds doc](https://docs.stripe.com/refunds)
- DON'T refund a charge that has an open dispute. "You can't issue a refund outside the dispute process while the dispute is open." A refund that is pending when a dispute arrives fails with `charge_for_pending_refund_disputed`. — [Stripe how disputes work](https://docs.stripe.com/disputes/how-disputes-work); [Stripe refunds doc](https://docs.stripe.com/refunds)

### Inferences
- For auto-recharge, derive the key from a row in your own database, for example `recharge:{recharge_attempt_id}`. Insert that row in the same transaction that decides "balance is below the limit". A unique index on (account, open recharge) stops two workers from starting two recharges.
- Because Stripe may prune a key after 24 hours, a job that can retry for longer must first look up the PaymentIntent it already made (store the `pi_` ID) and not rely on the key alone.
- A saved 500 response means the same key gives the same 500 again. After a 500, read the PaymentIntent state from the API before you decide to use a new key.
- Use a new key only when the business action changes (new amount, new attempt after a real decline). Never use a new key per HTTP retry.
- For refunds, use `refund:{your_refund_request_id}` and a unique index on that ID. A support-tool double click then cannot refund twice.
- Disable the pay button after the first click and reuse the same PaymentIntent or Checkout Session for one order. The Evergreen bug shows that browser back and refresh are normal user actions.

### Gaps
- No verified, dated post-mortem of a large double-charge incident at a named SaaS company was found. The Evergreen bug is the only fully documented case.
- Stripe's page does not give the idempotency retention time for API v2, and I did not read the v2 overview.
- The exact error code for a key reused with different parameters was not in the page text I read.

---

## 4. Card testing / carding attacks on Checkout and on "add card" or "top-up" flows

### Takeaway
Any endpoint that can save a card or take a small payment will be used to test stolen cards, most often at launch time and at the lowest price. Stripe says card setup is the method that attackers prefer. Defence is in layers: Stripe Checkout or Payment Element, login before payment, CAPTCHA, rate limits per account and per IP, Radar rules, and fast refunds. The cost of failure is disputes, fees, worse approval rates and network monitoring.

### Cited Findings

**How it looks**
- Card setup is "a method preferred by fraudulent actors, because card validation and authorizations during card setup don't typically show up on cardholder statements". Payments are the second method: "small amount payments, which cardholders are less likely to notice". — [Stripe card testing doc](https://docs.stripe.com/disputes/prevention/card-testing)
- Signs: a spike in failed or blocked payments; a spike in HTTP 402 errors with `generic_decline`; many low-value payments "often with nonsensical customer names and emails". — [Stripe card testing doc](https://docs.stripe.com/disputes/prevention/card-testing)
- The attacker needs only your publishable key. "Card testers can use your publishable key and use it to retry a large number of payments on your website." — [Stripe card testing doc](https://docs.stripe.com/disputes/prevention/card-testing)
- Scale (Stripe newsroom, 30 Nov 2022): card testing attempts were up "over 100x since 2019"; Radar blocked more than 20 million attempts per day at the peak of the Feb–Aug 2022 wave; small merchants "can go bankrupt" within hours from network fees and chargebacks. — [Stripe newsroom, 30 Nov 2022](https://stripe.com/newsroom/news/card-testing-surge)
- Field pattern (Paid Memberships Pro, published 15 May 2026, updated 2 Dec 2026): attackers send charges of $1, sometimes $0.50, or "whatever your lowest level costs". A site can see "hundreds (sometimes thousands) of $1 charge attempts, almost all declined". Blocked-attempt volume "can be 1,000x your normal traffic". — [Paid Memberships Pro](https://www.paidmembershipspro.com/stripe-card-testing-attacks/)
- Founder write-up (Cap, 30 Nov 2024): during a Product Hunt launch the founder first read the volume as demand ("that's a lot of new subscriptions!"). "Thousands of dollars in fraudulent transactions had been blocked in just a few minutes, all originating from the same country." — [Cap blog, 30 Nov 2024](https://cap.so/blog/handling-a-stripe-payment-attack)
- Second-hand report (dev.to, 28 Dec 2025, the author sells a tool): a friend's SaaS at about $50k ARR was banned by Stripe after card testing, with Radar on. The author's point: payments with no billing address (common with Apple Pay or Link in default Checkout) get no AVS check, and 16.7% of the author's own payments were like that. — [dev.to, fitz kk](https://dev.to/fitz_kk_6c2bacfecba314514/how-i-discovered-167-of-my-stripe-revenue-was-bypassing-fraud-checks-and-built-a-fix-530m)
- Search snippet only (page not opened): a WordPress.org support thread reports 60,000 card testing attempts in 18 hours with about 300 successes, and Stripe support told the merchant to refund them at once. — [WordPress.org support thread](https://wordpress.org/support/topic/card-testing-attack/)

**Consequences**
- Disputes and early fraud warnings, higher decline rates for real customers "even after card testing ceases", extra fees, infrastructure load, and possible entry into card monitoring programs. — [Stripe card testing doc](https://docs.stripe.com/disputes/prevention/card-testing)
- Visa VAMP counts enumeration. Visa defines enumerated transactions as card testing "that reaches the processor regardless of whether the payment was approved or declined". The Excessive level needs both 300,000 enumerated transactions and a 20% enumeration ratio. Visa gives no fines for enumeration alone. — [Stripe monitoring programs](https://docs.stripe.com/disputes/monitoring-programs)
- Visa MERP (effective October 2026, businesses that accept Visa in Asia Pacific) targets new accounts and looks at "authorization count and decline rate" together with fraud and disputes. Outcomes can include backdated fraud disputes, account closure and a VMSS listing. — [Stripe monitoring programs](https://docs.stripe.com/disputes/monitoring-programs)

**Rules**
- DO use Stripe Checkout or the current Payment Element. They include "rate limiters, AI models, CAPTCHA triggers, ongoing reviews". Checkout has automatic hCaptcha-based protection. Blocked attempts show as `Blocked by Stripe`. — [Stripe card testing doc](https://docs.stripe.com/disputes/prevention/card-testing)
- DO send risk data. Stripe ranks advanced fraud detection (Stripe.js signals) as the highest impact, then IP address, customer email, customer name, billing address. "The success of the Stripe controls depends on your integration and what risk factors you send to us." — [Stripe card testing doc](https://docs.stripe.com/disputes/prevention/card-testing)
- DO require login or a validated session before any add-card or payment call. "The easier it's for fraudulent actors to reach your payment form (for example, using guest checkout), the easier it's for them to execute card testing attacks." — [Stripe card testing doc](https://docs.stripe.com/disputes/prevention/card-testing)
- DO add a CAPTCHA that is checked on the server on "all requests that enable card validations or payments". If attacks continue, raise the score limit or change from an invisible to a visible CAPTCHA. — [Stripe card testing doc](https://docs.stripe.com/disputes/prevention/card-testing)
- DO add app-level limits. Stripe's list: limit cards per account, customers per IP address, purchases of the same product, and filter user agents. Example: limit "the number of new customers that can be created by a single IP address in 1 day". — [Stripe card testing doc](https://docs.stripe.com/disputes/prevention/card-testing); [Stripe support, prevent card testing](https://support.stripe.com/questions/how-do-i-prevent-card-testing-attacks)
- DON'T rely on one signal. "Simple firewall rules or filters based on a single heuristic such as IP addresses are usually not sufficient." Stripe's example of a combination: the first attempt from an IP goes through, later attempts in the next hours need a CAPTCHA. — [Stripe card testing doc](https://docs.stripe.com/disputes/prevention/card-testing)
- DO refund fraudulent payments that got through "to avoid disputes". — [Stripe card testing doc](https://docs.stripe.com/disputes/prevention/card-testing)
- DON'T retry cards that were saved during an attack. "Make sure that you don't keep retrying cards set up on fraudulent customers after a card testing attack, because this repeats the original attack." Extreme retry spikes with a low success rate also look like card testing to issuers. — [Stripe card testing doc](https://docs.stripe.com/disputes/prevention/card-testing)
- DO know that the Radar CVC and postal-code rules also apply to card saves. "When enabled, these rules also affect attaching a card to a customer." They do not block wallets or cards that give no CVC or postal code. — [Stripe Radar rules doc](https://docs.stripe.com/radar/rules)
- Radar example rules from Stripe (custom rules need a Radar plan that supports them): `Block if :total_charges_per_ip_address_hourly: > 1`, `Block if :blocked_charges_per_ip_address_hourly: > 1`, `Block if :total_charges_per_card_number_hourly: > 1`, `Block if :address_zip_check: != 'pass'`, `Block if :cvc_check: != 'pass'`. The last two also block `unavailable`, `unchecked` and `not_provided`. — [Stripe Radar Rules 101 guide](https://stripe.com/guides/radar-rules-101)
- 3DS rules work on SetupIntents too ("Request 3DS rules only apply when using Stripe Checkout, Payment Intents, or Setup Intents"). Stripe examples: `Request 3D Secure if :is_new_card_on_customer:` and `Request 3D Secure if :risk_level: != 'normal' and :amount_in_usd: > 25`. — [Stripe Radar rules doc](https://docs.stripe.com/radar/rules)
- DO test a rule before use. Radar backtests against the last 6 months, and a rule can run at 0% traffic (shadow) or a small share first. Prefer a review rule first if you are not sure. Narrow example from Stripe: review `:is_disposable_email: and :card_funding: = 'prepaid'`, not all prepaid cards. — [Stripe Radar rules doc](https://docs.stripe.com/radar/rules)
- What Cap did (30 Nov 2024): a temporary Radar block for the one source country, risk threshold lowered "from 75% to 50%", custom rules for country mismatch and known bad BINs, 3DS for high-risk payments, real-time alerts, and a Vercel Firewall challenge. The founder says the advanced Radar settings were "instrumental". — [Cap blog, 30 Nov 2024](https://cap.so/blog/handling-a-stripe-payment-attack)
- What a plugin vendor recommends (2026): Turnstile or reCAPTCHA "on every checkout, login, and password reset form"; edge rate limits ("A single IP attempting 50 checkouts in a minute is never legitimate"); their own guard flags an IP after 10 failed events in 15 minutes; Stripe-hosted Checkout; restricted keys; and "A sudden spike in Radar reviews is the alert." — [Paid Memberships Pro](https://www.paidmembershipspro.com/stripe-card-testing-attacks/)

### Inferences
- The two endpoints to guard most in this SaaS are "create SetupIntent" (add card) and "create top-up PaymentIntent / Checkout Session". Both must need a logged-in, email-verified account, a per-account limit (for example a few card adds per day), a per-IP limit, and a CAPTCHA after the first failure.
- Create the Stripe Customer at sign-up or first payment intent on the server, never from an unauthenticated call. That removes the "new customer per test card" pattern that Stripe describes.
- A higher minimum top-up makes the flow less useful for testing, because testers want small amounts that the cardholder will not see. This is my reasoning from the "$1 / $0.50 / lowest price" pattern. No source states it as a rule.
- Count declines per account and per IP in your own database from `payment_intent.payment_failed` and `setup_intent.setup_failed`, and lock the flow after a few failures. Send an alert on a 402 spike. Launch days and public posts are high-risk times (Cap).
- Collect the billing postal code even in wallet flows if conversion allows it, so the AVS rules have data. The basis is one promotional post, so the weight is low.

### Gaps
- No Stripe source that I read gives a minimum-amount rule for card testing defence.
- No Stripe source that I read says to hide the specific decline reason from the user as an anti-carding step. Stripe's decline doc says only that issuers give most declines as generic. Showing one generic "card declined" message is still common practice, but it is not sourced here.
- The Paid Memberships Pro claim that Radar costs "roughly $0.02" per screened attempt on blocked traffic was not checked against Stripe's pricing page.
- The Indie Hackers thread "How to protect SaaS from card testing attack" (Seodity founder bought Radar after an attack) returned HTTP 403. Only the search snippet was seen. No Reddit r/stripe thread came up in search.
- No first-person, dated account of a Stripe account closure caused by card testing was verified. The $50k ARR case is second-hand.

---

## 5. Abuse of prepaid credits, free sign-up credits and trials; refund abuse, friendly fraud and disputes

### Takeaway
For an AI-type SaaS, a fake account costs real compute at once, so abuse must be stopped at sign-up and by spend limits, not at payment time. Disputes are hard to win and each one costs a fee that Stripe does not return, so prevention, fast refunds for small amounts, and a ban plus credit clawback after a dispute are the practical tools.

### Cited Findings

**Multi-accounting and free credits**
- Stripe Radar team (10 Mar 2026): 7.4% of AI company sign-ups were "implicated in suspected multi-account abuse". Self-serve AI startups with free trials and direct API access see "10x more attempted abuse than enterprise AI solutions". Abusers use "more than 100 email variations and multiple payment cards". Abusive free trials rose from Nov 2025 to Feb 2026. — [Stripe blog, 10 Mar 2026](https://stripe.com/blog/analyzing-first-party-fraud-trends-account-free-trial-and-refund-abuse)
- Stripe executive commentary in Fortune (28 Sep 2026): "more than one in six sign-ups at AI companies are linked to multi-account abuse." "Every token an abuser consumes creates an immediate operating cost the company will never recoup." "They need to detect abuse at sign up, before the first token is ever used." Waiting for a failed payment is too late: "by then, the user has already moved on." — [Fortune, 28 Sep 2026](https://fortune.com/2026/09/28/ai-unit-economics-token-theft-stripe/)
- Conflict to note: 7.4% (Stripe blog, Mar 2026) against more than 1 in 6 (Fortune, Sep 2026). Both come from Stripe. The dates and possibly the definitions differ. — [Stripe blog, 10 Mar 2026](https://stripe.com/blog/analyzing-first-party-fraud-trends-account-free-trial-and-refund-abuse); [Fortune, 28 Sep 2026](https://fortune.com/2026/09/28/ai-unit-economics-token-theft-stripe/)
- Tactics that Stripe lists (updated 9 Apr 2026): many accounts with different emails ("If a trial system only checks whether an email has been used before, this method works well"); disposable inboxes and own domains with unlimited addresses; identity rotation with VoIP numbers; sign-up bots through residential proxies; virtual numbers for SMS checks; use of a trial API key until it is revoked. — [Stripe, free trial abuse](https://stripe.com/resources/more/free-trial-abuse-tactics-signals-and-prevention)
- Signals that Stripe lists: sign-up velocity from shared IPs or datacenter/VPN ranges; disposable or very new email domains; device fingerprint reuse; first session goes straight to high-value features; a new trial starts just after another ends; prepaid cards; card country and IP mismatch; one card reused across sign-ups. "There's no single signal that proves abuse." — [Stripe, free trial abuse](https://stripe.com/resources/more/free-trial-abuse-tactics-signals-and-prevention)
- DO use progressive friction and usage caps. Add verification only above a risk level (for example a real mobile carrier number), rate-limit, cap "what a single trial account can extract", and suspend suspect accounts during the trial. — [Stripe, free trial abuse](https://stripe.com/resources/more/free-trial-abuse-tactics-signals-and-prevention)
- DON'T block all virtual cards. They are "now often used legitimately for privacy and security". "Blanket blocking them means rejecting legitimate sign-ups and hurting conversion rates." — [Stripe blog, 10 Mar 2026](https://stripe.com/blog/analyzing-first-party-fraud-trends-account-free-trial-and-refund-abuse)
- Vendor case (Castle, 4 Feb 2025; Castle sells anti-abuse software): one AI image generator with a free plan saw "more than 3.5K malicious registration attempts" in 2 weeks. Disposable email APIs make "thousands of different email addresses". Phone numbers can be rented by the day. Phone verification opens you to SMS pumping fraud. Advice: filter disposable emails selectively and do not block all free email providers. — [Castle blog, 4 Feb 2025](https://castle.io/blog/how-bots-and-fraudsters-exploit-free-tiers-in-ai-saas)
- New Stripe tools (10 Mar 2026): Radar account abuse evaluation at registration and login (early access); a free-trial abuse model that Stripe says predicts abuse "with 90% accuracy" (early access); a refund abuse tool (preview). — [Stripe blog, 10 Mar 2026](https://stripe.com/blog/analyzing-first-party-fraud-trends-account-free-trial-and-refund-abuse)

**Disputes, friendly fraud, refunds**
- Cost facts: on a dispute Stripe "debits the disputed amount, plus a dispute fee". Outside Mexico "the dispute received fee is non-refundable". A second "dispute countered fee" applies if you contest; Stripe returns it only if you win. Cardholders can usually dispute within 120 days. The process takes 2–3 months. — [Stripe how disputes work](https://docs.stripe.com/disputes/how-disputes-work)
- Won disputes still count. "All disputes, whether they're won or lost, count towards your dispute rate." Stripe calls dispute activity above 0.75% excessive by industry standard. — [Stripe measuring disputes](https://docs.stripe.com/disputes/measuring)
- Visa VAMP for merchants (per Stripe's doc): ratio = (disputes + early fraud warnings) / captured payments, per month. Excessive level: 1,500 count and 1.5% ratio (2.2% in CEMEA). Stripe's table also lists a "non-compliant" level at a count of 5 and a ratio of 0.5%. One fraud case can count twice (TC40 + TC15). Disputes resolved through pre-dispute products are excluded. — [Stripe monitoring programs](https://docs.stripe.com/disputes/monitoring-programs)
- Mastercard ECM: 100–299 chargebacks and a 1.5–2.99% rate; fines start in month 2 at $1,000. Mastercard "counts a chargeback regardless of whether it was hidden due to a refund ... and regardless of its outcome". — [Stripe monitoring programs](https://docs.stripe.com/disputes/monitoring-programs)
- Early fraud warnings (EFW): "about 40% of Visa and Mastercard EFWs become fraud disputes" if you do not refund. Refunding is "most worthwhile on charges at or below your dispute fee" and likely not worthwhile on charges more than 35% above the fee. DON'T auto-refund every EFW. A refund does not remove the fraud report, unless it goes through as a reversal, "usually ... within 2 hours of the payment capture". — [Stripe how disputes work](https://docs.stripe.com/disputes/how-disputes-work)
- Refund facts: fees are not returned; refunds go "only ... to the original payment method"; a refund before a dispute does not remove the dispute from network programs in all cases. — [Stripe refunds doc](https://docs.stripe.com/refunds); [Stripe monitoring programs](https://docs.stripe.com/disputes/monitoring-programs)
- 3DS moves fraud liability, not all liability. With a 3DS-authenticated payment, "the liability typically shifts from you to the card issuer" for fraud disputes. With an exemption there is no 3DS and no liability shift. — [Stripe SCA doc](https://docs.stripe.com/strong-customer-authentication)
- Case (18 May 2026): a small merchant (Ciglue) lost two disputes to one customer, with DHL delivery proof, and the customer later boasted. Stripe told him it does not use one merchant's chargeback-abuse evidence as a cross-merchant signal, and that he should block the customer with Radar rules. "Nothing friendly about this." — [Gingerlime, 18 May 2026](https://www.gingerlime.com/2026/stripe-seem-friendly-to-friendly-fraud/)
- Hacker News thread on that post (May 2026, 323 points; comments are personal reports): the author on his earlier SaaS: "we never won disputes and it was too time consuming on top, so we just ate the dispute fees and refund." Another founder: on a $4/month plan one dispute costs $20–30 and "the customer always wins." Advice from commenters: ban the customer by card, email and device after a chargeback; ban after N disputes; require CVV and 3DS; add CAPTCHAs. Others reply that 3DS does not help with "not received" claims and that all three identifiers can be changed. A commenter who says he leads Radar engineering said Stripe plans to track serial abusers. Visa Compelling Evidence 3.0 needs earlier undisputed payments from 4–12 months back, so it does not help with a new customer. — [Hacker News thread (mirror)](https://hn.svelte.dev/item/48287982)
- Stripe and industry numbers (10 Mar 2026): 62% of merchants saw more first-party-fraud disputes in the past year (Merchant Risk Council); management of first-party fraud costs $35 per $100 in disputes. — [Stripe blog, 10 Mar 2026](https://stripe.com/blog/analyzing-first-party-fraud-trends-account-free-trial-and-refund-abuse)
- DO prevent subscription disputes with these Stripe steps: an easy in-app cancel button; clear billing terms before card entry; a button that confirms agreement; a reminder before a trial ends; renewal reminders (about 7 days before yearly, 2–3 days before monthly); a flexible refund rule ("if a user cancels the day after being billed, offer a full or prorated refund"). — [Stripe monitoring programs](https://docs.stripe.com/disputes/monitoring-programs)
- DO act on dispute and refund events in the app. Stripe: use `charge.dispute.created` "to decide whether to submit evidence, restrict account access, or take another action". — [Stripe subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks)
- Design gap seen in a real credit system (19 Nov 2026): BabySea's ledger does not turn `charge.refunded` or `charge.dispute.created` into credit deductions; clawback is left to support policy. — [AWS Builder, BabySea](https://builder.aws.com/content/3MIpbExwseghv7OjMRzxICt4wqW/how-babysea-built-atomic-credit-settlement-on-stripe-and-postgres)

### Inferences
- "Buy credits, spend them, then dispute or ask for a refund" is the main prepaid-credit abuse. Rules that follow from the facts: (1) on `charge.dispute.created`, freeze the account and take back the unspent credits from that purchase; (2) refund only the unspent part of a pack; (3) record a debt if spent credits exceed the refund; (4) block the card fingerprint and email from new purchases.
- For a top-up below the dispute fee, a fast refund on an early fraud warning costs less than a dispute. Listen for `radar.early_fraud_warning.created` and auto-refund below a set amount, and take back the credits in the same transaction.
- A small paid first top-up, or a card on file with 3DS, is a stronger sign-up gate than email checks, because cards cost more to rotate than emails. But Stripe's data shows that abusers also rotate cards, so dedupe on the card fingerprint across accounts.
- Give free credits in steps (a small amount at sign-up, more after email verification, more after the first payment), and put a hard daily spend cap on unpaid accounts. This limits the loss per fake account to a known amount.
- Normalise emails before the uniqueness check (lower case, remove Gmail dots and `+tags`), and keep a disposable-domain list. This is common practice; no source that I read gives a measured result for it.
- Keep evidence for each purchase: IP, device, login history, usage logs for the credits, and the accepted terms. For digital goods, proof of use is the main evidence, but the HN reports say to expect to lose most disputes anyway.

### Gaps
- Search snippets named more cases that I did not verify in an opened page: a ChatPRD founder losing "tens of thousands of dollars" to token fraud, a user who burned $220 of GPU credits in one hour with disposable emails, Midjourney's pause of free trials for "extraordinary abuse", and a Stripe figure of a 40% rise in multi-account abuse from January to June 2026 (some companies over 600%). The Fortune page I read does not contain the first or the last of these. Do not cite them without a check.
- The Indie Hackers thread "Users creating multiple accounts to abuse free tier" returned HTTP 403. No Reddit threads were read.
- Exact Stripe dispute fee amounts (the June 2025 pricing update) were not read. Cap's post says "up to $15 per dispute" (Nov 2024); an HN commenter mentions $20.
- No measured data on which sign-up control (phone check, card on file, device fingerprint) works best for a small SaaS was found. All advice is from Stripe or from vendors.
- Refund abuse data in Stripe's blog is about retail returns, not SaaS credits.

---

## 6. Off-session charging rules: SCA/3-D Secure, mandates and consent text, retry rules, failure handling

### Takeaway
An off-session auto-recharge is a merchant-initiated transaction. It needs a card saved with authentication for off-session use, a recorded agreement that states when and how much you will charge, the `off_session` flag on each charge, and a path that brings the customer back when the bank wants authentication or the card fails. Retries must be few, and hard declines must not be retried.

### Cited Findings

**Consent and mandate**
- DO get explicit opt-in for the exact use. "When you save a payment method, you can only use it for the specific usage you've included in your terms." — [Stripe save and reuse](https://docs.stripe.com/payments/save-and-reuse)
- DO put these points in the terms for offline charges: the customer's agreement that you start a payment or a series of payments for them; "the anticipated timing and frequency of payments (for example, if the charges are for scheduled installments, subscription payments, or unscheduled top-ups)"; how you determine the amount; the cancellation policy for subscriptions. "Make sure you keep a record of your customer's written agreement to these terms." — [Stripe save and reuse](https://docs.stripe.com/payments/save-and-reuse)
- Stripe's mandate sentence for the checkout flow: "I authorize [business] to send instructions to the financial institution that issued my card to take payments from my card account in accordance with the terms of my agreement with you." — [Stripe SCA doc](https://docs.stripe.com/strong-customer-authentication)
- Fact: Stripe marks later off-session payments on a correctly saved card as merchant-initiated transactions (MIT). "These transactions require an agreement (also known as a mandate) between you and your customer." — [Stripe SCA doc](https://docs.stripe.com/strong-customer-authentication)

**Set-up and charge**
- DO authenticate when you save the card. With a payment: `setup_future_usage=off_session`. With no payment: a SetupIntent with `usage=off_session`. — [Stripe SCA doc](https://docs.stripe.com/strong-customer-authentication)
- DO create the recharge PaymentIntent with `off_session=true`, `confirm=true`, the customer and the saved payment method. Stripe then asks for exemptions based on the earlier on-session authentication. — [Stripe save and reuse](https://docs.stripe.com/payments/save-and-reuse)
- DON'T assume the exemption. "Exemptions aren't guaranteed, and off-session payments might still require authentication by the bank." — [Stripe SCA doc](https://docs.stripe.com/strong-customer-authentication)
- Fact: SCA has applied since 14 Sep 2019 under PSD2 for EEA businesses with EEA customers who pay by card. Integrations on the old Charges API "might see high rates of declines". — [Stripe SCA doc](https://docs.stripe.com/strong-customer-authentication)

**Failure handling**
- Fact: a failed off-session attempt returns HTTP 402 and the PaymentIntent goes to `requires_payment_method`. "You must notify your customer to return to your application to complete the payment (for example, by sending an email or in-app notification)." — [Stripe save and reuse](https://docs.stripe.com/payments/save-and-reuse)
- DO handle `authentication_required`: use the failed PaymentIntent's client secret with `confirmPayment` when the customer is back on-session. — [Stripe save and reuse](https://docs.stripe.com/payments/save-and-reuse)
- DO read `outcome.advice_code`: `do_not_try_again` (do not use the card again for this transaction), `try_again_later`, `confirm_card_data`. — [Stripe card declines](https://docs.stripe.com/declines/card)
- DON'T retry hard declines. Stripe Billing's list: `incorrect_number`, `lost_card`, `pickup_card`, `stolen_card`, `revocation_of_authorization`, `revocation_of_all_authorizations`, `authentication_required`, `highest_risk_level`, `transaction_not_allowed`. A new payment method is necessary. — [Stripe Smart Retries](https://docs.stripe.com/billing/revenue-recovery/smart-retries)
- DO cap retries. "Card networks limit the number of times you can reattempt a single charge. Stripe recommends a maximum of eight retries." "Card issuers might see creating additional retries as potential fraud, which can result in increased declines for legitimate charges." The Smart Retries default for new accounts is up to 8 retries in 2 weeks. — [Stripe card declines](https://docs.stripe.com/declines/card); [Stripe Smart Retries](https://docs.stripe.com/billing/revenue-recovery/smart-retries)
- DON'T let retries look like an attack. "Excessive retries (dunning) of payments can look like card testing if they come in extreme spikes with low success rate." — [Stripe card testing doc](https://docs.stripe.com/disputes/prevention/card-testing)

**Subscriptions**
- DO check the subscription status before you extend access. After `invoice.paid`, "retrieve the associated subscription and confirm that its status is `active`". — [Stripe subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks)
- DO revoke access on `canceled` or `unpaid`. Notify the customer on `past_due`. An `incomplete` subscription has 23 hours for a successful first payment, then becomes `incomplete_expired`. — [Stripe subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks)
- DO handle `invoice.payment_action_required` (the customer must authenticate) and `invoice.payment_failed` (look at the PaymentIntent: `requires_payment_method` or `requires_action`). — [Stripe subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks)
- DO handle `invoice.finalization_failed`. "Subscriptions remain active if invoices can't be finalized, which means that users might still be able to access your product while you're not able to collect payments." — [Stripe subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks)
- Radar rules can exclude off-session payments with `not :is_off_session:`. Stripe's own 3DS block examples do this, so recurring charges are not blocked for lack of 3DS. — [Stripe Radar rules doc](https://docs.stripe.com/radar/rules)

### Inferences
- An auto-recharge design that follows these rules: the user turns it on with a clear checkbox; the UI shows the trigger ("when the balance falls below X"), the amount ("we charge Y"), and a monthly limit; you store the consent text version, time, IP and account ID. Stripe names "unscheduled top-ups" as a case that the terms must cover.
- Add your own limits that Stripe does not give you: maximum recharges per day and per month per account, and a stop after one failure until the user acts. This limits the loss from a bug or a stolen account, and keeps retries far below the eight that Stripe names.
- On any failed recharge: turn auto-recharge off, email the user, and stop paid usage when the balance reaches zero. Do not let usage continue on the hope that a retry will pass.
- MIT recharges are not 3DS-authenticated, so a fraud dispute on them has no liability shift. A strong authentication when the card is saved, and a record of consent, are then the main evidence.
- If someone takes over an account with auto-recharge on, they can spend the owner's card. Ask for the password again or step-up authentication before a user can turn on auto-recharge, raise limits, or change the email.
- Send an email receipt for each auto-recharge. It lowers "I do not recognise this charge" disputes; Stripe gives the same reason for renewal reminders.

### Gaps
- The exact card network retry limits (per network, per 30 days) were not in the pages I read. Stripe gives only "maximum of eight retries".
- Stripe's newer "Off-Session Payments API" page, which the save-and-reuse doc links to, was not read.
- SCA rules for the UK and other regions, and Indian recurring-payment (e-mandate) rules, were not researched. Stripe notes that India-issued cards are not retried automatically.
- No dated incident of an auto-recharge loop (repeat off-session charges from a bug) was found.

---

## 7. Granting credits safely: only after a verified paid event, currency/amount checks, ledgers that cannot go negative or double-grant

### Takeaway
Grant credits in one idempotent server function. Webhooks (and, as an option, the return page) call it. It reads the paid state from Stripe and writes the grant under a unique key in an append-only ledger. The database, not app code, must make double grants and negative balances impossible.

### Cited Findings

**When to grant**
- DON'T grant from the success redirect alone. "You can't rely on triggering fulfillment only from your checkout landing page, because it's not guaranteed customers visit that page." Webhooks are required for subscriptions and for delayed payment methods. — [Stripe fulfillment doc](https://docs.stripe.com/checkout/fulfillment)
- DO write one `fulfill_checkout(session_id)` function that: (1) handles repeat calls with the same session ID; (2) takes the session ID as input; (3) retrieves the Checkout Session from the API with `line_items` expanded; (4) checks `payment_status`; (5) fulfils the line items; (6) records the fulfilment status for that session. — [Stripe fulfillment doc](https://docs.stripe.com/checkout/fulfillment)
- DO make it safe under concurrency. "Your `fulfill_checkout` function might be called multiple times, possibly concurrently, for the same Checkout Session." — [Stripe fulfillment doc](https://docs.stripe.com/checkout/fulfillment)
- DO listen to `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Fulfil only if `payment_status` is not `unpaid`. Delayed methods (for example ACH) complete the session before the money arrives. Handle `checkout.session.async_payment_failed` too. — [Stripe fulfillment doc](https://docs.stripe.com/checkout/fulfillment)
- OPTION: call the same function from the landing page with `{CHECKOUT_SESSION_ID}` for an instant result, since "webhooks can sometimes be delayed". — [Stripe fulfillment doc](https://docs.stripe.com/checkout/fulfillment)
- DO grant subscription credits on `invoice.paid`, and check that the subscription status is `active`. — [Stripe subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks)

**Double grants**
- Practitioner design (BabySea, 19 Nov 2026): "Stripe moves money, Postgres enforces credits." Grant keys: `invoice:{invoice.id}` for subscriptions on `invoice.paid`; `order:{paymentIntentId or session.id}` for packs on `checkout.session.completed` / `async_payment_succeeded`. A unique partial index on the ledger makes a replayed event a no-op. — [AWS Builder, BabySea](https://builder.aws.com/content/3MIpbExwseghv7OjMRzxICt4wqW/how-babysea-built-atomic-credit-settlement-on-stripe-and-postgres)
- Same source: the webhook verifies the signature "against the raw request body, not parsed JSON", and checks eligibility again at webhook time (a stale checkout session for an account whose subscription has ended is skipped). — [AWS Builder, BabySea](https://builder.aws.com/content/3MIpbExwseghv7OjMRzxICt4wqW/how-babysea-built-atomic-credit-settlement-on-stripe-and-postgres)
- Failure report: a check-then-insert guard did not stop a double credit, because the return handler and the webhook "checked before either committed". A unique constraint, or one single writer, is necessary. — [dev.to, belazy](https://dev.to/belazy/the-race-condition-youre-probably-shipping-right-now-with-stripe-webhooks-mj4)
- Stripe says the same for events: dedupe by event ID, and also by `data.object` ID plus `event.type`, because two different Event objects can describe one change. — [Stripe webhooks doc](https://docs.stripe.com/webhooks)

**Negative balances and races**
- Practitioner design (BabySea): the balance table has `CHECK (credits >= 0)`. Spending is one statement: `UPDATE ... WHERE credits >= p_credits RETURNING credits`. "If two requests race, PostgreSQL serializes the updates." Direct table access is revoked; all changes go through database functions. — [AWS Builder, BabySea](https://builder.aws.com/content/3MIpbExwseghv7OjMRzxICt4wqW/how-babysea-built-atomic-credit-settlement-on-stripe-and-postgres)
- Practitioner bug (16 Jun, likely 2026): read-then-write of an absolute balance let two parallel requests spend one credit two times. Fix: a conditional write (`WHERE remaining >= take`) and a check that exactly one row changed. — [dev.to, "Metering a paid API without overselling"](https://dev.to/ritusmoikaushik/metering-a-paid-api-without-overselling-the-credit-ledger-behind-a-solo-saas-3jej)
- Same source: store credits as integers; write each change to "an append-only ledger with an idempotency key"; keep each grant as a separate lot with its own expiry; consume the soonest-to-expire lot first; run a reconciliation check: "the sum of all ledger deltas for a user == the sum of `remaining` across all their lots". — [dev.to, "Metering a paid API without overselling"](https://dev.to/ritusmoikaushik/metering-a-paid-api-without-overselling-the-credit-ledger-behind-a-solo-saas-3jej)
- Reserve, then settle or refund: reserve credits before the costly call, settle on success, return them on failure. Known failure states: a crash after reserve leaves "ghost reservations" (BabySea runs a worker that finds and refunds them); a late success after a timeout refund must re-deduct. — [AWS Builder, BabySea](https://builder.aws.com/content/3MIpbExwseghv7OjMRzxICt4wqW/how-babysea-built-atomic-credit-settlement-on-stripe-and-postgres)
- Atomic increment, not read-modify-write: the other practitioner's rule is "atomic balance operations that never read before writing". — [dev.to, belazy](https://dev.to/belazy/the-race-condition-youre-probably-shipping-right-now-with-stripe-webhooks-mj4)

**Refunds and Stripe's own credits**
- Fact: if you use Stripe Billing credit grants, "Refunding a payment doesn't restore billing credit grants applied to its invoice." — [Stripe refunds doc](https://docs.stripe.com/refunds)
- Fact: partial refunds are possible and several refunds can exist for one charge, so `charge.refunded` can arrive more than once for one charge. Stripe says to listen to `refund.created` for the refund details. — [Stripe refunds doc](https://docs.stripe.com/refunds)

### Inferences
- **Amount and currency checks.** Stripe's doc tells you to retrieve the session from the API and read `line_items`. From that, calculate credits on the server: map the Stripe Price ID (or your own order row) to a credit amount, and check that `amount_total` and `currency` match the order that you created. Never read the credit amount from a client parameter. Use metadata only if your server wrote it when it made the session. No source that I read states the amount/currency check as a rule; it follows from the Stripe function steps and from the fact that the redirect URL is under user control.
- **Grant key.** Use one key per paid object, not per event: `checkout_session.id` or `payment_intent.id` for top-ups, `invoice.id` for renewals. Put a UNIQUE index on (grant_type, stripe_object_id) in the ledger. Then the webhook, the return page, a manual resend and a recovery script can all run with no double grant.
- **One transaction.** Insert the ledger row and update the balance in one database transaction. The unique-key violation is the "already granted" signal (return success, do nothing).
- **Live mode check.** Check `livemode` on the event or object in production, so a test-mode event that reaches a live endpoint by mistake cannot grant credits. Different webhook secrets per mode already help.
- **Clawback as new rows.** Take credits back with new negative ledger rows keyed by `refund.id` or `dispute.id`. Never edit old rows. Decide on purpose what happens when the user already spent the credits: a debt row and a frozen account is safer than a silent stop at zero.
- **Ledger and constraint.** A CHECK constraint on the balance and a conditional UPDATE are enough for a small SaaS. A full double-entry ledger is a later option.
- **Off-session top-up.** Grant from the `payment_intent.succeeded` webhook, or from the API response if you call the same idempotent grant function with the PaymentIntent ID as key. Do not grant on `processing` or `requires_action`.
- **Daily reconciliation.** Compare the sum of Stripe paid amounts minus refunds with the sum of paid grants in the ledger. This finds a missed webhook (Stripe says event creation can fail) and a double grant.

### Gaps
- Stripe's page does not give an explicit rule to verify amount and currency before fulfilment, or a statement about trust in metadata. The rules above are my reasoning.
- Most practitioner sources on ledger design are personal or vendor posts (dev.to, AWS Builder community, Stigg, Kong). None is a peer-reviewed or audited design. The two posts I used report bugs that the authors hit themselves.
- No public incident where a company lost a known amount of money through double-granted credits was found.
- Stripe Billing's own credit feature (billing credits, credit grants) was not researched as an alternative to a custom ledger.

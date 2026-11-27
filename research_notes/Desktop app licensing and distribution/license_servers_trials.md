# License servers, signed tokens, device seats and trials for an online-only Electron app (state as of 2026-11-19)

Scope note: the team already runs "ThemeBot Cloud" (email 6-digit code sign-in, device seats, 5-minute heartbeat, Ed25519-signed 15-minute passes, recipe steps served per call). Notes focus on what to add or change. Vendor pages were fetched on 2026-11-19. Claims that are my own reasoning sit under Inferences.

## 1. Commercial services: features, SDKs, pricing, lock-in

### Takeaway
Keygen is the closest fit to ThemeBot Cloud (API-first, heartbeats, Ed25519, floating seats, free tier, self-host option, no revenue share). Cryptlex and LicenseSpring are pricier and aimed at classic desktop/enterprise licensing. Lemon Squeezy is closing (its own docs say shutdown on 2027-03-31), so do not build on its license API. Paddle Billing has no confirmed native license keys; pair it with a license service.

### Cited Findings
**Keygen (keygen.sh)**
- Tiers: Dev 1 free (up to 100 active licensed users, 10 releases, hard limit returns HTTP 402), Std 1-5 and Ent 1-3 paid with soft limits. The paid tier prices did not load on the fetched page, so no figures. — [Keygen pricing](https://keygen.sh/pricing/)
- Device activations, floating licenses, offline licenses and entitlements are in ALL tiers including free. Distribution API, audit logs, priority support are Std and up. SAML, IP allow/block lists, custom rate limits, SLA are Ent only. — [Keygen pricing](https://keygen.sh/pricing/)
- "Active licensed user" = a licensed user with API activity in the last 90 days. No revenue share or transaction fees. Whitelabel domain add-on $995/yr per domain; premium SLA $995/mo (Ent). — [Keygen pricing](https://keygen.sh/pricing/)
- Self-host: Keygen CE is free; EE needs a license (single-player license sold online, multi-player via sales; price not shown). — [Keygen pricing](https://keygen.sh/pricing/)
- CE and EE are one codebase under Fair Source. CE is single-tenant with community support. EE-only items named at launch: environments, historical request logs, event/audit logs, advanced permissions. Self-hosted releases land about every 6 months. — [Keygen blog](https://keygen.sh/blog/all-your-licensing-are-belong-to-you/)
- Policy controls: heartbeat (`requireHeartbeat`, `heartbeatDuration` min 60 s, cull strategy `DEACTIVATE_DEAD`), `requireCheckIn` (day/week/month/year), `maxMachines`, `overageStrategy` (default NO_OVERAGE), `machineMatchingStrategy` (MATCH_ANY/TWO/MOST/ALL), `machineUniquenessStrategy` (UNIQUE_PER_POLICY can stop one device starting many trials), `renewalStrategy` (NO_RENEW recommended for trial policies), `expirationBasis` (expiry can start at first use), `protected` (unprotected policies let users self-create trial licenses). — [Keygen policies](https://keygen.sh/docs/api/policies/)
- Heartbeat: default window 10 minutes from last ping; first ping starts the monitor; a missed window deletes the machine (frees the seat); dead machines are culled every 2 minutes. States NOT_STARTED/ALIVE/DEAD/RESURRECTED. — [Keygen machines](https://keygen.sh/docs/api/machines/)
- Fingerprint can be any string, unique within the license. — [Keygen machines](https://keygen.sh/docs/api/machines/)
- Signing: default Ed25519 for license files; Keygen recommends `ED25519_SIGN`, then ECDSA P-256 (FIPS 140-3); RSA-2048 PSS/PKCS1 and RS256 JWT variants also exist. Advice: hard-code account ID and public key in the app, not in env vars or external files. — [Keygen cryptography](https://keygen.sh/docs/api/cryptography/)
- License file = certificate with base64 JSON `{enc, sig, alg}`; may be AES-256-GCM encrypted. Default TTL 30 days. Clients must reject if `issued` is in the future (clock tampering) or `expiry` is past, after verifying the signature. Machine files default to 1 month TTL, 1 hour minimum; no TTL = perpetual and irrevocable. — [Keygen cryptography](https://keygen.sh/docs/api/cryptography/), [Keygen machines](https://keygen.sh/docs/api/machines/)
- No native payment integration; you write webhook logic (Keygen publishes a Paddle example integration). Does not handle payments or tax. — [Freemius roundup, 2026-07-30](https://freemius.com/blog/software-licensing-solutions/), [Keygen Paddle integration](https://keygen.sh/integrate/paddle)

**Cryptlex**
- Starter $100/mo (1,000 active / 20,000 trial activations, 3 products, 100k API calls/mo), Growth $300/mo (5,000 active, hosted floating, usage metering, customer portal), Business $600/mo (10,000 active, on-prem floating, audit logs, custom domain), Enterprise custom (SSO, self-hosted). 30-day free trial, no card. No refunds. Custom integrations are a paid add-on. — [Cryptlex pricing](https://www.cryptlex.com/pricing)
- Hosted floating licenses start at Growth ($300/mo). Licensing only, no payments or tax. — [Cryptlex pricing](https://www.cryptlex.com/pricing), [Freemius roundup](https://freemius.com/blog/software-licensing-solutions/)

**LicenseSpring**
- Free ($0, 100 active licenses, 1 activation per license, 1,000 API calls/mo), Business Starter $199/mo (1,000 licenses, up to 10 activations each, 10k API calls), Business Plus $750/mo (10,000 licenses, unlimited activations, usage metering, audit log, 1M API calls), Enterprise custom (on-prem floating server, air-gapped). Startup program: up to 75% off Business Plus for two years. Node.js SDK listed for Electron; also C++, .NET, Java, Python, Go, Unity, Swift, Android. — [LicenseSpring pricing](https://www.licensespring.com/pricing)
- Freemius calls the fixed cost high for early-stage teams. Licensing only. — [Freemius roundup](https://freemius.com/blog/software-licensing-solutions/)

**Lemon Squeezy**
- Its license API has activate/validate/deactivate, key statuses inactive/active/expired/disabled, 60 requests/min. The docs page states Lemon Squeezy no longer accepts new sign-ups and will shut down 2027-03-31. — [Lemon Squeezy docs](https://docs.lemonsqueezy.com/api/license-api)
- Press/blog reports say Stripe is winding it down in favor of Stripe Managed Payments (merchant of record, 35+ countries); one says digital fulfillment (license keys) needs a separate solution. Several of these are SEO/vendor blogs. — [TechStartups](https://techstartups.com/?p=140481), [Beancount](https://beancount.io/blog/2026/11/10/migrating-lemon-squeezy-polar-paddle-merchant-of-record-revenue-recognition-guide)
- Not confirmed: whether the license API returns signed payloads or supports offline use.

**Paddle**
- Native license-key delivery and the Windows licensing SDK belonged to Paddle Classic; the Windows SDK is retired. I found no Paddle Billing page offering native license keys. Keygen and Glassfy document webhook/notification routes for keys. — [Paddle help (Classic)](https://paddle.com/help/start/intro-to-paddle/selling-a-mac-app-with-trials-and-licensing), [Paddle Windows SDK](https://developer.paddle.com/reference/sdks/windows/license-activation), [Keygen Paddle](https://keygen.sh/integrate/paddle)

**Polar.sh (newer, merchant of record)**
- License-key benefit with activation limit, expiry, prefix; validate/activate/deactivate API; docs recommend validating each session; limit changeable by PATCH. Rate limits and limit-hit responses not found. — [Polar docs](https://polar.sh/docs/features/benefits/license-keys)

**Other 2025-2026 options (Freemius roundup, 2026-07-30; written by Freemius, which ranks itself first)**
- Freemius (merchant of record; desktop/SaaS from 3.8% + 50c on first $50k monthly gross, falling to 0.5% above $100k/mo). Keymint (hardware-bound activation, signed offline files, floating sessions, webhooks; free plan, Startup $29/mo; newer, thin track record). LicenseSeat (Stripe/Gumroad/Lemon Squeezy integrations, offline validation, device fingerprinting; free to 100 devices, paid from $9/mo; floating "coming soon"). — [Freemius roundup](https://freemius.com/blog/software-licensing-solutions/)
- Labs64 NetLicensing: not researched (no fetch done).

### Inferences
- Lock-in risk is lowest for Keygen (CE can be self-hosted; you pin the Ed25519 public key) and highest for merchant-of-record bundles (Freemius, Polar) because they own checkout, customer records and tax.
- ThemeBot Cloud's pass flow (account + device + heartbeat) maps almost one-to-one to Keygen's machine + heartbeat + signed document model. Migration cost would be mapping accounts to Keygen users/licenses and swapping the pass verifier.
- The app is online-only and serves recipe steps per call, so offline-license features (the main selling point of Cryptlex and LicenseSpring tiers) add little.
- No vendor SDK removes the need to gate paid value server-side; per-call recipe delivery already does that and is stronger than any client-side check.

### Gaps
- Keygen paid tier prices and EE price (page did not load).
- Labs64 NetLicensing (not covered).
- Whether Lemon Squeezy's license API signs responses.
- Whether Paddle Billing now has native license keys (only Classic-era sources found).
- Official Stripe confirmation of the 2027-03-31 date (Lemon Squeezy docs state it; other sources are blogs).
- Keygen's official Electron/Node SDK specifics.

## 2. Token design (signed files, short passes)

### Takeaway
ThemeBot Cloud's design (Ed25519, 15-minute passes, embedded public key) matches Keygen's own defaults and advice. Additions to consider: device ID and plan inside the pass, an `issued`-in-the-future check on the client, a hard-coded key with a rotation plan.

### Cited Findings
- Keygen defaults to Ed25519 and recommends it; RSA-2048 and JWT RS256 are offered but ranked after Ed25519 and ECDSA P-256. — [Keygen cryptography](https://keygen.sh/docs/api/cryptography/)
- Keygen signed documents carry `issued`, `expiry`, `ttl`; clients verify the signature first, then reject `issued` > now (possible clock tampering) and `expiry` < now. Assert `alg` equals the expected algorithm before verifying. — [Keygen cryptography](https://keygen.sh/docs/api/cryptography/)
- Hard-code account ID and public key in the application. — [Keygen cryptography](https://keygen.sh/docs/api/cryptography/)
- Keygen's offline defaults are long (30-day license file, 1-month machine file) because they target offline use. — [Keygen cryptography](https://keygen.sh/docs/api/cryptography/), [Keygen machines](https://keygen.sh/docs/api/machines/)

### Inferences
- Suggested pass fields (standard practice, unsourced): `sub` (account), `dev` (device ID hash), `plan`, `ent` (entitlements), `iat`, `exp`, `ver` (min app version), `jti`/nonce, `kid` (key ID for rotation).
- Keep 15 minutes: it equals about 3 missed heartbeats, so a copied pass is useful for little time. Compare against the server time from the last response, not only the local clock.
- Replay protection: bind the pass to the device ID and a session nonce; the server checks the device ID on every recipe call, so a pass copied to another machine fails.
- Ed25519 over RSA: small keys, fast, fewer padding pitfalls. JWT vs PASETO: with a fixed `EdDSA` algorithm and a `kid`, JWT is fine; PASETO v4 removes algorithm choice by design. No source fetched for this comparison.
- Add key rotation (`kid`, ship two public keys) before it is needed; an app with one hard-coded key cannot rotate without an app update.

### Gaps
- No primary source on JWT vs PASETO or on pass lifetimes outside Keygen's offline defaults.
- No source on clock-tampering defenses beyond Keygen's `issued` check.

## 3. Device identity and "new laptop"

### Takeaway
Use OS machine IDs (Windows MachineGuid, macOS IOPlatformUUID, Linux machine-id), hash them per app, treat them as soft identifiers that change on reinstall, and give users self-service device removal with a rate limit.

### Cited Findings
- node-machine-id reads Windows `HKLM\SOFTWARE\Microsoft\Cryptography\MachineGuid` (created at OS install, stable unless reinstalled, an administrator can change it) and macOS IOPlatformUUID (stable unless OS reinstall or logic-board swap, per one description). — [node-machine-id](https://npmjs.com/package/node-machine-id)
- A JUCE forum user reported a self-built Windows ID changing on major Windows updates (anecdote). MAC-address IDs were called unreliable on macOS. — [JUCE forum](https://forum.juce.com/t/better-machine-id/51387)
- Electron apps' macOS device IDs are easy to spoof. — [Mazurok blog](https://maxim.mazurok.com/blog/spoofing-electron-device-id-on-macos)
- Keygen accepts any string as fingerprint, unique per license; `machineMatchingStrategy` accepts partial matches (MATCH_ANY/TWO/MOST/ALL) when several hardware components are sent. — [Keygen machines](https://keygen.sh/docs/api/machines/), [Keygen policies](https://keygen.sh/docs/api/policies/)

### Inferences
- Hash the raw ID with an app-specific salt before sending (raw hardware IDs never leave the PC; no cross-app tracking).
- Do not use the fingerprint as authentication. A spoofed ID only impersonates a device the account already owns; the seat limit and account check still apply.
- "New laptop" flow: seat list in the account page with "Remove device", automatic deactivation on sign-out, and a cap on self-removals (for example 2-3 per 30 days; my suggestion, unsourced) to stop seat swapping between friends.
- Linux machine-id can be duplicated in cloned VMs/containers; add a random per-install ID stored in the user data folder as a second component.

### Gaps
- No vendor documentation found on per-period deactivation limits.
- No data on how often MachineGuid or IOPlatformUUID change after OS feature updates.

## 4. Seats, concurrency, sharing detection

### Takeaway
Heartbeat leasing is the standard model, and Keygen works the same way as ThemeBot Cloud (ping within a window or the seat frees). Sharing detection (IP/country patterns) is not documented as a built-in for any vendor I checked, so build it server-side.

### Cited Findings
- Keygen: first ping starts the monitor; default 10-minute window; missed window deletes the machine; policy minimum 60 s; cull job every 2 minutes. — [Keygen machines](https://keygen.sh/docs/api/machines/), [Keygen policies](https://keygen.sh/docs/api/policies/)
- Keygen `overageStrategy` allows 1.25x/1.5x/2x soft overage instead of a hard stop. — [Keygen policies](https://keygen.sh/docs/api/policies/)
- LicenseSpring: 1 activation per license on Free, up to 10 on Starter, unlimited on Plus. — [LicenseSpring pricing](https://www.licensespring.com/pricing)
- Polar docs say activation limits can cap use per device or IP. — [Polar docs](https://polar.sh/docs/features/benefits/license-keys)

### Inferences
- A 5-minute heartbeat with 15-minute passes is tighter than Keygen's 10-minute default. Make sure a crashed client does not hold a seat for longer than about 2 missed heartbeats plus grace.
- Sharing signals to log (common practice, unsourced): distinct IPs/ASNs and countries per account per day, impossible travel, many device IDs per 30 days, simultaneous sessions near the seat limit. Start with logging and a warning email; block only on clear abuse.
- Count seats atomically (DB transaction or lock) so two machines starting together cannot both take the last seat.

### Gaps
- No vendor feature found for built-in account-sharing detection.

## 5. Trials and abuse prevention

### Takeaway
Published benchmarks agree card-required trials convert much better per trial but bring far fewer sign-ups; numbers vary widely by source and all are vendor blogs or aggregations. For ThemeBot, a credit-based trial plus email verification, disposable-email blocking and a device ID is the cheap first layer; add phone or card only for suspicious cohorts.

### Cited Findings
- Databox: aim for 60% on card-required and 25% on no-card trials. Paddle 2024 report (as cited by Tagada): card-required median 25%, no-card 6-10%. ChartMogul-based summary (Mowt): no-card good 4-6%, great 10-15%; card-required good 25-35%, great 50-60%. Visionary Marketing: opt-out (card) 60.4% vs opt-in 25.2%, card sign-up volume about 30% of opt-in. LeadSync example: no-card gave 27% more paying customers from the same traffic. — [Databox](https://databox.com/converting-trial-users-to-paid-customers), [Tagada](https://www.tagada.io/glossary/free-trial), [Mowt](https://mowt.pages.dev/glossary/trial-conversion-rate), [Visionary Marketing](https://visionary-marketing.co.uk/blog/saas-free-trial-conversion-statistics-2026), [LeadSync](https://leadsync.me/blog/ditching-credit-card-requirements-for-free-trials/)
- Stripe guidance (undated page): block known disposable domains or score email quality in real time (blocklists lag); device fingerprints survive account reset but vendors differ on VPN false positives; phone verification only for high-risk cohorts; card fingerprint ties a trial to a financial identity but slows conversion; for credit trials use hard per-session caps and rate-limit by credential, not only IP; monitor 2-4 weeks first, then tighten in order: bot detection, disposable-email blocking, device fingerprinting, then progressive verification and card. — [Stripe](https://stripe.com/resources/more/how-to-prevent-free-trial-abuse-in-saas-and-ai-products)
- Stripe card `fingerprint` is the same for the same card number, but Apple Pay/tokenized wallets may give changing values; use as a signal, not a hard rule (third-party blog, not Stripe API docs). Stripe Radar has a trial-abuse control (early access by email request; Stripe claims 90% accuracy). — [UserJot](https://userjot.com/blog/stripe-fingerprint-detect-fraud/), [Stripe Radar blog](https://stripe.com/blog/how-stripe-radar-helps-prevent-free-trial-abuse)
- Keygen: trial policy with `machineUniquenessStrategy` UNIQUE_PER_POLICY blocks one device starting multiple trials; use NO_RENEW for trials. — [Keygen policies](https://keygen.sh/docs/api/policies/)

### Inferences
- A credit trial (usage-limited) fits per-call recipe delivery: cap credits per account, per device hash, and rate by IP/subnet.
- Trade-offs: device ID blocks casual repeats but not a reinstall or new VM; email checks block throwaways but not Gmail dot/plus aliases (normalise them); phone adds SMS cost and drop-off; card is strongest but cuts sign-ups.
- Suggested ladder (my proposal): verified email (already done) -> disposable-domain list + alias normalisation -> one trial per device hash -> IP/ASN velocity limits -> phone or card only when flagged or when asking for more credits.

### Gaps
- No benchmark specific to desktop/Electron or AI-credit trials.
- No source on phone-verification drop-off rates.

## 6. Build vs buy

### Takeaway
The hard part is already built. Buy only for payment-to-license automation, offline licenses, audit logs, or to stop maintaining the server. A free Keygen account is a low-risk test; total cost cannot be compared until the Keygen paid price is known.

### Cited Findings
- Keygen free Dev tier covers machines, floating, offline and entitlements up to 100 active licensed users; paid tiers scale by active licensed users with no revenue share. — [Keygen pricing](https://keygen.sh/pricing/)
- Cryptlex from $100/mo; LicenseSpring $199/mo (free tier 100 licenses); Keymint $29/mo; LicenseSeat from $9/mo; Freemius takes revenue share instead of a fee. — [Cryptlex](https://www.cryptlex.com/pricing), [LicenseSpring](https://www.licensespring.com/pricing), [Freemius roundup](https://freemius.com/blog/software-licensing-solutions/)
- Keygen, Cryptlex and LicenseSpring do not handle payments or tax; you add a payment system and webhook glue. — [Freemius roundup](https://freemius.com/blog/software-licensing-solutions/)
- Lemon Squeezy closes 2027-03-31 per its own docs, so payment-provider change risk is real. — [Lemon Squeezy docs](https://docs.lemonsqueezy.com/api/license-api)

### Inferences
- Minimal self-built server: accounts, plan/entitlement table, device table with seat limit, heartbeat endpoint, signed pass issuer (key kept encrypted or in a KMS), payment webhook handler that updates the plan, rate limits, audit log, admin revoke.
- Common mistakes (general practice, no OWASP source fetched): trusting the client clock; unsigned yes/no replies; keys checked only in the client; one public key with no rotation; sending paid value to the client in bulk; no revocation path before pass expiry; seat race conditions; webhooks not verified or not idempotent.
- Per-call recipe delivery is the strongest control and is outside what any license vendor sells. Keep it.
- Worth adding: key rotation (`kid`), client-side `iat` future check, self-service device removal with a limit, webhook idempotency, audit log, sharing signals, the trial ladder above.
- Buying is cheaper if licensing upkeep costs a developer more than a few days per quarter, or if offline/enterprise needs appear; get a Keygen Std quote first. If the app stays online-only and small, self-built stays cheaper.

### Gaps
- Keygen paid price.
- No quantified maintenance-cost data for self-built license servers.
- No OWASP or engineering-talk source retrieved on licensing mistakes.

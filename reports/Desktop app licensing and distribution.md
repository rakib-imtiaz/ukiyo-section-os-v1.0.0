# Guard Vibeport's revenue on the server

Autodesk, Adobe, Microsoft, JetBrains, Cursor and Figma now all ship the same way. The installer is an ordinary download, the account is the license, and a server decides what each signed-in device may do. Autodesk is the clearest case: in 2020 it moved every customer to named-user sign-in to make its products "harder to pirate", and it now allows 3 installs but only one active session, re-checks every 24 hours and allows 30 days offline. None of these vendors stops cracking. Photoshop CC was on torrent sites a day after launch, and both Adobe and Autodesk say they cannot measure piracy. What works is value that only the server can give, and Vibeport already has the strongest form of it, because its build recipe comes from the server one step at a time. The licensing core is built: email-code sign-in, device seats, rotating refresh tokens, Ed25519 15-minute passes and a minimum-version gate. The commercial layer around it is not built. Any free web account gets desktop passes today, the payment code targets Lemon Squeezy (no new sign-ups, closes 2027-03-31), and there is no code signing, download portal, self-serve trial or update feed. Do three things first: make the pass check the plan, start the owner's signing paperwork (up to 30 business days), and move payments to a merchant of record built on Manahouse's webhook design. The recommended desktop prices are Solo at $79/month and Studio at $199/month for 3 computers, both 20% off yearly, plus a 7-day no-card trial with 1 build. On the web, credit packs cost $99, $299 and $899, and each build is billed at its real AI cost × 3. That keeps about 53–60% of each pack after fees, and a small web build still costs 84–92% less than a cheap marketplace freelancer.

## Every major vendor made the account the license

Autodesk shows the full pattern. It launched named-user licensing on 7 May 2020, stopped selling multi-user plans that August, and dropped serial-number activation ([CADnotes](https://www.cad-notes.com/autodesk-multi-user-licenses-retirement-is-moved-to-august/)). CEO Andrew Anagnost said the move would make the products "harder to pirate". Autodesk had seen **about two people sharing each multi-user license** ([Schnitger Corp](https://schnitgercorp.com/2020/03/09/autodesks-anti-piracy-efforts-finally-pay-off-oh-and-the-looming-end-of-maintenance/)). Customers sign in to the Autodesk Account, open Products and Services, and download an installer ([Autodesk install help](https://www.autodesk.com/support/download-install/individuals/configure/install-your-product)). Since 2023 the Autodesk Access app has replaced the old desktop app and handles updates ([ImaginIT](https://resources.imaginit.com/support-blog/introducing-autodesk-access)). A separate licensing service ships its own updates, so Autodesk can change license logic without a product release ([Autodesk Licensing Service](https://autodesk.com/support/technical/article/Autodesk-Licensing-Service-Updates)).

The Autodesk check-in rules are worth copying almost exactly. The first launch must connect. A running product re-checks **every 24 hours**, and a single-user subscription works **up to 30 days offline** with an in-product countdown ([Autodesk licensing FAQ](https://www.autodesk.com/support/account/admin/licensing-faq/authorization)). One subscription installs on **3 devices with one active session**. If Autodesk's own service is down, the product gets a 4-hour temporary license instead of a lock-out (same FAQ). Since early 2025, AutoCAD and Revit ask the user to pause the session on the other device instead of failing silently ([Autodesk forum](https://forums.autodesk.com/t5/installation-licensing/remain-license-compliant-with-new-autocad-and-revit-access/td-p/13301292)). Trials run "typically 30 days" (one listing shows 15 for AutoCAD) and cannot be extended. The intake page refuses a second trial on the same account and product ([Autodesk free trials](https://www.autodesk.com/free-trials); [trial intake](https://www.autodesk.com/products/fusion-360/trial-intake-flow)). Autodesk publishes no device-level trial rule, so new e-mail addresses are its weak spot.

The other big vendors differ only in their numbers. Adobe allows **2 machines, not at the same time** ([Adobe community FAQ](https://community.adobe.com/questions-617/basics-faq-what-is-creative-cloud-and-how-does-it-work-469560)). It validates every 30 days. A summary of its help page gives 99 days offline on annual plans and 30 on monthly plans ([Adobe help](https://helpx.adobe.com/ca/creative-cloud/kb/internet-connection-creative-cloud-apps.html)). Microsoft 365 allows **5 PCs or Macs** and checks at least every 30 days. After about 32 days offline it drops to Reduced Functionality mode, where users can view and print but not edit ([Microsoft Learn](https://learn.microsoft.com/en-us/office/troubleshoot/activation/activation-limits); [Office Watch](https://office-watch.com/2023/check-microsoft-365-licence-grace-period/)). A remote sign-out can take up to 72 hours to reach the app ([University of Windsor KB](https://uwindsor.teamdynamix.com/TDClient/1975/Portal/KB/ArticleDet?ID=82934)). JetBrains assigns licenses to an account, offers an offline activation code, and gives license-server tickets a window of 48 hours to 3 days ([JetBrains sales help](https://sales.jetbrains.com/hc/en-gb/articles/207240845-What-is-the-difference-between-the-subscription-license-and-perpetual-fallback-license); [JetBrains License Server FAQ](https://jetbrains.com/help/license_server/faq.html)).

Small apps and AI-era apps sit at the two ends of this range. Sublime Text trusts the buyer: one key per person on any number of computers, a free evaluation and a nag screen ([Sublime sales FAQ](https://www.sublimetext.com/sales_faq)). Tower gives a 30-day trial and a signed-file route for offline machines ([Tower help](https://www.git-tower.com/help/guides/integration/offline-activation/mac)). Cursor, Raycast and Figma tie everything to the account. Cursor meters a shared usage pool on its own servers, Raycast sells one subscription across devices, and in Figma the seat type is the entitlement ([Cursor docs](https://cursor.com/docs/account/pricing); [Raycast billing](https://manual.raycast.com/billing); [Figma pricing FAQ](https://www.figma.com/pricing-faq/)). Third-party guides report that Cursor blocks repeat trials by machine ID ("too many free trial accounts used on this machine"). Cursor itself has not documented this ([Apidog](https://apidog.com/blog/too-many-free-trial-accounts-used-on-this-machine)).

| Vendor | Identity | Devices | Check-in | Offline limit |
|---|---|---|---|---|
| Autodesk | Named user | 3 installs, 1 active | 24 hours | 30 days |
| Adobe CC | Named user | 2, not at once | 30 days | 30 / 99 days |
| Microsoft 365 | Account | 5 PC/Mac | 30 days | ~32 days, then read-only |
| JetBrains | Account or offline code | Several | Server ticket | 48 h – 3 days |
| Sublime Text | Key per person | Unlimited | None | Nag only |
| Cursor | Account, server-metered | Not published | Every AI call | None |
| Vibeport today | Email-code account | Seats, 15-min active window | 5-min heartbeat | None (online-only) |

Two lessons follow for Vibeport. First, a hard install count matters less than **one active session with a polite conflict dialog**, and Vibeport's 15-minute active window already gives that. Second, offline grace does not matter for builds, because every build step needs the server anyway. The useful part to copy is Microsoft's reduced mode: a lapsed user can still open and export their own projects but cannot start a build.

## Cracks arrive within a day, so the value must stay on the server

Client-side protection has a poor record. Photoshop CC appeared on torrent sites **about 24 hours** after the 2013 subscription launch. The crack isolated the part of the app that called Adobe's servers ([PetaPixel](https://petapixel.com/2013/06/19/adobe-photoshop-cc-has-apparently-been-cracked-one-day-after-launch)). By 2015 an Adobe representative said there was no way to measure piracy ([TorrentFreak](https://torrentfreak.com/adobe-says-piracy-down-but-pirates-still-love-their-software-150922/)). Autodesk's annual reports say the same and expect piracy to stay "a persistent problem" ([Autodesk FY2019 10-K](https://www.sec.gov/Archives/edgar/data/769397/000076939719000016/adsk-0131201910xk.htm)). Autodesk's visible win was legal, not technical. Compliance deals over $500K nearly tripled in FY2020, to 62 ([Schnitger Corp](https://schnitgercorp.com/2020/03/09/autodesks-anti-piracy-efforts-finally-pay-off-oh-and-the-looming-end-of-maintenance/)). Vibeport has no BSA and no audit team, so it cannot copy that lever.

Electron makes the client easier to read than most. Fuses and ASAR integrity checks raise the cost of editing the app. But in 2025 Trail of Bits showed that a local user with write access could bypass them through V8 heap snapshots in Signal, 1Password and Slack (CVE-2025-55305) ([Trail of Bits](https://blog.trailofbits.com/2025/09/03/subverting-code-integrity-checks-to-locally-backdoor-signal-1password-slack-and-more/)). Obfuscated code can be partly restored, and bytecode keeps its strings readable ([TeamDev](https://teamdev.com/mobrowser/blog/how-source-code-protection-works-in-javascript-desktop-apps/)). A user can patch out any check that runs inside the app. Treat the client as untrusted.

Vibeport's design already keeps the brain in the right place. The recipe comes from the server one step at a time, and each call needs a valid pass for a known device ([internal review](../research_notes/Desktop%20app%20licensing%20and%20distribution/internal_costs_and_codebase.md)). A patched client gets a user interface and nothing to build with. No license vendor sells this control, and it is stronger than the client checks that Keygen, Cryptlex or LicenseSpring provide.

The honest limit is the paying user. Vibeport drives the customer's own Claude Code on the customer's PC, so the user can read every recipe step that reaches the CLI. A subscriber can record the steps of one build and pass them on. Seats stop account sharing, but they do not stop someone copying text they have already seen. The cheap defences are:

1. Send only the next step.
2. Bind each step to the session and the project.
3. Keep checking and scoring on the server.
4. Change the recipe often, so a copy goes out of date.

These four are design judgments, not vendor facts. Tell the owner plainly: Vibeport can make piracy inconvenient and unrewarding, but not impossible.

The other risk is hurting honest users. Users complain about Autodesk, Microsoft and JetBrains because of false "invalid license" notices, short offline windows and lock-outs, not because checks exist ([Autodesk forum](https://forums.autodesk.com/t5/installation-licensing-forum/autodesk-genuine-service-error-report-message/m-p/9983006); [JetBrains forum](https://intellij-support.jetbrains.com/hc/en-us/community/posts/206807935/comments/206800769); [Office Watch](https://office-watch.com/2021/check-your-microsoft-365-licence-grace-period/)). Vibeport must never block a paying user because one heartbeat failed. It should retry and show a banner. It should block only when the server says the plan has ended.

## Vibeport's license server is built, but web accounts get desktop passes

The existing server matches the published state of the art. It has email-code sign-in and device seats with 5-minute heartbeats, a 15-minute active window and a `SEATS_FULL` error. Rotating refresh tokens catch a copied sign-in. Ed25519 passes last 15 minutes, and the public key is built into the app. There is a 426 `UPDATE_REQUIRED` gate and an admin API ([internal review](../research_notes/Desktop%20app%20licensing%20and%20distribution/internal_costs_and_codebase.md)). Keygen, the closest commercial service, makes the same choices: Ed25519 by default, a hard-coded public key, and heartbeats that free a seat when the pings stop. Its default window is 10 minutes, which is looser than Vibeport's ([Keygen cryptography](https://keygen.sh/docs/api/cryptography/); [Keygen machines](https://keygen.sh/docs/api/machines/)).

One gap undoes all of this. A free web sign-up or a credit-pack purchase creates an active `plan:'web'` account. Desktop sign-in checks only that the account is active and not past its end date. It never checks the plan ([internal review](../research_notes/Desktop%20app%20licensing%20and%20distribution/internal_costs_and_codebase.md)). So **any web account can get desktop passes today**. The fix is small:

1. Put `plan` and the entitlements into the pass.
2. Refuse desktop passes to web-only accounts with a 402-style "choose a desktop plan" reply.
3. Check the plan again on every recipe call.

Manahouse's access state machine (active, trial, paused, prospect and lapsed, with HTTP 402 when blocked) is the model to port.

A few cheap additions close known holes:

- Add a key ID (`kid`) and ship a second public key, so the signing key can change without a forced app update.
- Make the client reject a pass whose `issued` time is in the future, as Keygen advises against clock tampering. Compare against the server time from the last reply ([Keygen cryptography](https://keygen.sh/docs/api/cryptography/)).
- Put a device hash in the pass, so a copied pass fails on another machine.
- Count seats inside one database transaction, so two computers cannot both take the last seat.

Each of these is a few hours of work.

Device identity should be soft. Hash the OS machine ID (Windows MachineGuid, macOS IOPlatformUUID) with an app-specific salt, and add a random ID per install ([node-machine-id](https://npmjs.com/package/node-machine-id)). MachineGuid changes when Windows is reinstalled, and an administrator can change it. Electron device IDs on macOS are easy to spoof ([Mazurok](https://maxim.mazurok.com/blog/spoofing-electron-device-id-on-macos)). That is acceptable. A spoofed ID only imitates a device on an account that already pays, and the seat limit still applies. For a new laptop, give users a devices page with "Sign out this device". Limit self-removals to about 2–3 per 30 days to stop friends swapping one seat. No vendor publishes a limit like this, so the number is a suggestion.

Buying a license service makes no sense now. Keygen is free up to 100 active licensed users, Cryptlex starts at $100/month and LicenseSpring at $199/month. None of them handles payments or tax ([Keygen pricing](https://keygen.sh/pricing/); [Cryptlex pricing](https://www.cryptlex.com/pricing); [LicenseSpring pricing](https://www.licensespring.com/pricing)). Lemon Squeezy's license API ends with the company on 2027-03-31 ([Lemon Squeezy docs](https://docs.lemonsqueezy.com/api/license-api)). Polar ships device-limited keys, but Vibeport already has stronger controls ([Polar license keys](https://polar.sh/docs/features/benefits/license-keys)). Keep the self-built server. Look at Keygen again only if offline or enterprise licensing becomes a requirement.

## One account page should carry the trial, download, billing and devices

The installer itself needs no protection. A leaked installer is useless without an account, and the signature on it does not identify the buyer. Autodesk puts downloads behind sign-in, while Sublime offers its download to everyone. Both work because the real check happens at first launch ([Autodesk install help](https://www.autodesk.com/support/download-install/individuals/configure/install-your-product); [Sublime sales FAQ](https://www.sublimetext.com/sales_faq)). For Vibeport, put the download after the email-code step anyway. The trial starts with a verified e-mail address, and the step gives a clean count of sign-ups. Serve stable, versioned files from the getvibeport.com domain.

The flow has four steps:

1. A visitor clicks "Start free trial", enters an e-mail address and the 6-digit code, and lands on the account page.
2. The visitor downloads the Windows or macOS installer.
3. The app signs in with the same email code and gets a trial pass.
4. When the user clicks "Upgrade" in the app or on the page, a hosted Checkout opens. The payment webhook updates the plan, and the next 15-minute pass carries it. The user needs no restart and no license key.

After that, the account page shows the plan and renewal date and a "Manage billing" button into the payment provider's portal. It also shows downloads with version notes, the device list with sign-out, and seats for Studio. Autodesk's account page has the same parts: products, current and previous downloads, billing, users, and "sign out from other devices" ([Autodesk account basics](https://www.autodesk.com/uk/support/account/manage/use/explore)). Manahouse already has a device session list with "sign out others" that can be ported ([internal review](../research_notes/Desktop%20app%20licensing%20and%20distribution/internal_costs_and_codebase.md)).

Run the trial on Vibeport's server, not in Stripe. Stripe's new Trial Offer API needs API version 2026-09-30.endive and flexible billing mode, and it does not work with Payment Links or pricing tables. Hosted Checkout supports it only for invited accounts ([Stripe trial offers](https://docs.stripe.com/billing/subscriptions/trials)). Under Managed Payments, Stripe also sends its own trial-start and trial-ending e-mails through Link ([Managed Payments: how it works](https://docs.stripe.com/payments/managed-payments/how-it-works)). A server-side trial needs no payment object at all. The account stays in the `trial` state for 7 days, with one computer and one build. The build cap holds because the server serves each step. Manahouse's invite codes already give a 14-day trial with an AI cap, which is the same mechanism ([internal review](../research_notes/Desktop%20app%20licensing%20and%20distribution/internal_costs_and_codebase.md)).

Trial abuse costs Vibeport little, so the defence can start light. The AI runs on the customer's own Claude plan, so a repeat trial costs a server call, not tokens. The real loss is a user who keeps restarting the trial instead of paying. Stripe advises watching for 2–4 weeks first. Then tighten in this order: bot checks, disposable-e-mail blocking, device fingerprints, step-by-step verification, and finally a card ([Stripe](https://stripe.com/resources/more/how-to-prevent-free-trial-abuse-in-saas-and-ai-products)). For Vibeport, that means:

1. Allow one trial per verified e-mail address, after you remove Gmail dots and plus aliases.
2. Block addresses on a list of disposable domains.
3. Allow one trial per device hash. Keygen's `UNIQUE_PER_POLICY` rule does the same ([Keygen policies](https://keygen.sh/docs/api/policies/)).
4. Limit how many sign-ups can come from one IP address or subnet in a short time.
5. Ask for a card or phone number only when an account is flagged.

## Signing and updates need the owner's US company and weeks of lead time

Unsigned installers will lose customers on both platforms. On macOS Sequoia, users can no longer Control-click past Gatekeeper. They must find "Open Anyway" in System Settings ([MacRumors](https://www.macrumors.com/2024/08/06/macos-sequoia-gatekeeper-security-change/)). electron-updater also needs a signed macOS app before it can update ([electron-builder auto update](https://www.electron.build/v26/docs/features/auto-update)). On Windows, EV certificates stopped giving instant SmartScreen trust in August 2024. All code-signing certificates now count the same, and reputation builds per file ([Microsoft Q&A](https://learn.microsoft.com/en-us/answers/questions/1846647/program-requirements-microsoft-trusted-root-progra); [Microsoft SmartScreen doc](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation)). So the cheapest valid signing route is the right one.

On Windows, that route is Microsoft's Artifact Signing (formerly Trusted Signing), which costs **$9.99/month for 5,000 signatures** ([DevClass](https://www.devclass.com/security/2026/01/14/code-signing-windows-apps-may-be-easier-and-more-secure-with-new-azure-artifact-service/4079554)). It issues public-trust certificates to organizations in 12 jurisdictions, which include the US but not Bangladesh. It issues them to individuals only in the US or Canada ([Microsoft Learn quickstart](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart)). So the owner's US company must apply. It needs its legal name, a company website, a monitored e-mail address on its domain, a business ID and an address. It also needs a named person who passes a government-ID check. Validation takes **1 to 30 business days** (same source). After approval, the developer can sign from CI with a service principal. If Microsoft rejects the company, an OV certificate costs about $219–439/year from resellers, and certificates now last at most 460 days ([SSLInsights](https://sslinsights.com/digicert-vs-sectigo-code-signing/)).

On macOS, the same company enrolls in the Apple Developer Program as an organization. It needs a free D-U-N-S number, which takes up to 5 business days plus up to 2 for Apple to receive it. It also needs a public website on a matching domain ([Apple D-U-N-S help](https://developer.apple.com/support/D-U-N-S/)). The pricing proposal budgets $99/year for the program; check the fee on Apple's page. A GitHub Actions macOS runner can sign and notarize the app with an API key from the owner's team, so nobody needs a Mac. Start both applications this week, because they are the longest waits in the plan.

The update channel should use the standard parts. Use NSIS with electron-updater on Windows, and DMG plus ZIP on macOS. Squirrel.Windows is legacy, and MSIX updates only through the Microsoft Store ([electron-builder targets](https://www.electron.build/docs/targets)). Host `latest.yml` and the files on Vibeport's own domain through the generic HTTPS provider. Use `stagingPercentage` to give a new release to a share of users first ([electron-builder auto update](https://www.electron.build/v26/docs/features/auto-update)). electron-updater checks each Windows update against the certificate subject (`publisherName`), so it will not install a build signed by someone else ([electron-builder security](https://www.electron.build/docs/features/security)). The feed can stay public, because the app checks the account. A beta channel can use `addAuthHeader`, which sends the token only to the feed's own origin (same sources). electron-updater has no "minimum app version" feature, but Vibeport's 426 gate already covers that.

Rebrand before the first signed release. The installers still say ThemeBot and point at the old server address ([internal review](../research_notes/Desktop%20app%20licensing%20and%20distribution/internal_costs_and_codebase.md)). If you change the app name, app ID or publisher after customers install, you must migrate their update path and SmartScreen reputation starts again. Do the rebrand once, then sign.

Hardening is a short checklist, not a project:

1. Turn off the `runAsNode`, `nodeOptions` and `nodeCliInspect` fuses.
2. Turn on `onlyLoadAppFromAsar` and embedded ASAR integrity ([Electron fuses](https://www.electronjs.org/docs/latest/tutorial/fuses)).
3. Use Electron 37.3.1 or later, which has the fix for CVE-2025-55305 ([Trail of Bits](https://blog.trailofbits.com/2025/09/03/subverting-code-integrity-checks-to-locally-backdoor-signal-1password-slack-and-more/)).
4. Keep contextIsolation and the sandbox on.
5. Check the origin of each IPC sender against an allowlist.
6. Set a Content Security Policy and deny permission requests by default ([Electron security](https://www.electronjs.org/docs/latest/tutorial/security)).

Turning off `runAsNode` makes `child_process.fork` of the Electron binary throw an error, so test that the app still starts Claude Code. Do not use heavy obfuscation or bytecode compilers. They slow down a reader and complicate builds, but they do not stop a patch.

## A merchant of record removes tax filing for 3.5–5% of each sale

Plain Stripe is the cheapest option, but it makes the owner the seller. It costs 2.9% + 30¢ per US card, plus 1.5% for international cards and 0.7% for Billing on subscriptions ([Stripe pricing](https://stripe.com/pricing)). The owner must then register for EU VAT from the first EU sale and track US state sales-tax rules. One non-Union OSS return covers the whole EU, and Stripe Tax only calculates the amounts ([Stripe Tax, EU](https://docs.stripe.com/tax/supported-countries/european-union)). A merchant of record registers, collects, files and pays the tax instead. For a team of two, that is worth a few points of margin.

Three merchants of record fit:

- **Stripe Managed Payments** adds **3.5% on top of standard Stripe fees** and covers tax in 80+ countries. It accepts US sellers after an eligibility review ([Stripe Managed Payments](https://stripe.com/managed-payments); [eligibility](https://docs.stripe.com/payments/managed-payments/eligibility); [tax compliance](https://docs.stripe.com/payments/managed-payments/tax-compliance)). It works only with Stripe Checkout and Payment Links, and statements say "Sold through Link". Stripe can refund within 60 days, and it can refund without the owner if a support request waits 48 hours ([Managed Payments: how it works](https://docs.stripe.com/payments/managed-payments/how-it-works)).
- **Paddle** charges **5% + 50¢ all-in** ([Paddle pricing](https://www.paddle.com/pricing)).
- **Polar** charges 5% + 50¢ on its free plan and includes license keys that Vibeport does not need ([Polar fees](https://polar.sh/docs/merchant-of-record/fees)).

Lemon Squeezy is not an option. It takes no new sign-ups and closes on 2027-03-31 ([Lemon Squeezy 2026 update](https://www.lemonsqueezy.com/blog/2026-update)).

The fee gap is small, and it goes against the proposal's choice. By my calculation, a $99 Starter pack costs about $6.64 (6.7%) in fees on Managed Payments and $5.45 (5.5%) on Paddle. A $79 Solo month costs about $5.91 (7.5%) on Managed Payments, because Stripe Billing adds 0.7%, against $4.45 (5.6%) on Paddle. Paddle is cheaper on any sale above about $14. Stripe still wins on other grounds. Manahouse's Stripe Checkout code ports directly. Stripe's Entitlements API sends an event on every subscribe, upgrade and cancel, including a cancel after failed payments ([Stripe Entitlements](https://docs.stripe.com/billing/entitlements?dashboard-or-api=api)). And the owner already knows the Stripe dashboard. Apply for Managed Payments now and build on it. In 2026, access was still through a waitlist ([Lemon Squeezy 2026 update](https://www.lemonsqueezy.com/blog/2026-update)). If approval stalls, switch to Paddle, which needs only a new webhook adapter.

Do not launch on Lemon Squeezy as a stop-gap. A merchant of record holds the customer and payment records ([Polar supported countries](https://polar.sh/docs/merchant-of-record/supported-countries)). So moving subscribers before March 2027 would mean asking each one to enter a card again. The TODO item to set up Lemon Squeezy should be replaced. Also use a Stripe account separate from Manahouse's. Managed Payments checks eligibility and dispute rate per account, and two accounts keep the two businesses' ledgers apart ([Managed Payments eligibility](https://docs.stripe.com/payments/managed-payments/eligibility)).

Reuse Manahouse's payment design, rewritten in TypeScript. Manahouse already verifies the webhook signature and stores each event in an inbox so it skips duplicates. It re-reads the paid session before it grants anything, and it has a `reconcile()` job ([internal review](../research_notes/Desktop%20app%20licensing%20and%20distribution/internal_costs_and_codebase.md)). Stripe itself recommends storing entitlements locally and reconciling with its list API after a missed webhook ([Stripe Entitlements](https://docs.stripe.com/billing/entitlements?dashboard-or-api=api)). Map the subscription states to access once:

| State | Access |
|---|---|
| Active or trialing | Full access |
| Past due | Full access, 7-day banner |
| Canceled or unpaid | Read-only at period end |
| Refunded | Revoke at once |

The refund rule matters because Managed Payments can refund or cancel without the owner's action ([Managed Payments: how it works](https://docs.stripe.com/payments/managed-payments/how-it-works)). Manahouse runs in test mode only and has no Stripe Customer Portal, so the billing-portal link is new work. Three more Manahouse parts are worth porting: Google OAuth with PKCE, staff TOTP and the admin console (businesses, people, payments, requests). The TOTP admin console should replace today's curl-and-`ADMIN_TOKEN` access.

## Price desktop seats on value and web credits on cost

The two products need two price models. Vibeport Desktop runs on the customer's own Claude plan, and Vibeport may not resell Claude usage. So the desktop app sells a software subscription per computer and carries no token cost ([pricing proposal](../research_notes/Desktop%20app%20licensing%20and%20distribution/pricing_proposal.md)). The web version pays for the AI itself, so it sells credits at a fixed markup on real cost. Each build takes credits equal to its AI cost × 3, capped by the "Budget per build". So a web build cannot lose money, whatever it uses (same source).

Real builds show what that cost is. Six single-run builds from the desktop usage log cost **between $10.86 and $85.03** at API rates. A 9-page-type site cost $34.08. Two 16-page-type sites cost $75.87 (135 minutes, 2,418 records) and $85.03 (59 minutes) ([pricing proposal](../research_notes/Desktop%20app%20licensing%20and%20distribution/pricing_proposal.md)). The current recipe checks every page closely, so a build costs **about $4–5 of AI per page type**. Fix rounds cost only $1–2, because the checks use no AI (same source). Cache reads make up 32–57% of each build and cost the same $0.20 per million tokens on Opus 5.5 and Sonnet 5.5.

This is why the planned web mix saves only 20–25%. In that mix, Sonnet builds the pages and Opus does only the fixes. Find a spring, for example, falls from $75.87 to $60.17. The engine fixes from the stuck-builds plan save more. If they cut cache reads by 35%, as the proposal assumes, builds would cost about $6–51 (same source). The proposal prices from the planned web mix before those fixes, rounded up for safety:

| Size | Page types | Our AI cost | Credits at ×3 |
|---|---|---|---|
| Small | Up to 5 | $12–25 | $40–75 |
| Medium | 6–12 | $28–50 | $85–150 |
| Large | 13+ or big catalog | $55–85 | $165–255 |

The buyer's real alternative is a person, and marketplace prices set the lowest anchor. On Freelancer.com, a "pixel perfect Figma Shopify build" with a $250–750 budget drew 51 bids that averaged **$481** ([Freelancer.com](https://www.my.freelancer.com/projects/shopify-development/pixel-perfect-figma-shopify-build)). A PeoplePerHour fixed offer converts a 2-page Figma design for $370, about $185 per page ([PeoplePerHour offer](https://www.peopleperhour.com/hourlie/convert-2-page-figma-design-to-working-shopify-theme/935283)). The only true Liquid-theme package found on Fiverr costs **$1,100 for 5 pages and takes 21 days**. Fiverr's $30–200 gigs use page builders, not themes ([Fiverr listing](https://www.fiverr.com/msaqibimran/be-figma-to-shopify-liquid-coder)). Higher up, freelancers charge $3,000–6,000 for a custom theme, and agencies charge $15,000–35,000, about 2–3 times as much ([Storetasker](https://www.storetasker.com/blog/shopify-developer-rates-the-real-cost-of-hiring-a-shopify-freelancer-or-agency-in-2025)). Fiverr already lists gigs that convert Lovable AI sites to Shopify, so direct human competitors exist ([Fiverr gig](https://fiverr.com/noahshopifyex/convert-lovable-ai-website-to-shopify-wordpress-or-wix)).

**Recommended desktop plans**

| Plan | Monthly | Yearly (20% off) | Includes |
|---|---|---|---|
| Free trial | $0 for 7 days | — | 1 build, 1 computer, no card |
| Solo | $79 | $63/mo ($756/yr) | 1 computer, unlimited builds |
| Studio | $199 | $159/mo ($1,908/yr) | 3 computers on one account |

These prices have four reasons:

- **One build pays for the month.** Solo costs less than one cheap marketplace job: the $481 average bid, or $370 for two pages. A freelancer who resells one build a month is already ahead.
- **It sits next to tools the buyer already pays for.** Page builders cost $24–299/month (PageFly), $23–159 (GemPages) and $99–499 billed annually (Replo) ([PageFly](https://apps.shopify.com/pagefly); [GemPages](https://gempages.net/pricing); [Replo](https://replo.app/pricing)). Cursor goes up to $200 a month ([Cursor pricing](https://cursor.com/pricing)).
- **The yearly discount is normal.** 20% sits in the usual range: Claude gives 15%, PageFly about 17% and Postman up to 25% ([Claude pricing](https://claude.com/pricing); [Postman pricing](https://www.postman.com/pricing/)).
- **Studio rewards teams.** 3 computers for $199 work out at about $66 per seat, which is 16% below three Solo seats.

The strongest case against $79 deserves a hearing. Per-seat developer tools charge much less: Tower costs $69–149 a year, a Figma full seat $16/month and Postman $9–19 ([Tower pricing](https://www.git-tower.com/pricing); [Figma pricing](https://www.figma.com/pricing/); [Postman pricing](https://www.postman.com/pricing/)). The customer also pays Anthropic $20, $100 or $200 a month ([Claude pricing](https://claude.com/pricing)). A Pro plan will probably hit its 5-hour window on a large site, so a solo builder's real cost is closer to **$179/month** ($79 plus $100 for Max) ([internal review](../research_notes/Desktop%20app%20licensing%20and%20distribution/internal_costs_and_codebase.md)). Some marketplace buyers post budgets of only about $200 for a whole conversion, so buyers will compare prices ([PeoplePerHour job](https://www.peopleperhour.com/freelance-jobs/technology-programming/e-commerce-cms-development/shopify-development-from-theme-2419658)). But the counter-argument holds for the target buyer. Vibeport replaces a $481–1,100 job that takes days or weeks, and agencies resell themes for thousands. No one has measured what this segment will pay. So treat $79 as a launch price, watch how many trials convert to paid, and replace the older, lower prices in TODO.md.

The no-card trial is the right choice. First Page Sage studied 86 SaaS companies. With no card, 8.5% of visitors started a trial and 18.2% of trials converted to paid. With a card up front, the rates were 2.5% and 48.8% ([Userpilot, citing First Page Sage](https://userpilot.com/blog/free-trial-conversion-rate/)). Multiplied out, **1.55% of visitors pay without a card and 1.22% with one, so about 27% more customers pay with no card**. That matches LeadSync's reported 27% gain ([LeadSync](https://leadsync.me/blog/ditching-credit-card-requirements-for-free-trials/)). Because the customer's own plan pays for the AI, a no-card trial costs Vibeport almost nothing. One build in 7 days is enough to prove the product, and too little to finish a client job for free.

Web credits follow cost. Credits never expire, and the proposal lists no web trial, because Vibeport pays for the AI there. The free route is the desktop trial ([pricing proposal](../research_notes/Desktop%20app%20licensing%20and%20distribution/pricing_proposal.md)).

**Recommended web credit packs**

| Pack | Price | Credits | Covers about | Kept after fees |
|---|---|---|---|---|
| Starter | $99 | $100 | 1–2 small sites | ~60% |
| Growth | $299 | $330 (+10%) | 4–8 small or 2–3 medium | ~57% |
| Agency | $899 | $1,080 (+20%) | 14–27 small or 4–6 large | ~53% |

The margins hold even when the bonus credits are used. AI is a third of the credits taken, and Managed Payments fees are about 6.4% + 30¢ per pack. So each pack keeps 53–60% after fees even if the customer spends every credit. My own check from the published rates agrees with the proposal's profit figures, and an international card takes 1.5 points more. Desktop keeps about $73 of each $79 Solo payment and about $185 of each $199 Studio payment, after fees that include Stripe Billing's 0.7%. Fixed costs are about $50 a month for the server, Windows signing, the Apple fee, e-mail and the domain, so one subscriber covers them ([pricing proposal](../research_notes/Desktop%20app%20licensing%20and%20distribution/pricing_proposal.md)).

For agencies, the resale numbers are strong. An agency can charge a client $1,500, the low end of the freelance market, for a medium site. It pays about $85–150 in web credits and keeps about 90% of the client price, and it delivers in hours instead of weeks (same source). Even at ×3, a small web build at $40–75 costs 84–92% less than the $481 average Freelancer.com bid (my calculation). Nobody has measured a hosted build yet. The hosted engine does not load personal MCP tools, so real costs may come in lower. The proposal says to review the markup every month from the Usage page data.

These prices need three app changes ([pricing proposal](../research_notes/Desktop%20app%20licensing%20and%20distribution/pricing_proposal.md)):

1. Change the web markup from ×2 to ×3. This is a server setting, and it needs a deploy.
2. Raise the default "Budget per build" from $10 to about $75. Today's default stops every real build early. Later, set the budget by site size once the planning step can tell the size.
3. Add "quote before you build" as the next billing feature. The cheap planning step measures the site and shows the credit estimate before any page is built, so agencies can quote their clients.

The proposal used "Studio" for both a desktop plan and a web pack. The live landing page (2026-11-19) calls the $299 web pack "Growth", so Studio means only the desktop plan.

## Build plan: close the entitlement gap before anything else

Two rules set the order: stop the revenue leak first, and start the slowest outside waits early. Most of the code work is small, because the server, seats and passes already exist. As in TODO.md, "You" means the owner and "Claude" means the developer side. Sizes are rough: S is under a day, and M is a few days.

| # | Work | Reuses | Who | Size |
|---|---|---|---|---|
| **Now** | | | | |
| 1 | Add `desktop_solo` / `desktop_studio`; passes and recipe calls check them | Manahouse access states | Claude | S |
| 2 | Apply for Artifact Signing and Apple (D-U-N-S) | Owner's US company | You | 1–6 week wait |
| 3 | Apply for Managed Payments; Paddle is the fallback | — | You | Review wait |
| 4 | Approve prices; Privacy, Terms, support e-mail | Templates in docs/ | You | S |
| **Before first sale** | | | | |
| 5 | Checkout, webhook, entitlements, daily reconcile | Manahouse webhook | Claude | M |
| 6 | Server-side trial: 7 days, 1 build, 1 PC | Manahouse invite trial | Claude | M |
| 7 | Account page: plan, billing, downloads, devices | Manahouse device list | Claude | M |
| 8 | Rebrand installers, sign in CI | electron-builder config | Claude | M |
| 9 | Hosted update feed with staged rollout | Updater wiring, 426 gate | Claude | S |
| 10 | Fuses, Electron ≥ 37.3.1, IPC origin checks | Pack-time fuse check | Claude | S |
| 11 | Web markup ×2 → ×3; budget default $10 → ~$75 | Existing billing settings | Claude, then "deploy" | S |
| **After launch** | | | | |
| 12 | "Quote before you build" from the planning step | Planning step | Claude | M |
| 13 | Pass: `kid` rotation, device hash, future-`iat` check | Ed25519 passes | Claude | S |
| 14 | Trial limits: alias cleanup, disposable list, IP limits | — | Claude | S |
| 15 | Sharing signals and a warning e-mail | Heartbeat logs | Claude | S |
| 16 | Admin console with TOTP | Manahouse admin, TOTP | Claude | M |
| 17 | Studio invites (named users) | Manahouse people | Claude | M |

The owner's tasks hold up the launch more than the code does. Signing approval can take six weeks, and Managed Payments publishes no review time. Both signing reviews ask for a company website on a matching domain, so put the Privacy and Terms pages on it before the reviewers look. Every change to the live app or Cloud still needs the owner's "deploy", including the markup, the budget default and the pass change. The web version also keeps its existing launch blocker, per-customer build sandboxes. Ship item 1 even before payments exist. It costs almost nothing and closes the only free route to unlimited desktop use.

## Conclusion

The research changes where the risk sits. Crackers are a small threat, because a patched client gets no recipe. The biggest leak is Vibeport's own free web sign-up, which gets desktop passes. The architecture already does better than what license vendors sell, so the remaining work is commercial: payments, a trial, signing and a portal. Two outside clocks set the deadline, not the code: Lemon Squeezy closes in March 2027, and the signing reviews take up to six weeks.

What remains after launch is a product question, not a security one. Paying users can copy the recipe steps that run on their own PC. So the real anti-piracy budget is recipe quality: if the recipe improves faster than copies spread, every copy is out of date. Pricing follows a similar logic. The ×3 markup protects every web build and the desktop app carries no token cost, so the human alternative sets the price (a $481 average bid or a $1,100 three-week Fiverr job), not the $4–5 of AI per page type. Five choices stay open for the owner: the prices, Managed Payments or Paddle, a separate Stripe account, more than 3 Studio seats, and which "Studio" to rename. None of them blocks item 1, so ship it first.

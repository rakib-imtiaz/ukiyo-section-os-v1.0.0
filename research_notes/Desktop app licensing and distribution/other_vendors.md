# Desktop app licensing, distribution and anti-piracy: vendors other than Autodesk (state as of Nov 2026)

Method note: this was a limited pass (about 18 tool calls). Several official pages (helpx.adobe.com, Adobe Genuine FAQ) returned HTTP 403 to the fetch tool, so Adobe facts come from search-result summaries of those pages. Where I could not verify a fact, it is in Gaps. No cracking methods are included.

## Download and installer: public or behind sign-in? Launcher or manager?

### Takeaway
Big vendors use a launcher or account portal (Adobe Creative Cloud desktop app, JetBrains Toolbox). Indie apps give a public installer and let the license key or a trial gate use. The installer is not the protection layer for anyone in this set.

### Cited Findings
- Microsoft 365: you sign in with the Microsoft account (or work/school account) used to buy; a new product key is redeemed at Office.com/setup, one time. — [Microsoft Support](https://support.microsoft.com/en-us/office/how-to-activate-office-5bd38f38-db92-448b-a982-ad170b1e187e)
- JetBrains: fallback (older) versions are downloaded from the JetBrains Account; Toolbox can keep two versions side by side. — [JetBrains sales help](https://sales.jetbrains.com/hc/en-gb/articles/207240845-What-is-the-difference-between-the-subscription-license-and-perpetual-fallback-license)
- Sublime Text: free download for evaluation; a license must be bought for continued use; keys are sold only on the vendor site. — [Sublime buy page, via search summary](https://www.sublimehq.com/store/text)
- Tower: free 30-day trial of all Pro features; there is a command line tool (`gittower license`) for trial, install and deactivation of licenses, including for machines that have no internet. — [Tower help: offline activation](https://www.git-tower.com/help/guides/integration/offline-activation/mac)
- Raycast: one subscription covers all platforms; you sign in with the same Raycast account on each device. — [Raycast billing manual](https://manual.raycast.com/billing)
- Figma: has a desktop app and a web app; the desktop app shows entitlement through the account (a Jan 2026 forum post shows a Dev seat that did not unlock in the desktop app although it worked on the web). — [Figma forum, anecdote](https://forum.figma.com/report-a-problem-6/dev-mode-seat-not-unlocked-in-desktop-app-49999)

### Inferences
- Account-based apps (Raycast, Figma, Cursor) use the same sign-in for download, entitlement and sync. A small team can copy this: public installer, all rights come from the account.

### Gaps
- Whether the Adobe, Cursor, 1Password and Figma installers are public or behind sign-in: not verified in this pass (they are widely known to be public downloads, but I found no cited source).
- Notion, Linear, Postman: not researched. No time budget left.

## Identity and license: account vs key vs file; named user vs device

### Takeaway
Three models: named-user account (Adobe, Microsoft, JetBrains, Raycast, Figma, 1Password, Cursor), license key stored per computer (Sublime), and signed license file generated per machine (Tower offline). Named-user is the norm for subscriptions.

### Cited Findings
- Adobe: activation is tied to the individual with the membership; limit is two machines per individual. — [Adobe community FAQ via search summary](https://community.adobe.com/questions-617/basics-faq-what-is-creative-cloud-and-how-does-it-work-469560)
- Microsoft 365: a subscription is tied to the Microsoft account; Microsoft Entra ID device list is used by admins to remove devices. — [Microsoft Learn activation limits](https://learn.microsoft.com/en-us/office/troubleshoot/activation/activation-limits)
- JetBrains: subscription licenses are assigned to a JetBrains Account; activation by account or by an offline activation code. A perpetual fallback license applies after 12 consecutive months. — [JetBrains sales help](https://sales.jetbrains.com/hc/en-gb/articles/207240845-What-is-the-difference-between-the-subscription-license-and-perpetual-fallback-license)
- JetBrains floating licenses: when accessed through a floating license server, the product is provided "per machine". — [JetBrains legal terms via search summary](https://jetbrains.com/store/license.html)
- Sublime Text: one personal license key covers all computers and OSs where the holder is the primary user; businesses need one license per user. Keys are stored per computer, and a key can be saved as plain text that the app reads but does not write (portable keys). Personal license: one-time purchase with 3 years of updates. — [Sublime sales FAQ](https://www.sublimetext.com/sales_faq); [Portable License Keys](https://sublimetext.com/docs/portable_license_keys.html); [buy page](https://www.sublimehq.com/store/text)
- Tower: a machine-info file from the target machine is turned into a trial or license file on an online machine, then installed on the target. — [Tower help](https://www.git-tower.com/help/guides/integration/offline-activation/mac)
- Figma seat types: Full (all products), Dev (Dev Mode, Slides, FigJam), Collab and View (no Dev Mode). The seat is the entitlement. — [Figma pricing FAQ via search summary](https://www.figma.com/pricing-faq/)
- 1Password: a new device needs approval from an already authorized device, or the emergency kit with the Secret Key. The Secret Key is stored locally. — [1Password community, staff reply](https://www.1password.community/1password-at-home-31/secret-key-unencrypted-within-browser-developer-settings-normal-behavior-24296) (community forum; secondary)

### Inferences
- Sublime shows the trust-based end of the range: license per person, no per-device counting, key files are plain data. Small teams with low piracy exposure can do this.
- Tower's machine-info -> license-file flow is a cheap "signed license file" pattern for air-gapped users. Not needed for an online-only app.

### Gaps
- Whether Sublime or Tower sign their license files cryptographically: not found in a cited source.
- Cursor and Raycast license token format: not publicly documented in what I found.

## Device limits: how many, how deactivation works, what happens at the limit

### Takeaway
Adobe and Microsoft cap installs per user and make you deactivate an old device. JetBrains, Sublime and Raycast are lenient or per-person. At the limit, the user must remove a device in an account page.

### Cited Findings
- Adobe: two machines per individual; the software may not be used on both at the same time. — [Adobe community FAQ via search summary](https://community.adobe.com/questions-617/basics-faq-what-is-creative-cloud-and-how-does-it-work-469560)
- Microsoft 365: one subscription covers up to 5 desktops/laptops (Windows or macOS), 5 tablets and 5 phones; mobile apps and web apps do not count. At the limit, the user removes an install in the Microsoft account page (or an admin removes it in Entra ID). A remote sign-out can take up to 72 hours to be seen by the app (one university guide). — [Microsoft Learn activation limits](https://learn.microsoft.com/en-us/office/troubleshoot/activation/activation-limits); [Univ. of Windsor KB](https://uwindsor.teamdynamix.com/TDClient/1975/Portal/KB/ArticleDet?ID=82934)
- JetBrains: individual licenses can be used on multiple machines; a student pack question on a device limit exists in the forum. I did not get the numeric rule. — [JetBrains support forum](https://intellij-support.jetbrains.com/hc/zh-cn/community/posts/13370736542994/comments/13371557838226)
- Sublime: no device count for personal keys (see above).
- Tower: CLI can deactivate a license. — [Tower help](https://www.git-tower.com/help/guides/integration/offline-activation/mac)

### Inferences
- The "deactivate from an account web page" flow (Adobe, Microsoft) is the standard. A small team needs a devices table in its portal and a "Sign out this device" button that revokes that device's token.

### Gaps
- JetBrains per-user concurrent-use rule for individual subscriptions: sales help page could not be read. Check the JetBrains EULA directly.
- Exact current Adobe wording on what happens when the 3rd machine signs in (the official help page returned 403).
- 1Password, Cursor, Figma device limits: no official figure found.

## Online checks: frequency, offline grace, expiry behavior

### Takeaway
Adobe, Microsoft and JetBrains all tolerate offline use for a bounded time and then degrade (reminders, reduced functionality, or block). Grace numbers differ and are maximums, not promises.

### Cited Findings
- Adobe: apps try to validate every 30 days; annual members get a 99-day offline grace, month-to-month members 30 days. Adobe also says the grace can range from 5 to 30 days depending on subscription status, billing status and whether the purchase was direct or through a reseller. After the grace, one last offline launch is allowed; reminders can be dismissed. — [Adobe help (search summary of helpx page, official page returned 403)](https://helpx.adobe.com/ca/creative-cloud/kb/internet-connection-creative-cloud-apps.html)
- Microsoft 365: checks the plan at least every 30 days. On expiry of the grace the apps go to Reduced Functionality mode (view and print, no edit or create). Observed grace values are about 32 days (46,080 minutes) on a typical machine; Office Watch notes Microsoft has not confirmed these numbers. Enterprises can get up to 180 days of extended offline access by group policy per device. — [Office Watch 2023](https://office-watch.com/2023/check-microsoft-365-licence-grace-period/); [Office Watch 2021](https://office-watch.com/2021/how-to-get-microsoft-365-extended-offline-time/)
- Microsoft: if an unlicensed state continues, "all editing features" are disabled. — [Microsoft Support](https://support.microsoft.com/en-us/office/how-to-activate-office-5bd38f38-db92-448b-a982-ad170b1e187e)
- JetBrains: a JetBrains Account login needs internet; one help page says offline use is allowed for up to 30 days after login (I did not read the page; search summary only). Offline activation code is the official fully-offline route. A JetBrains License Server ticket has a 48-hour (older FAQ) or up to 3-day (newer FAQ) window, meant for server outages, not planned offline work. — [JetBrains License Server FAQ](https://jetbrains.com/help/license_server/faq.html)
- Tower: when a trial lapses, all or part of the functions are disabled automatically (text from a third-party clause sample, not Fournova's own terms). — [LawInsider sample, low reliability](https://lawinsider.com/clause/trial-license-terms)
- Sublime: periodic nag screen on the unlicensed version; users report it appears on save (anecdote; no official frequency). — [Sublime forum, anecdote](https://forum.sublimetext.com/t/cripple-ware/40609)

### Inferences
- Pattern for an online-only app: store a short-lived signed token (for example 7 days), refresh in the background, and on failure show a banner first and block later. This copies Adobe's "reminder then lock" but with a shorter window, because the app needs internet anyway.
- Microsoft's "Reduced Functionality" keeps user documents readable. For ThemeBot, the equivalent is read-only access to the user's own projects.

### Gaps
- Official 99-day / 30-day wording could not be fetched directly (403). Treat as secondary-confirmed.
- Figma desktop offline and license-check interval: no stated number found. Figma staff said a full offline mode is not planned (older forum post).
- Raycast, Cursor, 1Password offline-verification interval: not found.

## Trials: length, card, and repeat-trial prevention

### Takeaway
Most trials are 30 days with no card for desktop tools (Tower, JetBrains-style). Cursor's repeat-trial control is reported (third-party only) to use a device ID. Standard industry tools are device fingerprint, IP velocity and payment-method reuse.

### Cited Findings
- Tower: 30-day free trial with all Pro features. — [Tower pricing via search summary](https://www.git-tower.com/pricing)
- Microsoft: new PCs may ship with a 1-month Microsoft 365 Family trial. — [Microsoft Support](https://support.microsoft.com/en-us/office/how-to-activate-office-5bd38f38-db92-448b-a982-ad170b1e187e)
- Cursor trial: sources disagree (7 days vs 2 weeks); card requirement unconfirmed. Third-party guides say Cursor tracks a machine identifier and blocks "too many free trial accounts used on this machine". — [Verdent guide](https://www.verdent.ai/guides/cursor-free-trial-free-plan); [Apidog blog](https://apidog.com/blog/too-many-free-trial-accounts-used-on-this-machine) (both third-party, unofficial)
- General controls used against trial abuse: device fingerprint (survives incognito, cleared cookies, VPN), signup velocity by IP/subnet/ASN, and reuse of phone number or payment method. — [Stripe guide](https://stripe.com/au/resources/more/how-to-prevent-free-trial-abuse-in-saas-and-ai-products); [Stytch](https://stytch.com/docs/fraud/guides/prevent-free-trial-abuse)

### Inferences
- A cheap stack for a small team: one trial per verified email plus one per device ID (hash of OS machine id stored server-side) plus a block on disposable email domains. Add a card-fingerprint check only if you ask for a card (Stripe gives a fingerprint per card).
- Doing the trial check on the server at sign-in means a reinstall does not reset it.

### Gaps
- Official Cursor trial length and card rule: Cursor's docs page I fetched did not cover it. The page also listed plan names and model names (Plus $8, Premium $30, Super $100, Ultra $200, Cursor-hosted models) that I could not cross-check; I did not find a second source, so treat that pricing as unverified. — [cursor.com/docs/account/pricing](https://cursor.com/docs/account/pricing)
- Adobe, JetBrains, Figma trial rules: not captured here.

## Anti-piracy: what each vendor does; value kept on the server

### Takeaway
Client-side checks are routinely bypassed, so vendors that care keep the value on the server: Cursor (model access and usage pool), Figma (files, collaboration), Raycast (AI, sync), 1Password (vault sync). Adobe uses telemetry and an after-the-fact "Genuine Service". Indie apps accept some piracy.

### Cited Findings
- Adobe Genuine Service (AGS): runs periodic checks for tampering and invalid licenses; visible in Task Manager/Activity Monitor; shows a pop-up if an install is not genuine; Adobe may block serial numbers it sees as misused. Consequences range by region and page: some FAQs say a non-genuine app is disabled after a grace period (one cites 10 days); Adobe's notification page says partial or complete inoperability, suspension or termination is possible. — [Adobe Genuine Service (search summary)](https://helpx.adobe.com/genuine/adobe-genuine-serivce.html); [About Adobe Genuine notifications](https://helpx.adobe.com/x-productkb/global/adobe-genuine-notifications.html); [Adobe blog 2015](https://blog.adobe.com/en/publish/2015/09/15/adobe-genuine)
- Server-side value: Cursor's usage pool is shared across editor, CLI and cloud agents and is metered by Cursor; the model calls run on Cursor's side, so a cracked client has no model access without an account. — [Cursor docs](https://cursor.com/docs/account/pricing) (inference about cracking is mine; the page states the pool and models only)
- Raycast Pro: cloud sync and AI are account features; local models run on the device. — [Raycast billing manual](https://manual.raycast.com/billing); [Raycast Pro intro](https://raycast.com/blog/introducing-raycast-pro)
- Figma: Dev Mode and other products are gated by seat type tied to the account. — [Figma pricing FAQ via search summary](https://www.figma.com/pricing-faq/)
- Sublime: the sales FAQ says nothing about activation checks or how leaked keys are handled. — [Sublime sales FAQ](https://www.sublimetext.com/sales_faq)

### Inferences
- ThemeBot's real value (it drives the user's own Claude Code account, and the portal grants entitlement) is partly client-side. Best cheap protections: (1) server-issued signed tokens with short life and device binding, (2) features that need a server call to work (templates, update feed, cloud project sync, credits), (3) revoke a token or device from the portal, (4) log device count per account to spot key sharing.
- Do not rely on obfuscation of the Electron app. Electron source (asar) is readable by design; treat the client as untrusted.

### Gaps
- Official statements from Cursor or Figma about anti-piracy design: none found. The "value on the server" point is architectural inference, not a vendor quote.
- Notion, Linear, Postman anti-piracy: not researched.

## Effectiveness and user backlash

### Takeaway
Hard evidence on effectiveness is old and thin. Adobe's subscription was cracked within a day in 2013 and Adobe itself admitted it could not measure piracy. Backlash evidence is mostly forum anecdotes.

### Cited Findings
- 2013: Photoshop CC was reported on torrent sites about 24 hours after the subscription launch; cracks reportedly isolated the component that pings Adobe servers. — [PetaPixel 2013](https://petapixel.com/2013/06/19/adobe-photoshop-cc-has-apparently-been-cracked-one-day-after-launch); [Techdirt 2013](https://archive.techdirt.com/articles/20130621/15201423576/adobes-new-subscription-service-goes-live-is-cracked-less-than-24-hours.shtml)
- 2014-2015: Adobe said piracy fell by "hard to measure" amounts, then a representative said there was no way to measure it ("guesstimate"). Adobe reported 5.3 million Creative Cloud subscribers at end of Q3 2015 (up from 2.3 million in Q2 2014). — [TorrentFreak 2015](https://torrentfreak.com/adobe-says-piracy-down-but-pirates-still-love-their-software-150922/)
- Adobe said it did not build the cloud service to curb piracy. — [TechCrunch](https://techcrunch.com/?p=836664)
- Microsoft: users hit "Reduced Functionality" when the license check fails; Office Watch reports restart or sign-out does not reliably reset the grace. — [Office Watch](https://office-watch.com/2021/check-your-microsoft-365-licence-grace-period/)
- JetBrains: forum users complain that the license server data integrity check fails and that the 48-hour window is too short (support engineer says not to count on it). — [JetBrains forum](https://intellij-support.jetbrains.com/hc/en-us/community/posts/206807935/comments/206800769)
- Sublime: users call the nag screen "nag-ware" (anecdote). — [Sublime forum](https://forum.sublimetext.com/t/cripple-ware/40609)

### Inferences
- Honest lesson: a local check only stops honest users from forgetting to pay. What keeps revenue is server-side value plus low friction for paying users. Backlash comes mostly from strict offline limits and from false positives (valid users locked out), so keep a generous grace and a clear "reconnect" message.

### Gaps
- No post-2015 piracy statistics for any vendor. No data on JetBrains, Figma, Cursor or Raycast piracy rates.
- Adobe's 2022+ AGS backlash (for example false positives): not captured.

## Quick comparison (short cells)

| Vendor | Model | Devices | Offline grace |
|---|---|---|---|
| Adobe CC | Named user account | 2 | 30 / 99 days max |
| Microsoft 365 | Account | 5 PC/Mac | ~30 days, then read-only |
| JetBrains | Account or offline code | Multiple (rule unverified) | Server ticket 48h-3d; 30d login claim unverified |
| Sublime | Key per person | Unlimited (per user) | None, nag only |
| Tower | Key or license file | Not found | Trial 30 days |
| Raycast | Account | Not found | Not found |
| Cursor | Account, server metered | Not found | Not found |
| Figma | Account seat | Not found | No full offline |

## What a small online-only Electron team can copy cheaply
1. Account sign-in with a server-issued signed token (short life, 7 days is a reasonable choice; my suggestion, not a vendor figure).
2. A devices page with sign-out and a device cap (Adobe: 2, Microsoft: 5). Start at 2 or 3.
3. Banner first, then read-only, then block (Microsoft's Reduced Functionality pattern).
4. One trial per email and per device, checked on the server (Cursor-style device ID, third-party reports).
5. Put real value on the server (cloud sync, updates, credits, templates) so a patched client gets little.
6. Do not nag on the paid path; Sublime's nag is a documented annoyance.

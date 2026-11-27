# Autodesk (AutoCAD and desktop range): distribution, licensing, anti-piracy (state as of late 2026)

Method note: autodesk.com support/FAQ pages returned HTTP 403 to my fetch tool. Official-page facts below come from search-result extracts of those pages (marked "per search extract") plus reseller, forum and trade-press pages I could open. Verify key numbers on autodesk.com before quoting them. No cracking instructions were collected.

## 1. Portal and download: how does a customer get the software?

### Takeaway
Customers sign in to the Autodesk Account (manage.autodesk.com), open Products and Services, and download an installer for their OS. Autodesk Access (since March 2023) replaced the Autodesk Desktop App and is part of the Autodesk Installer. I found no source that says whether installers are code-signed.

### Cited Findings
- Download path: sign in at manage.autodesk.com, then use the Install dropdown or "Direct download"; "Custom install" lets admins create a package. Installer is EXE (Windows), DMG (macOS), TAR (Linux). For 2025 and newer releases the download is a .7z archive plus an .exe extractor. — [Autodesk install help (search extract)](https://www.autodesk.com/support/download-install/individuals/configure/install-your-product); [Hagerman blog](https://blog.hagerman.com/downloading-your-autodesk-software)
- Autodesk Access replaced the Autodesk Desktop App (ADA). Dates: available from 15 March 2023 with new 2022+ installs and as a direct download; ADA updated to Access from 3 April 2023; Installer self-update rolled out to about mid-May 2023. Installing Access removes ADA. — [ImaginIT](https://resources.imaginit.com/support-blog/introducing-autodesk-access); [Autodesk forum announcement (search extract)](https://forums.autodesk.com/t5/autodesk-desktop-app-read-only/autodesk-desktop-application-ada-is-being-replaced/m-p/11823030)
- Access is part of the Autodesk Installer and cannot be removed. First release has an Updates tab (admin rights needed to install updates) and a link to Products and Services. Admins can block user-installed updates with a registry key. Idle footprint about 34 MB RAM. — [ImaginIT](https://resources.imaginit.com/support-blog/introducing-autodesk-access)
- The licensing component is a separate "Autodesk Licensing Service" (AdskLicensingService / AdskLicensingInstaller.exe). It is not listed in Windows Programs and Features. Its updates ship as a full standalone installer. — [Autodesk Licensing Service Updates (search extract)](https://autodesk.com/support/technical/article/Autodesk-Licensing-Service-Updates); [ImaginIT](https://resources.imaginit.com/support-blog/how-to-uninstall-and-reinstall-the-autodesk-desktop-licensing-service)
- Autodesk Identity Manager (AdskIdentityManager) is the sign-in component. One forum user reports a license-error pop-up in AutoCAD 2024/2025 stopped after reinstalling it. Anecdotal. — [Autodesk forum](https://forums.autodesk.com/t5/installation-licensing/opening-autocad2024-2025-shows-a-licensing-error/m-p/12766683/highlight/true)
- Autodesk says executable digital signatures are invalidated in cracked copies, which implies Autodesk signs its binaries. — [AutoCAD LT 2026 help](https://help.autodesk.com/cloudhelp/2026/ENU/AutoCAD-LT/files/GUID-E2650742-110A-4B87-809E-C32166F6167E.htm)

### Inferences
- Download is gated by account sign-in for paid and trial products (the portal is the only official route), but the installer file itself is just a download; the real gate is the license check at first launch.
- Splitting the app, the licensing service and the identity component lets Autodesk update licensing logic without a full app release.

### Gaps
- No source confirmed installer signing or Authenticode details directly.
- Whether Access removes or keeps AdskLicensingService: not found.
- Exact role of Identity Manager beyond sign-in: no official page opened.

## 2. Licensing model: named user, retired models, Flex, education

### Takeaway
From 2020 Autodesk moved everything to named-user (Autodesk ID sign-in) subscriptions, ended multi-user/network plans, and dropped serial-number activation. Flex is a prepaid token pay-as-you-go option on top of that.

### Cited Findings
- Named-user licensing launched 7 May 2020. From 7 Aug 2020 Autodesk stopped selling multi-user plans. Maintenance Plan renewals ended 7 May 2021. Sources differ: some say multi-user subscriptions could be renewed until 7 Aug 2022. — [CADnotes](https://www.cad-notes.com/autodesk-multi-user-licenses-retirement-is-moved-to-august/); [AUGI via Issuu](https://issuu.com/augi/docs/aw202106hr/s/12431050); [Schnitger Corp](https://schnitgercorp.com/2020/03/09/autodesks-anti-piracy-efforts-finally-pay-off-oh-and-the-looming-end-of-maintenance/)
- Trade-in: one multi-user seat could become two single-user subscriptions (2:1, first renewal only). — [The CAD Geek](https://thecadgeek.com/blog/autodesk-announces-the-retirement-of-multi-user-network-subscriptions/)
- CEO Andrew Anagnost (earnings call, Feb 2020): Autodesk "will be moving everyone to named licenses" instead of serial numbers, to "better serve our paying customers" and make products "harder to pirate." Autodesk saw about two people per multi-user license. — [Schnitger Corp](https://schnitgercorp.com/2020/03/09/autodesks-anti-piracy-efforts-finally-pay-off-oh-and-the-looming-end-of-maintenance/)
- Flex: prepaid tokens, used at a product-specific daily rate; tokens consumed every 24 hours while a product is open; admins assign users in the Autodesk Account; tokens valid one year, no rollover; users lose access when tokens run out. Flex replaced Cloud Credits on 29 March 2022. — [Autodesk Flex page (search extract)](https://www-pt.autodesk.com/buying/flex); [ImaginIT](https://resources.imaginit.com/building/what-is-autodesk-flex-licensing-and-how-does-it-work)
- Admin "multi-user" now means a team plan with several named users. Each person needs an assigned seat. — [Redress Compliance](https://redresscompliance.com/autodesk-enterprise-licensing-guide.html) (advisory vendor, not Autodesk)

### Inferences
- The model is: identity (Autodesk ID) = entitlement. The seat lives on the server and the PC holds only a cached, time-limited authorization.

### Gaps
- Education license rules (12-month renewable, student verification) not researched in depth.
- Exact retirement date of serial-number activation for each year of release: conflicting dates between sources.

## 3. Online checks, offline grace, devices, sign-out

### Takeaway
First use needs the internet. Running software re-checks every 24 hours. A single-user subscription may work offline up to 30 days. Install on up to 3 devices, but only one active session at once.

### Cited Findings
- Offline up to 30 days without interruption on single-user access; usage not logged while offline; in-product messages count down the days, with a different message in the last 3 days. — [Autodesk licensing FAQ (search extract)](https://www.autodesk.com/support/account/admin/licensing-faq/authorization); [Arkance](https://www.arkance.us/blog/can-i-use-my-named-user-subscription-offline)
- First launch must connect to authorize. If the product stays open, it checks authorization once every 24 hours. — same Autodesk FAQ (search extract)
- Up to 3 devices installed per single-user subscription, one active session at a time. — same Autodesk FAQ (search extract)
- During an Autodesk service outage, a new start gets a temporary license for up to 4 hours. — same Autodesk FAQ (search extract)
- Two concurrent sessions on different devices is called non-compliant. Staff post (Jan 2025 thread): AutoCAD and Revit now show a notice asking the user to pause the session on one device or sign in as a different user; earlier, up to two sessions were tolerated. — [Autodesk forum](https://forums.autodesk.com/t5/installation-licensing/remain-license-compliant-with-new-autocad-and-revit-access/td-p/13301292) (via search extract; page itself returned 403)
- Third-party sources disagree on when the 30 days begins (from activation vs from going offline). Use the Autodesk wording. — search summary of [Arkance](https://www.arkance.us/blog/can-i-use-my-named-user-subscription-offline) and [CADD Microsystems](https://caddmicrosystems.com/blog/can-i-use-my-named-user-subscription-offline)

### Inferences
- Design pattern worth copying: short token (24 h refresh while running), long offline grace (30 d) with a visible countdown, hard device cap, and a gentle conflict dialog ("pause the other session") rather than silent lock-out.

### Gaps
- Exact behaviour at day 31 (assumed: product won't start until it reconnects and re-authorizes). Not confirmed in a primary page I could open.
- How sign-out of other devices works technically: not documented in what I found.

## 4. Plans and trials

### Takeaway
Monthly, annual and 3-year plans exist. Trials are typically 30 days (AutoCAD pages list 15 days in one extract) and cannot be extended. Anti-repeat uses per-product account history; I found no confirmed device-level rule.

### Cited Findings
- Plans: monthly, annual, 3-year. Example single-user AutoCAD prices from Autodesk's FAQ extract: $2,095/yr, $6,285 per 3 years (billed annually), about $260/month; trackers show other numbers, so check the live page. — [Autodesk AutoCAD FAQ](https://autodesk.com/solutions/autocad-subscription-faq); [Capterra](https://www.capterra.com/p/265024/AutoCAD/pricing/)
- Trial: "typically 30 days"; AutoCAD and AutoCAD LT listed at 15 days on the free-trials page (one extract; check). Trials cannot be renewed or extended. — [Autodesk free trials](https://www.autodesk.com/free-trials)
- If no payment method was taken, the trial expires on its own; if one was, the user must turn off auto-renewal before the end. Card requirement varies by product. — [Autodesk free trials FAQ (search extract)](https://www.autodesk.com/free-trials)
- Trial intake page shows a message like "it looks like you've already completed a trial of this product," so trial history is checked per account and product. — [Autodesk trial intake](https://www.autodesk.com/products/fusion-360/trial-intake-flow)
- Trial and education use is non-commercial. — [Autodesk trial intake](https://www.autodesk.com/products/forma/trial-intake)

### Inferences
- Autodesk ties trial to the Autodesk ID and product. Repeat trials with new emails are the obvious weak spot; I found no public detail on device or card fingerprinting.

### Gaps
- Per-device trial rule and any fingerprinting: not found.
- Whether AutoCAD trial is 15 or 30 days today: sources conflict.

## 5. Anti-piracy

### Takeaway
Autodesk layers server-side seat checks (named user), the Autodesk Genuine Service nag/notice system, audits through its compliance team, law firms and BSA, and public warnings about malware in cracks.

### Cited Findings
- Genuine Service: periodically runs validation tests for issues with program files and invalid licenses; scans Autodesk software data plus computer and network information that may include unique identifiers. Notices appear in-product as a series, first saying software is non-valid, later warning of lost access, and repeat until fixed. — [Autodesk Genuine FAQ (search extract)](https://www.autodesk.com/genuine/frequently-asked-questions-old); [Autodesk resolve page](https://www.autodesk.com/genuine/resolve-non-genuine-software). Older FAQ said US and AutoCAD products first.
- Users have complained of false "invalid license" notices and a daily "Genuine Service Error Report" pop-up. Anecdotal. — [Autodesk forum](https://forums.autodesk.com/t5/installation-licensing-forum/autodesk-genuine-service-error-report-message/m-p/9983006); [Autodesk forum](https://forums.autodesk.com/t5/installation-licensing-forum/autodesk-genuine-service-message-appears/m-p/9183916)
- Audits: start with a letter from Autodesk's law firm or BSA; also internal compliance team, SIIA. Settlements often demand payment at multiples of list price (one law firm says 3x MSRP, unverified) plus future compliance terms. Law-firm marketing, treat as biased. — [Scott & Scott](https://scottandscottllp.com/practice-areas/software-disputes/autodesk-software-audits/)
- Legal action example from 2009: BSA settled with Taney Engineering (Nevada) for $205,000 plus deletion of copies. — [InsuranceNewsNet](https://insurancenewsnet.com/oarticle/BSA-Settles-Lawsuit-Against-Nevada-Based-Engineering-Company-for-205000-a-104782)
- High-level crack picture from Autodesk's own help: cracks remove copy protection, can add malware or code that steals files, break executable signatures, and block updates, so cracked copies must be reinstalled. — [AutoCAD LT help](https://help.autodesk.com/cloudhelp/2018/ENU/AutoCAD-LT/files/GUID-27EF4004-9316-40CC-9F97-EABE1006E73C.htm). Which layers matter: local license-check code and the local license cache are what cracks replace; server-side seat checks are what named-user licensing added. I did not collect method detail.
- Autodesk 10-Ks: cannot measure piracy; expects it to stay a "persistent problem," especially in emerging markets. FY2017 filing says the move to subscription and cloud will "shift the incentives and means" of piracy. — [FY2017 10-K](https://www.sec.gov/Archives/edgar/data/0000769397/000076939717000014/adsk-0131201710xk.htm); [FY2019 10-K](https://www.sec.gov/Archives/edgar/data/769397/000076939719000016/adsk-0131201910xk.htm)

### Inferences
- A small team can copy: server-checked seats, short refresh with offline grace, signed binaries, tamper detection with escalating notices, audit-style follow-up for businesses. It cannot copy Autodesk's legal and BSA reach.
- Local checks alone are always patchable; the stronger defence is that value (updates, cloud features, files) needs the account.

### Gaps
- Exact telemetry Autodesk collects: only the FAQ wording above.
- Any 2025-2026 AutoCAD lawsuit: none found.

## 6. Results and criticism

### Takeaway
Autodesk reported a sharp rise in compliance deals in FY2020 as it pushed named users; no published figure shows how much piracy fell. Complaints centre on forced sign-in, session limits and licensing errors.

### Cited Findings
- FY2020 (year to Jan 2020): 62 compliance deals over $500K and 14 over $1M, almost 3x FY2019; China about 20% of them. Schnitger says the subscription move was partly meant to turn non-compliant users into paying ones. — [Schnitger Corp, Mar 2020](https://schnitgercorp.com/2020/03/09/autodesks-anti-piracy-efforts-finally-pay-off-oh-and-the-looming-end-of-maintenance/)
- Critics: removal of network licensing "to the benefit of Autodesk only" (forum opinion, 2020). — [Autodesk forum](https://forums.autodesk.com/t5/subscription-changes/removal-of-nlm-is-short-sighted/m-p/9344024)
- Enterprises say it created compliance risk because every user needs a seat. — [Redress Compliance](https://redresscompliance.com/autodesk-enterprise-licensing-guide.html)
- Session-limit enforcement upset users who shared two machines. Anecdotal. — [Autodesk forum](https://forums.autodesk.com/t5/installation-licensing/is-it-possible-to-use-one-autodesk-account-for-multiple-windows/td-p/6966610)

### Inferences
- The compliance-deal jump suggests the named-user push and audits worked together, but cause is not proven.

### Gaps
- No independent measurement of piracy before and after. Reddit threads not found. Autodesk 10-K text after FY2019 not checked.

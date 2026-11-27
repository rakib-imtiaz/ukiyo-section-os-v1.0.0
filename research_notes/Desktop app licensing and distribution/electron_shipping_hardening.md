# Shipping and protecting a commercial Electron desktop app (Windows, macOS, Linux) — state as of 2026-11-19

Method note: about 14 tool calls. Search summaries were produced by a small model, so pages marked "verify" should be re-read before they go into a client document. Items with no source are in Gaps or Inferences, not in Cited Findings.

## 1. Windows code signing in 2026 (OV vs EV, cloud signing, cost, non-US eligibility, SmartScreen)

### Takeaway
EV no longer gives instant SmartScreen trust (since Aug 2024), so a cheap OV cert or Microsoft's Artifact Signing is enough for a normal app. Artifact Signing (renamed from Trusted Signing) is about $10/month and, per Microsoft docs updated Nov 2026, accepts organizations in 12 jurisdictions that do NOT include Bangladesh. The US business owner's company can qualify; the developer's location does not matter if the legal entity is the US company.

### Cited Findings
- Artifact Signing is the new name of Trusted Signing, with no functional change. Pricing is unchanged: Basic $9.99/month for 5,000 signatures, $0.005 per extra signature (price date: search summary of Jan–Mar 2026 sources; Microsoft's pricing page rendered no numbers when fetched, so verify). — [DevClass, 2026-01-14](https://www.devclass.com/security/2026/01/14/code-signing-windows-apps-may-be-easier-and-more-secure-with-new-azure-artifact-service/4079554); [MS pricing page](https://azure.microsoft.com/en-us/pricing/details/artifact-signing/)
- Plan tiers: Basic = 5,000 signatures/month and 1 of each certificate profile type; Premium = 100,000 signatures/month and 10 of each. — [Azure pricing page](https://azure.microsoft.com/en-us/pricing/details/artifact-signing/)
- Eligibility (Microsoft Learn quickstart, page updated 2026-11-17): Public Trust certificates are for ORGANIZATIONS in the US, Canada, EU, UK, Australia, New Zealand, Japan, South Korea, Singapore, Switzerland, Norway and Israel. INDIVIDUAL developers must be in the US or Canada. — [Microsoft Learn quickstart](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart)
- Organization validation needs: the legal entity name, a website of that entity, a monitored email on the entity's domain, a business identifier, the business address, and a named representative who completes government-ID verification. Processing takes 1 to 30 business days. Documents must be issued within the last 12 months. — [Microsoft Learn quickstart](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart)
- Individual validation uses the Azure billing account (type Individual) and a government ID check through AU10TIX and Microsoft Authenticator. — [Microsoft Learn quickstart](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart)
- Artifact Signing accounts exist only in listed Azure regions (for example East US, West Europe, Japan East). The signer is a cloud service, so the build can run anywhere with Azure sign-in. — [Microsoft Learn quickstart](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart)
- Microsoft's Trusted Root Program text: from August 2024 all EV code-signing OIDs were removed from existing roots, and all code-signing certificates are treated equally. — [Microsoft Q&A quoting the program requirements](https://learn.microsoft.com/en-us/answers/questions/1846647/program-requirements-microsoft-trusted-root-progra)
- Microsoft's SmartScreen doc says EV used to give positive reputation by default, this no longer exists, and paying a premium for EV only to avoid SmartScreen is no longer justified. Reputation is tracked per file hash and every new build starts at zero. — [Microsoft Learn SmartScreen reputation](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation) (via search summary; verify wording)
- DigiCert's own note: EV may still give trust signals, but Microsoft no longer guarantees EV-signed apps avoid SmartScreen warnings. — [DigiCert KB](https://knowledge.digicert.com/alerts/ev-signed-application-showing-microsoft-defender-smartscreen-warnings)
- ToDesktop (an Electron packaging vendor) published a PSA that EV certs do not grant immediate reputation anymore. — [ToDesktop blog](https://www.todesktop.com/blog/posts/windows-apps-psa-ev-certs-do-not-grant-immediate-reputation-anymore)
- Reseller prices per year (not list prices, vary by reseller): Sectigo OV about $219–322; Sectigo EV about $287–500; DigiCert OV about $380–439; DigiCert EV about $519–685. SSL.com eSigner: no clear base price found; one SSL.com page shows extra credentials at $20/month. — [SSLInsights](https://sslinsights.com/sectigo-code-signing-certificate-guide/), [SSLInsights DigiCert vs Sectigo](https://sslinsights.com/digicert-vs-sectigo-code-signing/), [SSL.com eSigner pricing](https://www.ssl.com/guide/esigner-pricing-for-code-signing/amp/)
- Since 2026-03-01, CA/B Forum ballot CSC-31 caps code-signing certificate validity at 460 days, so multi-year certs are gone. EV is mandatory only for kernel-mode drivers. — [SSLInsights](https://sslinsights.com/digicert-vs-sectigo-code-signing/) (reseller blog; verify against the CA/B Forum ballot)
- One forum user reported an OV-signed app stopped triggering SmartScreen after several months. This is an anecdote, not Microsoft policy. — [Xojo forum](https://forum.xojo.com/t/microsoft-smartscreen-and-ov-certificates/86735)
- A Microsoft Q&A thread reports that SmartScreen reputation reset after an EV certificate renewal. This is a community report. — [Microsoft Q&A](https://learn.microsoft.com/en-us/answers/questions/5900208/smartscreen-reputation-reset-following-ev-certific)

### Inferences
- Bangladesh is not on the Artifact Signing organization list. The developer cannot register a Bangladeshi company or sign as an individual there. A US legal entity owned by the business owner is eligible, and the owner (or the named representative) must do the ID check. The developer can then sign in CI using a service principal. Confirm that the owner is willing to hold the Azure subscription.
- Because EV buys no SmartScreen shortcut, OV plus Artifact Signing is the lowest-cost route. A hardware-token or cloud-HSM OV/EV from DigiCert, Sectigo or SSL.com is the fallback if Microsoft rejects the entity.
- SmartScreen warnings on early downloads will probably still appear while reputation builds, even when signed. Per-file reputation means frequent releases keep resetting it; the signing identity (certificate subject) is the stable part. How much the publisher identity helps is not clearly documented (see Gaps).

### Gaps
- The CA/B Forum 2023 rule (private keys on FIPS 140-2 L2 / EAL4+ hardware for all code-signing certs, from 2023-06-01) was not fetched or sourced here. I know it from background knowledge only; cite the CA/B Forum Code Signing Baseline Requirements before use.
- Official DigiCert KeyLocker and SSL.com eSigner price lists were not found; only reseller numbers.
- Whether Bangladesh-based organizations can use DigiCert/Sectigo/SSL.com OV (they do accept many countries) was not checked.
- Exact SmartScreen reputation mechanics (how many installs, how long) are not published by Microsoft.

## 2. macOS: Developer ID, notarization, hardened runtime, Gatekeeper, cost

### Takeaway
Ship outside the App Store with a Developer ID certificate plus notarization. Since macOS Sequoia, an unsigned or un-notarized app cannot be opened with Control-click; users must go to System Settings > Privacy & Security and choose "Open Anyway", which most customers will not do.

### Cited Findings
- Apple, macOS Sequoia: users can no longer Control-click to override Gatekeeper for software that is not signed correctly or notarized; they must go to System Settings > Privacy & Security. — [MacRumors, 2024-08-06](https://www.macrumors.com/2024/08/06/macos-sequoia-gatekeeper-security-change/); [iDownloadBlog](https://www.idownloadblog.com/2024/08/07/apple-macos-sequoia-gatekeeper-change-install-unsigned-apps-mac/)
- Apple recommends notarization for software distributed outside the Mac App Store; the notary service scans Developer ID-signed software automatically. — [MacRumors](https://www.macrumors.com/2024/08/06/macos-sequoia-gatekeeper-security-change/)
- Conflict: OSNews reported that macOS 15.1 removed the ability to launch unsigned apps without disabling protections; iDownloadBlog says per-app manual approval still works. Not resolved against Apple docs. — [OSNews](https://www.osnews.com/story/141055/bug-or-intentional-macos-15-1-completely-removes-ability-to-launch-unsigned-applications/); [iDownloadBlog](https://www.idownloadblog.com/2024/08/07/apple-macos-sequoia-gatekeeper-change-install-unsigned-apps-mac/)
- Organization enrollment needs a D-U-N-S number (free, Apple says up to 5 business days from D&B, then up to 2 days for Apple to receive it), legal entity status, legal binding authority, and a public website whose domain matches the organization. — [Apple D-U-N-S help](https://developer.apple.com/support/D-U-N-S/); [third-party guide](https://prompt-engage.helpscoutdocs.com/article/2282-apple-developer-enrollment)
- Apple's membership page lists "Mac software notarization" as a membership feature and says organizations can enroll as well as individuals. — [Apple compare memberships](https://developer.apple.com/support/compare-memberships/)
- Electron: the cookieEncryption fuse needs the macOS app to be code signed. — [Electron fuses doc](https://www.electronjs.org/docs/latest/tutorial/fuses)
- electron-updater requires a signed macOS app for auto-update to work. — [electron-builder auto update (v26)](https://www.electron.build/v26/docs/features/auto-update)

### Inferences
- A US company (the business owner's) is the natural Apple Developer account holder. The developer in Bangladesh can build and notarize through CI using an App Store Connect API key issued to the owner's team, so the developer does not need to hold the account.
- Notarization needs macOS and Xcode tools in the pipeline. A GitHub Actions macOS runner removes the need for a Mac.

### Gaps
- The $99/year program fee, hardened-runtime entitlement details (for example allow-jit / unsigned-executable-memory for Electron), and Bangladesh-specific enrollment/payment issues were not confirmed from Apple pages in this pass. The $99 figure is background knowledge only; verify on developer.apple.com/programs.
- The macOS 15.1 conflict above is unresolved.

## 3. Installers and updates (electron-builder / NSIS / MSIX / Squirrel / electron-updater)

### Takeaway
Use NSIS plus electron-updater on Windows and DMG/ZIP plus electron-updater on macOS. Squirrel.Windows is legacy and MSIX is for Store/enterprise only. Private feeds, staged rollouts and minimum OS versions are supported; "force minimum app version" is not a built-in feature and needs server logic.

### Cited Findings
- NSIS is the common consumer target and is handled by electron-updater. Squirrel.Windows is labelled legacy/deprecated; new projects should use NSIS. MSIX is a beta target (since v27), updates go through the Store, and electron-updater does not support AppX. — [electron-builder targets](https://www.electron.build/docs/targets), [electron-builder win](https://www.electron.build/docs/win), [AppX docs](https://www.electron.build/docs/appx)
- Signing config: v26 used `win.azureSignOptions` for Azure Trusted Signing. v27 removed it in favor of `win.sign` (`electron-builder migrate-schema` rewrites it). — [electron-builder win](https://www.electron.build/v26/docs/win) (via search summary; check installed version)
- Built-in providers: GitHub Releases, S3, DigitalOcean Spaces, Keygen, generic HTTP(S). — [electron-builder auto update](https://www.electron.build/v26/docs/features/auto-update)
- Authenticated feeds: pass `requestHeaders` when creating the updater, or call `addAuthHeader()` (for example a Bearer token). Private GitHub repos need `GH_TOKEN` on the user machine, which the docs call a "very special" case. — [electron-builder auto update](https://www.electron.build/v26/docs/features/auto-update)
- Auth headers and query strings are sent only to the feed's origin; downloads from other origins (for example a redirect to a presigned storage URL) go without them. — [electron-builder security doc](https://www.electron.build/docs/features/security) (verify; fetched via summary)
- Staged rollout: set `stagingPercentage` (0–100) in `latest.yml` / `latest-mac.yml`. Each install gets a persistent random ID. To pull a bad staged release, publish a higher version. A value of 0 blocks everyone (community report). — [electron-builder auto update](https://www.electron.build/v26/docs/features/auto-update); [Medium/GitHub issue summary via search](https://github-redirect.dependabot.com/electron-userland/electron-builder/issues/6231)
- `minimumSystemVersion` in UpdateInfo limits updates by OS kernel version (matches `os.release()`); it is about the OS, not the app version. — [electron-builder auto update](https://www.electron.build/v26/docs/features/auto-update)
- Update verification: electron-updater verifies code signatures on macOS and Windows. With `win.verifyUpdateCodeSignature` (default true), `publisherName` is written to `app-update.yml` and each update is checked against the certificate subject. The page also claims Ed25519-signed `latest*.yml` manifests that fail closed. This Ed25519 claim is from a small-model summary of a docs page I could not cross-check; verify in the installed electron-updater version before relying on it. — [electron-builder security doc](https://www.electron.build/docs/features/security)

### Inferences
- A "minimum app version" gate is easiest on the server: the sign-in API returns 426/"update required" when the client version is below a floor, and the app shows an update screen. This also works against replay of old builds. No source for a built-in feature was found.
- For private downloads: serve `latest.yml` and installers from the app's own API behind the user's session token (set with `addAuthHeader`), or return short-lived presigned S3/R2 URLs from a custom endpoint. Because the header is dropped on cross-origin redirects, a redirect to R2 works as long as the presigned URL carries its own auth.

### Gaps
- No source found for an official "custom provider" pattern or for presigned-URL examples in electron-updater; the above is design reasoning.
- Differential (blockmap) update behavior with private feeds was not checked.
- Linux details (AppImage, deb, rpm; AppImage updates via electron-updater; signing via GPG) were not researched. Linux is a "briefly" item: ship AppImage + deb if needed; signing is optional and rarely enforced.

## 4. Gated downloads (installer behind a login)

### Takeaway
Gating the installer is a convenience and a tracking tool, not a protection, when the app itself needs sign-in. Keep it simple: one login-protected portal page that issues a short-lived link.

### Cited Findings
- No vendor-specific source on portal download patterns was retrieved in this pass. The electron-builder feed headers behavior above (headers sent only to the feed's origin) is the only cited, relevant technical fact. — [electron-builder security doc](https://www.electron.build/docs/features/security)

### Inferences
- The common pattern (from general practice, not researched): the portal checks the session and entitlement, then redirects to a presigned URL that expires in minutes. This keeps the file URL from being shared and gives download counts.
- If the app is online-only and checks a license server on start, a leaked installer is useless without an account. So the value of gating is small: it hides pre-release builds and reduces support noise. It does not stop someone from tampering with a copy they obtained (see section 5).
- Signed installers can be shared safely because the signature does not identify the buyer; per-buyer watermarking would need per-user builds, which is costly and not needed here.

### Gaps
- No named examples of vendors (for example JetBrains, Adobe, Figma) with their exact download gating were verified. Treat as open.

## 5. Electron hardening (fuses, ASAR integrity, obfuscation, bytecode, isolation, pinning, tamper detection)

### Takeaway
Fuses and ASAR integrity raise the cost of casual tampering but are bypassable by anyone with local write access and time. Obfuscation and bytecode hide logic poorly or only partly. Use contextIsolation, sandbox, strict IPC checks and server-side authority; treat the client as untrusted.

### Cited Findings
- Fuse defaults: runAsNode on, cookieEncryption off, nodeOptions (NODE_OPTIONS) on, nodeCliInspect on, embeddedAsarIntegrityValidation off, onlyLoadAppFromAsar off, loadBrowserProcessSpecificV8Snapshot off, grantFileProtocolExtraPrivileges on, wasmTrapHandlers on. Disabling runAsNode makes `child_process.fork` throw; disabling nodeCliInspect stops inspector flags and SIGUSR1 inspector start. Integrity validation works on macOS and Windows only, has a small performance cost, and is meant to be combined with onlyLoadAppFromAsar. cookieEncryption cannot be safely turned off once enabled. — [Electron fuses](https://www.electronjs.org/docs/latest/tutorial/fuses)
- Trail of Bits (2025-09-03) showed the integrity fuses did not cover V8 heap snapshot files, so a local attacker with write access could backdoor Signal, 1Password, Slack and Chrome-based apps. Tracked as CVE-2025-55305. Attack needs only file-system write access. Fix versions conflict across sources (37.3.1 and 38.0.0-beta.6 are agreed; 35.7.5 appears in one). Check advisory GHSA-vmqv-hx8q-j7mg. — [Trail of Bits](https://blog.trailofbits.com/2025/09/03/subverting-code-integrity-checks-to-locally-backdoor-signal-1password-slack-and-more/); [CVE feed](https://cvefeed.io/vuln/detail/CVE-2025-55305)
- A 2019 finding showed ASAR archives are neither encrypted nor signed, so they could be modified without breaking the app's OS signature. — [Slashdot summary of 2019 research](https://it.slashdot.org/story/19/08/07/2238224/skype-slack-other-electron-based-apps-can-be-easily-backdoored)
- With Electron 41+, an ASAR integrity digest is embedded in the Electron Framework binary (per electron-builder docs). — [electron-builder security doc](https://www.electron.build/docs/features/security) (verify)
- Obfuscation is not tamper resistance and can be partly reversed with formatting and deobfuscation tools. V8 bytecode keeps embedded strings readable. A vendor article claims no public tool decompiles V8 bytecode; this is unverified and from a vendor tutorial. — [TeamDev](https://teamdev.com/mobrowser/blog/how-source-code-protection-works-in-javascript-desktop-apps/); [Besthub](https://www.besthub.dev/articles/how-to-harden-electron-apps-with-v8-bytecode-and-native-addons-39321092e72d)
- Electron security checklist: contextIsolation is default since Electron 12; sandbox default since Electron 20; load remote content only over HTTPS; use contextBridge to expose only needed APIs; validate the IPC sender's `senderFrame.origin` against an allowlist; never disable webSecurity; deny permission requests by default; set CSP; keep Electron current. The checklist says nothing on certificate pinning. — [Electron security](https://www.electronjs.org/docs/latest/tutorial/security)

### Inferences
- Recommended fuse set for this app: runAsNode off, nodeOptions off, nodeCliInspect off, onlyLoadAppFromAsar on, embeddedAsarIntegrityValidation on (Windows/macOS), cookieEncryption on only if it does not cause trouble across upgrades. Use Electron 37.3.1+ or any version past the CVE-2025-55305 fix. Note the app drives the user's own Claude Code CLI via child processes: turning off runAsNode affects `fork` of the Electron binary as Node, not spawning of `claude` itself; test it.
- Obfuscation costs performance and debugging time and only slows a determined reader; use light obfuscation on the license-check module at most. Bytenode adds Electron-version coupling to builds. Neither stops patching of the check.
- Certificate pinning (or better, a signed response) against a fake license server: pin the public key of the app's API or have the server sign each license response with an asymmetric key whose public half is embedded in the app, include a nonce and short expiry to block replay. Pinning in the app can itself be patched, so the real defence is that the server holds the value (section 7). The platform setting NODE_EXTRA_CA_CERTS is a related way to add a fake CA; the nodeOptions fuse closes that route.
- Debugger/tamper detection is a speed bump only; any check in client code can be patched out.

### Gaps
- No source reviewed for Doyensec or DEF CON talks; only Trail of Bits and press coverage were read.
- Whether `javascript-obfuscator` or bytenode still work with the current Electron/V8 version was not tested.
- Electron's exact current version number in late 2026 was not confirmed (docs mention 41+).

## 6. Realistic attacks on Electron apps and which defence raises the cost (high level)

### Takeaway
Anyone with local file access can read app code and try to change it. Defences raise effort but never reach zero. Authority on the server is the only control that holds.

### Cited Findings
- Local write access to the install folder is enough for the heap-snapshot integrity bypass shown by Trail of Bits. — [Trail of Bits](https://blog.trailofbits.com/2025/09/03/subverting-code-integrity-checks-to-locally-backdoor-signal-1password-slack-and-more/)
- ASAR files historically had no encryption or signature of their own. — [Slashdot summary](https://it.slashdot.org/story/19/08/07/2238224/skype-slack-other-electron-based-apps-can-be-easily-backdoored)

### Inferences (no source; reasoning only)
- Reading the packed app code: raised in cost by obfuscation and bytecode; not prevented. Defence value: low. Keep secrets out of the client.
- Patching JavaScript to skip checks: raised by ASAR integrity fuses plus onlyLoadAppFromAsar; bypassable via unprotected files (heap snapshot case) or by editing the Electron binary. Defence value: medium against casual users.
- Re-signing a modified build: macOS and Windows signatures break on edit; an attacker can re-sign with their own certificate or ad hoc. Defence: electron-updater's `publisherName` check stops the real updater from accepting a foreign build, but does not stop a modified copy from running.
- Redirecting the license server (hosts file, proxy, local fake server): raised by HTTPS with pinned key or signed responses, plus server-held logic. Defence value: high if the response is asymmetrically signed and bound to a nonce.
- Replaying old valid responses: stopped by nonce, timestamps, short expiry, and a server that can revoke accounts.
- Sharing an account: not a code problem; handled by server-side seat limits and device tracking.

### Gaps
- No exploit details are given on purpose. No measured cost-to-attack numbers exist in the sources.

## 7. "Keep the brain on the server" principle

### Takeaway
If the valuable part (data, models, business rules, billing) lives on the server, a cracked client gives an attacker only a UI. This is the strongest protection and fits an online-only app.

### Cited Findings
- No source retrieved confirming how Cursor, Figma or Linear split client and server logic. I did not verify these examples in this pass.
- Related cited point: obfuscation, bytecode and ASAR integrity all fail to stop a local attacker, which is why the server must hold the value. — [Trail of Bits](https://blog.trailofbits.com/2025/09/03/subverting-code-integrity-checks-to-locally-backdoor-signal-1password-slack-and-more/); [TeamDev](https://teamdev.com/mobrowser/blog/how-source-code-protection-works-in-javascript-desktop-apps/)

### Inferences
- Cursor, Figma and Linear are commonly described as Electron or web-shell clients whose value (model routing, sync, collaboration, data) is server-side. This is background knowledge, not verified here; check before quoting.
- For this app: put template/recipe logic, credit accounting, and entitlement decisions on the server; the desktop client should send requests and render results. Because the app drives the user's own Claude Code CLI locally, anything running on the user's PC (prompts, recipes sent to the CLI) is visible to that user; anything the server must keep secret must not be sent to the client in plain form. Say this to the business owner plainly.
- Client sign-in does not need the installer to be private; the account is the gate.

### Gaps
- Real examples with sources (engineering blogs or talks) were not found.

## Bottom line for the project (from the cited findings and inferences)
1. Windows: sign with Artifact Signing through a US legal entity (organization validation, 1 to 30 business days), or OV from DigiCert/Sectigo/SSL.com. Skip EV for SmartScreen reasons.
2. macOS: Developer ID plus notarization under the US company's Apple account (needs D-U-N-S).
3. Updates: NSIS + electron-updater, authenticated feed or presigned URLs, staged rollout, server-side minimum version.
4. Hardening: set fuses, update Electron, contextIsolation and sandbox, IPC origin checks, signed license responses with nonce.
5. Do not treat obfuscation, bytecode or gated installers as protection; the server is.

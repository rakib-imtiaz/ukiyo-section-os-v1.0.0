# Manasites (code name ThemeBot) — TODO

The one shared checklist. Tick a box when a task is done and add the date: `- [x] … (2026-10-20)`.
Claude keeps it up to date, adding new tasks and ticking finished ones (see CLAUDE.md). New tasks go
in the right section, with who does them: **You** (owner) or **Claude** (developer).

**Last updated:** 2026-11-28

---

## Now (this week)

### Store connection optional: download the theme as a zip (plan: docs/STORE-OPTIONAL-PLAN.md)
- [x] **Claude:** research + plan; decisions recorded: build stores for web only, setup pack + optional connect, default "Download zip" (2026-11-28)
- [x] **Claude:** Phase 1: theme zip export (server + Download button, both versions), tests pass (2026-11-28, committed `f8e9fcd`)
- [x] **Claude:** Phase 1 real check: Shopify accepted our zip on chhgad-mu (draft theme "manasites-zip-check-theme"), it renders in the theme editor, the default config/locales files work, menus fall back to built-in links, and a `shopify://shop_images/<missing file>` setting is kept (empty picker, URL fallback shows) (2026-11-28)
- [x] **Claude:** test theme "manasites-zip-check-theme" deleted from chhgad-mu (owner OK'd). The test image `manasites-zip-check-missing.webp` stays in its Files (2026-11-28)
- [x] **Claude:** migration 008 + the lease/release SQL tested on a throwaway schema-only copy on the server; all checks pass; the copy is dropped, the live database untouched (2026-11-28)
- [x] **Claude:** images snap in after upload: the export points each empty image picker at its image's file name (`shopify://shop_images/<name>`), and the setup pack holds every linked image. Proven on chhgad-mu: uploading the image to Content → Files filled the test theme's hero by itself (2026-11-28)
- [ ] **Claude:** check whether images uploaded into a Files *folder* still snap in (until then the setup list says: upload to Files, not a folder)
- [ ] **You:** decide: apply for a public Shopify app (one-click "Install Manasites" instead of custom-app keys; needs Shopify review, and theme-file writes may need an exemption)
- [x] **Claude:** admin Build stores page + menu entry, checked at 1280 and 390 px in the local demo (2026-11-28)
- [x] **Claude:** Phase 2: setup pack (SETUP.html, products.csv, images/) + saved setup data, tests pass (2026-11-28)
- [ ] **You:** create 3 free dev stores "Manasites Build 1–3" in the Manasites Dev Dashboard org, install one builder app on each (permissions are listed on Admin → Build stores → Add a store), then add them there (or OK Claude to do it in Chrome)
- [x] **Claude:** Phase 3 code: build-store pool (migration 008), atomic lease, lazy reset, move + rehydrate, per-account fairness, admin Build stores page, tests pass (2026-11-28)
- [ ] **Claude:** Phase 3 live test: one download build on a real build store, end to end (needs the build stores)
- [x] **Claude:** Phase 4: UI + copy on web ("How do you want the theme?" choice, theme-zip review, build page without store links, Stores optional, welcome card, sign-in, empty state, dialogs), landing FAQ, docs (HOSTED, README, FACTORY_STORE_SETUP, UI_CONTEXT, DNS). tsc + UI tests pass; checked in the local demo at 1280/390 px, screenshots in `_qa/store-optional/` (2026-11-28)
- [ ] **Claude:** retake the UI_CONTEXT screenshots of the changed screens (sign-in caption, welcome card, Builds empty state, New build delivery choice + review, Stores intro, build panel of a theme-zip build, finished-download box) and add the new delivery screen to the screenshot index
- [ ] **Claude:** check the finished theme-zip box on a real download build once the build stores run (the demo has no pool; it was checked with a mocked finished job)
- [ ] **Claude:** Scale later: Shopify CLI script that makes and installs build stores; worker machines that take builds from the same queue
- [ ] **Claude:** Phase 5 (later): one-click "Finish setup" — custom-app keys, or Pipedream Connect (pages, blog, products only)

### Prove the web version works end to end
- [ ] **You:** create a free Shopify **development** store (Shopify Dev Dashboard) and a custom app for it, then paste its two keys into **Your store** on app.getvibeport.com
- [ ] **You:** paste the link of the site to rebuild (a vibe-coded React site you own) — chosen 2026-10-22, link still to come
- [x] **Claude:** smoke test of the AI engine on the server, as the web app's own sandboxed user: engine starts, file writes work, shell commands are limited to the allowed list, the key isn't exposed to commands, the headless browser works, Anthropic and Shopify are reachable (2026-10-20)
- [x] **You:** OK to add $30 more test credits and raise "Budget per build" to $30 for the test (approved 2026-10-22)
- [ ] **You:** run the one command that adds the $30 and sets the budget (Claude's safety check blocks it from changing live account data; the command is in the chat of 2026-10-22)
- [ ] **You:** say "deploy" for the 2026-10-22 polish + model change (must be live before the test build)
- [ ] **Claude:** run the first real test build on the live web app, then check the result, the cost on the Usage page, and the theme in the dev store
- [ ] **Claude:** fix whatever the first real build shows

### Connecting a store on the web (no desktop bot there)
- [x] **Claude:** A, the guided connect on "Your store":
  - step-by-step for Shopify's Dev Dashboard;
  - "Copy permissions" button;
  - "Grab keys" bookmark;
  - "Paste keys" button;
  - "Test & connect": checks the keys with Shopify before saving and says exactly what's wrong (missing permission, app not installed);
  - truthful wording (current theme stays live; the build adds pages, menus, products).

  Checked in the local demo, desktop and phone (2026-10-20). **Not live yet: needs a "deploy".**
- [x] **Claude:** fixed the "Grab keys" bookmark link in the desktop app: React 19 had turned it into a broken bookmark (2026-10-20)
- [x] **Claude:** fixed a local demo crash: the page server tripped over files a running build had locked (2026-10-20)
- [x] **Claude:** B, the "Vibeport Connect" Chrome extension (`extension/`).
  - It creates the app in the customer's own Shopify Dev Dashboard and hands the keys only to app.getvibeport.com.
  - Minimal permissions; keys never stored.
  - Tested against pretend Shopify pages only; 509 tests pass (2026-10-20). **Not tried on real Shopify yet.**
- [x] **Claude:** "Connect automatically" box on Your store. It appears when the extension is installed and shows each step live (2026-10-20)
- [ ] **You (paused 2026-10-22, owner: "forget the QA for now"):** try the extension on your development store. In Chrome: `chrome://extensions` → Developer mode → Load unpacked → the `extension` folder. Then use Connect automatically, in the local demo or live after the next deploy
- [ ] **Claude:** before publishing the extension, remove the local-demo address from its allowed sites, and set the final extension id
- [ ] **You:** Chrome Web Store developer account (one-time $5), needed to publish the extension later
- [ ] **Later (C):** official "Connect with Shopify" button. Needs a Shopify Partner app, Shopify's app review and its theme-permission approval

### Safety and accounts
- [ ] **You:** set a monthly spend limit on the Anthropic API key in console.anthropic.com
- [ ] **You:** make a fresh sending-only Resend key (the current one was pasted in a chat); Claude swaps it on the server
- [ ] **You:** copy both server secret files into your password manager: `/etc/themebot-cloud/cloud.env` and `/etc/vibeport-app/app.env`
- [ ] **You:** commit the work to git. The live server runs code that isn't committed yet (about 90 changed files). Claude gives you the command

### Look and feel
- [x] **Claude:** finish `docs/UI_CONTEXT.md` (every page, option and state of the web app, with screenshots in `docs/ui-context/`) (2026-10-20)
- [x] **Claude (urgent, live):** the landing FAQ said the app "doesn't ask for orders, customers or payments" while the permission list had storefront customer and checkout access. Nothing used those permissions, so they're removed from the list (Your store guide, desktop bot, extension), which makes the FAQ true (2026-10-22). **Not live yet: needs a "deploy".** Stores connected earlier keep the extra permissions until their app is updated
- [x] **Claude:** wording that breaks our own rules (found by UI_CONTEXT). Done 2026-10-22, **not live yet: needs a "deploy"**:
  - "Claude Code…" shown in web Settings;
  - "ThemeBot Engine · claude-opus-5-5" in the build activity log;
  - "your live store is not touched" in the wizard, the upload prompt and the Delete dialog;
  - developer file names in customer screens.
- [x] **Claude:** quick UX fixes from UI_CONTEXT section 7, plus most other items of that list. Done 2026-10-22 (see the project log), **not live yet: needs a "deploy"**:
  - the double step counter in the wizard;
  - the empty step after picking a saved store;
  - the confusing budget messages;
  - "No builds yet" shown when loading fails;
  - the browser Back button leaves the app.
- [ ] **You:** decide how customers add credits before payments exist. Settings now says honestly that support adds them (2026-10-22); a support email is still needed
- [ ] **You:** get the new UI design (from the UI_CONTEXT doc) and the new landing page design (from the design brief)
- [ ] **Claude:** build the new UI and landing page from the designs
- [x] **Claude:** landing page version 2, "the port chart", in the style of the Manahouse landing page: chart frame, berth plan hero (website parts → section containers), a scroll-driven build scene in six steps with a Publish demo, the manifest, the "your OK" band, the price tariff and FAQ. Built locally at `site/v2/` (preview: `npm run site:dev` → http://127.0.0.1:5199/v2/); checked at phone, tablet and desktop size, light and dark, no console errors (2026-11-20)
- [x] **Claude (Fable agent):** 5 free-design concepts of the desktop app UI as HTML, with three.js/GLB, no design direction given (only the screen content). Folder `_deliverables/2026-11-21_fable-ui-concepts/` (view: `node serve.mjs` → http://127.0.0.1:5301/). Register, Mainline, Loom, Fold, Stringline; 46 screenshots each, no console errors; 3D runs on WebGL only (WebGPU build not copied) (2026-11-21)
- [ ] **You:** look at the 5 Fable concepts and pick one (or parts) for the new UI
- [ ] **You:** review landing page v2 and say if it should replace the current page. **Claude** then moves it into `site/` (fixing the `../` paths), and it goes live only on your "deploy"

---

### New users can sign up (owner 2026-11-28: "add sign in as google… a random user could signup… 5 dollar test credit")
- [x] **Claude:** "Create account" on the sign-in page: tabs Sign in / Create account, copy per sign-up mode from the server (open: "Get $X free credit"; invite: invite-code field; closed: "ask for an invite"). Direct link `https://app.manasites.com/?signup=1` (also `#signup`). Local only, tests + screenshots `_qa/signup/` (2026-11-28)
- [x] **Claude:** welcome credits once per person (email key: case, "+tag", Gmail dots, googlemail), also after an account is deleted; Cloud migration 8 `signup_grants`. Tests: `cloud/tests/signup-once.test.ts` (2026-11-28)
- [x] **Claude:** welcome card on Builds for new free accounts: free credit, 3 steps, "Buying more credit: payments are coming soon" (2026-11-28)
- [x] **Claude:** a build never holds more than the free credit ($5 free + $10 budget → the build gets $5; the review step says so); under $1 free → 402. Tests: `tests/hosted-signup.test.ts` (2026-11-28)
- [x] **Claude:** "Continue with Google" (server-side code flow, state + PKCE + nonce, ID-token checks, sign-up mode followed), off until the keys are set. Tests with a fake Google (2026-11-28)
- [x] **Claude:** checked that the owner's Admin → customer → Credits add/remove works for web accounts (test) (2026-11-28)
- [x] **Claude:** deployed the Cloud part with migration 8 and the web app part (owner: "deploy the cloud with migrations"); checked live: Create account tab (2026-11-28)
- [ ] **You:** set the starting credit to $5 in Admin → Settings → "Free credits, new web accounts" (today's live value stays until you change it)
- [ ] **You:** for Google sign-in: create an OAuth client (Web application) in Google Cloud with redirect URI `https://app.manasites.com/api/hosted/auth/google/callback`, then put `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `/etc/vibeport-app/app.env` (steps: docs/HOSTED.md "Google sign-in")
- [ ] **You:** a support mailbox for "more credit" (manasites.com has no MX record yet); then Claude sets `THEMEBOT_SUPPORT_EMAIL`
- [x] **Claude:** landing nav has **Download** and **Sign up** (`?signup=1`); pricing buttons "Download the app" / "Start free"; live (2026-11-28)

### Open after the night of 2026-11-28 (report: `_deliverables/2026-11-28_overnight/`)
- [x] **You:** commit, push and tag `desktop-all-3`; installers 1.0.8 live on the download links (2026-11-28)
- [ ] **You:** give the 10+ early users desktop-plan accounts or invite codes (web sign-ups can't use the desktop app)
- [x] **Claude:** Builds & usage on phones: the "Rank by" menu now also sorts by any column; phone cards no longer overlap a two-line label or an empty value (all admin tables). Checked at 390 px + admin sweep 360–1440: no problems (2026-11-28)
- [x] **Claude:** the phone More sheet shows "Signed in as <email>" above Sign out (admin and normal menus). Checked at 390 px (2026-11-28)
- [x] **Claude:** retook the `docs/ui-context` screenshots (91 retaken, 8 new, 6 dropped) and updated `docs/UI_CONTEXT.md`; retake any time with `node scripts/ui-context/capture.mjs` while `npm run hosted:dev` runs (2026-11-28)
- [x] **Claude:** deleted the unused `site/img/site-golden-crumb*` files; `scripts/site/capture.mjs` no longer makes them (2026-11-28)

## Before strangers can use it (public launch)
- [ ] **Claude:** build sandboxes, so each customer's build runs sealed off in its own Docker box on the server. Needs your OK to install Docker on the server
- [ ] **Claude:** rename ThemeBot → Vibeport everywhere (web app, sign-in email, desktop app, installers). Sign-in emails and all web app text done (2026-10-22); desktop app and installers still say ThemeBot
- [x] ~~**You:** Lemon Squeezy store~~. Dropped 2026-11-19: Lemon Squeezy takes no new sign-ups and shuts down 2027-03-31. Use Stripe instead (see the licensing report)
- [ ] **You:** Stripe for Vibeport: a separate Stripe account (or at least separate products) for the US company; apply for Stripe Managed Payments (Stripe as merchant of record, handles global tax)
- [ ] **Claude:** connect Stripe Checkout + webhooks (reuse the Manahouse design: signature check, event inbox, re-read the paid session); replace the Lemon Squeezy webhook; buy buttons on the landing page; test purchase. **Code done 2026-11-25** (`cloud/src/billing/`, thanks page, buy buttons, 31 tests with a fake Stripe; setup in `docs/launch-setup/08-stripe.md`). Still open: a real test-mode purchase, then the deploy
- [ ] **You:** Stripe test mode: create the prices (Solo and Studio monthly + yearly, Starter, Growth, Agency, and the one-time agency license if you want it), and send Claude the price ids (`price_…`, not secret) for `STRIPE_CATALOG`
- [ ] **You:** Stripe webhook endpoint `https://api.getvibeport.com/v1/webhooks/stripe` with the events listed in `docs/launch-setup/08-stripe.md` (test mode first). Its signing secret goes in your secrets file / the server, never in a chat
- [ ] **You:** decide: should a 100%-off promo code or a free trial in Stripe grant access? Today only a paid checkout does (Stripe calls the others `no_payment_required`)
- [ ] **You:** decide: a desktop buyer's thanks page says "open the desktop app and sign in", but there is no public download link yet. Where should buyers get the app?
- [ ] **Claude:** a "Manage billing" link (Stripe customer portal) so subscribers can cancel or change card themselves
- [x] **Claude:** pricing researched (real build costs from the usage log, freelance and tool prices) and new packages put on the landing page: Desktop trial / Solo $79 / Studio $199 (3 computers), web packs $99 / $299 / $899; landing page deployed (2026-11-19)
- [ ] **You:** approve or change the new prices (report: `reports/Desktop app licensing and distribution.md`, pricing section)
- [ ] **Claude:** web app billing to match the page: markup ×2 → ×3, default "Budget per build" $10 → about $75 (needs a deploy)
- [ ] **Claude:** "quote before you build": show the credit estimate after the planning step, before pages are built (for agencies quoting clients)
- [x] **Claude:** desktop entitlement: a `web` plan no longer gets into the desktop app. Desktop sign-in, the 5-minute heartbeat and every recipe/check call refuse it (`DESKTOP_NOT_INCLUDED`, with a plain message in the app); every other plan (desktop purchases, `standard`, `desktop_solo`, `desktop_studio`) works as before; the admin view shows `desktop: true/false`. 192 Cloud tests pass (2026-11-19). **Live 2026-11-19** (Cloud release `20261119-105532`); the owner's account was moved from `web` to `desktop_studio` (3 seats)
- [ ] **Claude:** self-serve 7-day desktop trial (1 build, one per email and per computer) as plan `desktop_trial`
- [ ] **You:** install the test browser again (`npx playwright install chromium`, about 150 MB) so the 13 browser-tool tests can run; it went missing from this PC
- [ ] **You:** Privacy policy + Terms. Start from `docs/PRIVACY_POLICY_TEMPLATE.md` / `docs/TERMS_TEMPLATE.md`, fill in the business details, get them checked
- [ ] **You:** support email, e.g. support@getvibeport.com (Hostinger mailbox, forwarding to Gmail, or Resend receiving)
- [ ] **Claude:** add Privacy, Terms and Contact links to the landing page and the app
- [ ] **You:** trademark check for "Vibeport"; confirm the name with the client if it's their product
- [ ] **Claude:** rebuild the desktop installers for the new address (api.getvibeport.com)
- [ ] **You + Claude:** invite trusted testers first; open sign-up to everyone after the sandboxes are in

## Ship the desktop app (plan: `reports/Desktop app licensing and distribution.md`, build plan of 17 items, 2026-11-19)
- [ ] **You:** apply for code signing in the US company's name: Microsoft Artifact Signing (about $9.99/month, approval 1–30 business days) and Apple Developer as an organization (needs a free D-U-N-S number). These are the longest waits, so start now
- [ ] **You:** a company website and support e-mail on the same domain (both signing reviews ask for it)
- [ ] **Claude:** account page on app.getvibeport.com: plan, billing, downloads per OS, the device list with "sign out this computer"
- [x] **Claude:** a way to download the desktop (agency) app from the landing page (owner 2026-11-28: "in the landing page there is no way to install the agency version"). Cloud `GET /v1/downloads` (public, CORS for the site, no admin note; 7 tests); new page `site/download.html` (Windows / Mac Apple Silicon / Mac Intel with version from the Cloud, marks the visitor's computer, "Not available yet" per platform, "loading slowly, try again" when the Cloud is down, SmartScreen and Gatekeeper notes, 3 steps, account box); landing: "Download" in nav, phone menu and footer, desktop price card button "Download the app", hero line "Agency? Get the desktop app"; "Sign up" next to "Sign in" (`?signup=1`), "Start a build" buttons and the web card's "Start free" open sign-up. Checked headless at 1440/1280/1024/390, nav on one row, no sideways scroll; screenshots in `_qa/download-page/` (2026-11-28). Landing page not deployed yet
- [ ] **You:** a public contact address for the site (none on the page yet). The download page's "You'll need an account" box and its "loading slowly" message should name it (2026-11-28)
- [ ] **You:** pricing card text still says "Windows now, Mac later" while the download page offers a Mac beta; change `desktop.meta` in `pricing-config` if Mac is now offered (2026-11-28)
- [ ] **Claude:** rebrand and sign the installers in CI; hosted update feed with staged rollout; Electron 37.3.1 or newer (CVE-2025-55305)
- [ ] **Claude:** after launch: pass key rotation (`kid`), device hash and future-time check in passes; trial-abuse limits; account-sharing warnings; admin console with two-step login

## Before going live for the agency (from the owner's update to the client, 2026-11-24)
- [ ] **Claude:** security test of the Cloud and the web app server with the installed tools (Claude Security, Semgrep, insecure-defaults); fix what they find
- [x] **Claude:** Safari check without a Mac: Playwright WebKit installed; `node _qa/safari/compare.mjs [urls]` captures pages in Safari's engine and Chrome at iPhone and desktop size, then `node _qa/safari/sidebyside.mjs` puts them side by side (viewer `_qa/safari/index.html`). Landing page and thanks page: no Safari-only errors, no sideways scroll, only font-level differences (2026-11-25)
- [ ] **Claude:** add a WebKit (iPhone size) pass to each build's final theme check, and run `compare.mjs` on the web app
- [ ] **Later:** iPhone + Mac Safari screenshots in GitHub Actions on each release (about $0.50 a run), and one real-device session (Patrick's iPhone or a BrowserStack trial) before launch
- [ ] **Claude:** frontend bug pass: go through every flow of the desktop app end to end (new build, resume, check, fix, settings, connections) and fix what is broken
- [ ] **You:** a Stripe **test** secret key in `%USERPROFILE%\.vibeport\secrets.env` as `STRIPE_SECRET_KEY=sk_test_…` (Claude may not open that file), so the Stripe item below can be built and tested in test mode
- [ ] **Claude (started 2026-11-24):** build 4 test websites from scratch (store, clinic, studio, app landing; Vite + React + Tailwind like Lovable exports) in `_qa/e2e-sites/`
- [ ] **You:** create a free Shopify **development** store and send its address. The app keys are made later inside the Vibeport app, with its own guide, as part of the test
- [ ] **Claude:** real end-to-end test of the **customer edition**, used like a customer (decided 2026-11-24: new dev store, the owner's Claude plan, a local Cloud with today's fixes). Fresh install → first run → sign in → new build per site → watch to the end → check the draft theme in the store → break it on purpose (close mid-build, pause/resume, wrong keys, wrong store) → uninstall. Live watcher: `node _qa/e2e/watch-build.mjs <workspace> --api http://127.0.0.1:8797` (stalls over 5 min, blocked commands, errors; timeline in `_qa/e2e/reports/`). Pass = every build ends without help at ≥92% or an honest "needs a look", 0 blocked commands, no silent stalls, cost on the Usage page. **Progress 2026-11-24:** install, first run, sign-in, AI engine connect, workspace and home passed; 5 small findings in `_qa/e2e/reports/FINDINGS.md`; builds wait for the dev store
- [ ] **You:** say "deploy" once all of the above pass

## Send Patrick a version to test (from the owner's chat with the client, 2026-11-25)
- [x] ~~**You:** tell Patrick that the name Vibeport already exists~~. Patrick chose the name **Manasites** and bought `manasites.com`; the owner confirmed the rename (2026-11-25). See "Rename to Manasites" below
- [ ] **You:** get the agency-version price from Patrick (needed for Stripe)
- [ ] **You:** ask Patrick if he uses Windows or Mac. Only a Windows installer exists; a Mac installer must be built on a Mac
- [ ] **Claude:** one real build passes end to end on the dev store first (the E2E item above), so Patrick doesn't get a build that fails like the last 3
- [ ] **Claude:** customer installer pointed at the live Cloud (api.getvibeport.com) with the Vibeport name. The 2026-11-24 installer points at the local test Cloud and does not work on another PC
- [ ] **You:** say "deploy" for the Cloud recipe update (`2026.11.24-steps.4`, the blocked-command fix)
- [ ] **Claude:** Patrick's account on the live Cloud with a desktop plan (changes live account data, so it needs your OK)
- [ ] **You:** send Patrick the installer. He needs Claude Code with his own Claude plan, a Shopify development store and a React site. Without code signing, Windows shows "Windows protected your PC" (More info → Run anyway)

- [ ] **Claude (started 2026-11-27, owner: "lets start building"):** Mac beta, unsigned and invite-only. GitHub workflow ready: `.github/workflows/desktop.yml` has a "mac" choice (Apple Silicon + Intel on `macos-15-intel`; `macos-13` was retired), a typecheck gate, and a first-launch check that starts the app on the Mac runner and saves a screenshot. Needs: **You** commit + push; repo variables `THEMEBOT_CLOUD_URL=https://api.manasites.com` and `THEMEBOT_CLOUD_PUBKEY` (public, from /v1/public-key); then Actions → Desktop installers → Run → mac. After that: install guide + private download link. Real builds on it also need the Cloud deploy

- [x] **Claude:** first Mac build (run #2, tag `mac-beta-1`, 2026-11-27): Apple Silicon + Intel installers built; the app starts on both real Macs and shows the sign-in screen. Screenshots: `_deliverables/2026-11-27_mac-beta/`
- [x] **Claude:** desktop app renamed to **Manasites** (sign-in, loading, dialogs, messages, productName, installer names) with the new "m." icon; `appId` kept and the data folder pinned to the old `ThemeBot` folder, so existing installs keep their data. Typecheck clean; tests as before (browser + extension failures are old). On this PC; needs **You**: commit + push + tag `mac-beta-2` (2026-11-27)
- [x] **Claude:** the 10 Mac-only test failures fixed (2026-11-27): 8 were the tests comparing /var/… with /private/var/… (macOS temp-folder link; the app was fine), the extension rule now lists app.manasites.com. GitHub also installs the test browser now, and a Mac step installs the AI engine (Claude Code), runs it and checks the app finds it. Locally 580 pass; only the 13 browser tests fail here (no Chromium on this PC). Proof on GitHub with tag `mac-beta-3`

- [x] **Claude:** new logo **"manasites."** (option 03, round yellow point; ink on light) LIVE 2026-11-27, release `20261127-080553`: navbar, footer, thanks page, the final "Measure → Rebuild → Match" loop redrawn around the "m.", new tab icon (ICO + SVG), iPhone/Android icons, desktop app icon. Files: `_qa/logo-03/make-assets.mjs`; sheet `_deliverables/2026-11-27_logo-03/`

- [x] **Claude:** LIVE 2026-11-27 (release `20261127-082838`) landing polish: more space before the logo point + load animation (word wipes in, a hairline measures it, the point lands with one pulse; a ring on hover); navbar scroll ruler removed; corner marks around the final logo removed; eased scrolling for in-page links (0.45–1.1 s, instant with reduced motion); FAQ and Compare plans open/close smoothly. Checked headless: lands exactly on Pricing (desktop + phone menu), no page errors
- [ ] **You:** commit + push + tag `mac-beta-3` for the roomier app icon (the m no longer touches the tile edge); Mac build #3 screenshots (Manasites name, new icon) are in `_deliverables/2026-11-27_mac-beta/`

- [x] **Claude:** Mac build #4 (tag `mac-beta-3`, 2026-11-27): on real Apple Silicon + Intel Macs the typecheck, tests, AI engine install (Claude Code found by the app), installer build and first launch all pass; screenshots in `_deliverables/2026-11-27_mac-beta/`. Remaining Mac-only test failures were the engine's "outside the project" check comparing /var with /private/var: fixed in `engine/src/tools/fs.ts` (real path vs real path), proof on the next Mac build
- [ ] **Claude (optional):** give the desktop app's own sign-in screen (`desktop/signin.html`) the same polish as the web app sign-in (fonts, animated mark, entrance)

- [x] **Claude:** Mac build #5 (tag `mac-beta-4`, 2026-11-27): engine + browser tests now pass on the Mac (20 → 5 notes). Last Mac-only failure fixed after it: build activity showed /private/var/… paths instead of project paths (`shortPath` in `server/factory/runner.ts` strips both spellings); steps-e2e passes locally (5/5). Proof on the next Mac build
- [ ] **Claude:** the leak finder's test "finds nothing in unrelated text or in the unmarked original" fails at random (2 of 30 runs here, once on the Mac): on unmarked text an innocent account sometimes gets ≥1% confidence. Not Mac-specific. Review the scoring in `cloud/src/watermark.ts` (minimum number of wording spots; the uniform-family rule) before relying on the admin "find leak" tool

- [x] **Claude:** LIVE 2026-11-28 (Cloud `20261127-192824`, web app `20261127-192906`): admin console for customers, purchases (what/when/how/how much), invite codes, onboarding and installer links, in the Manahouse console format: spec `docs/ADMIN-CONSOLE.md`. Cloud half (new tables + /v1/admin routes + invite redemption) and web half (owner-only /api/hosted/admin proxy + #admin screens + invite code at sign-in) built in parallel, locally. Going live needs a **Cloud deploy with a database migration** (owner OK) and the admin token copied into the web app settings on the server
- [x] **Claude:** Admin → **Builds & usage** (owner 2026-11-28: "how many stores are created by which account … build queue, token used … to give away free gifts"): one row per account, web and desktop (stores, builds finished/failed/running/queued, last build, AI tokens, AI cost, credits spent, paid, best match), totals row, search, filter chips, sort, "Top users" (most builds / most spent / most active 30 days), "Give credit" (opens the customer's Credits tab), CSV; build queue now (web + desktop, every 15 s); stores + all builds on the customer's Builds tab. The desktop app now sends each step's AI tokens (their own AI account) with the step result. Spec in `docs/ADMIN-CONSOLE.md` "Builds & usage"; tests pass; screenshots `_qa/admin-insights/` (2026-11-28). **Not live:** needs a **web app deploy**, a **Cloud deploy** (new table `build_step_usage`, created at start; owner OK) and a **new desktop installer** for the desktop token numbers
- [ ] **You:** Stripe test key in `%USERPROFILE%.vibeportsecrets.env` as `STRIPE_SECRET_KEY=sk_test_…` (Claude never sees it); then Claude sets up the Manasites test products, runs a local test purchase, and adds the webhook

## Rename to Manasites (decided 2026-11-25; steps: `docs/launch-setup/09-manasites-domain.md`)
- [x] **Claude:** DNS for `manasites.com` in Patrick's GoDaddy: `@`, `www`, `app`, `api` → server 179.197.243.215; all four answer on Google's DNS (2026-11-25)
- [ ] **You:** commit the work first (about 140 files, and `site/` + `TODO.md` aren't tracked at all), so the rename starts from a safe point
- [ ] **Claude:** rename Vibeport/ThemeBot → Manasites in the code: landing page, web app, sign-in emails, desktop app name and window, installer, thanks page, Stripe product names (test mode). Locally first, all tests pass
- [ ] **You:** add `manasites.com` as a sending domain in Resend; **Claude** then adds its DKIM/SPF/DMARC records in GoDaddy and checks "verified"
- [x] **You:** said "deploy" for the server switch (2026-11-26)
- [x] **Claude:** server switch: Caddy serves `manasites.com`, `www`, `app` and `api.manasites.com` over HTTPS (`deploy/app/manasites.caddy`); new landing page live on manasites.com; getvibeport.com + www → 302 to manasites.com; app./api.getvibeport.com unchanged for installed apps. Checked with curl and in Chrome. Record: `docs/launch-setup/06-deploy.md` (2026-11-26)
- [x] **Claude:** restyled web app LIVE 2026-11-27 (release `20261127-085419`), with the new logo; DB backed up first
- [ ] **Claude:** move everything off getvibeport.com (owner 2026-11-27: "I don't need getvibeport", manasites.com is the only domain). Still tied to it: sign-in email sender `MAIL_FROM` (after the Resend item below), `APP_URL` + `THEMEBOT_CLOUD_URL` in app.env, `CLOUD_DOMAIN` (Cloud name in the main Caddyfile), Stripe return URLs and allowed origins (`cloud/src/config.ts` defaults to getvibeport.com, so the billing check from manasites.com is refused), the Chrome extension's allowed page (`extension/lib/protocol.js` lists only app.getvibeport.com, so it refuses app.manasites.com), the desktop "see pricing" message, the webhook URL in `08-stripe.md`. Code locally first; server part on "deploy". Keep the domain registered until sign-in mail comes from manasites.com
- [ ] **You:** Resend domain for manasites.com (DKIM/SPF/DMARC in GoDaddy), then `MAIL_FROM` → @manasites.com on the server
- [ ] **Claude:** rebuild the desktop installers with `https://api.manasites.com`
- [ ] **You:** trademark check for "Manasites"; code-signing applications in the new name

## New look: Manasites "Matchmark" (2026-11-26; `_deliverables/2026-11-26_manasites-brand/`)
- [x] **Claude (with ChatGPT):** brand brainstorm and 6 design images: logo sheet, landing hero, landing sections, app build detail, new-build quote, mobile. Direction "Matchmark" (ultramarine `#4055E8`, signal yellow `#D9F05B`, porcelain `#F5F4EF`; Sora / Inter / IBM Plex Mono; calibration-grid device), clearly different from Manahouse (2026-11-26)
- [x] **Claude:** motion graphics plan for the site and the app: `MOTION-PLAN.md` in the brand folder ("the page calibrates itself": scan, cut, place, register; hero calibration sequence, pinned Measure → Match scroll story, compare demo, publish moment; GSAP only for the pinned part; reduced-motion and iPhone rules) (2026-11-26)
- [x] **Claude:** logo files: `site/img/brand/mark.svg`, `app-icon.svg`, `favicon.svg` (2026-11-26)
- [x] **You:** "start redesign" (2026-11-26)
- [x] **Claude:** new landing page in `site/` (local only, not deployed): Manasites name, Matchmark look, 13 sections, hero calibration sequence with replay, working compare demo (3 views, rounds 1–3, differences per section with real kinds, sub-scores), Draft → Publish demo, logo assembly, counters, reveals; prices in one `pricing-config` block marked "PENDING CLIENT APPROVAL"; the not-yet-built "free re-run or no charge" promise is behind `guarantee.show: false`. Checked in Chrome and WebKit at 390/768/1024/1440, reduced motion, `?motion=fallback`, JS off; 27/27 interaction checks pass; JS 10.5 KB + CSS 13.9 KB gzip. Old page kept in `_qa/landing-matchmark/old-site/` (2026-11-26)
- [ ] **You + Patrick:** review the landing page, now live at https://manasites.com, and set the prices (owner 2026-11-26: "we will set the pricing later"; one place: `pricing-config` in `site/index.html`, then `deploy-app.sh --site`)
- [x] **Claude:** desktop plans priced by users, no site count (owner 2026-11-27: keep seats, "users" wording, no site cap). Cards say "1 user / 3 users / 10 users" and "One user = one computer signed in at a time"; thanks page says users. LIVE 2026-11-27 (release `20261127-064224`)
- [x] **Claude:** web app prices hidden: the web card says "Coming soon" with the 3 sizes and no prices (owner 2026-11-27: "we need more test runs to see what the API bills come out"); `"soon": true` in `pricing-config`. Checked headless at 1440 and 390, no page errors. LIVE 2026-11-27 (release `20261127-064224`)
- [x] **Claude:** final section logo redone (owner 2026-11-27: the falling, squashing point "looks mickey mouse"): an 8 s instrument loop. A hairline traces the M, a scan line fills it, small yellow brackets close on the V tip and the point locks; label Measure → Rebuild → Match; about 3 s rest. No bounce or squash. Reduced motion = the finished mark. Frames: `_qa/fin-mark-v2/r2/`; old version: `_qa/fin-mark-v2/before/`. LIVE 2026-11-27 (release `20261127-064224`)
- [ ] **Claude (needs the owner's OK, live server change):** landing page caching: after a deploy, a returning browser can show the whole old page for a few hours (the page has no Cache-Control). Mixing old and new files is already fixed by the release tags (2026-11-27). Fix ready in `deploy/app/manasites.caddy` (`no-cache` for all but images and fonts): copy to `/etc/caddy/sites/manasites.caddy`, `caddy validate`, reload
- [ ] **Claude (after test builds):** set the web per-site prices from the measured AI cost per size (research guide: price about 6–8× the expected AI cost), then set `"soon": false` and put the prices back in `pricing-config`
- [ ] **You:** decide where the navbar and hero "Start a build" buttons go while the web app has no prices (today they open app.manasites.com, where a new account has $0 credits and can't build)
- [ ] **You + Patrick:** tick the 7 decisions (D1–D7) in `_deliverables/2026-11-27_desktop-pricing/REPORT.md` (suggested: keep $79 / $199 / $499, extra users $59 / $45, founding 40% off for the first 25 agencies, 30-day money-back, referral 20% for 12 months)
- [ ] **Claude (after D1):** extra users: the Cloud grants seats = base + extra (Stripe subscription quantity), with tests; Stripe test mode: rename the 2 "Vibeport Desktop" products to Manasites, add yearly, Agency and extra-user prices
- [x] **Decided (owner 2026-11-27):** keep the one Stripe account. Manasites is a Ukiyo Productions brand, like Manahouse, so "Ukiyo Productions" on the payment page is correct
- [ ] **Claude:** when the Manasites prices are created in Stripe, set each product's card statement text to `MANASITES`, so the charge shows the brand the buyer knows
- [ ] **Claude:** add one line on the pricing section and the thanks page: "Payments are processed by Ukiyo Productions, the company behind Manasites" (fewer "I don't know this charge" disputes)
- [ ] **You or Patrick:** add Manasites (manasites.com) to the Stripe account's business description, so Stripe knows the account also sells software
- [x] **Claude:** landing page round 2, CHECKPOINT built (local only, not deployed). The owner rejected the live Matchmark page ("is this even look good??"): pale, small floating mockups, 13 same-pattern sections, weak motion. In `site-next/` (live `site/` untouched): dark hero with a three.js scene (`scene3d.js`: the bakery site scanned, split into 5 labelled slabs, docked into a theme editor with a Draft theme tag, ruler to 94% "Example") and a pinned scroll story Measure → Section → Rebuild → Match (CSS sticky + GSAP ScrollTrigger scrub, the same scene, score split 50/30/20 shown). three.js r180 + GSAP 3.15.1 from cdnjs with SRI; still pictures for no WebGL / reduced motion / JS off (`img/next/`, made by `_qa/landing-next/make-stills.mjs`). Sections below the story are the old design. Checked in Chrome + WebKit at 1440 and 390 (also 1280/1024/768): no page errors, no sideways scroll, ~97 fps in Chrome. Shots and `report.json`: `_qa/landing-next/` (preview: `SITE_ROOT=site-next SITE_PORT=5198 node scripts/site/serve.mjs`) (2026-11-26)
- [x] **Claude:** owner feedback: the scroll story repeated the hero, so the 4 steps now zoom in (local only, `site-next/`): Measure = the demo site as a 3D site map (Home → About, Shop, Contact), each page captured at desktop 1440 + phone 375, "4 pages captured"; Section = the product cards section X-rayed (3 card blocks lift off their slots) + its settings panel (heading, colour scheme, columns 3, padding, blocks); Rebuild = an HTML theme editor: the heading is retyped and the preview follows, columns 3 → 2, theme files saved (`templates/index.json`); Match = original vs draft with an overlay slider, numbered differences of real kinds, rounds 85 → 91 → 94% (Example), 92% target. New files `story3d.js`, `story-layers.js`; hero code unchanged (pixel check). Checked in Chrome + WebKit at 1440 and 390, each step at its middle and end, fallbacks; no page errors (2026-11-26)
- [x] **Claude:** unique navbar (owner asked), local only in `site-next/` (`nav.js`): viewfinder corner frame that springs to the hovered/focused link and locks (2 px tighter, one yellow blink) on the section in view; live tick ruler with a yellow Pricing tick and a "Y … PX" readout; after the hero the bar condenses into a centred capsule (mark, current section, mini ruler, Start a build), scroll up or hover opens it; full-screen numbered phone menu (focus kept inside, Esc / link / outside tap close, focus back to the button); Start a build always visible; reduced motion = instant; no JavaScript = plain nav. Checked in Chrome + WebKit at 1440, 1024 and 390; no page errors (2026-11-26)
- [ ] **You:** approve the new navbar (or ask for changes). Note: the phone menu numbers sections 01–07; the old sections below still carry their own eyebrow numbers (02–09) until they are redesigned
- [x] **Claude:** lower page redesigned and text cut, local only in `site-next/` (2026-11-26): 8 sections, all dark (hero, how it works, the check, what you get, draft first, pricing, FAQ, final + footer); removed "different" (merged into story step 02), "steps" and "agencies" (merged into pricing as one "Compare plans" row); FAQ 12 -> 6. Words 1,378 -> 571, phone screens 21 -> 11. Nav is now one slim solid bar (72 -> 56 px, no capsule, no scroll number), the phone dock is removed so Start a build shows once per screen. Final mark loops (6 s, paused off screen). pricing-config untouched (guarantee still hidden). Checked: Chrome 1440 + 390, WebKit 390, fallbacks; no page errors, no sideways scroll. **Not deployed.**
- [x] **Claude (2026-11-26, owner said "fix and deploy"):** rest of the page in the new dark style + cut text + fix phone. Audit before: 1,378 words, 21 phone screens (`_qa/landing-next/shots/audit/sheet.png`). Target: ~450 words, ~10 screens, 8 sections (hero, story, check, what you get, draft first, pricing, FAQ 6, final). Also: remove the "Y … PX" readout and the capsule's mini ruler (owner: "remove this"); final CTA logo animation loops continuously (owner request)
- [x] **Claude:** owner said "deploy": a frozen copy of `site-next` (new hero, story, nav; capsule and scroll number switched off) is live, release `20261126-102112-6968bea`; checked in Chrome (2026-11-26)
- [x] **Claude:** finished page checked and deployed (owner: "fix and deploy"): 8 dark sections, 558 words, 11 phone screens, slim bar, looping logo; release `20261126-103116-6968bea`; `site-next` is now `site/`, old page in `_backups/2026-11-26_site-matchmark-v1-final/` (2026-11-26)
- [ ] **Claude:** stop the console error from the checkout price request while Stripe isn't live (skip the request until billing is on, or give the Cloud's billing 404 a CORS header)
- [x] **You:** approved the new design by saying "deploy" (2026-11-26); open points: the headline "Your site, rebuilt in Shopify." and the prices
- [ ] **Claude:** landing follow-ups: the pinned GSAP Measure → Match scroll sequence (section 04 uses simpler panels now); anchor-jump marker flash, hero inspect crosshair, pricing size slider, phone nav hide-on-scroll
- [x] **Claude:** `data-app-url` / `data-api-url` in `site/index.html` and `thanks.html` point to app./api.manasites.com; `/motion.js` and `/thanks.js` in the manasites.com cache rule; the extension also accepts app.manasites.com (local only, not published) (2026-11-26)
- [ ] **You:** decide the build guarantee ("free re-run or no charge"); it is hidden on the page until it is built
- [x] **Claude:** the LIVE page showed the unbuilt "Free re-run or no charge" promise (`pricing-config` had `"show": true`). Set to false in `site/` and `site-next/`; owner said "deploy"; release `20261126-101521-6968bea` live; checked on https://manasites.com: not visible (2026-11-26)
- [ ] **Claude:** Privacy, Terms and Contact links once those pages exist
- [x] **Claude:** restyle the app (desktop + web) to Matchmark and rename it to Manasites on screen (local only, not deployed). Brand layer `src/matchmark.css` maps the brand onto the existing tokens and retires the glass look (no photo, blur or glass gradients); new rail (WORKSPACE / SETTINGS, New build) and phone tab bar (Home/Builds, Stores/Projects, New build, More); build detail like design 04 (site → store, status, Draft theme, match ruler with the 92% target, Compare tab with pages + scores, carbon compare frame, differences list); four-part wizard ruler (01 Website, 02 Store, 03 Permissions, 04 Review & start) with a design-05 review (no price: per-site pricing isn't built); toasts with a life hairline; every visible ThemeBot/Vibeport in `src/` says Manasites. `tsc` clean; 13 known browser-tool test failures only. Before/after screenshots (Chrome 1440/390 + WebKit): `_qa/app-matchmark/shots/` (2026-11-26)
- [x] **Claude:** app compare view gets Overlay (opacity slider + draggable split) and Differences (the check's own differences, numbered; a yellow box only where the report records the section's position) modes, in the browser over the check's screenshots; never a pixel heat map. Page scores use the check's formula (`src/factory/match.ts`, tests in `tests/match-view.test.ts`). Checked with fixture data only (`_qa/app-matchmark/seed-fixture.py`) (2026-11-26)
- [ ] **Claude:** one real build of the demo site (Golden Crumb) on the dev store, so the landing demo shows real scores and differences instead of "Example" numbers (needs the dev store)
- [ ] **You:** OK to download and self-host the Sora and IBM Plex Mono fonts and the GSAP files (small files; today they load from Google Fonts / cdnjs)
- [x] **Claude:** new logo (owner chose option B after an impeccable audit, 12/20 for the old one): bold M with the yellow match point; live on manasites.com with favicon.ico, Apple touch icon, 192/512 icons and a web manifest; the app's `BrandMark` updated locally; yellow badges get dark text. Report `_deliverables/2026-11-26_logo-audit/` (2026-11-26)
- [ ] **Claude:** installer icons (ICO/PNG sizes) from the NEW `site/img/brand/app-icon.svg` (PNG sizes are in `_qa/logo-v2/png/`; script `_qa/logo-v2/make-assets.mjs`)
- [ ] **Claude:** small items from the logo audit: serve `.webmanifest` as `application/manifest+json` (Caddy), raise the 9 labels at 10.5 px to 11 px+, one master logo file for site + app (today: copies)
- [ ] **You:** decide the Electron `appId` / `productName` (`electron-builder.yml`: `com.themebot.desktop` / `ThemeBot`). Changing them moves the install folder and the app's data folder, so it needs a migration plan; the window title already says Manasites (from the page)
- [ ] **Claude:** rename the desktop main-process text (`desktop/main.ts` dialogs, `desktop/signin.html`, `desktop/loading.html`), the Cloud's sign-in email ("Vibeport sign-in code") and the Chrome extension's name ("Vibeport Connect", `extension/manifest.json`) to Manasites; the app's screens already say Manasites Connect
- [ ] **You:** OK one of: self-host Sora + IBM Plex Mono (preferred), or allow Google Fonts in the app's Content-Security-Policy (`server/index.ts`: `style-src` + `https://fonts.googleapis.com`, `font-src` + `https://fonts.gstatic.com`). Until then the app (web and desktop) shows the matched fallback fonts in production; only the local dev server shows Sora and Plex Mono
- [ ] **Claude:** local demo bug: build pictures answer 500 because the demo's data folder is `.hosted-dev` and Express `sendFile` refuses dot folders (`server/factory/routes.ts` screenshots route; fix with `{ dotfiles: 'allow' }` after the safe-path check). Production paths have no dot folder
- [ ] **Claude:** see the new Compare view on a real check (the first real build on the dev store)
- [x] **Claude:** review of the app restyle: `tsc` clean, UI tests 26/26; looked at builds, detail, compare (all 3 modes), wizard step 4 at 1440 and 390. Fixed one bug: the match ruler stayed at 0% while the number said 94% (React StrictMode runs effects twice; the value now counts as shown only when the fill moves, `src/factory/MatchRuler.tsx`). `_qa/app-matchmark/shoot.mjs` reads the sign-in code from `DEV_LOG` when set. Demo data put back (`seed-fixture.py --undo`) (2026-11-26)
- [ ] **Claude:** small clean-ups after the restyle: fix the regex in `src/factory/LiveCode.tsx` line 70 (a literal backspace where `\b` was meant); delete the unused `src/HomeJourney.tsx` and `src/BrandCube.tsx`; update `docs/UI_CONTEXT.md` to the new look
- [ ] **You:** commit the landing page, the brand files and the app restyle (many files in `site/`, `src/`, `public/brand/`, `TODO.md` are uncommitted)

## How Vibeport makes money (research 2026-11-25: `_deliverables/2026-11-25_monetization-research/REPORT.md`)
- [x] **Claude (Fable agent):** deep research on pricing: how AI builders and bring-your-own-AI tools charge, Anthropic's rules for products that run the customer's Claude Code, options A–F with our numbers, 11 decision cards. Key Anthropic quotes checked again on the live pages (2026-11-25)
- [ ] **You + Patrick:** tick the 11 decision cards in the report (suggested: a fixed price per site with a pass guarantee, plus Studio/Agency plans on the desktop app)
- [ ] **You:** e-mail Anthropic sales a short question: may Vibeport Desktop start the customer's own unmodified Claude Code with their own plan or API key? Keep the written answer
- [ ] **Claude:** check that `server/claude-connect.ts` runs only Anthropic's own sign-in flow and never reads or keeps a Claude token
- [ ] **Claude:** check the Sonnet 5.5 cache-read price in `engine/src/models.ts` ($0.20 per million tokens) against Anthropic's price page ($0.10) and one real invoice
- [ ] **Claude (after the decisions):** landing page wording: no "unlimited builds", no promise that a Claude plan covers builds, plan sign-in and API key shown as equal, "Windows now, Mac later" instead of "Windows, Mac and Linux"; Stripe test prices to match

## Builds that get stuck (plan: `docs/STUCK-BUILDS-PLAN.md`, 2026-10-27)
- [x] **Claude:** analyse the "Find a spring" build (2.5 h, froze for ~10 min at a time, then the server crashed) and write the plan (2026-10-27)
- [x] **You:** decide what to do with the interrupted "Find a spring" build: finish it without a new AI session (2026-10-27)
- [x] **Claude:** finish "Find a spring" without AI: final site check re-run slowly until all 67 pages were clean, `qa/reports/final.md` written from the build's own records, build marked Finished in the app (state backed up first), app server restarted (2026-10-27)
- [ ] **You:** look at the Find a spring draft theme (Online Store → Themes → Preview "Find a spring Clone (dev)") and answer the 9 open questions in its final report; press **Run check** (free) for the match score
- [ ] **You:** close the leftover processes from the crashed dev run (old `npm run dev` window/processes); auto mode would not let Claude stop them
- [ ] **You:** OK the plan, or change the order
- [x] **Claude:** step 1: show what's already known: "Waiting on" list, AI-limit events, no ETA while waiting, "Looks stuck" status, **Continue where it stopped** (`--resume`), **Finish now** (2026-10-27). Tested with a fake AI CLI (resume, fallback to a fresh session, Finish now) and with sample data in the panel at desktop and phone width; 551 app tests pass. Not yet seen on a real build.
- [ ] **Claude:** watch step 1 on the next real build (the live line, the "running" list, and that a restart resumes the same session)
- [ ] **Claude:** step 2: **the Helper**: a small read-only assistant on every page (Claude Haiku 5.5, `claude-haiku-5-5`, the latest Haiku, at low effort; no write tools). It answers short questions about the build, takes the user to the right page or build tab, finds projects by name or alias ("California 89" → CA89) and opens their folder, and points at the right button. It never edits, never runs commands, never starts builds (plan section 4.3b). Plus **Send a note to the build** (the app's version of typing "continue" in the terminal)
- [ ] **Claude:** the app's build ran the personal `~/.claude/commands/clone-theme.md`, not the app's own (older) recipe: give the app's recipe its own name and merge the newer personal version into it
- [ ] **Claude (code done 2026-11-24, verify on the next real build):** build permissions as wide as auto mode needs (0 blocked commands); a blocked command shows as "needs attention". Found in the 3 past build logs: about 30 refused commands, almost all `cd … && …` chains, pipes, `grep`/`echo` (not on the list) and `/c/...` paths; one tried to edit the personal `~/.claude/clone-theme-qa`. Done: 19 read-only commands added to the list, a "Shell commands" rule in the local recipe, the Cloud recipe header (recipe `2026.11.24-steps.4`) and the fix prompt (no `cd`, one command per call, relative paths, stay in the project), and the live activity now says "A command was outside the build's allowed list, so it was skipped" instead of the raw CLI text. 3 new tests. The Cloud recipe change reaches customer builds only after a Cloud deploy
- [ ] **Claude:** step 3: engine: check pages like the terminal runs did (one shared browser logged in once, one page at a time) + one shared Shopify request budget + `waiting.json`, progress lines in scripts, at most 4 page helpers, wait inside one tool call, clean MCP config for builds
- [ ] **Claude:** step 4: smarter watchdog (nudge, then pause) + notifications
- [ ] **Claude:** step 5: replay test from this build's log, then one real build on the dev store with the server killed halfway
- [ ] **Claude:** progress card bug: a grouped plan entry ("28 original pages + sign-in pages") counts as not written, so a finished build shows "15/16 pages, 94%"

## Cost and AI
- [x] **You:** decide the build models: Sonnet 5.5 builds every page, Haiku 5.5 does helper jobs, Opus 5.5 only for fix rounds (2026-10-22)
- [x] **Claude:** apply the model change on the web version (`THEMEBOT_BUILD_MODEL` / `THEMEBOT_FIX_MODEL`; online the defaults are Sonnet / Opus). Model names are no longer shown to customers (2026-10-22). **Not live yet: needs a "deploy".**
- [x] **Claude:** cost report for one build: `node scripts/hosted/cost-report.mjs <Usage CSV> --build <name>` (per step, per model, tokens, cache share, cost per page) (2026-10-22)
- [ ] **Claude:** measure the real cost per site on 1–2 builds (needs the dev store, the site link and a deploy)
- [ ] **Optional:** test GLM-5.2 / 5.3 as a cheaper page builder (Claude still does the visual checks); decide after the measured builds
- [ ] **Optional:** daily usage email to the owner (yesterday's builds, cost, charged, margin)
- [ ] **Optional:** compare our cost numbers with Anthropic's bill automatically (needs an Anthropic admin key)

## Later
- [ ] One-click Shopify connect, instead of pasting the custom app's keys
- [ ] Simple admin page for accounts and credits, instead of server commands
- [ ] WordPress version ("Vibeport for WordPress"), then Squarespace
- [ ] Domain renewal: check auto-renew before 2027-10-16 ($19.99/year)

---

## Done
- [x] Desktop app (Electron) with sign-in, seats, copy protection, Cloud recipe and checking (2026-10-03 → 10-14)
- [x] ThemeBot Engine: our own AI build agent on the Claude API, with a cost meter and a per-build cap (2026-10-14)
- [x] Web version (hosted mode): accounts, credits, store page, builds (2026-10-14)
- [x] Server rented and set up: HTTPS, firewall, backups (2026-10-14)
- [x] Landing page (first version) and price proposal (2026-10-14)
- [x] Helper model switched to Haiku 5.5, about 10× cheaper (2026-10-14)
- [x] Name chosen: **Vibeport**; domain **getvibeport.com** claimed (2026-10-16)
- [x] DNS for getvibeport.com, app. and api. → server (2026-10-16)
- [x] Sign-in emails: Resend set up and domain verified (2026-10-16)
- [x] **Deployed:** landing page, web app and Cloud live on getvibeport.com (2026-10-16)
- [x] Owner signed in on the live app; $20 of test credits added (2026-10-16)
- [x] Animated "how it works" explainer (internal) (2026-10-16)
- [x] Launch records folder `docs/launch-setup/` (2026-10-16)
- [x] Anthropic API key on the server and tested; private copy saved on the PC (2026-10-20)
- [x] **Deployed:** cost tracking for every AI call + owner's Usage page + spend limits ($20/day, $100/month) (2026-10-20)
- [x] Fixed: the Cloud's pre-update backup failed when started from /root (2026-10-20)
- [x] Fixed: links to "Your store" / "Usage" opened the build list (2026-10-20)

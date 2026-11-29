# ThemeBot — project log (plain-language notes for future me)

Newest entries at the top. No passwords or keys in this file — those live in the password manager.

---

## 2026-11-29: admin role for Patrick, "Keep me signed in", email typo checks (local, not deployed)

- **Decision (owner):** two console roles. **Super admin** = the owner's accounts (`MANASITES_ADMIN_EMAILS`), everything as before. **Admin** = Patrick (added on Admin → Settings → Team): only Purchases, Invite codes and Build stores; the other pages don't exist for him (same 404 as an unknown page, no links, no labels). Admins pay for builds like customers.
- **Sign-in:** "Keep me signed in on this device" (on by default): 180 days, renewed while used; off = signed out when the browser closes. "Did you mean …@gmail.com?" hint, and the Cloud refuses codes for domains that can't take mail.
- **To deploy:** the web app and the Cloud (Cloud migration 9 adds two columns to web sessions). Proposed: Caddy 301 from app.getvibeport.com to app.manasites.com (waits for the owner's OK).

## 2026-11-29 (afternoon): roles, remember me, new look, one app address

- **Live:** Patrick is **Admin** (Purchases, Invite codes, Build stores only; the rest doesn't exist for him); the owner is **Super admin**. "Keep me signed in" lasts 180 days and renews itself. The sign-in page catches typos like gmai.com, and the Cloud refuses domains that can't receive mail.
- **Live:** the colour and motion layer across the whole app (owner: "pale, lifeless"). Build card menus no longer stretch cards.
- **Live:** `app.getvibeport.com` forwards to `app.manasites.com`, so there is one sign-in.
- **Fixed:** after the rename the AI key wasn't found (old setting name) and a stopped build kept a build store for 7 hours.

## 2026-11-29: rename + parallel builds live; build stores in USD

- **Live:** web app with the code rename to Manasites and parallel builds (3 at once on the server; Solo 1, Studio 2, Agency 3, web 1, owner 3). Database backed up first.
- **Incident (about 3 min):** the new web app sent the session header only under its new name; the old Cloud didn't read it, so everyone saw the sign-in page. Fixed by sending both names. No session was lost.
- **Build stores:** manasites-build-1/2/3 switched from Bangladeshi Taka to US Dollar (the match check counted "Tk" prices as differences).
- **Waiting on the owner:** the server move script (backup, rename of folders, services and database, rollback) and `apt install bubblewrap` were blocked for Claude by the safety check; the owner runs them.

## 2026-11-29: parallel builds per plan (deployed later the same day)

- **Decision (owner):** up to 3 builds at the same time on the server (3 build stores); per account Solo 1, Studio 2, Agency 3, web credit accounts 1, owner/admin 3. Editable on Admin → AI engine → Builds at the same time.
- **Change:** a waiting build now holds no credits. Credits are held when the build starts; queueing only checks them. The waiting card says why it waits and its place in line.
- **To do at deploy:** the server's `FACTORY_CONCURRENCY=1` is now only the default; set 3 on the admin page after deploy.

## 2026-11-29: first web test builds, AI cost research, short sessions live

- **Build stores:** the 3 build stores are on Admin → Build stores (owner pasted keys). The first web build without a store (Eco Eli) stopped first on a dead Anthropic key (replaced by the owner, `/root/set-ai-key.sh`), then at the $5 AI cap ($10 of credits × markup 2) after $4.72 in 19 min with no page done.
- **Test build "Hearth and Wick (before)":** 7-page test store, served at `site1.179-197-243-215.sslip.io`. Copy step: 32 AI calls, 8.7 min, $1.68 by the meter (about $1.41 at the right price). The match check compared every page with Shopify's home page (password redirect bug) and was stopped by the owner before any fix round. Total AI cost $1.68. Evidence and 20+ findings: `_deliverables/2026-11-29_sonnet-test/before/FINDINGS.md`.
- **Research:** `_deliverables/2026-11-29_ai-cost-research/REPORT.md` (Claude-only savings: short sessions, small tool output, scripts, routing; target ~$12–18 per 17-page build) and `REPORT-2-other-models.md` (DeepSeek V4.1 Flash via OpenRouter as the cheap option; customer code only to zero-retention hosts).
- **OpenRouter:** owner bought $20; key `manasites-server` ($10 limit, no expiry) saved on the server as `MANASITES_OPENROUTER_API_KEY`; privacy set to "ZDR only", no training. Not used by builds yet.
- **Live (web app `20261128-215602-f3f4e13`):** short step sessions for web builds, the check fix, the price fix, smaller tool output, the OpenRouter connector (off).

## 2026-11-28: store connection becomes optional (live)

- **Why:** without a connected store (custom app keys) nobody could build. Shopify imports any theme zip (Online Store → Themes → Import → Upload zip file, 50 MB), so the store connection is now optional. Plan: `docs/STORE-OPTIONAL-PLAN.md`.
- **Owner decisions:** web builds without a store run on a pool of Manasites build stores (free dev stores); desktop agencies keep their own store; download comes with a setup pack; default on the web is "Download zip". Pipedream (owner has a paid plan) can only do pages, posts and products, not the theme upload, so it is a later option for "Finish setup".
- **Code so far:** theme zip export + Download button (both versions), setup pack (setup list, products CSV, images), build-store pool with atomic lease and lazy reset (migration 008), admin Build stores page. **Live** (web app `20261128-135829-f3f4e13`, landing `20261128-135958-f3f4e13`) after the owner's "deploy"; migration 008 tested on a throwaway copy first. Images snap in: proven on chhgad-mu. Build stores still to add.
- **Scale:** one build per build store at a time; the server, not the stores, limits builds at once. More stores (free, 250 per org) and worker machines later.

## 2026-11-28: overnight work live, installers 1.0.8

- **Live overnight** (report: `_deliverables/2026-11-28_overnight/`): download page + Download/Sign up in the landing menu, "Create account" sign-up with once-per-person free credit (Cloud migration 8), Builds & usage admin page (stores, queue, tokens per account, web and desktop), invite edit/delete, responsive admin, Aurelune showcase on the landing page with block-by-block reveal, visible rename to Manasites.
- **Starting credit** stays $0 until the owner says "turn on $5".
- **Git:** the owner committed and tagged `desktop-all-3` (`daf0659`). GitHub blocked the first push over the fake Shopify secret in the setup video; the string is now split so scanners don't flag it. GitHub built and uploaded installers **1.0.8** (Windows, Mac Apple Silicon, Mac Intel) by itself.
- **Morning fixes live** (web app `20261128-082904`): phone More sheet shows who is signed in; Builds & usage sorts by any column on phones; admin phone cards no longer overlap labels. Old Golden Crumb images deleted.

## 2026-11-27 (afternoon): new logo live, first Mac build

- **Logo:** the owner picked option 03 from a ChatGPT sheet: "manasites." with a round yellow point (the "m." alone as the icon). Live on manasites.com (release `20261127-080553`); the desktop app has the same icon.
- **Mac:** the owner decided to build a Mac test version. GitHub builds it (tag `mac-beta-*`), unsigned. First run: the app starts on real Apple Silicon and Intel Macs (screenshots in `_deliverables/2026-11-27_mac-beta/`). The desktop app is now named Manasites everywhere users see it (data folder kept).
- **Git:** the owner committed and pushed all work (`413b573`); GitHub blocked the first push over a fake key in a UI mock-up, which was replaced.

## 2026-11-27: desktop pricing by users; one domain

- **One domain:** the owner doesn't need getvibeport.com any more; manasites.com is the only domain. Still tied to getvibeport: the sign-in email sender, two app settings, the Cloud's Caddy name, Stripe defaults and the Chrome extension's allowed page (list in `TODO.md`). Keep the domain until sign-in mail moves.
- **Desktop plans:** priced by users (one user = one computer at a time), no site count. The 20-site cap is dropped: the customer pays for the AI, so a site limit made no sense. Market check and launch deal: `_deliverables/2026-11-27_desktop-pricing/REPORT.md` (keep $79 / $199 / $499, add extra users, founding 40% off). Page change is local only.
- **Deployed (owner said "deploy"):** landing release `20261127-064224-6968bea`: desktop plans by users, web prices "Coming soon", new "Measure → Rebuild → Match" final logo loop. Found: a returning browser mixed the new page with yesterday's stylesheet (black M). Fixed the same morning (release `20261127-064751`): every CSS/JS link now carries the release stamp, written by `deploy-app.sh`, so a page never mixes releases. Still open: browsers may show the whole old page for a few hours after a deploy; the Caddy `no-cache` fix is ready, waiting for the owner's OK.
- **Stripe:** one account stays. The owner: Manasites, like Manahouse, is a brand of Ukiyo Productions, so the payment page name "Ukiyo Productions" is correct. Each Manasites product will set the card statement text `MANASITES`.

---

## 2026-11-26 (evening): new Manasites logo live

- The owner didn't like the corner-bracket logo. An impeccable audit scored it 12/20 (unreadable as a 16 px tab icon, hairline strokes, looked like a crop tool). Of 4 new options the owner picked **B**: a bold M whose V tip is a yellow square, the "match point".
- Live on manasites.com: navbar, footer, the final section (the point drops into the M and the corners lock), plus a proper tab icon (ICO), iPhone icon and app icons. Report: `_deliverables/2026-11-26_logo-audit/`.
- The app (`src/brand/Logo.tsx`, `public/brand/`) has the new logo too, but the app itself isn't deployed yet.

## 2026-11-26 (later): new dark landing page design live (first part)

- The owner rejected the pale "Matchmark" page. The new design has a dark hero with a 3D scene (the bakery site scanned, split into sections, docked in the theme editor), a scroll story that zooms into Measure / Section / Rebuild / Match, and a new navbar. It is live on manasites.com; the old lower sections are still below and are being redone (shorter text, same dark style, phone fixes).
- Also fixed live: the page promised "Free re-run or no charge", which isn't built. It is hidden now.
- Same day, the full new design went live (release `20261126-103116`): all 8 sections in the dark style, text cut from 1,378 to about 560 words, phone version 11 screens instead of 21, a slim sticky navbar, and a looping logo animation at the end. The new page is now the `site/` folder.

## 2026-11-26: manasites.com is live with the new landing page

- **Owner said "deploy" (2026-11-26):** manasites.com now shows the new Manasites "Matchmark" landing page. `www`, `app.manasites.com` and `api.manasites.com` work too (HTTPS from Caddy).
- **Old name:** getvibeport.com sends visitors to manasites.com (temporary 302 for now). `app.getvibeport.com` and `api.getvibeport.com` stay, because installed desktop apps use them.
- **Prices on the page** are the proposals, not approved by Patrick yet. Owner: "we will set the pricing later". They are in one block (`pricing-config` in `site/index.html`).
- **Not live yet:** the restyled app (app.manasites.com still shows the old ThemeBot sign-in), Manasites sign-in emails, Stripe checkout. Record: `docs/launch-setup/06-deploy.md`.

## 2026-11-25: New name Manasites, domain manasites.com pointed at the server

- **Decision (owner, 2026-11-25):** the app is renamed from Vibeport to **Manasites**. Patrick bought `manasites.com` on 2026-11-25 in his GoDaddy account.
- **Done today:** the DNS records in GoDaddy now point `manasites.com`, `www`, `app` and `api` at the server (179.197.243.215). Checked on Google's DNS: all four answer. Details: `docs/launch-setup/09-manasites-domain.md`.
- **Not done yet:** the server doesn't serve the new names (that needs a "deploy"), sign-in emails still come from getvibeport.com, and the app, landing page and installers still say Vibeport or ThemeBot. `getvibeport.com` stays live until the switch.

## 2026-11-25: Stripe card payments built (not deployed)

- **Why:** Lemon Squeezy takes no new sign-ups and shuts down 2027-03-31. Stripe replaces it. The Lemon Squeezy code still works.
- **Built** (`cloud/src/billing/`, no new npm packages; Stripe's API is called directly):
  - buy links: the landing page asks the Cloud what is on sale, and only those buttons turn into "Buy" / "Subscribe" links to Stripe Checkout;
  - a thanks page (`site/thanks.html`) that confirms the payment with the Cloud and says how to sign in;
  - the webhook `POST /v1/webhooks/stripe` (signature check, each event applied once, every event audited);
  - before anything is granted, the Cloud reads the session, subscription, invoice or charge back from Stripe.
- **What can be sold** (`STRIPE_CATALOG`, no prices in the code): desktop subscriptions (plan + seats), one-time desktop licenses (plan + seats + days) and web credit packs.
- **Shared Stripe account:** Manahouse uses the same account. The Cloud acts only on its own objects (catalog prices, ids it stored, and the `metadata.product = "vibeport"` mark it puts on every session). Everything else is answered and recorded as "not a Vibeport object".
- **Rules that differ from Lemon Squeezy:**
  - a web account that buys a desktop plan gets it at once (Lemon Squeezy held it for the admin);
  - a subscription's end date moves only when a payment arrives (paid-through date + 7 days);
  - when desktop access ends, an account with web credits left keeps the web plan, so paid credits are never locked.
- **Tests:** 31 new tests with a fake Stripe. Nothing called the real Stripe API.
- **Not done yet:** the owner's test-mode setup (prices into the catalog, webhook endpoint), a real test purchase, and the deploy. Setup and test steps: `docs/launch-setup/08-stripe.md`.

## 2026-11-19: shipping the desktop app (research), new pricing, landing page deployed

- **Research:** how Autodesk, Adobe, Microsoft 365, JetBrains and small apps ship and license desktop software. Report: `reports/Desktop app licensing and distribution.md`; notes in `research_notes/`.
  - The pattern to copy: sign in to a portal, download, the app signs in every launch, a device limit with "sign out the other device", short online passes, and the real value kept on the server.
  - Vibeport already has most of the server side (email sign-in, device seats, signed passes, recipe served per step, minimum version).
- **Found:**
  - **Lemon Squeezy** takes no new sign-ups and shuts down 2027-03-31, so use Stripe, ideally Stripe Managed Payments as merchant of record.
  - **Code signing** must be in the US company's name: Bangladesh isn't eligible for Microsoft's or Apple's programs.
  - **Gap:** a free web account can sign in to the desktop app today.
- **Real build costs** (usage log, API prices):
  - small builds $11–16;
  - Fire Breath Media $34;
  - Find a spring $76 and eco eli $85 (16 page types each).

  That is about $4–5 of AI per page type. Cache reads are 32–57% of the cost.
- **Market:** freelancers on marketplaces charge about $200–1,500 per theme, freelance guides quote $3,000–6,000, and agencies $15,000–35,000.
- **New prices** (proposal, owner can change):
  - **Desktop:** free 7-day trial (1 build), Solo $79/month ($63 yearly), Studio $199/month for 3 computers ($159 yearly).
  - **Web credit packs:** $99 / $299 / $899, at AI cost × 3. Today's app still uses × 2, so customers currently pay less than the page's estimates.
- **Deployed:** landing page only (`--site`, release `20261119-101735-6968bea`). Desktop plans show "Coming soon"; card checkout is not connected yet.
- **Gap closed, deployed to the Cloud (owner said "deploy", release `20261119-105532`):** a `web` plan can no longer sign in to the desktop app or get passes. Desktop purchases and admin-made accounts are unchanged. Also fixed a hosted test that broke when the month changed: its test Cloud ran on a fixed 1 October clock. The owner's account (the only live account) moved from `web` to `desktop_studio`, 3 seats.

## 2026-10-27: first long desktop build ("Find a spring"), why it froze, and the plan

- **The build:**
  - a desktop-app build of a big site (2,418 springs, 67 routes), on the owner's own Claude plan;
  - all 16 page types were built and checked by 03:23, after 1 h 40 min;
  - the next hour went to the final site check, because Shopify kept answering "429 Too Many
    Requests" for draft-theme pages;
  - the app showed nothing during the ~10-minute waits;
  - between 04:13 and 04:16 the dev server (`npm run dev`, watch mode) restarted and could not start
    again, and the build session died with it.
- **The owner's AI plan was never limited.** It peaked at 27% of the 5-hour window, and the weekly
  allowance went from 12% to 16%.
- **Finished without a new AI session** (owner's choice):
  - the site check was re-run slowly, one page at a time, until all 67 pages were clean;
  - `qa/reports/final.md` was written from the build's records;
  - the build was marked Finished in `shopify_works/.factory/state.json` (backup kept beside it);
  - the theme stays on the unpublished draft.
- **Compared with 12 builds run by hand:**
  - It was the same skill: the app's build loaded the owner's personal `clone-theme.md`, not the
    app's older copy.
  - The difference is how pages are checked. By hand, checks went through one Chrome tab, one page
    at a time, or hit a published theme. The app ran 9 helpers with Playwright at once against an
    unpublished draft: 59 Shopify 429s, against 0–2 by hand.
- **Step 1 built the same day** (local, not deployed): the build panel says what the build is doing or waiting on (helpers, background jobs, Shopify slowing it, the AI plan limit), hides the time estimate while waiting, and shows a "may be stuck" box after 10 quiet minutes. Buttons: **Continue where it stopped** (same AI session, `--resume`) and **Finish now**. A restart or Resume now carries on in the same AI session instead of starting over.
- **Plan:** `docs/STUCK-BUILDS-PLAN.md`, with the steps in TODO.md under "Builds that get stuck":
  - always show what the build is doing and waiting on;
  - buttons: Ask what's happening, Send a note, Continue where it stopped, Finish now;
  - check pages through one shared browser with one request budget;
  - resume instead of restarting from the top;
  - the app's own recipe under its own name.

## 2026-10-22: web version polish and cheaper build models (local, not deployed)

- **Models (owner's decision):** web builds now run every page on Sonnet 5.5. Helpers use Haiku 5.5,
  and Opus 5.5 runs only in fix rounds. Server settings: `THEMEBOT_BUILD_MODEL` / `THEMEBOT_FIX_MODEL`
  (defaults online: sonnet / opus). The desktop app is unchanged. The expected saving is about 50–70%
  against the old Opus-heavy mix; the first real build will measure it.
- **Measuring:** new `scripts/hosted/cost-report.mjs` turns the Usage page's CSV into a per-build
  report: cost per step and per model, tokens, share read from cache, cost per page, and the amount
  charged at the markup.
- **Permissions trimmed:** the store permission list no longer asks for any storefront customer,
  checkout or other `unauthenticated_*` access. Nothing used it, so the landing FAQ ("doesn't ask for
  orders, customers or payments") is now true.
- **Polish (UI_CONTEXT section 7, nearly all items):**
  - **Brand and truthfulness:**
    - "Vibeport" everywhere online, including sign-in emails and the default draft theme name
      "<name> (Vibeport draft)";
    - no "Claude" or model names shown to customers;
    - no "store not touched" claims.
  - **Wizard:**
    - one stepper;
    - the empty store step after picking a saved store is skipped;
    - the website link is required;
    - start errors show inline;
    - "Another store…" has a way back.
  - **Build screens:**
    - an Overview tab (status, credits, what to do) with a "preview and publish your draft theme"
      box when done;
    - one name per action (Stop, Resume, Retry, Rebuild);
    - stat tiles that add up;
    - plain words instead of file names;
    - a budget story that doesn't contradict itself.
  - **Navigation:**
    - real browser Back/Forward;
    - build links (`#builds/<id>`);
    - a phone menu with every item reachable;
    - a solid top bar;
    - a Cloud hiccup no longer signs people out.
  - **Credits:**
    - Resume now needs at least $1 of budget left;
    - Settings says honestly that credits are added by support for now.
- **Tests:** 536 app + 191 Cloud + extension tests pass.
- **Not done:** the owner adds the $30 of test credits by command, because my safety check blocks me
  from changing live account data.

## 2026-10-20 — Connecting a store on the web: guided page + "Vibeport Connect" extension (local, not deployed)

- **Why:** the desktop app connects stores with a bot that drives the customer's own browser. A
  website can't do that, and our server must never log into a customer's Shopify.
- **A: new "Your store" page:**
  - a 6-step guide for Shopify's Dev Dashboard, with a "Copy permissions" button;
  - a "Grab keys" bookmark that copies both keys off Shopify's page, and a "Paste keys" button;
  - **Test & connect**: checks the keys with Shopify before saving and says exactly what's wrong;
  - truthful wording.
- **B: "Vibeport Connect" Chrome extension** (`extension/`):
  - it does the desktop bot's steps in the customer's own browser (create app → permissions → release
    → install → read keys) and hands the keys only to app.getvibeport.com;
  - when it's installed, a "Connect automatically" box shows each step live;
  - permissions: only Shopify's two dashboard sites; keys never stored;
  - tested against pretend Shopify pages only. **Needs a first try on a real dev store, then a Chrome
    Web Store listing (owner's developer account, $5) to publish.**
- **C (later):** official "Connect with Shopify" button. Needs a Partner app, Shopify's app review and
  its theme-permission approval.
- **Also:**
  - `docs/UI_CONTEXT.md` with 94 screenshots, for the redesign;
  - fixed the desktop "Grab keys" bookmark (React 19 broke it);
  - fixed a local-demo crash.
- **Found:** the live landing-page FAQ says the app doesn't ask for customers or payments, but the
  permission list includes storefront customer and checkout access. To fix in the next deploy.
- Tests: 509 pass.

---

## 2026-10-20 — Cost tracking + owner's Usage page — DEPLOYED (owner said "deploy")

- **AI key added** to the web version on the server; one test request answered (cost < $0.001). A
  private copy of the key is kept on this PC, outside every project folder.
- **Every AI call is now recorded:** time, build, step (build / fix round / store setup / internal),
  model, tokens and cost. Every build run also records its real AI cost next to what the customer was
  charged, so the margin is exact.
- **New "Usage" page** for the owner only (app.getvibeport.com/#usage):
  - today and this month vs the limits;
  - charged and margin;
  - a daily chart;
  - per build, per model and per customer, plus internal calls;
  - a CSV of every call.
- **Spend limits** for the whole service (start: $20/day, $100/month, changeable on the page). When
  one is reached, new builds wait until the next day or month.
- Also fixed: links to "Your store" (#store) opened the build list instead.
- Tests: 395 pass. Checked on screen in the local demo (desktop, dark mode, phone). Details:
  `docs/launch-setup/07-cost-tracking.md`. **Live since 2026-10-20** at app.getvibeport.com/#usage (owner: m.noman2112@gmail.com).
- Deploy found and fixed a backup bug (the pre-deploy backup failed when started from /root); details
  in `docs/launch-setup/06-deploy.md`.

---

## 2026-10-16 — DEPLOYED: getvibeport.com is live (owner said "deploy")

- **Live now:**
  - **https://getvibeport.com**: landing page, renamed to Vibeport;
  - **https://app.getvibeport.com**: the web app's sign-in;
  - **https://api.getvibeport.com**: the Cloud (accounts, sign-in codes, credits).
- **Sign-in emails** go out from login@getvibeport.com through Resend (domain verified).
- **Safe on purpose:** builds can't start yet. There's no AI key on the server and new accounts get
  $0 credits, so nothing runs and nothing costs money until we add the key and give testers credits.
  Build sandboxes come before strangers can build.
- **New server kit:** `deploy/app/` (web app + landing page: database, separate locked-down user,
  HTTPS sites). How to update or roll back, and every check that was run, are in
  `docs/launch-setup/06-deploy.md`.
- **To do now:** sign in yourself once to test the email code; back up both secret files on the
  server; make a fresh Resend key.

---

## 2026-10-16 — New name Vibeport + domain getvibeport.com

- **Name:** ThemeBot → **Vibeport** ("port your vibe-coded site to Shopify, WordPress, Squarespace").
  Web search found no company using it; themebot.com/.io were already owned by others. The app is not
  renamed yet. Still to do: a quick trademark check before printing it anywhere big.
- **Domain:** **getvibeport.com** (vibeport.com is taken). Claimed free with the Hostinger plan; paid
  until 16 Oct 2027, then $19.99/year. One more free domain is left on the plan.
- **DNS** (in Hostinger), all pointing at the VPS (179.197.243.215):
  `getvibeport.com` + `www` → landing page, `app.getvibeport.com` → web app,
  `api.getvibeport.com` → ThemeBot Cloud. Nothing answers on them until we deploy.
- Next: Resend account → add the domain → its DNS records → then the Cloud can start.

---

## 2026-10-14 — ThemeBot Engine: helpers now on Claude Haiku 5.5 (about 10× cheaper)

- The cheap "helper" model (page summaries, mechanical sub-tasks) moved from Haiku 4.5 ($1 / $5 per
  million tokens) to **Haiku 5.5: $0.10 / $0.50** for requests up to 100K tokens, $0.50 / $2.50 above
  that. Bigger memory too (1M tokens instead of 200K). Checked against Anthropic's current model list.
- The cost meter knows both price levels, and the budget check always assumes the higher one, so a build
  can't overspend its cap. Haiku 5.5 thinks before answering, which is now switched on for it.
- Opus 5.5 and Sonnet 5.5 were already the newest; nothing changed there. Tests: 392 pass. Still only
  tried with a fake AI; the paid proof run is still waiting for an API key and a go-ahead.

---

## 2026-10-14 — Landing page + pricing (proposal) — local only, not published

- **Where:** `site/` (plain HTML/CSS/JS, mobile first). Preview: `npm run site:dev` →
  http://127.0.0.1:5199. Pictures come from the local demo: `npm run site:capture` (with
  `npm run hosted:dev` running).
- **What's on it:** hero with the bakery demo site turned into numbered Shopify sections, 3 steps
  (real app screenshots), what you get (draft theme next to the live one), pricing, FAQ (incl. what
  ThemeBot can access in a store and how to remove it).
- **Pricing (my proposal — change it before launch if you want):** one-time credit packs, credits
  never expire: **Starter $39 → $40**, **Growth $99 → $110**, **Agency $299 → $360**. Desktop app
  **$29/month per computer** (customer's own Claude plan, no credits).
  - Why: real build logs show about **$11–16 of AI cost per normal site**; with the 2× markup a build
    uses about **$20–35 of credits**. After Lemon Squeezy's fee (about 5% + 50¢) each pack keeps
    roughly 35–42% before server costs. Packs fit the code that exists (credit packs are wired;
    monthly credit plans would need new webhook work).
- **Still needed before it can go live:** a domain, the Lemon Squeezy "Buy" links (in `site/main.js`),
  the web app address (`data-app-url` in `site/index.html`), and **Contact / Privacy / Terms** pages —
  people are asked for store keys and money, so these matter.
- Fixed on the way: in the online version's build wizard, a saved store showed a false red
  "Client ID is 32 letters" error.

---

## 2026-10-14 — ThemeBot online (hosted mode), first working version — local only, not deployed

- **What it is:** the same ThemeBot web app run as a service for many customers, Lovable/Bolt
  style: **sign in → connect your store → start a build → watch it → done.** Turned on with one
  switch (`THEMEBOT_HOSTED=1`); without it the desktop app works exactly as before.
- **What works (tested on this PC with a fake AI, no Shopify):**
  - Sign in with email + 6-digit code; accounts live in ThemeBot Cloud. A new email gets an account
    at its first sign-in. Sessions are secure cookies; Sign out ends them.
  - Every build, store, upload, picture and setting belongs to one account. Another account gets
    "not found" and sees nothing — proven by automatic tests and by a browser click-through.
  - "Your store" page: store address + the custom app's two keys, saved encrypted per account; the
    secret is never shown again.
  - Builds always use ThemeBot Engine online. Terminal, built-in browser, developer mode, folder
    pickers and the store-creating bots are gone from the online version.
  - **Credits** (dollars): a build needs enough free credits for its "Budget per build" before it
    starts; afterwards it is charged what the AI really cost × a markup (2× now). The header shows
    the balance; every build shows its cost live. Admin can add credits; Lemon Squeezy "credit
    packs" are wired (a product ID → dollars list).
  - Desktop app: Settings now has **Build engine** (Claude Code / ThemeBot Engine) + **Budget per
    build**, and the build panel shows what a ThemeBot Engine build cost so far. "Look at the pages
    in a browser" no longer asks for the Chrome-extension setup when the engine is ThemeBot Engine
    (it has its own browser now).
- **How to try it:** `npm run hosted:dev`, open http://127.0.0.1:5187, sign in with any email (the
  code appears in that terminal). Demo website to build from: http://127.0.0.1:5197. Everything is
  stored in `.hosted-dev/` — delete it to start over. `npm run hosted:qa` clicks through the whole
  flow by itself and saves screenshots in `_qa/hosted/`. Details: docs/HOSTED.md.
- Tests: 391 pass (new: hosted separation + credits, Cloud web sessions + credits).
- **Not for real customers yet. Next:**
  1. **Docker sandboxes per build on worker servers** (each customer's build sealed off; needed
     before strangers can use it).
  2. **Shopify one-click connect app** (instead of pasting the two app keys).
  3. **Marketing website** with sign-up and buying credit packs.
  Also later: fair queue between customers, receipts, account deletion. Nothing was deployed.

---

## 2026-10-14 — Decision: GitHub repo stays PUBLIC

- Chosen knowingly: the build recipe (old one on `master`, new one in `cloud/recipe/`) is readable
  by anyone on GitHub. Accounts, seats, the tamper lock and payments still stop unpaid use of the
  app; the recipe itself is not protected while the repo is public.
- Revisit once ThemeBot has real customers: either make the repo private, or keep the code public
  and move `cloud/recipe/` out of GitHub (~10 minutes of work).

---

## 2026-10-14 — ThemeBot Engine built (SaaS milestone 1, not yet tried for real)

- **What it is:** our own AI agent on the **Claude API** (folder `engine/`). It can replace Claude
  Code as the build engine, so SaaS customers won't need a Claude account (we pay the API, sell
  credits — allowed by Anthropic's rules, unlike running Claude Code on our account).
- Same tools as Claude Code (read/write/edit files, search, run commands, fetch allowed web pages,
  helper sub-agents, to-do list), so the existing recipe works unchanged. Not yet: Chrome checks
  (use the "playwright" QA option instead).
- **Cost meter + hard budget cap per build** (default $25; ledger in `.factory/engine-ledger/`).
  When the cap is reached the build stops as "blocked" with the amount spent.
- **Off by default.** Claude Code stays the normal engine. Turn on with the setting
  `buildEngine: 'themebot'` or env `THEMEBOT_BUILD_ENGINE=themebot`.
- Tested only with a fake AI (no money spent): 350 tests pass.
- Prices used: Opus 5.5 $4/$20, Sonnet 5.5 $2/$10, Haiku 4.5 $1/$5 per million tokens
  (input/output). A newer, much cheaper Haiku may exist — check before the paid run.
- **Paid proof run needs:** Anthropic Console API key (with a spend limit), a throwaway Shopify
  dev store + a React site already built before (to compare), budget e.g. $10, and a go-ahead.

---

## 2026-10-14 (later) — VPS server set up for ThemeBot Cloud ("deploy" given)

- Address (temporary): **https://srv2059747.hstgr.cloud** — the server's own Hostinger name. Will
  switch to a real domain later (then installers must be rebuilt — fine, no customers yet).
- Certificate email: sales.automateiq@gmail.com (Let's Encrypt; Caddy renews automatically).
- Installed by `deploy/setup-server.sh`: updates, Node.js 24.21, Caddy 2.11.7 (HTTPS — real
  Let's Encrypt certificate, valid to Jan 2027, auto-renews), firewall ON (only 22, 80, 443 open),
  daily automatic security updates, user `themebot`, nightly database backup timer.
- Secrets generated **on the server** into `/etc/themebot-cloud/cloud.env` (signing key, pepper,
  admin token). **TODO: copy that file into the password manager** — without it every installed
  app is locked out if the server is lost.
- Public key for building installers (NOT secret):
  `THEMEBOT_CLOUD_URL=https://srv2059747.hstgr.cloud`
  `THEMEBOT_CLOUD_PUBKEY=xgmP/0ZFuAQIZy9jICzy95t0oDMFUwWxhMsDYQ6OM1E=`
- The Cloud app itself is **not running yet** (the address answers 502 for now). It starts with
  `HOST=179.197.243.215 SSH_KEY=~/.ssh/themebot_vps_ed25519 ./deploy/deploy.sh` once
  `RESEND_API_KEY` + `MAIL_FROM` are in cloud.env (login codes are emailed through Resend).
- **Resend needs a real domain** to send to customers (the sending address must be on a domain you
  verify in Resend). Without it, Resend can only email your own address — OK for testing only.
  → Claim the free Hostinger domain.
- Lemon Squeezy webhook secret still empty: purchases won't create accounts until it's set.
- Fixed a bug in setup-server.sh (it silently stopped at the firewall step, exit 141).
- Harmless warning in the setup output: "points at 127.0.1.1" — that's the server looking up its
  own name locally; from the internet the name points at the right IP.

---

## 2026-10-14 — VPS bought, repo safety, auto-build switched to manual

### Where the code lives
- GitHub repo: https://github.com/rakib-imtiaz/ukiyo-section-os-v1.0.0
  - `master` = the main ThemeBot app (folder `SHOPIFY_APP/ukiyo-section-os-v1.0.0`).
  - `desktop-electron` = the desktop app + ThemeBot Cloud (folder `SHOPIFY_APP/themebot-desktop`).
- **The repo was PUBLIC** (anyone could read the build recipe). Decision: make it **private**
  (GitHub → repo → Settings → bottom "Danger Zone" → Change visibility → Make private).
  A scan found no passwords or API keys in it — only the code was exposed.
- The anti-piracy work (Cloud, sign-in, security, deploy kit — 148 files) was **staged but not yet
  committed**. To save it to GitHub, paste into Claude Code:
  ```
  ! cd /c/patrick_workspace/SHOPIFY_APP/themebot-desktop && git commit -m "Add ThemeBot Cloud anti-piracy: accounts, server-side recipe and QA, watermarks, deploy kit" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" && git push origin desktop-electron
  ```

### GitHub Actions (the "installer robot")
- GitHub Actions = GitHub's free robot that runs jobs on its own computers. Ours builds the
  ThemeBot installers for Windows, Mac (Apple Silicon + Intel) and Linux — needed because a Mac
  installer can only be built on a Mac.
- On a **private** repo the free plan gives ~2,000 robot-minutes a month, and Mac minutes count
  10×. One full installer build can use ~300+ minutes.
- So it now runs **only when started by hand** (file `.github/workflows/desktop.yml`).
- **To make new installers:** GitHub → repo → **Actions** tab → **Desktop installers** →
  **Run workflow** → branch `desktop-electron` → wait ~15–20 min → download from the bottom of
  that run's page.
- If the minutes run out, it simply stops until next month — nothing breaks, no charge.

### Hostinger VPS (for ThemeBot Cloud)
- Bought: **KVM 2** (2 CPU, 8 GB RAM, 100 GB disk), **monthly billing** — $13.99 first month,
  then $24.49/month. (Yearly would be ~$10–17/month; can switch later in hPanel.)
- Name: `srv2059747.hstgr.cloud` · IP: `179.197.243.215` · IPv6: `2a02:4780:5e:3f65::1`
- System: **Ubuntu 24.04 LTS**, plain OS (no control panel, no Docker manager, no Monarx).
- Root password: set during setup — **keep it in the password manager**.
- If the PC dies: the server keeps running. Get back in via hPanel → VPS → browser terminal
  (root password), or add a new SSH key in hPanel.
- Other things on the same Hostinger account: Unlimited Web Hosting (runs the ECO WordPress staging
  site; can also host the ThemeBot marketing website), "AI automation apps", Reach 500 (email
  marketing), and **2 unclaimed free domains** (claim one for the SaaS).

### SSH key (password-free login to the VPS)
- Created on this PC: `C:\Users\USER\.ssh\themebot_vps_ed25519` (private — never share) and
  `themebot_vps_ed25519.pub` (public — this part goes on the server).
- **Added to the server** (2026-10-14). Login: `ssh -i ~/.ssh/themebot_vps_ed25519 root@179.197.243.215`
- Server check 2026-10-14: Ubuntu 24.04.5, 7.8 GB RAM, 95 GB free, clean (nothing installed),
  18 updates waiting, firewall off (the deploy script turns it on).
- **Decision: keep it simple** — root password login stays on (no key-only lockdown, no fail2ban).
  Just use a long, strong root password.

### Docker — decision
- **Not** on this Cloud server (simple service is better; Docker can bypass the firewall).
- **Yes** later on the SaaS build-worker servers (each customer build in its own sealed box).

### Monthly cost plan
| Stage | What | ≈ per month |
|---|---|---|
| Now | 1 × KVM 2 for ThemeBot Cloud | $14 first month, then $24.49 (≈ $10–17 if switched to yearly) |
| SaaS proof build | + Claude API usage | one-off $50–100 (capped in the Anthropic Console) |
| SaaS launch | KVM 2 + 1 × KVM 8 build worker | ≈ $38 yearly-billed (≈ $71 after year 1) |
| Growth | + 1 × KVM 8 per ~4 builds running at once | + $28–54 each |
Also: domain free year 1 then ~$10–20/yr; Lemon Squeezy takes ~5% + 50¢ per sale; Resend free tier
for sign-in emails; later code signing (~$10/mo Windows, $99/yr Apple).

### Next steps (in order)
1. Make the GitHub repo private.
2. Run the commit command above (saves all the anti-piracy work).
3. Wait for the VPS to show **Running** → let Claude add the SSH key and do a read-only check.
4. Claim the free domain.
5. For going live ("deploy"): Resend API key + sending address, Lemon Squeezy webhook secret +
   ThemeBot plan/variant IDs (without them nobody gets access).
6. SaaS (Lovable/Bolt-style): Anthropic Console API key with a spend limit, a Shopify
   **development** store, pick a React project already built before (to compare), budget cap.

---

## 2026-10-03 → 10-13 — Anti-piracy system built (all local, tested, not deployed)

- **ThemeBot Cloud** (`cloud/`): email sign-in with 6-digit codes, seats per plan, signed 15-minute
  passes, copied sign-ins get signed out, Lemon Squeezy payments (only ThemeBot plans, refunds cut
  access, test payments ignored on live).
- **Recipe stays on the server**: sent one step at a time; nothing left on the customer's PC.
- **QA scoring on the server**: the PC only takes screenshots/measurements.
- **Watermarks**: hidden per-account marks — a leaked recipe can be traced to the account.
- **App lock-down**: tampered app refuses to start.
- **Security review**: no high-confidence vulnerabilities found (2026-10-13).
- **Deploy kit** for the VPS: `deploy/README.md` (step-by-step guide).
- Tests: 281 passing.

## Important rules (don't forget)
- Nothing goes live (VPS deploy, publishing installers, Shopify live themes) without saying **"deploy"**.
- Running Claude Code on our server with **our** Claude account for customers is **not allowed** by
  Anthropic's rules. The SaaS must use our own engine on the **Claude API** (sell credits).
  Desktop/agency version = customers use their own Claude.

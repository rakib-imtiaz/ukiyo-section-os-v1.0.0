# Manasites web app: UI context for a redesign

This document describes the web app as it exists on **2026-11-28**: every page, option, label, message and rule. **Update 2026-11-28 (store optional, Phase 4 of `docs/STORE-OPTIONAL-PLAN.md`):** the text below describes the new "How do you want the theme?" choice and the theme-zip build. The screenshots of the changed screens (sign-in caption, welcome card, Builds empty state, wizard, Stores intro, build panel) still show the old copy; they are listed in `TODO.md` to retake. It is written for a designer (or a design AI) who will redesign the interface. It describes what is there. It does not propose a new design, and it says little about colours, fonts or styles on purpose.

- **Source of truth:** the code in `src/hosted/*`, `src/factory/*`, `src/Sidebar.tsx`, `src/SetupVideo.tsx`, `src/App.tsx`, `server/hosted/*` and `server/factory/routes.ts`, plus a walk through the local demo.
- **Screenshots:** `docs/ui-context/` (96 PNGs). Desktop shots are 1440×900; phone shots are 390×844. The full list is in [Appendix C](#appendix-c-screenshot-index).
- **How the screenshots are made:** `node scripts/ui-context/capture.mjs` drives the local demo (`npm run hosted:dev`) in headless Chrome and saves every PNG under the same name. Run it again after a UI change. It needs about $6 of demo credits for its two builds.
- **All screenshots come from the local demo.** The demo shows a **Local demo** badge, uses a scripted stand-in for the AI and never contacts Shopify. That is why some controls look disabled or show "Local demo" notes. [What is different in production](#what-differs-between-the-local-demo-and-production) lists each difference.
- Quoted text in `"…"` is the exact on-screen wording. `<name>`, `$X` and similar mark values that change.
- **Not in this document:** the owner's **Admin console** (`#admin…`). It has its own spec, `docs/ADMIN-CONSOLE.md`. Section [4.8](#48-owner-pages) gives a short pointer.

---

## Contents

1. [Product in brief](#1-product-in-brief)
2. [App map](#2-app-map)
3. [Global elements](#3-global-elements)
4. [Pages](#4-pages)
   - [4.1 Sign in and Create account](#41-sign-in-and-create-account)
   - [4.2 Builds (list)](#42-builds-list)
   - [4.3 Build detail panel](#43-build-detail-panel)
   - [4.4 New build wizard](#44-new-build-wizard)
   - [4.5 Stores](#45-stores)
   - [4.6 Settings](#46-settings)
   - [4.7 Usage (owner only)](#47-usage-owner-only)
   - [4.8 Owner pages](#48-owner-pages)
5. [Build lifecycle](#5-build-lifecycle)
6. [Money in the UI](#6-money-in-the-ui)
7. [Current UX problems](#7-current-ux-problems)
8. [Appendix A: desktop-only features hidden on the web](#appendix-a-desktop-only-features-hidden-on-the-web)
9. [Appendix B: landing page sections](#appendix-b-landing-page-sections)
10. [Appendix C: screenshot index](#appendix-c-screenshot-index)

---

## 1. Product in brief

**What it is.** **Manasites** (manasites.com; web app at app.manasites.com; formerly ThemeBot, then Vibeport) rebuilds a website made with AI coding tools, such as a React or "vibe-coded" site, as an **editable Shopify theme**. The customer chooses how they get it: **download a theme zip** (the default; no store needed: the build runs on a Manasites build store, and the customer downloads the zip and a setup pack) or **send it to their own Shopify store** (optional store connection). Built in their store, a build also sets up pages, menus, blog posts and, when the site shows them, products. The new theme is added as a **draft theme** (a downloaded zip also arrives as a draft theme when imported). The store's current (live) theme stays live until the owner publishes the new one in Shopify. The look is the "Matchmark" style: the brand mark is a lower-case **m** with a dot, and the sign-in art cycles the words "Measure", "Rebuild", "Match".

**Who uses it.** Founders, store owners and agencies, who are mostly **not developers**. They:

1. create an account or sign in with an email code;
2. start a build from their website's link;
3. choose how they get the theme: download a theme zip (default), or send it to a Shopify store they connected by pasting two keys from a small app they create in Shopify's Dev Dashboard (optional);
4. watch it;
5. download the zip and import it in Shopify, or review the draft theme in their store; then publish it in Shopify.

**How they pay.** With **credits**, which are US dollars. New accounts get free credit (a server setting; $15 in the demo). Each build **holds** the account's "Budget per build", or all the free credit when that is less. The build is charged the **real AI cost × markup** (the markup is ×2 today), and whatever it did not use goes back to the balance. There is no way to buy credits in the app yet. See [Money in the UI](#6-money-in-the-ui).

**The core promise.** "Your website, as a Shopify theme." / "Sign in, give Manasites your website, and download the theme. Or connect your store and Manasites builds it there." (sign-in screen).

**Truthfulness rules the UI must keep.** These come from the project rules (`CLAUDE.md`).

- **No fake testimonials, stats or logos.**
- **Never say "your store is untouched"** or anything like it. A build adds pages, menus, blog posts and products to the store. The correct claim is: **your current theme stays live until you publish the new one.**
- **The store's Client Secret is never shown again** after it is saved, not even to the owner. Only the last 4 characters of the Client ID are shown back ("••••2a90").
- **Say "AI engine", never "Claude"** in customer-facing UI. (The owner-only Usage page names models, such as "sonnet 5.5", and Anthropic, because it is an internal cost tool.)
- **Every AI call is visible on the owner's Usage page.**
- **Only build sites you have the rights to.** A rights checkbox is required before every build.

---

## 2. App map

### 2.1 Pages and routes

The web app is one page with hash routes. The server runs in "hosted mode" (`MANASITES_HOSTED=1`). Every page is its own browser-history entry, so **Back and Forward move between pages**.

| Route | Page | Who sees it | In the menu as | Screenshots |
|---|---|---|---|---|
| (signed out, any route) | Sign in | Everyone who is signed out | (no menu) | 01–07 |
| `#signup`, `/?signup=1` | Sign in, "Create account" tab open | Signed out | (no menu) | 01b |
| `#signin?code=MS-…` | Sign in with an invite code filled in | Signed out | (no menu) | 01c |
| `#builds` (the default) | Builds list | Every signed-in account | **Builds** | 10–14, 23, 25, 60, 85, 87, 94–98 |
| `#builds/<id>` | Builds list with that build's panel open | Every signed-in account | **Builds** | 15–24, 27–28, 88–93 |
| `#new` | New build wizard | Every signed-in account | **New build** (phone tab bar and page buttons) | 70–86 |
| `#store` | Stores | Every signed-in account | **Stores** | 30–37, 61 |
| `#settings` | Settings | Every signed-in account | **Settings** | 40–44, 62 |
| `#usage` | Usage | **Owner accounts only** (emails in `MANASITES_ADMIN_EMAILS`) | **Usage** / **AI usage** | 50–51 |
| `#admin…` | Admin console | Super admins (all pages) and admins (Purchases, Invite codes, Build stores only; since 2026-11-29) | **Back to admin** / Admin menu | (see `docs/ADMIN-CONSOLE.md`) |

Routing rules:

- An unknown hash shows Builds and is left as it is in the address bar.
- Links and buttons add a history entry. When the wizard hands back to Builds (a build started, or Cancel), it replaces its entry, so Back does not reopen an emptied wizard.
- A typed hash, Back and Forward change the page without a reload.
- The build panel writes `#builds/<id>` while it is open, so a build can be linked to and a reload comes back to it. A link to a build that is not in the list just shows the list.
- A non-owner who opens `#usage` or `#admin` lands on Builds, and the address says `#builds`.
- An owner who opens the bare address (app.manasites.com/) lands on `#admin`.

### 2.2 Navigation

- **Rail, desktop (wider than 900 px):** a vertical menu on the left (10). From the top:
  - the "manasites." lockup;
  - a **WORKSPACE** group: **Builds**, **Stores**;
  - for owners only, an **OWNER** group: **Back to admin**, **Usage**;
  - a **SETTINGS** group: **Settings**;
  - pinned at the bottom: the **Dark mode** switch (sun or moon icon).
  - The rail has **no New build item** on the web. New build is the button in the Builds header and the empty-state buttons.
- **Phone (900 px and narrower):** the rail is replaced by a **bottom tab bar** (25, 63): **Builds**, **Stores**, a round **+ New build** button in the middle, **Settings** and **More**.
  - **More** opens a sheet from the bottom (63c): "Signed in as **<email>**", **Sign out** and the **Dark mode** switch. For owners it also lists **Usage** and **Admin**.
  - The sheet closes with ×, Escape or a tap outside it.
- **Owner mode:** on the Admin and Usage pages an owner sees only the admin menu (Home, Customers, Builds & usage, Purchases, Invite codes, Activity, Security, AI usage, Settings). See [4.8](#48-owner-pages).
- **Top bar:** see [3.1](#31-top-bar).
- **In-page links between pages:**
  - Builds header **New build** → New build.
  - Builds empty state **Start a build** → New build.
  - Welcome card: "**Stores**" and "**New build**" links.
  - Stores **Start a build** → New build (when at least one store is saved).
  - The credits pill in the top bar → Settings.
  - The wizard's start error "Open Settings →" (only when the error is about credits or the budget).
  - Wizard help text names the "Stores page", but is not a link.

### 2.3 Main user journeys

**A. First visit to a published theme in Shopify**

1. The visitor opens app.manasites.com (from the landing page's "Start building" or "Sign in") and sees **Sign in** (01). "Start building" on the landing page opens the **Create account** tab (01b).
2. They type an email and press **Email me a code** (or **Create my account**). The screen changes to **Check your email** (03).
3. They type the 6-digit code and press **Sign in** (or **Continue**). A new email creates an account at this first sign-in when sign-up is open, and it gets the welcome credit.
4. They land on **Builds** (60). A new account sees the **welcome card**: its free credit, three steps and "Buying more credit". Under it is "No builds yet" with **Start a build** (60b).
5. **Connect the store (optional).** Only for "Send it to my Shopify store". They open **Stores** (61). They can watch the **2-minute setup video** (70b), then follow 3 steps:
   1. **Create the Manasites app in Shopify**: open the Dev Dashboard, press **Copy permissions** and paste them into the app. "Show the detailed steps" opens a 6-step guide (37).
   2. **Paste the two keys**: the store address, then the Client ID and Client Secret, by hand or with **Paste keys** (61b, 31c).
   3. **Connect**: **Test & connect**. Manasites tests the keys with Shopify, saves them encrypted, and shows the toast "Store connected" (36).
6. **New build** (70). A theme-zip build has a 3-part stepper: **01 Website**, **02 Delivery**, **03 Review & start**. A store build has 4 parts: **01 Website**, **02 Store**, **03 Permissions**, **04 Review & start**.
   - Website: a project name and the website link (required), plus an optional project .zip (73).
   - Then "Is this your website?": Manasites opens the link and shows a picture of the home page. They press **Yes, that's my website** (74).
   - **"How do you want the theme?"**: **Download a theme zip** (default, "No store needed") or **Send it to my Shopify store**. The download path goes straight to Review.
   - Store (store path only): they pick a connected store (78). With a connected store, Permissions is skipped.
   - Review & start (81): they tick **I own this website, or I have the owner's permission** and press **Start building** (82).
7. The app goes to Builds. The new card shows **Building** (87). The top bar shows the credits being held ("· $10.00 in use").
8. **Watch the build.** They click the card to open the build panel (88): progress, credits used, live activity, live code (89).
9. **Result.** The card turns **Done** (10). Store build: the panel's Overview says "Your draft theme is ready to look at." with how to preview and publish (15). Theme-zip build: "Your theme is ready to download." with **Download theme (.zip)**, the setup pack, and the Shopify import steps.
10. **Publish in Shopify.** (Theme-zip build: they import the zip under Online Store → Themes → Import → Upload zip file, add what the setup pack lists, then preview and publish. The rest of this step is for store builds.) They press **Open Themes** (or **Themes** in the panel header). It opens the store's Shopify admin → Themes in a new tab. The draft theme is called "<project name> (Manasites draft)" by default. They preview and publish it there. Manasites itself has **no publish button**. The one exception is the optional "Publish live when it passes" switch in the wizard, which is hidden in the demo.

**B. Add credits.** There is **no way to buy credits inside the app**.

- The welcome card says: "Payments are coming soon. Until then, Manasites support adds credit for you on request." (With a support address set on the server, it shows "Ask us for more credit: <address>".)
- Settings says: "You can't buy credits in the app yet: for now, credits are added by Manasites support."
- Owners add credits in the Admin console or with an admin command (see `docs/HOSTED.md`).
- In the app, the only effect is a new line in **Settings → Credits**. The balance in the top bar refreshes within about 5 seconds.

**C. Change the budget.** Settings → **Budget per build** → type an amount from $1 to $500 → **Save**. The toast "Saved" appears with "Each build can use up to $X of credits." (43). The new budget applies to the next run that starts.

**D. Delete a build.**

- On Builds, open the card's ⋮ menu → **Delete**. Delete is disabled until the build is finished, stopped or paused by you; its tooltip is "Stop the build first".
- A dialog asks: "Delete "<name>"?". It has an optional "Also delete its files from Manasites" checkbox (97).
- Press **Delete build**. The dialog shows progress steps (97b).
- The card collapses away and the toast reads ""<name>" deleted" (98).
- A running build must be stopped first: ⋮ → **Stop** → **Stop build** (95, 95b, 96).

**E. Sign out.** **Sign out** in the top bar (desktop), or More → **Sign out** (phone).

- It ends the session in the Cloud and clears the cookie.
- It clears any unfinished New build draft from the browser, because a shared computer should start clean.
- The app returns to Sign in, with the last email pre-filled.

---

## 3. Global elements

### 3.1 Top bar

The top bar sits at the top of the main area and stays there while the page scrolls. It has its own background and a bottom line, so page text never runs under it. Its items are right-aligned. From left to right:

| Element | Shows | Behaviour |
|---|---|---|
| Brand lockup | "manasites." | Phone only (the rail is gone there). |
| **Reconnecting…** pill | A Wi-Fi-off icon and "Reconnecting…". Tooltip: "Your builds keep running. This page reconnects by itself." | Only while the account service doesn't answer. The page stays usable. |
| **Local demo** pill | "Local demo". Tooltip: "No Shopify store is contacted and the AI is a scripted stand-in". | Only in the local demo, and not on a phone. Not clickable. |
| **Credits pill** (aria-label "Credits") | A wallet icon, the **free credits** ("$13.06"), then "credits". While builds hold credits it adds " · $10.00 in use". Tooltip: "Balance $X · $Y held by running builds". | Click → **Settings**. Shows "—" if credits are unknown. Not shown to an owner on the Admin and Usage pages. |
| **Role** pill | "Admin" or "Super admin" (console users only). Tooltip: "Your role in the admin console". | Shown on every page, also on phones. Customers never see it. An admin never sees the words "Super admin". |
| **Email** pill | The signed-in email. Tooltip: "Signed in". | Hidden below 720 px wide. Long emails are cut with an ellipsis. |
| **Sign out** button | A log-out icon and "Sign out". | See journey E. Below 560 px it is the icon only. |

### 3.2 Rail

See [2.2](#22-navigation).

- The active page is highlighted. The New build page highlights nothing in the rail (on a phone, the **+ New build** tab is highlighted).
- The rail has no badges or counts.

### 3.3 Page header

Every page except the New build wizard has a large title and a one-line description:

- Builds: "Builds" / "Every theme Manasites is building or has built." (the desktop app says "Every store …") On the right: the status pill and **+ New build**.
- Stores: "Stores" / "Optional. Connect a Shopify store and Manasites builds your themes right in it. Without one, you download each theme as a zip."
- Settings: "Settings" / "How builds run and what they may cost."
- Usage: "Usage" / "Every AI call and what it cost: per build, per customer, per model, plus internal calls."
- The wizard has its own heading instead (see 4.4).

### 3.4 Toasts

- They appear at the **bottom-right**, about 22 rem wide.
- At most 5 are on screen; the oldest drops off.
- Each one has a bold title, an optional detail line, an icon and an × button (aria "Dismiss notification").
- There are four kinds, and they stay for different times: default (info icon) and success (check) **5 s**, warning (triangle) **10 s**, destructive (cross) **12 s**. A thin line shows the time left. Hovering or focusing a toast pauses it.
- Toasts belong to the page that raised them. **Changing pages removes them.** (So the wizard's "Build started" toast is never seen: the wizard closes at once.)
- Build status changes raise toasts **only while the Builds or New build page is open**. A build that reaches a final status, or "Paused, needs you", raises "<build name>: <status label>" with the server's status text as detail. Example: "Fern & Fable: Stopped by you" / "Anything already built on the draft theme is kept." (96).

### 3.5 Dialogs and panels

- **Confirm dialogs.** A centred card over a dimmed backdrop, with a title, a description, optional extra content and two buttons: **Cancel** and a confirm button, which is red when the action is destructive.
  - Escape or a click on the backdrop cancels, unless the action is already running.
  - While a confirmed action runs, the dialog swaps its text for a **checklist of progress steps** with a moving bar, and locks its buttons. The confirm button then reads "Deleting…" or "Stopping…" (95b, 97b).
- **Side panel ("sheet").** The build detail slides in from the right and covers almost the whole window (up to 1400 px wide); on a phone it is full width.
  - The title bar shows the build name and a close × (aria "Close panel"). Escape closes it, and so does a click on the dimmed strip.
- **Dropdown menus.** The ⋮ and … buttons open a small list under the button (role "menu"). A click outside closes it. Inside the build panel, **Escape closes the whole panel**, not only the menu.
- **Video modal (70b).** "Connect your store (optional)" (the desktop app says "Set up your Shopify store & connection") / "All the steps in under two minutes — from signing in to pasting the keys." It plays a 1:44 video (muted, with controls); × is labelled "Close video". If the file is missing: "The video has not been rendered on this computer yet. The written steps in the setup guide cover the same ground."

### 3.6 Loading, error and offline states

| Situation | What the user sees |
|---|---|
| App boot | A centred spinner on an empty page. |
| App server unreachable at boot | A card: **"Can't reach the server"** / "Check your internet connection. Trying again automatically (attempt N)…" with a **Retry now** button. It retries by itself. |
| Account service (Cloud) unreachable, signed in | The app stays open. The top bar shows **Reconnecting…** until the service answers again. |
| Account service unreachable, signed out | Sign in, with the error line "We can't reach your account right now. Trying again automatically…". It retries every 10 s and goes straight in once it answers. Sending a code shows "Manasites can't reach its account service right now. Try again in a moment." |
| Session expired or revoked | Within about 5–15 seconds the app shows Sign in again. There is no message. |
| Builds list fails to load | **No error is shown.** The page shows the empty state, because a failed load looks the same as an empty list. |
| Build panel loading | The panel title says "Loading…" and a grey placeholder block is shown. |
| Builds list loading | Grey placeholder tiles: 4 stat tiles and 4 cards. |
| Settings or Usage loading | A centred spinner. |
| Usage fails to load | A card with the error text. |
| Stores list loading | A spinner inside the "Your stores" card. |

### 3.7 Dark mode

- The **Dark mode** switch is at the bottom of the rail, or in the More sheet on a phone.
- It switches the whole app at once with a short animation. The choice is saved in the browser (`localStorage 'factory-theme'`) and kept after sign-out.
- The Sign in page follows the saved choice but has **no switch of its own** (07).
- Light mode is a warm off-white page with white cards. Dark mode is near-black with dark cards (23, 24). There is no background photo.

### 3.8 Automatic refresh

| What | How often |
|---|---|
| Account, credits and owner flag (the top bar) | Every **5 s** while signed in and the tab is visible. |
| Builds list | Every 3 s. |
| Open build panel (status, rounds) | Every 3 s. |
| Build progress card | Every 3 s while building, every 30 s otherwise. |
| Live activity | Every 3 s while building, every 15 s otherwise. |
| Live code | Every 2.5 s while building, every 15 s otherwise. |
| Compare pictures | Every 15 s. |
| Usage page | Every 30 s, plus a **Refresh** button. |

Every refresh pauses while the browser tab is hidden. Settings and Stores load once when opened, and refresh after each save.

---

## 4. Pages

### 4.1 Sign in and Create account

**Purpose.** Sign in, or create an account, with an emailed 6-digit code. There are no passwords. "Continue with Google" appears only when the server has its Google keys (not in the demo, so not in the screenshots).

**Who and when.** Anyone who is signed out, at any route.

**Layout (desktop, 01).**

- A two-column card on a plain page.
- **Left:** dark brand art: a large "m." mark, a small label that cycles "MEASURE", "REBUILD", "MATCH", and the caption **"Your website, as a Shopify theme."** / "Sign in, give Manasites your website, and download the theme. Or connect your store and Manasites builds it there."
- **Right:** "← Back to manasites.com" (a link to the landing page), the "manasites." lockup, two tabs **Sign in** / **Create account**, the form, a demo hint, an error line and a footer line.
- On a phone, the art column is hidden and only the form card is shown (06).

**Tab "Sign in" (01, 02).**

- Title **"Sign in to Manasites"**. Text: "Enter your email and we'll send you a 6-digit code."
- Field **Email**, placeholder "you@company.com". It is focused on load and pre-filled with the last email used in this browser.
- Link button **Have an invite code?** It opens an **Invite code** field (see below).
- Button **Email me a code**, with a spinner while sending.
- Under it: "New here? **Create an account**" (switches the tab).
- Validation, checked on press: an empty or malformed email shows **"Enter your email address."** (02).

**Tab "Create account" (01b).** The words come from the server's sign-up mode (`GET /api/hosted/signup-info`):

- **Open** (the default, and the demo): title **"Create your account"**, text "Get $15.00 free credit to try a build. Enter your email and we'll send you a 6-digit code. No password." (The amount is the server's welcome credit; with none, the first sentence is left out.)
- **Invite only:** "New accounts need an invite code right now. With a valid code you get $X free credit to try a build. We'll email you a 6-digit code to finish." The **Invite code** field is always open. Without a usable code: "Enter your invite code." or "That invite code can't be used. Check it, or ask for a new one."
- **Closed:** title "Sign-ups are closed", text "Sign-ups are closed right now. Ask for an invite. Already have an account? Sign in.", an "Ask for an invite: <address>" line when a support address is set, and the button **Sign in instead**. There is no form.
- The button is **Create my account**. Under it: "Already have an account? **Sign in**".
- The address bar shows `#signup` or `#signin` for the open tab.

**Invite code field (01c).**

- Label **Invite code**, placeholder "MS-XXXX-XXXX". It turns what is typed into upper case and tidies "msabcdefgh" into "MS-ABCD-EFGH".
- A line under it: "Paste the code from your invite." → "Codes look like MS-XXXX-XXXX." → "Checking the code…" → the result. The code is checked as it is typed.
  - Valid: "Valid: Web for 30 days · $20 web credits. It applies when you sign in." (the plan, days, users and credits of that code).
  - Not valid: "We don't know this code. Check it for typos.", "This code has already been used.", "This code has expired. Ask for a new one.", "This code was turned off. Ask for a new one.", or "Too many checks for now. You can still sign in with the code."
- A refused code is not sent; signing in still works without it.

**Server errors** appear in the error line:

- "Enter a valid email address."
- "Too many attempts. Wait a few minutes and try again." (at most 5 code requests per 15 minutes)
- "Manasites can't reach its account service right now. Try again in a moment."
- **Typo hint (2026-11-29):** under the field, for a near miss of a common mail domain (gmai.com, gmial.com, hotmial.com, yaho.com, outlok.com, gmail.co, …): the link button **"Did you mean name@gmail.com?"**. One tap puts that address in the field. It never blocks sending. Both tabs.
- A domain that can't take mail (the Cloud looks it up): **"We can't send email to @gmai.com. Check the address for a typo."** under the field (with the typo hint when there is one). A failed DNS lookup never blocks.
- Route: `POST /api/hosted/auth/start`. The answer is always "sent", whatever the email, so the screen never reveals whether an account exists.

**Step 2: code (03–05).**

- Title **"Check your email"**. Text: "We sent a 6-digit code to **<email>**. It works for 10 minutes." With an invite code: " Your invite code **MS-…** applies when you sign in."
- Under it, a link button **"Wrong email? Change it"** (back to step 1, the address kept). For a near-miss address also **"Did you mean name@gmail.com? Send the code there"** (sends a new code to the fixed address).
- Field **Code**, placeholder "123456". It accepts digits and spaces only, at most 7 characters, uses the numeric keyboard on phones, and supports one-time-code autofill.
- Button **Sign in** (or **Continue** on the Create account path).
- Checkbox **"Keep me signed in on this device"** (2026-11-29), ticked by default; the last choice is kept in the browser. Small text: ticked "You stay signed in here for months while you use Manasites.", unticked "You are signed out when you close the browser.", then "Untick it on a shared computer."
- Secondary button: **Send a new code** (sends again to the same address). ("← Different email" was replaced by "Wrong email? Change it".)
- Messages:
  - not 6 digits: **"The code is the 6 digits from the email."** (04);
  - wrong code: **"That code isn't right. Check the email and try again."** (05);
  - after 5 wrong tries: "Too many wrong tries. Ask for a new code.";
  - expired: "That code has expired. Ask for a new one.";
  - more than 30 wrong codes in a day: "Too many wrong codes for this email today. Try again tomorrow, or contact support.";
  - inactive account: "This Manasites account is not active."
- Route: `POST /api/hosted/auth/verify` with `remember`. Ticked: an httpOnly session cookie that lasts as long as the Cloud session (180 days), renewed while used. Unticked: a cookie that ends when the browser closes (and a 1-day session).
- The two steps crossfade.

**Always shown.**

- In the demo only: a hint "Local demo: no email is sent — the code is printed in the terminal running `npm run hosted:dev`."
- An error line with an alert icon, when there is an error.
- The footer: a lock icon and "Your store keys are stored encrypted and never shown again."

**Google sign-in errors** (shown in the error line after a return from Google): "Google sign-in was cancelled.", "That Google sign-in took too long. Try again.", "Google sign-in didn't work. Try again, or use your email.", "New accounts need an invite code right now. Enter it under "Create an account", then continue with Google.", "Sign-ups are closed right now. Ask for an invite."

**States.** While a request runs, the buttons are disabled and show a spinner. There is no success screen: the app opens on Builds.

**Must keep.**

- The no-password, code-only flow.
- The same code creates an account (when sign-up is open).
- No account enumeration.
- The secret-never-shown promise.

---

### 4.2 Builds (list)

**Purpose.** Every build of this account: its status, cost and time, plus actions.

**Who and when.** Every signed-in account. It is the home page.

**Header.**

- Title and description (3.3).
- On the right:
  - a status pill: "Nothing building" with a grey dot, or "N building now" with a live dot. It counts only this account's running builds.
  - the primary button **+ New build**.

**Welcome card (60, 63).** Shown under the header for an account on the free web plan that never bought credits (`GET /api/hosted/welcome`). It is not shown to owners.

- Title **"Welcome to Manasites"**.
- "You have **$15.00** of free credit to try a build. A build never uses more than your free credit." With no free credit left: "You have no free credit right now. Ask for more credit (below) to start a build."
- Three numbered steps in boxes:
  1. **Start a build** — "Give Manasites your website link on **New build**. The AI engine rebuilds it as a Shopify theme."
  2. **Choose how you get it** — "Download the theme as a zip (no store needed), or connect your store on **Stores** and Manasites builds it there."
  3. **Review the theme** — "Check each page against your website. Your current theme stays live until you publish the new one."
- **Buying more credit** — "Payments are coming soon. Until then, Manasites support adds credit for you on request." (or "Ask us for more credit: <address>").
- An × (aria "Hide this card", tooltip "Hide"). Hiding is remembered per account in this browser.

**Stat tiles (10).** Four tiles. Each has an upper-case label, a large number that rolls when it changes, and an icon. **Every build counts in exactly one tile**, so the numbers add up to the cards.

| Tile | Counts builds with status |
|---|---|
| **Building** | Preparing, Building, Checking, Fixing differences |
| **Waiting** | Waiting to start, Paused by you |
| **Finished** | Done, Checked, Stopped by you |
| **Needs you** (the icon turns amber when the count is above 0) | Draft, Paused needs you, Needs a look, Stopped, Failed |

- Clicking a tile filters the list to that group (tooltip "Show only: <label>"; "Show all builds" when active). Clicking it again shows all.
- While filtered, a line reads "Showing N build(s) building / waiting / finished / needing you", with **× Show all** (13).
- An empty filter shows "No builds building right now." (or "waiting", "finished", "needing you") in a dashed box (14).

**Draft card (85).** It appears when an unfinished New build wizard draft is saved in this browser.

- Text: "Draft in progress — "<name>"" / "You left off on step N of 4. Everything you entered is saved in this browser."
- Buttons: **Resume where I left off →** and **Discard draft**.

**Build cards (10, 94).** A grid of 3 columns on wide screens, 2 on medium, 1 on a phone. Each card has:

- **A picture area.** Online there is no website picture: it shows a layout icon and the build name. A **status badge** sits in the top-left, with a live dot while running. A **match chip** ("88%") appears in the top-right once the build has been checked; tooltip "How closely the store matches your website".
- **The name**, with an arrow, and a **⋮ menu** (aria "Actions for <name>").
- **One line of detail**, cut to one line:
  - the server's status text in plain words, for example "Theme built — automatic checking was off", "Building the theme…", "This build stopped at its budget: what is left is not enough for its next step. Raise "Budget per build" in Settings, then press Resume.", "Anything already built on the draft theme is kept.";
  - or, when there is none, "<website> → <store>.myshopify.com".
- **A match bar** with "N rounds", only after a check.
- **A footer:**
  - progress: "Finished" (Done), "Stopped" (Stopped by you, Failed, Stopped), "Paused" (Paused by you, Paused needs you), "Not started" (Draft), "Round N of M" (while checking/fixing rounds run), otherwise "First build".
  - "Match NN% / 92%", once checked. The first number turns green when it reaches the goal. Tooltip: "Stops once the store matches your website this closely: 92%".
  - a coins icon and **the credits used so far**, for example "$1.94". Tooltip: "Credits this build has used, of its $10.00 budget — still running".
  - a timer: "N min so far" while running, else "last run N min" ("under 1 min" for short runs), or "not run yet". Tooltip: "Latest run: started <date time>, ended <date time>. Rebuild starts the clock again."

Clicking a card, or pressing Enter on it, opens the [build detail panel](#43-build-detail-panel).

**Card ⋮ menu (11, 87b).** All items are always listed; the unavailable ones are greyed out. The panel uses the same names and rules.

| Item | Enabled when | What it does | Route |
|---|---|---|---|
| Open details | always | Opens the panel | `GET /api/factory/jobs/:id` |
| **Resume** or **Retry** | Resume: Paused by you, Paused needs you. Retry: Needs a look, Failed, Stopped. Tooltip "Carry on from where it stopped" | Carries on; **holds credits**; toast "Build resumed" or "Retrying the build" | `POST /jobs/:id/retry` |
| Rebuild | not running, and Stopped by you, Done, Needs a look, Failed, Stopped or Checked. Tooltip "Start this build again from the first step, on the same store" | Opens the Rebuild dialog; then starts again from step one; **holds credits**; toast "Rebuilding" | `POST /jobs/:id/rebuild` |
| Pause | running or waiting. Tooltip "Pause the build — you can resume it later" | Stops the build after its current step; toast "Build paused" | `POST /jobs/:id/pause` |
| Stop (red) | any status that is not final. Tooltip "Stop this build" | Opens the dialog "Stop "<name>"?" | `POST /jobs/:id/cancel` |
| Delete (red) | final status, or Paused by you (else tooltip "Stop the build first") | Opens the dialog "Delete "<name>"?" | `DELETE /jobs/:id` |

Failure toasts read "Could not pause the build", "Could not resume the build", "Could not retry the build", "Could not start the rebuild", with the server's reason.

**Stop dialog (95).**

- "Stop "<name>"?" / "Manasites stops working on this store. Anything already built on the draft theme is kept, and you can delete the build afterwards." (Theme-zip build: "Manasites stops working on this build. You can delete the build afterwards.")
- Button **Stop build**.
- Progress steps (95b): "Telling Manasites to stop", "Saving what was already built", "Stopped".
- No toast of its own: the list raises "<name>: Stopped by you" / "Anything already built on the draft theme is kept." (96).
- Failure toast: "Could not stop the build".

**Delete dialog (97).**

- "Delete "<name>"?" / "Removes this build and its history from Manasites. The draft theme, and the pages, menus and other content the build added, stay in your Shopify store; your current theme stays live until you publish." (Theme-zip build: "Removes this build and its history from Manasites, with its theme zip and setup pack. Download them first if you want to keep them. Anything you already imported into your store stays there.")
- Checkbox: "Also delete its files from Manasites", with a folder icon.
- Button **Delete build**.
- Progress steps (97b): "Stopping anything still running", "Removing the build history", ("Deleting its files"), "Tidying up".
- The card collapses, then the toast ""<name>" deleted" appears, with detail "The build and its files are gone." or "The build and its history are gone." (98).
- Failure toast: "Could not delete the build".
- Before deleting, the server charges whatever the last run still held.

**Rebuild dialog (22).** "Rebuild "<name>"?" / "Manasites starts this build again from the first step, in the same store. It can use what is left of its budget, and its earlier rounds are cleared from the timeline." (Theme-zip build: "Manasites starts this build again from the first step. It can use what is left of its budget, and its earlier rounds are cleared from the timeline. When it finishes, you download the new theme zip.") Button **Rebuild**.

**Empty state (60b).**

- A box with an icon. **"No builds yet"** / "Give Manasites your website, and the AI engine rebuilds it as a Shopify theme. Download the theme as a zip, or connect your store and Manasites builds it there."
- Big button **Start a build**.
- With a draft saved (85): "No builds yet — but your draft is ready" / "Resume the draft above to finish setting up your first build.", with the button **Resume draft**.

**Data.**

- Money is shown as "$1.94".
- Durations are written one way everywhere: "under 1 min", "12 min", "1 h 5 min".
- Status labels are listed in [section 5](#5-build-lifecycle).

**Phone (25, 63).**

- The header button and the status pill sit under the title.
- The tiles form a 2×2 grid, and cards stack.
- The bottom tab bar covers the last 64 px of the page.

---

### 4.3 Build detail panel

**Purpose.** Everything about one build: controls, links to the store, progress, credits, match with the website, and live views.

**How you get there.** Click a build card or its "Open details" menu item, or open a `#builds/<id>` link. It opens over the Builds page.

**Panel title bar.** The build name (small) and the close ×.

**1. Header (15).**

- The route in large type: "<website host> → <store>.myshopify.com" (theme-zip build: "<website host> → theme zip").
- **Theme-zip build:** its store is a Manasites build store that the customer is never sent to. So the header has a **"Theme zip"** tag instead of "Draft theme", **no Storefront / Admin / Themes links**, and no preview link anywhere. While no build store is free, the status reads "Waiting to start" with "All build slots are busy right now".
- A **status pill** with an icon (a spinner while running, pause bars when "Paused by you", a check when "Done"). While checking or fixing it adds " · round N".
- A **"Draft theme"** tag. Tooltip: "Builds go to the unpublished theme "<draft theme name>". Your current theme stays live until you publish."
- Three small links, each opening a new tab:
  - **Store · Storefront ↗**: the live storefront. Tooltip "The live store, as shoppers see it". It does **not** open a preview of the draft theme.
  - **Shopify · Admin**: the store's Shopify admin. Tooltip "The store's Shopify admin, in a new tab".
  - **Theme · Themes**: Shopify admin → Themes. Tooltip "The store's themes — the draft theme Manasites builds shows up here, ready to preview and publish".
- The **Match ruler**: "Match", the score ("—" before a check), a 0–100% scale with the goal marked ("92%"), and the earlier rounds. Aria: "Match: not checked yet. Target 92%."
- **Action buttons.** Only the buttons that apply are shown. They lock while a request runs.

| Button | Shown when | What it does | Route |
|---|---|---|---|
| **Start** (primary) | Draft | Queues the build and holds credits; toast "Build started"; switches to Live code | `POST /jobs/:id/start` |
| **Pause** | running or waiting | Toast "Build paused" | `POST /jobs/:id/pause` |
| **Resume** (primary) | Paused by you, Paused needs you | Holds credits and continues; toast "Build resumed"; switches to Live code | `POST /jobs/:id/retry` |
| **Retry** (primary) | Needs a look, Failed, Stopped | The same; toast "Retrying the build" | `POST /jobs/:id/retry` |
| **Rebuild** (primary) | not running, and Stopped by you, Done, Needs a look, Failed, Stopped or Checked | Opens the Rebuild dialog (22); toast "Rebuilding"; switches to Live code | `POST /jobs/:id/rebuild` |
| **Stop** (red outline) | any non-final status | Opens "Stop "<name>"?" (92) with **Stop build** | `POST /jobs/:id/cancel` |
| **…** (More actions) | always | Menu with **Open your website** (new tab; tooltip shows the address) (17) | — |

If an action fails, a toast "Could not <action>" carries the server's message.

**2. Build progress card (88, 88b, 90, 93).** Shown above the match card while the build runs, waits, is a draft or can still be finished; otherwise it moves into the Overview tab.

- Title **"Build progress"**, with a status line:
  - while building: "Step N of M: <step>", "Step: <step>", "N of M steps done", "Working through the plan" or "Planning the pages first";
  - when resting: "Every planned section is written — run a check to see how well it matches", "N sections still to write" or "Not planned yet".
- A big percentage, "NN% WRITTEN" ("—" before planning). Tooltip: "Share of the planned sections that exist in the theme — not a quality score". A progress bar sits underneath.
- **Cost line** (in the card on the desktop app; online the credits are in the Overview summary): "Cost so far **$X** of the $Y budget (credits)".
- Four stat boxes: "N/M pages done", "N/M sections", "N theme files", and the time ("under 1 min", "12 min") with "so far", "About N min left", "Estimating time left…", "last run" or "last run · all built". Tooltip: "Time of the latest run — Rebuild starts the clock again".
- Toggles:
  - **See all N steps (D done)** / **Hide steps**: only for builds that report a step list.
  - **See all N pages** / **Hide pages**: each page has a done tick or a dot, a small bar, and "built/planned" (88b).
- **Live status** while building (one line under the bar):
  - "Working · N min" or "Working, with N helpers · N min";
  - "Running: <command> · N min";
  - "Waiting for N helpers and N background jobs to finish · N min. Nothing for you to do.";
  - "Nothing has happened for N min and nothing is running. The build may be stuck." (amber; after 10 quiet minutes).
  - A note when Shopify limits page loads: "Shopify is limiting how fast the draft theme's pages can be loaded, so checks run slower for a while. The build waits and retries by itself."
- **See what is running (N)** / **Hide what is running**: each helper or background job, its latest step and how long it has run.
- **Stuck box** (after 10 quiet minutes): "You can carry on in the same AI session, from where it stopped — nothing built is lost. Or finish now and keep what is built." Buttons **Continue where it stopped** (toast "Carrying on in the same session") and **Finish now**.
- **Finish now** box:
  - paused or waiting with pages built: "2 of 2 pages are built. You can finish the build here and keep what is built, or press Resume to carry on." with **Finish now**;
  - every page built and only checking: "Every planned page is built. The build is checking its work now — you can finish here and check it yourself later."
  - It asks first: "Finish "<name>" now?" / "The build stops where it is and counts as finished. Everything built so far stays on the draft theme, which is not published. The build's remaining checks don't run — press Run check (free) afterwards to see how well it matches." with **Finish now**; toast "Build finished".

**3. Match card (15, 18).**

- **"Match with your website"** and a status line:
  - "Not checked yet — run a check to see how close it is";
  - "Checking against your website…";
  - the fixing status, for example "… — 4 differences";
  - "Good enough to move forward (goal 92%)";
  - "Goal 92% — N points to go".
- Buttons:
  - **Run check** with a "FREE" tag. Tooltip: "Compare the draft theme with your website — a scripted check, no AI cost". Enabled only when the build is resting and not a draft or waiting. In the demo it is disabled, with tooltip "The local demo has no real store to check". Route: `POST /jobs/:id/check`. It **holds no credits**.
  - **Fix differences ▾** menu (18). Before a check it has one disabled item, "Run a check first — fixes work from its report". After a check: "1 round", "Up to 3 rounds (recommended)", "Up to 5 rounds". Tooltips: "One AI round on what the last check found, then check again" and "Check and fix until the goal, at most N rounds". Route: `POST /jobs/:id/fix {rounds}`. It **holds credits**.
  - While checking or fixing, both are replaced by **Stop checking** / **Stop fixing**, which ends that run only.
- Draft-theme sync line (when resting): "N files not on the draft theme yet — upload" (a button; `POST /jobs/:id/sync`), "Draft theme is up to date", or an error. In the demo: "Local demo: Manasites does not contact Shopify stores here. Connect a real store on the hosted service."
- Upload prompt, when Run check is pressed with files out of date: "**N theme files aren't on the draft theme yet.** A check now would test the old version. Uploads go to the unpublished draft theme only — your current theme stays live until you publish." Buttons: **Upload & check**, **Check anyway**, **Cancel**.
- Upload toasts: "Uploaded N files to the draft theme" (plus "N could not be uploaded — press upload again to retry them") or "Upload failed".

**4. Tabs.** **Overview**, **Compare**, **Differences** (with a count badge after a check) and **Live code** (with a live dot while building; tooltip "Building now — watch it live"). The panel opens on Overview; a build that has been checked opens on Compare.

- **Overview (15, 16, 90, 93):**
  - A summary box: **STATUS** (the badge and the plain status text), **CREDITS** ("**$1.94** used of the $10.00 budget", plus " · updating live" while it runs), and **WHAT TO DO** when there is something to say:
    - Draft: "Press Start when you are ready."
    - Waiting: "Nothing — it starts by itself as soon as there is room."
    - Building: "Nothing — it keeps going even if you close this page."
    - Paused by you: "Press Resume to carry on from where it stopped."
    - Stopped by you: "Press Rebuild to start it again, or delete the build."
  - **Problem box** (amber for Paused needs you, red for Failed and Stopped) (93). First line: the server's status text in plain words, or "The build stopped.". Second line:
    - budget reached: "Everything built so far is kept." (If the budget was raised since: ""Budget per build" is now $X, so $Y is left for this build. Press Resume to carry on. Everything built so far is kept.")
    - website or store could not be loaded: "Manasites couldn't load your website or the store to compare them — one may be down, behind a password, or showing a blank page. Open both in your browser, then press Resume. Nothing built so far is lost."
    - a failed check: "The check couldn't run. Press Resume to try again. Nothing built so far is lost."
    - otherwise: "Everything built so far is kept. Press Resume to carry on from where it stopped." (Failed or Stopped: "Press Retry to try again. Anything already built on the draft theme is kept.")
  - **Theme-zip build, "What next" box** for Done, Checked and Needs a look: "Your theme is ready to download." (Needs a look: "The match stopped short of its goal. Differences shows what is still off. You can download the theme as it is.") Then "Download the theme zip, then the setup pack below it.", **Download theme (.zip)** (or **Prepare download**), the **Download the setup pack** link, and "The zip holds the theme only. Pages, menus and products are not in the zip: the setup pack lists them, so you can add them in your store." Then **"Then, in Shopify"**: 1. "Go to Online Store → Themes → Import → Upload zip file, and pick the theme zip. It arrives as a draft theme." 2. "Open the setup pack and add the pages, menus and products it lists." 3. "Preview the theme. When you're happy, publish it. Your current theme stays live until you publish." Last line: "To see how each page turned out before you import it, open Compare. It shows each checked page next to your website."
  - **Store build, "What next" box** for Done, Checked and Needs a look (15): "Your draft theme is ready to look at." (Needs a look: "The match stopped short of its goal — Differences shows what is still off. You can look at the draft theme as it is.")
    1. "Preview it in Shopify: Online Store → Themes, then Preview on "<draft theme name>"." (With a known draft theme: "Preview it on your store: **Preview the draft theme ↗**".)
    2. "When you're happy, publish it in Shopify under Online Store → Themes. Your current theme stays live until you publish. **Open Themes ↗**"
  - The build progress card, when it is not shown above.
  - **"Live activity"** with an on/off switch (aria "Show live activity"; remembered in the browser; on by default). "Every file the build writes and every step it takes, as it happens." or "Turned off — switch it on to watch the build work."
    - A dark log box **"WHAT THE BUILD IS DOING"** with a copy button. Each line: time (HH:MM:SS), a symbol (▸ step, $ command, ✓ ok, ✗ error, • info) and the text, for example "Session started (AI engine)", "Writing sections/demo-team.liquid", "Created: templates/page.about.json". It auto-scrolls unless the user scrolls up.
    - Empty texts: "Waiting for the build to write its first files…", "No activity recorded for this build.", or "Live activity is not available for this build right now. The build keeps working in the meantime."
  - **Timeline of rounds** under the log (16): a time ("8:49 AM"), an icon, the kind ("First build", "Checked against your website", "Fixed differences"), "round N", a score badge ("92.5%", with "↓" when worse), and "Done", "In progress", "Stopped part-way (paused or Manasites restarted)", "Stopped by you", "Got worse than the round before", "Stopped — nothing happened for too long", plus " · N differences". Check rounds have chips "presence NN%", "text NN%", "interaction NN%". Empty: "Nothing has happened yet."
- **Compare (21):**
  - Before any check: "No pictures yet — they are taken during the first check against your website."
  - After checks, three areas:
    - **Pages**: one row per page with a dot, the page name ("Home", "About"), a "needs a look" tag when under the goal, and its score; a **Round** picker ("Round 2 (latest)"); "Page score: sections present 50%, text 30%, interactions 20%."
    - **Compare**: modes **Side by side**, **Overlay** (a "Draft opacity" slider and a line to drag: "Drag the line to wipe between the original (left) and the draft (right).") and **Differences** (the original with yellow boxes); screen size **Desktop 1440** / **Mobile 375**; on narrow screens **Original** / **Draft**. Pictures are labelled "Original (<host>)" and "Shopify draft"; a missing one says "The original was not captured for this page."
    - **Differences (N)** for the page, or "No differences on <page> in round N."; "Yellow boxes mark a section only where the check recorded its position. Fix differences (above) works through the whole list."
- **Differences (20):**
  - Before any check: "No differences yet — they show up here after the first check compares the draft theme with your website."
  - After checks: a "Round N" picker, **By kind / By page** tabs, "N scoring · N informational", filter chips per kind (Missing page, Missing section, Text drift, Extra section, Missing interaction, Wrong target, Dead control, Extra interaction, Coverage gap, Catalog unseeded) and issue cards (kind badge, optional "informational" badge, page path, title, detail).
  - Clean round: "No differences found in round N — the store matched everything that was checked."
- **Live code (19, 89):**
  - **"Live code"** / "Every theme file the AI writes, typed out as it happens." (while running) or "The theme files this build wrote. Start the build to watch it write live."
  - A dark code window: a tab with the file path and a "writing" tag; "N new · N lines"; a file tree grouped by folder (sections, templates, …) with counts and green "new" dots; code with line numbers.
  - While waiting: "The AI is studying your website before it writes the theme", then "Getting started". Status words such as "Syncing with the store", "Running a check", "Searching the website code".
  - Clicking a file pins it, with **Back to live**.
  - Empty: "No theme files yet." / "Nothing written yet."

**States in the screenshots.**

| State | Screenshots |
|---|---|
| Done | 15–22 |
| Building | 88, 88b, 89 |
| Paused by you | 90 |
| Stop dialog | 92 |
| Paused, needs you (budget reached) | 93 |
| Dark | 24 |
| Phone | 27, 28, 88p |

**Phone (27, 28, 88p).** The header stacks: route, tags, links, the match ruler, then the buttons. The four tabs are wider than the screen.

**Must keep.** Pause, resume and stop must never lose work. "Anything already built on the draft theme is kept" is true.

---

### 4.4 New build wizard

**Purpose.** Create a build: the website (a link, plus an optional project .zip), a confirmation picture, how the customer gets the theme (theme zip or their store), the store and the keys when they chose their store, a review, and the rights confirmation.

**How you get there.** The Builds header **+ New build**, the phone tab **+ New build**, **Start a build** buttons, or **Resume where I left off**.

**Draft saving.** Everything typed is saved in the browser as the user goes. Store secrets are never saved. Leaving and coming back resumes at the same screen. The draft is cleared after a successful start, by **Discard draft**, by Cancel → **Throw it away**, or by Sign out.

**Page heading (70).**

- **"Build a Shopify theme from your website"**
- "Give your project a name and your website's link. Then choose how you get the theme: download it as a zip, or send it to your Shopify store."
- (The web has no video button here; the setup video is on Stores.)

**Stepper.** Theme-zip build: one 3-part ruler, **01 Website**, **02 Delivery**, **03 Review & start**. Store build: one 4-part ruler, **01 Website**, **02 Store**, **03 Permissions**, **04 Review & start**. The labels switch when the choice on the delivery screen changes. The current part is highlighted; done parts get a check. On a phone only the current part is named ("01 Website 02 03 04") (73p). Done parts of the store screens can be clicked to go back.

#### 01 Website: About your website (70–73, 73b, 73c)

- Card **"About your website"** / "Then you choose how you get the theme."
- **Name this project** (store icon), placeholder "Wild & Sacred". It is focused on load. Help: "Any name you like — it names the build and its draft theme." Error: **"Give the project a name."** (fewer than 2 characters).
- **Link to your website** (globe icon), placeholder "https://my-website.vercel.app". **Required online.** Help: "Where your website is online now. Manasites compares the new theme with it." Errors: **"Paste your website's address — Manasites compares the new theme with it."** (71) and **"That does not look like a web address — it should start with https://"** (72).
- **Your website's files (optional)**. A drop zone: "Drop your project .zip here, or click to choose it" / "The zip of your website's source code (the folder your developer or AI tool gave you)."
  - While uploading: "Uploading… NN%" with a bar, then "Unpacking and reading your project…".
  - Success (73b): "**Project received: <name>**" / "Built with **Vite + React** · 2 pages found (/, /about)", with a **Change** button.
  - Errors: **"Please choose a .zip file of your project."** (73c), "The zip could not be read.", "No package.json was found inside the upload — make sure the zip holds the project source, not a build export."
  - The upload limit online is 200 MB. Route: `POST /api/factory/intake/upload`.
- Under the files: "With your project's files, Manasites builds a more exact copy."
- Footer: **Cancel** and **Next →**. Cancel with something typed opens "Throw away what you entered?" / "The project name, link, and uploaded project are cleared. You can start again any time." with **Throw it away**.

#### 01 Website: Is this your website? (74, 75b)

- Card **"Is this your website?"** / "Manasites is opening the link you gave and taking a picture of the home page, so you can make sure it is the right one."
- **While working (74):** an animated scene of a browser being built; a caption ("Waiting for your website to answer…", "Taking a picture of the home page…") with "Ns so far"; stage chips ("Wait for it to answer", "Take a picture", with timings); a **"WHAT'S HAPPENING"** log, the same component as Live activity.
- **Done:** the home-page picture with the address underneath. (Not in the screenshots: the demo computer could not take the picture.)
- **Failed (75b):** an error icon, "We could not show your website.", and the reason, for example "The site at https://… never answered (getaddrinfo ENOTFOUND …)." A link that doesn't answer is tried for 90 seconds first.
- Buttons:
  - **Yes, that's my website** (enabled only when the picture is ready) → Store;
  - **No, wrong one** → back to the first screen, with the toast "No problem" / "Upload the right project (or fix the link) and try again.";
  - on failure, also **Try again** and **Skip this check** (→ Store).
- Route: `POST /api/factory/intake/preview`, then polling. A throw-away browser on the server takes the picture.

#### 02 Delivery: How do you want the theme? (not in the screenshots yet)

- Card **"How do you want the theme?"** / "Your website is ready. Now choose where the new theme goes. You do not need a Shopify store to start."
- Two choice cards (radio group, the same style as the desktop's store-setup choice):
  - **Download a theme zip** (selected by default; tag "No store needed"): "Manasites builds and checks the theme. When it finishes, you download the theme zip and a setup pack. You import the zip in Shopify under Online Store → Themes → Import." Points: "No store connection, no app keys." / "The setup pack lists the pages, menus and products to add."
  - **Send it to my Shopify store**: "Connect your store with its app keys. Manasites builds the theme in your store as a draft, and sets up the pages, menus and products for you." Points: "Preview it on your own store." / "Your current theme stays live until you publish."
- Footer: **Cancel**, **← Back** and **Next →**. Download → Review & start. Store → 02 Store below.
- The choice is saved with the draft. Back on the Review screen of a theme-zip build returns here.

#### 02 Store (76–78b, 76b) — store builds only

- Card **"Which store should the theme go in?"** / "The new theme is added to this store as a draft theme — your current theme stays live until you publish. A build also adds the pages, menus and blog posts your site needs (and its products, if it shows any)."
- **Your Shopify store**:
  - **With connected stores (76):** a dropdown: "Pick a store…", one row per store ("Wild & Sacred demo (wild-sacred-demo.myshopify.com)", or just the domain when it has no name), and "**Another store…**". Help: "The stores you connected on the Stores page." Error: **"Pick the store to build in."** (77). Confirmation in green: "Building in wild-sacred-demo.myshopify.com" (78).
  - **"Another store…"** swaps the dropdown for a text field, with a link **← Pick one of your connected stores instead** (78b).
  - **Without stores, or after "Another store…" (76b):** a text field, placeholder "wild-sacred.myshopify.com". It accepts the bare name, the .myshopify.com address or an admin URL. Help: "Tip: connect the store once on the Stores page and just pick it here next time." (no stores) or "Paste the address from your Shopify admin, or just the store's myshopify.com address." Errors: "Paste the store address — it looks like something.myshopify.com" and "Please paste your store address."
- **Storefront password (optional)**, a password field. Help: "Only needed if visitors need a password to see your store (new stores usually do). Manasites uses it to check its work." When the picked store already has one: "A storefront password is already saved with this store — leave blank to reuse it."
- Footer: **Cancel**, **← Back** and **Next →**. Back returns to the picture (which is taken again), or to the first screen.

#### 03 Permissions: Store connection (79–80, 79b, 79c) — store builds only

**Skipped when a connected store was picked** in 02: Next goes straight to Review.

- Card **"Connect Manasites to your store"** / "Manasites needs the two keys from the app you created for this store in Shopify's Dev Dashboard (your app → Settings). Manasites stores them encrypted and never shows them again."
- **With connected stores**, a dropdown **Stores you connected before**: "Enter new keys…" or a store. Help: "Pick one and you do not need to paste anything." (79)
- **Client ID**, placeholder "186c0a1b…". With a saved store picked it is disabled and shows the masked ID "••••2a90". Errors: "A Client ID is 32 letters and numbers — check what you pasted." and "Please paste the Client ID." (79c)
- **With a saved store (79):** a box "**Client Secret already saved.** Nothing to paste." (plus "A storefront password is saved with this store too."), with a **Use different keys** button.
- **Otherwise (79b):** a **Client Secret** password field with a show/hide eye (aria "Show secret" / "Hide secret"), placeholder "shpss_…". Errors: "The Client Secret starts with shpss_ — check what you pasted." and "Please paste the Client Secret."
- Buttons, enabled once the keys look valid: **Test connection** and **Test with a tiny edit** (tooltip "Makes a tiny harmless edit on your store and removes it again, to prove Manasites is allowed to edit themes.").
- Test result box (80): "Connected to "<shop name>" — Manasites is allowed to edit themes", or the error. In the demo: "Local demo: Manasites does not contact Shopify stores here. Connect a real store on the hosted service." Permission badges (✓ granted, ✗ missing, ~ recommended), an "Edit test: …" line, and, when recommended permissions are missing, "The amber permissions are optional but recommended: without them Manasites may not be able to set up menus, pages, or blog posts. You can add them in the Dev Dashboard and reinstall the app."
- After a successful test with typed keys: "**Remember this store.** Next time you will not have to paste the keys again." with a switch (on by default). When on, the store is saved on start.

#### 04 Review & start (81–83, 81p, 86)

- Three cards side by side (81):
  - **"What we found on <host>"**: the home-page picture (when confirmed) or the link with a globe icon; the pages found in the .zip with "Pages found: N", or "The build lists the pages when it plans them, then checks each one against your website."
  - **"How it runs"**: with checking on, a small "Goal" ruler and "It compares the two sites and fixes differences, up to **5** rounds, until they match at least **92%**." plus "The match counts sections present (50%), text (30%) and interactions (20%)."; with checking off, "Automatic checking is turned off — you review the result yourself." Then the credit line:
    - "It can use up to **$10.00** of credits (your "Budget per build"). You are charged only what it uses."
    - when free credit is less than the budget: "It can use up to **$X** of credits: all your free credit. Your "Budget per build" is $Y, so this build is limited to what you have. You are charged only what it uses."
    - when free credit is under $1 (red): "You have **$X** of free credit. A build needs at least **$1.00** to start. Ask Manasites support for more credit first."
  - **Theme-zip build: "What you get"** instead of "Where it goes": "Delivery: theme zip download"; "A theme zip, "<name> (Manasites draft)", to download when the build finishes."; "A setup pack: the pages, menus and blog posts to add (and a products file, if your site shows products)."; "You import the zip in Shopify: Online Store → Themes → Import → Upload zip file. Your current theme stays live until you publish." The **Publish live when it passes** switch is not shown. The request is `POST /api/factory/jobs` with `delivery: 'download'` and no store fields.
  - **Store build: "Where it goes"**: the store; "Builds a new draft theme, "<name> (Manasites draft)"."; "Your current theme stays live until you publish." (or, with auto-publish on, "**When it passes, the new theme is published live automatically.**"); "It also adds the pages, menus and blog posts your site needs (and its products, if it shows any)."; a small "Live → Draft" picture.
- **Options** card: "Everything below is a sensible default. Change it only if you know why."
  - **Demo only:** "**Local demo:** checking the result against your website needs a real Shopify store, so it is off here — the build runs on a scripted stand-in for the AI."
  - **Production only** (not in the screenshots):
    - **Check and fix automatically**, a switch, on by default: "After the copy, compare both sites and fix differences until they match. Recommended."
    - When it is on, a choice of how to check: **Quiet automatic check** (recommended) or **Also look at the pages in a browser**.
    - **Publish live when it passes**, a switch, off by default: "Off means the result stays a draft theme for you to review first. Keep it off unless you are sure." Turning it on asks first: "Publish the new theme live automatically?" / "When the build passes its checks, the new theme replaces your store's live theme right away — customers see it immediately, without you reviewing it first. Keep this off if you want to look before it goes live." with **Yes, publish automatically**.
  - **Advanced settings — for developers**, collapsed (83). A "needs attention" badge shows when something in it is invalid.
    - **Section prefix (2-3 chars)**, filled from the name. Errors: "Lowercase, 2-3 chars, starts with a letter." and "Required".
    - **Draft theme name**, default "<name> (Manasites draft)". Error: "Required".
    - Production with checking on: **What to check** ("Layout + clickable things (recommended)", "Layout only", "Clickable things only"), **Maximum fix rounds** (slider 1–10, default 5), **Good enough when the match reaches** (slider 50–100%, default 92%; "Checking stops once the sites match at least this closely.").
- **Rights checkbox** (82): "**I own this website, or I have the owner's permission**" / "Manasites copies the site's design and content into a Shopify theme. Only build sites you have the rights to." The server refuses builds without it.
- **Start building**, a large button. Disabled until the box is ticked (tooltip "Confirm you have the rights to this site first").
  - On press it creates the build: `POST /api/factory/jobs`. Credits are checked and it is queued. Its credits are held when it starts, not while it waits.
  - Success: the app goes to Builds, where the new card appears.
  - Failure: a red box **"Could not start the build"** above the footer, with the server's reason (86). For a credits or budget reason it adds **Open Settings →**. Reasons include:
    - "Another active job ("<name>") already targets <store>. Two clones writing one store would corrupt it." (this account already has an unfinished build on that store; 86)
    - "<store> already has a build running. Wait for it to finish, or use another store." (another account's build)
    - "New builds are paused for today: the service has reached its daily AI limit. Please try again tomorrow." (or "… for the rest of this month: the service has reached its monthly AI limit.")
    - "That upload is not available any more — upload your project again."
    - not enough free credit.
  - If credits run short between the check and the hold, the build is created as a **Draft**.
- Footer: **Cancel**, **← Back** and **Start building**. Cancel opens "Throw away what you entered?" / "Everything on these steps is cleared and the saved draft is removed." with **Throw it away** (84).

**Phone (73p, 81p).** The stepper shows only the current part's name. The cards stack.

---

### 4.5 Stores

**Purpose.** Optional. Connect the customer's Shopify stores by pasting the two keys of a custom app, and manage the connected stores. Only builds sent to the customer's store need it; a theme-zip build needs no store. *(Redesigned in November 2026: three short steps under a setup video.)*

**Who and when.** Every signed-in account. It is needed only for "Send it to my Shopify store" builds, and the wizard also accepts keys directly. The page looks the same with or without saved stores; the list is at the bottom (30).

**Card 1: Connect your store (optional) (61, 61b, 30).**

- "With a connected store, Manasites builds your new theme right in your store as a draft, and sets up the pages, menus and products for you. Without one, you download the theme zip. Your current theme stays live until you publish. Setup takes about 3 minutes, once per store."
- **Video card**: a still of the video with a play button and "1:44", "VIDEO GUIDE · START HERE", **"Watch the 2-minute setup"**, "See every step in Shopify, from creating the app to copying the two keys." Click → the video modal (70b). Hidden when the video file is missing.
- **Step 1 — Create the Manasites app in Shopify** / "Make a small app in Shopify's Dev Dashboard and give it these permissions."
  - **Open Shopify Dev Dashboard** (primary, new tab) and **Copy permissions** (becomes "Copied — paste it in Shopify").
  - A fold **"Show the detailed steps"** / "Six short steps, plus a bookmark that copies both keys for you." (37). Closed by default. Its steps:
    1. **Open Shopify's Dev Dashboard**: "Sign in with the Shopify account that owns your store." with a link **dev.shopify.com ↗**.
    2. **Create an app**: "Apps → **Create app** → **Start from Dev Dashboard**. Name it **Manasites**, then Create."
    3. **Give it the permissions it needs**: "In the new version, paste this list into **Access scopes** (the first box). Themes, pages, menus, blog, files and products — what a full rebuild sets up." with **Copy permissions**.
    4. **Release it**: "Click **Release**, then **Release** again in the box that opens (the version name can stay empty)."
    5. **Install it on your store**: "App **Overview** → **Install app** → pick your store → Install. Install greyed out? The store needs an active plan — a development store works."
    6. **Copy the two keys**: "App → **Settings**: copy the **Client ID**, click **Reveal client secret** and copy the secret. Then paste both below." Then: "Faster: drag [**Grab keys → Manasites**] to your bookmarks bar once. On the app's Settings page, click it — it copies both keys — then press **Paste keys** below." The pill is a draggable bookmarklet (tooltip "Drag me to your bookmarks bar"); clicking it in the app does nothing.
- **Step 2 — Paste the two keys** / "In Shopify, open the app's Settings page. Copy the Client ID and the Client secret." (61b)
  - **Store address** (store icon), placeholder "wild-sacred.myshopify.com". It accepts the name, the .myshopify.com address or any admin URL. Confirmation in green: "Connecting <store>.myshopify.com" (32). Error: "Paste the store address — it looks like something.myshopify.com".
  - **Connect automatically** box, only when the Manasites Connect browser extension is installed (Chrome on a computer): "Manasites Connect is installed in this browser. It opens Shopify's Dev Dashboard in a new tab, creates the app, installs it on the store above and brings both keys back here. If Shopify asks you to sign in, do that in the new tab — it waits for you." with **Connect automatically** (or "Type the store address first."). It ticks off its steps live. Toasts: "Keys received from Shopify" or "Could not connect automatically". (Not in the screenshots.)
  - **Paste keys** (outline), "Fills both keys from what you copied." It reads the clipboard. Toasts: "Both keys pasted" (31c); "Client ID pasted — the secret is still missing"; "Secret pasted — the Client ID is still missing"; "No keys found" / "Copy the Client ID and secret from the app's Settings page (or use the Grab keys bookmark), then try again."
  - If the browser blocks the clipboard, a field appears (31b): **Paste the copied keys here** (placeholder "Paste here") / "Your browser didn't allow reading the clipboard — paste with Ctrl+V / ⌘V instead." Keys are read as soon as text is pasted.
  - **Client ID** (key icon), placeholder "186c0a1b…". Error: "A Client ID is 32 letters and numbers."
  - **Client Secret** (shield icon), a password field, placeholder "shpss_…". Help: "Stored encrypted. Manasites never shows it again — not even to you." Error: "The Client Secret starts with shpss_".
  - Errors appear only after the first press of Test & connect (31).
- **Step 3 — Connect** / "Manasites tests the keys with Shopify, then saves them."
  - **Test & connect** (primary; plug icon; "Testing with Shopify…" while testing). It tests first and saves only if the test passes. Routes: `POST /api/factory/validate-creds`, then `POST /api/factory/stores`. Demo note beside it: "Local demo: the keys aren't tested with Shopify." In the demo, saving skips the test.
  - A test-result box after a test: success "Connected to "<shop name>" — Manasites can build themes in this store."; failure: the reason, or "The keys did not work.", plus a hint ("Add the missing permissions in the Shopify app (Copy permissions in step 1), release a new version, then test again." or "Check that the app is installed on this store and that both keys come from that app's Settings page."). Changing the store or the keys clears it.
  - A fold **"More options"** / "Storefront password (development stores need it), a name, or a test without saving." (31d):
    - **Storefront password**. Help: "Needed when your store shows a password page — development stores always do (Online Store → Preferences). Manasites uses it only to check the rebuilt pages." When a test hits the store's password page, the fold opens by itself with "Your store shows a password page. Type the storefront password here, then press Test & connect again."
    - **Name (optional)**, placeholder "My store". Help: "How the store shows in your lists."
    - **Test only** (production only): "Checks the keys with Shopify without saving them."
  - Success: the form clears, and the toast **"Store connected"** / "<store>.myshopify.com is ready for your builds." appears (36).
  - Failure toast: "Could not connect the store" with the reason, for example "You can connect up to 50 stores.", "The store URL must be a *.myshopify.com domain.", "The Client ID must be a 32-character hex string.", "The Client Secret must start with shpss_." Connecting the same store again replaces its keys.

**Card 2: Your stores (36b, 33).**

- "Pick one of these when you start a build."
- Empty: "No store connected yet." (61b)
- One row per store:
  - a link icon and the **name**;
  - "<store>.myshopify.com · Client ID ••••2a90 · secret saved", plus " · storefront password saved" when one is saved;
  - a badge: green **Connected**, or amber **Test failed** after a failed Test (33);
  - **Test** (tooltip "Checks the keys with Shopify"; `POST /stores/:id/test`), which shows the result box under the row (33);
  - a trash icon (aria "Remove <store>").
- **Start a build** (outline) → New build, when at least one store exists.

**Remove dialog (34).**

- "Remove <store>.myshopify.com?" / "Manasites forgets this store's keys. Builds that already run keep their own copy; new builds can't use the store until you connect it again."
- Button **Remove store**.
- Toasts: "Store removed" / "Manasites forgot the keys for <store>." or "Could not remove the store".
- Route: `DELETE /api/factory/stores/:id`.

**Must keep.**

- The secret is never shown again; the Client ID only as ••••last4.
- "Your current theme stays live until you publish."
- Test before save in production.

**Phone (35).** One column. The video card stacks above its text.

---

### 4.6 Settings

**Purpose.** The build engine (fixed online), the budget per build, and credits with their history.

**How you get there.** Rail or tab bar **Settings**, or the credits pill.

**Card: Build engine (40, 62).**

- "Every build runs on the Manasites AI engine. You don't need an AI account of your own; builds are paid with credits."
- A box: "**Manasites AI engine**" / "Built in. There is nothing to set up." with a green **In use** badge. There is nothing to change.

**Card: Budget per build (40, 42, 43).**

- "The most one build may use, in credits. A build needs this much free credit to start; it is charged only what it actually uses, and stops (keeping everything it built) if it reaches the budget."
- Field **Budget per build (USD)**: a number from 1 to 500 in steps of 0.5, pre-filled like "10.00".
  - Help: "About $5.00 of AI work at today's rate (×2)." This is the budget ÷ the markup.
  - Error: **"Between $1 and $500.00."** (42).
- **Save** is enabled only when the value is valid and has changed.
  - Toast **"Saved"** / "Each build can use up to $10.00 of credits." (43), or "Could not save" with the reason.
  - Route: `PUT /api/hosted/settings`.
- New accounts start at $10 (a server setting).

**Card: Credits (41, 62).**

- "Credits pay for builds. You can't buy credits in the app yet: for now, credits are added by Manasites support. A lower "Budget per build" (above) needs less free credit to start a build."
- Three tiles: **BALANCE**, **IN USE BY RUNNING BUILDS** and **FREE TO START BUILDS**.
- **Credit history:** the last 30 entries, newest first. Each row has a coin icon and a label, a date in the browser's short format ("11/28/2026"), and a signed amount ("+$15.00" in green, or "−$1.94").
  - Labels: "Build: <name>" for build charges. Otherwise the entry's note, or a default: "Welcome credits", "Credit pack", "Credit pack refunded", "Added by Manasites", "Adjusted by Manasites".
- **There is no button to add credits.**

**Phone (44).** One column; the three tiles stay side by side.

---

### 4.7 Usage (owner only)

**Purpose.** The owner's view of every AI dollar the service spends: per build, per customer, per model and for internal calls. It also shows what customers were charged, the margin, and the service-wide spend limits.

**Who.** Only accounts listed in `MANASITES_ADMIN_EMAILS`. Everyone else is sent to Builds. Owners reach it from **Usage** (OWNER group) or **AI usage** (Admin menu); on this page the rail shows the Admin menu.

**Toolbar (50b).**

- Range buttons **7 days**, **30 days** (the default), **90 days** and **This month**.
- "Updated <Nov 28, 08:54 AM> · UTC days".
- **Refresh**, and **CSV**, a download of every AI call in the range (`GET /api/hosted/admin/usage.csv`).

**Notice.** If the Cloud's charge data is missing: "Charges couldn't be loaded from the account service (<reason>). AI costs below are complete."

**Tiles.**

- **TODAY (AI COST)** and **THIS MONTH (AI COST)**: the amount, "N AI calls", and a limit meter showing "$X of $Y limit". The meter warns at 80% and reads "— new builds are paused" at the limit. With no limit it shows "No limit set".
- **CHARGED TO CUSTOMERS**: "N build runs in this range · ×2 markup", plus " · N from before cost tracking" when relevant.
- **MARGIN**: "NN% of what was charged", or "Charged minus AI cost…".

**AI cost per day (50b).**

- A stacked bar chart: builds and internal calls, one bar per UTC day.
- The legend reads "$X in this range: builds $Y · internal calls $Z · all time $W".
- Hovering a day shows a tooltip with the day, "Builds $X", "Internal $Y" and "Total $Z · N AI calls".
- Empty: "No AI calls in this range yet. Every build, fix round and internal call will show up here."

**Builds table (50-2).**

- "What each build cost in AI, what the customer was charged, and the margin. Newest first."
- Columns: Last activity, Build, Customer, Status (the customer's label, such as "Done"; "—" for a deleted build), Runs, AI cost, Charged, Margin, and "Where the AI cost went" (chips per model, such as "sonnet 5.5 $0.97", and per purpose: Build, Fix round, Store setup, Internal).
- Empty: "No builds in this range."

**By AI model** (calls, input, output and cache-read tokens, cost) and **By customer** (runs, AI cost, charged, margin; header text "Build runs that finished in this range · credits added: signup $105.00") (50-2, 50-3).

**Internal AI calls**: "AI used outside any customer build (service checks, maintenance). $X in this range." Columns: When, What, Model, Tokens, Cost. Empty: "None in this range."

**Spend limits (50-3).**

- "The most AI cost the whole service may run up per UTC day and per month, across all customers. When a limit is reached, new builds can't start until the next day (month); builds already running finish within their own budget. Leave empty for no limit."
- Fields **Daily limit (USD)** and **Monthly limit (USD)**, placeholder "No limit". Error: "A positive amount, or empty."
- **Save limits** shows the toast "Limits saved" / "Daily $X · monthly none." Route: `PUT /api/hosted/admin/limits`.
- Footnote: "AI cost is worked out from each response's token counts at Anthropic's list prices; the Anthropic console stays the final bill. Set a spend limit on the API key there too."

**Formats.** Costs below one cent show 4 decimals ("$0.0042"). Token counts use thousands separators. Dates look like "Nov 28, 08:49 AM", and chart labels like "Nov 22".

**Phone (51).** The tiles stack and the tables scroll sideways. The tab bar shows the Admin tabs (Home, Customers, **+ Invite**, Purchases, More).

### 4.8 Owner pages

Owner accounts also have the **Admin console** (`#admin`, `#admin/customers`, `#admin/builds`, `#admin/purchases`, `#admin/invites`, `#admin/activity`, `#admin/security`, `#admin/settings`): customers, plans, invite codes, purchases, activity, security and the service settings (for example the sign-up mode and the welcome credit). It is described in `docs/ADMIN-CONSOLE.md` and is not covered here. In the Admin console the rail and tab bar show only admin items; **Back to admin** in the customer rail returns to it.

**Admins (2026-11-29).** An account on Settings → Team is an **Admin**: its console has only **Purchases**, **Invite codes** and **Build stores** (rail: "Back to workspace", then the three pages; phone tabs: Purchases, Build stores, the **Invite** button, Workspace). Any other admin address opens Purchases without a message. In the customer rail an admin has **Back to admin** (to Purchases) but no **Usage**. Customer names on its pages are plain text (no link), and invite codes don't say who made them. An admin pays for builds like a customer.

---

## 5. Build lifecycle

| Status (internal) | Label shown | Meaning in plain words | In tile | Panel buttons | Card menu enabled |
|---|---|---|---|---|---|
| `draft` | **Draft** | Created but not queued, usually because credits ran short. The detail text says why. | Needs you | Start, Stop | Stop |
| `queued` | **Waiting to start** | Waiting in the queue. No credits are held yet. Detail (web): "Waiting — your plan runs 1 build at a time. It starts when your other build ends." or "Waiting for a free build slot (2nd in line)"; desktop: "Waiting for its turn to start". | Waiting | Pause, Stop | Pause, Stop |
| `scaffolding` | **Preparing** | Setting up the build's workspace (a few seconds). | Building | Pause, Stop | Pause, Stop |
| `cloning` | **Building** | The AI engine is writing the theme. Detail: "Building the theme…". | Building | Pause, Stop | Pause, Stop |
| `qa_running` | **Checking** | Comparing the draft theme with the website. | Building | Pause, Stop, (Stop checking) | Pause, Stop |
| `fixing` | **Fixing differences** | AI fix rounds on what the last check found. | Building | Pause, Stop, (Stop fixing) | Pause, Stop |
| `converged` | **Done** | Finished: all planned pages built, and, with checking on, the match goal was reached. Detail: "Done — 93% match after 2 rounds" or "Theme built — automatic checking was off". | Finished | Rebuild | Rebuild, Delete |
| `exhausted` | **Needs a look** | Checking and fixing stopped without reaching the goal. Detail: "Stopped at 85% match (goal 92%): no fix rounds left.", "Stopped: the match stayed at 85% for two rounds." or "Stopped: the match got worse twice in a row (now 80%). Have a look at the differences." | Needs you | Retry, Rebuild | Retry, Rebuild, Delete |
| `blocked` | **Paused, needs you** | Stopped and waiting for the user: the budget was reached, the website or store could not be loaded for a check, a service problem. A problem box explains (see 4.3). | Needs you | Resume, Stop | Resume, Stop |
| `aborted` | **Stopped** | The build refused to continue, for example when the site did not match the expected project. | Needs you | Retry, Rebuild | Retry, Rebuild, Delete |
| `failed` | **Failed** | An error stopped it. Red box: "Press Retry to try again. Anything already built on the draft theme is kept." | Needs you | Retry, Rebuild | Retry, Rebuild, Delete |
| `paused` | **Paused by you** | The user pressed Pause. | Waiting | Resume, Stop | Resume, Stop, Delete |
| `canceled` | **Stopped by you** | The user pressed Stop. Detail: "Anything already built on the draft theme is kept." | Finished | Rebuild | Rebuild, Delete |
| `checked` | **Checked** | Resting after a check or fix that the user started by hand. It has a fresh score; if the user stopped it: "Stopped by you — check not finished". | Finished | Rebuild, Stop | Rebuild, Stop |

Final statuses are Done, Needs a look, Stopped, Failed and Stopped by you. Delete is allowed only for these and for Paused by you. **Finish now** (panel) is offered for Waiting, Preparing, Building, Paused needs you and Paused by you when pages are built.

**How cost and credits show during and after a build.**

1. **Start, Resume, Retry, Rebuild, or Fix differences:** a **hold** is placed for the "Budget per build" minus what this build was already charged (never more than the free credits). The top bar shows "$X credits · $Y in use", and the free credits drop by the hold (87). "Run check" holds nothing.
2. **While running:** the card shows the coins figure and the Overview shows "**$X** used of the $Y budget · updating live". The figure is the credits already charged for earlier runs plus this run's AI cost × markup, never above the hold.
3. **When the run ends** (done, paused, stopped, failed or blocked): the Cloud **charges the AI cost × markup**, never more than the hold, and **frees the rest**. The pill updates within about 5 s. Settings → Credit history gets a line "Build: <name> −$X". A build that runs several times (pause and resume, rebuild, fix) gets one line per run.
4. **Budget reached:** the AI engine stops at hold ÷ markup. The build becomes "Paused, needs you" with "This build stopped at its budget: what is left is not enough for its next step. Raise "Budget per build" in Settings, then press Resume." (93). Resume holds only "budget − already charged".
5. **Delete:** any open hold is settled first.

---

## 6. Money in the UI

| Concept | Rule | Where it appears |
|---|---|---|
| **Credits** | US dollars, two decimals ("$13.06"); "—" when unknown. Stored per account in the Cloud. | Top bar pill, welcome card, Settings, cards, Overview, wizard review |
| **Balance** | Everything on the account. | Settings "Balance"; pill tooltip |
| **Held / in use** | Credits reserved by running builds. | Pill " · $Y in use"; Settings "In use by running builds" |
| **Free (available)** | Balance − held. **The pill shows this number.** | Pill; Settings "Free to start builds"; welcome card |
| **Budget per build** | The most one build may charge. $1–$500 (input steps of $0.50); default $10 for new accounts. Applies to the next run that starts. | Settings; wizard review; Overview "of the $Y budget" |
| **Usable for one build** | The budget, or all the free credit when that is less. A build needs at least $1 of free credit to start. | Wizard review credit line |
| **Hold** | Placed when a run starts: usable amount − already charged for this build. Holds left open by a crashed server expire after 48 h and are not charged. | Not named in the UI; seen as "in use" |
| **Charge** | Real AI cost × **markup**, capped at the hold; the rest is released. | Credit history "Build: <name>"; card cost |
| **Markup** | ×2 by default (`CLOUD_CREDIT_MARKUP`; the admin can change it). **It is shown to customers** in Settings: "About $5.00 of AI work at today's rate (×2)". | Settings help; owner Usage "×2 markup" |
| **"Run check"** | Free: a scripted comparison with no AI. | Match card "Run check · FREE" |
| **Spend limits** | Owner-only daily and monthly AI-cost caps for the whole service. At a limit, new runs are refused: "New builds are paused for today: the service has reached its daily AI limit. Please try again tomorrow." Running builds finish. | Usage page; wizard start error |
| **Credit sources** | Welcome credits at sign-up (once per person; $15 in the demo, a server/admin setting in production), invite codes that carry credits, credit packs (later), and credits added by Manasites support. | Credit history labels |

---

## 7. Current UX problems

An honest list from the code and the 2026-11-28 walk-through, roughly by impact. "(NN)" points to a screenshot.

**Fixed since the 2026-10-20 version of this document** (for context): the "Manasites" name everywhere; no "Claude" or "store untouched" wording in customer screens; one 4-part wizard stepper; Permissions skipped for a connected store; "Another store…" has a way back; the start error shown next to Start; page history and `#builds/<id>` links; a solid top bar; a phone tab bar with a More sheet; non-owners sent away from `#usage`; stat tiles that add up; one name per action (Resume, Retry, Rebuild, Stop); one toast after Stop; the "Test failed" store badge; the panel's Overview tab with "what next"; the readable status on the owner's Usage page.

**Wording and truthfulness**

1. **A start error in developer words.** A second build on a store that already has an unfinished build of the same account says: "Another active job ("Fern & Fable") already targets fern-fable-demo.myshopify.com. Two clones writing one store would corrupt it." (86). "Paused" and "Paused, needs you" builds count as unfinished.
2. **The setup video doesn't match the page.** Stores says "Watch the 2-minute setup" next to 3 steps, but the video's title card says "Set up your Shopify store & app · 9 steps · $1/month · about 5 minutes" (70b).
3. **The budget text contradicts the rest.** Settings says "A build needs this much free credit to start", but a build now starts with less and is limited to the free credit (wizard review line; welcome card "A build never uses more than your free credit") (40, 60).
4. **Raw technical errors.** The picture step shows the server's text, for example "never answered (getaddrinfo ENOTFOUND …)" (75b); a server-side browser problem would show the full install message.

**Flow**

5. **"Build started" is never seen.** The toast is raised on the wizard page, which closes at once; the user only sees the new card.
6. **Escape inside the build panel closes the whole panel**, not only the open … or Fix differences menu.
7. **A link that doesn't exist takes 90 seconds to fail** on "Is this your website?", even when the address can't be found at all (75b).
8. **Stores always opens on the setup video and the 3 steps.** An account with stores must scroll to the bottom to see them (30). After "Store connected", the "More options" fold stays open.
9. **There is no way to add credits in the app.** The welcome card and Settings say "Payments are coming soon"; the credits pill leads to Settings, which has no action. This is a dead end when credits run out.

**Status and money clarity**

10. **The budget-reached box contradicts itself.** Its first line says "what is left is not enough for its next step. Raise "Budget per build"…", and the second line says ""Budget per build" is now $2.00, so $0.59 is left for this build. Press Resume to carry on." although the budget was not raised. The timeline also shows that stop as a red "First build · Failed" round (93).
11. **"Updating live" on a paused build.** A "Paused by you" build shows "$0.00 used of the $2.00 budget · updating live", and the status row repeats "Paused by you" twice (90).
12. **The "×2" markup arithmetic is shown to customers** in Settings ("About $5.00 of AI work at today's rate (×2).").

**Layout and phone**

13. **Phone build panel: the tab row is wider than the screen**; "Live code" is cut off at the right edge (27).
14. **The credit history list is indented**: a wide empty gap sits before each coin icon (41).
15. **The desktop rail has no New build item**; on a phone it is the main tab. New build on a computer is only the Builds header button.
16. **Build cards show the same placeholder picture for every build** online (a layout icon and the name) (10).

**Accessibility**

17. **The wizard's "Client ID" label is not tied to its field** (the field has its own id), so screen readers don't name it (79b).

**Owner pages**

18. The Usage page is titled "Usage", but the Admin menu calls it "AI usage".

---

## Appendix A: desktop-only features hidden on the web

These exist in the same code but are switched off when `isHosted()` is true, or are not mounted on the hosted server.

- **Home** screen (fleet overview, journey animation) and **Projects** page (workspace project cards, search, sort, filters).
- **Connections** page (AI account, workspace, developer mode toggle) and the factory **Settings panel** (models, concurrency, timeouts, QA weights, extra permissions, QA self-test).
- **Terminal** and **Browser** panes, and **developer mode** (Log and Reports tabs; "Compare side by side" and "Terminal in project" panel actions).
- **AI-account card** in the rail (the desktop's own AI sign-in) and the **onboarding gate** (AI connection plus workspace folder picker).
- **Server-health pill** in the top bar and the **intro splash**.
- **Global queue controls** (Pause queue / Resume queue, and the queue-paused banner).
- **"Let Manasites do it"**: creates a new Shopify store and app with a bot in Manasites' own browser (the "How should the Shopify store be set up?" choice, "Ready to go", and the "Setting up "<store>"" progress screen).
- **Key-fetching bots and setup checklist** in the wizard (Chrome keys card, "Keys collected!" screen, "Remove all keys for <store>?" purge).
- **Local folder inputs** ("The project is already a folder on this computer", "Website source folder (optional)") and the local project preview that runs the project.
- **"Show me the window while it checks"** and **"Check in my own Chrome"** with its one-time setup; the "One-time download needed" checking-browser install.
- **Open project folder** (panel … menu), **website thumbnails** on build cards, and the store admin opened in Manasites' own window.
- **Fix-round cost estimates** in the Fix differences menu, and the operator's engine usage screens.
- The **"Watch how it works"** video button in the wizard heading.
- The **Claude Code** build engine choice (the web always uses the Manasites AI engine).

## Appendix B: landing page sections

`site/index.html`: branded **Manasites**, title "Manasites: turn your website into a Shopify theme". Every "Sign in", "Start building" and "Buy" link goes to the web app or the checkout. (Not re-checked on 2026-11-28; see the site itself for the current copy.)

1. **Top nav:** links to How it works, What you get, Pricing and FAQ; **Sign in** and **Start building**. On a phone the links collapse into a menu.
2. **Hero:** "Your website, rebuilt as a *Shopify theme*." with **Start building** and "See pricing", a note that sign-in needs no password, and an illustration of a page broken into numbered sections next to a draft theme's section list.
3. **How it works:** "Show it your website", "Connect your Shopify store", "Press start, then review".
4. **What you get:** sections and blocks you can edit; pages, menus, blog and products; checked against your website; a themes mock-up with the new theme as a draft next to the current one.
5. **Pricing:** one-time credit packs (Starter, Growth, Agency) that never expire, three promises ("Set a limit", "Pay what it uses", "Stopped early?") and a desktop offer.
6. **FAQ ("Good to know before you start").**
7. **Final call to action** with **Start building**.
8. **Footer:** nav links, the trademark note, and a phone dock.

## Appendix C: screenshot index

All files are in `docs/ui-context/`. "D" means desktop 1440×900 and "P" means phone 390×844. All come from the local demo, made by `node scripts/ui-context/capture.mjs` on 2026-11-28. Accounts: **new** = docs-newcomer@manasites.test (no store, no build; $15 welcome credits); **customer** = docs-capture@manasites.test (two demo stores, the builds "Wild & Sacred" and "Fern & Fable"); **owner** = site-capture@manasites.test (Usage only). The website in the shots is a small demo bakery, "Wild & Sacred", served by the script.

| File | Size | What it shows |
|---|---|---|
| [01-signin-email.png](ui-context/01-signin-email.png) | D | Sign in tab, email step |
| [01b-signin-create-account.png](ui-context/01b-signin-create-account.png) | D | Create account tab ("Get $15.00 free credit…") |
| [01c-signin-invite-code.png](ui-context/01c-signin-invite-code.png) | D | Invite code field, an unknown code |
| [02-signin-email-error.png](ui-context/02-signin-email-error.png) | D | "Enter your email address." |
| [03-signin-code.png](ui-context/03-signin-code.png) | D | Code step "Check your email" |
| [04-signin-code-error.png](ui-context/04-signin-code-error.png) | D | "The code is the 6 digits from the email." |
| [05-signin-wrong-code.png](ui-context/05-signin-wrong-code.png) | D | "That code isn't right…" |
| [06-phone-signin.png](ui-context/06-phone-signin.png) | P | Sign in on a phone |
| [07-signin-dark.png](ui-context/07-signin-dark.png) | D | Sign in, dark mode |
| [10-builds-list.png](ui-context/10-builds-list.png) | D | Builds with one Done build (customer) |
| [11-builds-card-menu.png](ui-context/11-builds-card-menu.png) | D | Card ⋮ menu (Done build) |
| [13-builds-filter-done.png](ui-context/13-builds-filter-done.png) | D | Filtered by the Finished tile |
| [14-builds-filter-empty.png](ui-context/14-builds-filter-empty.png) | D | Building filter with no results |
| [15-detail-activity.png](ui-context/15-detail-activity.png) | D | Build panel, Done: header, match card, Overview with "what next" |
| [16-detail-activity-scrolled.png](ui-context/16-detail-activity-scrolled.png) | D | Overview scrolled: progress, live activity, timeline |
| [17-detail-more-menu.png](ui-context/17-detail-more-menu.png) | D | "…" menu: Open your website |
| [18-detail-fix-menu.png](ui-context/18-detail-fix-menu.png) | D | Fix differences menu before a check |
| [19-detail-livecode.png](ui-context/19-detail-livecode.png) | D | Live code tab |
| [20-detail-differences.png](ui-context/20-detail-differences.png) | D | Differences tab, empty |
| [21-detail-compare.png](ui-context/21-detail-compare.png) | D | Compare tab, empty |
| [22-detail-rebuild-dialog.png](ui-context/22-detail-rebuild-dialog.png) | D | Rebuild confirm |
| [23-builds-list-dark.png](ui-context/23-builds-list-dark.png) | D | Builds, dark mode |
| [24-detail-dark.png](ui-context/24-detail-dark.png) | D | Build panel, dark mode |
| [25-phone-builds.png](ui-context/25-phone-builds.png) | P | Builds on a phone (tab bar) |
| [27-phone-detail.png](ui-context/27-phone-detail.png) | P | Build panel on a phone |
| [28-phone-detail-scrolled.png](ui-context/28-phone-detail-scrolled.png) | P | Build panel on a phone, scrolled |
| [30-store-page.png](ui-context/30-store-page.png) | D | Stores with saved stores (top of the page) |
| [31-store-validation.png](ui-context/31-store-validation.png) | D | Field errors after Test & connect |
| [31b-store-paste-fallback.png](ui-context/31b-store-paste-fallback.png) | D | "Paste the copied keys here" fallback |
| [31c-store-keys-pasted.png](ui-context/31c-store-keys-pasted.png) | D | Keys filled, toast "Both keys pasted" |
| [31d-store-more-options.png](ui-context/31d-store-more-options.png) | D | Step 3 with "More options" open |
| [32-store-ready.png](ui-context/32-store-ready.png) | D | Store address filled: "Connecting …" |
| [33-store-test-result.png](ui-context/33-store-test-result.png) | D | Saved store Test result, "Test failed" badge (demo message) |
| [34-store-remove-dialog.png](ui-context/34-store-remove-dialog.png) | D | Remove store confirm |
| [35-phone-store.png](ui-context/35-phone-store.png) | P | Stores on a phone |
| [36-store-connected-toast.png](ui-context/36-store-connected-toast.png) | D | Toast "Store connected" |
| [36b-store-list.png](ui-context/36b-store-list.png) | D | "Your stores" list after connecting |
| [37-store-guide-copied.png](ui-context/37-store-guide-copied.png) | D | Detailed steps open, "Copied — paste it in Shopify" |
| [40-settings.png](ui-context/40-settings.png) | D | Settings: engine and budget |
| [41-settings-scrolled.png](ui-context/41-settings-scrolled.png) | D | Credits tiles and history |
| [42-settings-budget-error.png](ui-context/42-settings-budget-error.png) | D | Budget error "Between $1 and $500.00." |
| [43-settings-saved-toast.png](ui-context/43-settings-saved-toast.png) | D | Toast "Saved" |
| [44-phone-settings.png](ui-context/44-phone-settings.png) | P | Settings on a phone |
| [50b-usage-tooltip.png](ui-context/50b-usage-tooltip.png) | D | Usage top: range, tiles, chart with tooltip (owner) |
| [50-usage-2.png](ui-context/50-usage-2.png) | D | Usage: Builds table, by model, by customer |
| [50-usage-3.png](ui-context/50-usage-3.png) | D | Usage: internal calls, spend limits |
| [51-phone-usage.png](ui-context/51-phone-usage.png) | P | Usage on a phone (Admin tab bar) |
| [60-empty-builds.png](ui-context/60-empty-builds.png) | D | Builds for a new account: welcome card |
| [60b-empty-builds-scrolled.png](ui-context/60b-empty-builds-scrolled.png) | D | Builds for a new account: tiles and "No builds yet" |
| [61-empty-store.png](ui-context/61-empty-store.png) | D | Stores, first visit: video card and step 1 |
| [61b-empty-store-form.png](ui-context/61b-empty-store-form.png) | D | Stores, first visit: steps 2–3 and the empty list |
| [62-empty-settings.png](ui-context/62-empty-settings.png) | D | Settings for a new account |
| [63-phone-empty-builds.png](ui-context/63-phone-empty-builds.png) | P | New account's Builds on a phone |
| [63c-phone-more-sheet.png](ui-context/63c-phone-more-sheet.png) | P | Phone "More" sheet |
| [70-new-step1-empty.png](ui-context/70-new-step1-empty.png) | D | New build, Website step empty |
| [70b-new-video-modal.png](ui-context/70b-new-video-modal.png) | D | Setup video modal (opened from Stores) |
| [71-new-step1-errors.png](ui-context/71-new-step1-errors.png) | D | Website step errors |
| [72-new-step1-invalid-link.png](ui-context/72-new-step1-invalid-link.png) | D | Invalid link error |
| [73-new-step1-filled.png](ui-context/73-new-step1-filled.png) | D | Website step filled |
| [73b-new-step1-zip-received.png](ui-context/73b-new-step1-zip-received.png) | D | Zip uploaded: "Project received" |
| [73c-new-step1-zip-error.png](ui-context/73c-new-step1-zip-error.png) | D | Not-a-zip error |
| [73p-phone-new-step1.png](ui-context/73p-phone-new-step1.png) | P | Website step on a phone |
| [74-new-step2-loading.png](ui-context/74-new-step2-loading.png) | D | "Is this your website?" working |
| [75b-new-step2-failed.png](ui-context/75b-new-step2-failed.png) | D | "We could not show your website." with Try again / Skip this check |
| [76-new-step3-store.png](ui-context/76-new-step3-store.png) | D | Store step: pick a connected store |
| [76b-new-step3-no-saved-store.png](ui-context/76b-new-step3-no-saved-store.png) | D | Store step without connected stores |
| [77-new-step3-error.png](ui-context/77-new-step3-error.png) | D | "Pick the store to build in." |
| [78-new-step3-picked.png](ui-context/78-new-step3-picked.png) | D | Store picked: "Building in …" |
| [78b-new-step3-another-store.png](ui-context/78b-new-step3-another-store.png) | D | After "Another store…", with the way back |
| [79-new-step4-connection.png](ui-context/79-new-step4-connection.png) | D | Permissions with a saved store picked |
| [79b-new-step4-keys-empty.png](ui-context/79b-new-step4-keys-empty.png) | D | Permissions with typed keys (empty) |
| [79c-new-step4-keys-errors.png](ui-context/79c-new-step4-keys-errors.png) | D | Permissions key errors |
| [80-new-step4-test.png](ui-context/80-new-step4-test.png) | D | Test connection result (demo) |
| [81-new-step5-review.png](ui-context/81-new-step5-review.png) | D | Review & start: three cards |
| [81p-phone-new-review.png](ui-context/81p-phone-new-review.png) | P | Review on a phone |
| [82-new-step5-review-bottom.png](ui-context/82-new-step5-review-bottom.png) | D | Rights checkbox and Start building |
| [83-new-advanced-open.png](ui-context/83-new-advanced-open.png) | D | Advanced settings open |
| [84-new-discard-dialog.png](ui-context/84-new-discard-dialog.png) | D | "Throw away what you entered?" |
| [85-builds-draft-card.png](ui-context/85-builds-draft-card.png) | D | Draft card ("step 3 of 4") and "No builds yet — but your draft is ready" |
| [86-new-start-error.png](ui-context/86-new-start-error.png) | D | "Could not start the build" next to Start |
| [87-builds-building.png](ui-context/87-builds-building.png) | D | Builds with a running build; pill "in use" |
| [87b-builds-card-menu-running.png](ui-context/87b-builds-card-menu-running.png) | D | Card menu while running |
| [88-detail-building.png](ui-context/88-detail-building.png) | D | Panel while building |
| [88b-detail-building-pages.png](ui-context/88b-detail-building-pages.png) | D | Progress with the pages list open |
| [88p-phone-detail-building.png](ui-context/88p-phone-detail-building.png) | P | Building panel on a phone |
| [89-detail-building-livecode.png](ui-context/89-detail-building-livecode.png) | D | Live code while building |
| [90-detail-paused.png](ui-context/90-detail-paused.png) | D | Paused by you; toast "Build paused" |
| [92-detail-cancel-dialog.png](ui-context/92-detail-cancel-dialog.png) | D | Stop build confirm (from the panel) |
| [93-detail-budget-reached.png](ui-context/93-detail-budget-reached.png) | D | Paused, needs you: budget reached (Overview: problem box, log, timeline) |
| [94-builds-needs-you.png](ui-context/94-builds-needs-you.png) | D | Builds with a "Paused, needs you" build |
| [95-builds-stop-dialog.png](ui-context/95-builds-stop-dialog.png) | D | Stop build confirm (from the card) |
| [95b-builds-stopping-steps.png](ui-context/95b-builds-stopping-steps.png) | D | Stop dialog progress steps |
| [96-builds-stopped-toast.png](ui-context/96-builds-stopped-toast.png) | D | Toast "Fern & Fable: Stopped by you" |
| [97-builds-delete-dialog-checked.png](ui-context/97-builds-delete-dialog-checked.png) | D | Delete confirm with "Also delete its files" |
| [97b-builds-deleting-steps.png](ui-context/97b-builds-deleting-steps.png) | D | Delete progress steps |
| [98-builds-deleted-toast.png](ui-context/98-builds-deleted-toast.png) | D | Toast ""Fern & Fable" deleted" |

### What differs between the local demo and production

| Area | Local demo (the screenshots) | Production |
|---|---|---|
| Top bar and sign in | "Local demo" pill; the sign-in hint about the terminal | Neither is shown |
| Sign in | No "Continue with Google" | Shown when the server has Google keys |
| Build panel | "Run check" disabled; demo notes in the match card | "Run check", sync status and uploads to the draft theme all work |
| Review step | Shows the demo note | Shows "Check and fix automatically", the check choice and "Publish live when it passes" |
| Store keys | Store tests answer with the demo message, and saving skips the test | "Test only" is shown and saving requires a passing test |
| Website picture | Not taken on the demo computer (its server-side browser is missing), so 75 is not in the set | The home-page picture and **Yes, that's my website** |
| AI | A scripted stand-in; builds take about 20 seconds and about $2 of credits | Real builds take about an hour |

### Not captured (documented from code only)

- The website picture ("Is this your website?" done) and the picture on the review card.
- Production-only controls: auto-check, the check choice, auto-publish, the sliders, scope badges and the edit test.
- Results after a real check: a match score, the Differences list, Compare pictures, and Fix differences rounds.
- "Continue with Google", invite-only and closed sign-up modes, a valid invite code.
- Connect automatically (the browser extension).
- The boot error card, the Reconnecting pill and Cloud-outage states.
- "Needs a look", "Failed", "Stopped", "Draft" and "Checked" statuses; the stuck box.
- The start error for missing credits, and the red "A build needs at least $1.00" review line.
- The Usage page with spend limits set; credit-pack ledger lines.

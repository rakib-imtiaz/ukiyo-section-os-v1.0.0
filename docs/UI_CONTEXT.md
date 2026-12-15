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

**How they pay.** With **credits**, which are US dollars. New accounts get free credit (a server setting; $15 in the demo). Each build **holds** its own budget (chosen in the **Cost and budget** pop-up when it starts, since 2026-12-08), or all the free credit when that is less. The build is charged the **real AI cost × markup** (the markup is ×2 today), and whatever it did not use goes back to the balance. There is no way to buy credits in the app yet. See [Money in the UI](#6-money-in-the-ui).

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
6. **New build** (70). A theme-zip build has a 3-part stepper: **01 Website**, **02 Delivery**, **03 Review & start**. A store build has 4 parts: **01 Website**, **02 Store**, **03 App keys**, **04 Review & start**.
   - Website: a project name and the website link (required), plus an optional project .zip (73).
   - Then "Is this your website?": Manasites opens the link and shows a picture of the home page. They press **Yes, that's my website** (74). Back and Next show the same picture at once (since 2026-12-13).
   - **"How do you want the theme?"**: **Download a theme zip** (default, "No store needed") or **Send it to my Shopify store**. The download path goes straight to Review.
   - Store (store path only): they pick a connected store (78). With a connected store, Permissions is skipped.
   - Review & start (81): they tick **I own this website, or have the owner's permission** and press **Start building** (82).
7. The app goes to Builds. The new card shows **Building** (87). The top bar shows the credits being held ("· $10.00 in use").
8. **Watch the build.** They click the card to open the build panel (88): progress, credits used, live activity, live code (89).
9. **Result.** The card turns **Done** (10). Store build: the panel's Overview says "Your draft theme is ready to look at." with how to preview and publish (15). Theme-zip build: "Your theme is ready to download." with **Download theme (.zip)**, the setup pack, and the Shopify import steps.
10. **Publish in Shopify.** (Theme-zip build: they import the zip under Online Store → Themes → Import → Upload zip file, add what the setup pack lists, then preview and publish. The rest of this step is for store builds.) They press **Open Themes** (or **Themes** in the panel header). It opens the store's Shopify admin → Themes in a new tab. The draft theme is called "<project name> (Manasites draft)" by default. They preview and publish it there. Manasites itself has **no publish button**. The one exception is the optional "Publish live when it passes" switch in the wizard, which is hidden in the demo.

**B. Add credits.** Since 2026-12-05, when the Cloud has a Stripe key: **Add credits** in Settings → Credits or in the credits pill's panel → Stripe's payment page → back to Settings (section 4.6). Since 2026-12-06 the out-of-credits messages (wizard review, start error, a build blocked for credits) open the same form in place, and **auto-recharge** can refill credits by itself. While card payments are off, there is **no way to buy credits inside the app**:

- The welcome card says: "Payments are coming soon. Until then, Manasites support adds credit for you on request." (With a support address set on the server, it shows "Ask us for more credit: <address>".)
- Settings says: "You can't buy credits in the app yet: for now, credits are added by Manasites support."
- Owners add credits in the Admin console or with an admin command (see `docs/HOSTED.md`).
- In the app, the only effect is a new line in **Settings → Credits**. The balance in the top bar refreshes within about 5 seconds.

**C. Change the budget.** Since 2026-12-08 each build has its own budget. Press **Start building** (or a Draft's **Start**), and the **Cost and budget** pop-up opens: pick a budget button or type an amount from $1 to $500, then press **Start build · up to $X**. To give a build more later, press **Raise budget** on "This build stopped at its budget" or on the cost meter. The pop-up's box "Use $X as my starting budget for new builds" changes the amount new builds start on. Settings has no budget card any more.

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

**Web app, wide screens (since 2026-12-08):** on customer pages wider than 900 px, the top bar is hidden. The side rail (3.2) holds the brand, the credits and the account instead. At 900 px and below, the top bar and the bottom tabs come back.

### 3.2 Rail

See [2.2](#22-navigation).

**Web app (since 2026-12-08, `src/hosted/WorkspaceRail.tsx`).** A 240 px rail on customer pages wider than 900 px:

- Top: "manasites." and the "Local demo" or role tag.
- **Workspace:** Builds (also lit on New build), Stores with the number of stores ("Stores 3"; none for 0, "99+" past 99). **Settings** (called "Account" before 2026-12-13): Usage (super admin only), Settings. **Admin:** "Admin console" (console users only).
- Bottom: "Reconnecting…" when needed, a **credits card** (free credits that count up, "credits", "$X held by running builds" or "free to start builds", **+ Add credits**), then the account row (avatar, email).
- **One account menu (2026-12-13, owner: "account menu shows the same things twice"):** the account row opens it: "Signed in as" + email, the plan with a dot ("Web plan"; "· Offline" in amber on the desktop), **Dark theme** / **White theme**, **Sign out** (red on hover). No rows under the account row any more, and no Settings item in the menu (Settings is in the rail). The top bar's round avatar (phones) opens the same menu.
- **Fold (2026-12-08; moved 2026-12-13):** a small square button at the right end of the logo row, inside the rail ("Collapse menu"). Folded, the same button lies over the "m." mark: pointing at it swaps the mark for "›" ("Expand menu"), a click opens the rail. (Before 2026-12-13 it was a round handle on the rail's edge, and the desktop top bar covered half of it.) The rail slides from 240 px to 68 px:
  - the icons stay where they are; the words fade out, and each link's name shows as a tooltip;
  - the logo becomes the "m." mark; group names become short lines;
  - the credits card shows a wallet icon and a short amount ("$7.66", "$45", "$1.2k"; never rounded up).
  - The choice is kept in this browser (`manasites-rail`). Reduce-motion turns the slide off.
- The admin console keeps its own side layout.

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
| Build progress card (build map) | Every 3 s while building, every 30 s otherwise. While it builds, also the Live code file list (names and times only) every 5 s. Check reports load again when a new check round appears. |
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

**Web app: Builds home v2 (since 2026-12-08).** The web app shows the parts below. The desktop app keeps the header, stat tiles and cards described after them. Code: `src/factory/BuildsHome.tsx`, styles `cs-*` in `src/hosted/clean.css`.

- **Headline (left).** A greeting ("Good morning", "Good afternoon", "Good evening"), then one big line that says what needs the owner first:
  - "N build(s) need(s) you." with a quieter "N is/are building." when builds run;
  - else "N build(s) is/are building." / "Nothing needs you.";
  - else "N build(s) is/are waiting." / "Nothing needs you.";
  - else "All builds are up to date." / "Nothing needs you.";
  - with no builds: "Turn your website into a Shopify theme."
  - Under it: the description line, **+ New build** and **Connect a store**. The words rise in one by one on load.
- **"Your builds" board (right).** "N in all", then:
  - a status bar (one coloured part per group: Building, Waiting, Needs you, Finished, Stopped);
  - counts that count up on load: Needs you, Building, Waiting (only when above 0), Finished, Stopped. A click filters the list (tooltip "Show only: <label>"; "Show all builds" when active);
  - **Match with your websites:** "N checked · best NN%", and every checked build as a dot on a line from 50% (or lower) to 100%, with a dashed mark at the goal ("goal 92%"). A dot's tooltip names the build and its match; a click opens the build. With nothing checked: "No build checked yet".
- **All builds bar.** Filter buttons with counts (All, Needs you, Building, Waiting, Finished, Stopped; a pill slides to the active one), **Search builds**, and a **Cards / Rows** switch (remembered in this browser).
- **Build cards.** 3 columns on wide screens, fewer when narrow.
  - **Picture:** the website's home page (from the latest check, else one picture taken by the server). It scrolls down slowly on hover. Without a picture: the build's first letter. A scan line moves over it while the build runs.
  - Top-left: the status chip. Top-right: **Goal met** when the match reached the goal.
  - Title, website (or "Your uploaded files"), and the **…** menu (same items as below).
  - The server's status text (2 lines at most).
  - **Match meter** "87%" with the goal mark, or page cells while a check runs, or "Not checked yet · goal 92%" / "Checked after the build · goal 92%".
  - Footer: credits used, run time, and progress ("Finished · 2 checks", "Paused · 1 check", "Round 1 of 5", "Not started", "First build").
- **Rows view.** The same parts in one row per build, with a small picture.
- **Empty filter or search:** "No builds here right now." or "No build matches “<words>”."
- **Motion** turns off with the system's reduce-motion setting.
- **Pictures:** `GET /api/factory/jobs/:id/thumb` (720 px JPEG, cached on the server in `<builds>/.factory/thumbs/`; see `docs/HOSTED.md`).

**Header (desktop app).**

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

**Stat tiles (10, desktop app).** Four tiles. Each has an upper-case label, a large number that rolls when it changes, and an icon. **Every build counts in exactly one tile**, so the numbers add up to the cards.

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

**Build cards (10, 94, desktop app).** A grid of 3 columns on wide screens, 2 on medium, 1 on a phone. Each card has:

- **A picture area.** Online there is no website picture: it shows a layout icon and the build name. A **status badge** sits in the top-left, with a live dot while running. A **match chip** ("88%") appears in the top-right once the build has been checked; tooltip "How closely the store matches your website".
- **The name**, with an arrow, and a **⋮ menu** (aria "Actions for <name>").
- **One line of detail**, cut to one line:
  - the server's status text in plain words, for example "Theme built — automatic checking was off", "Building the theme…", "This build stopped at its budget: what is left is not enough for its next step. Raise this build's budget to carry on.", "Anything already built on the draft theme is kept.";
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

**2. Build progress card: the build map (88, 88b, 90, 93; rebuilt 2026-12-06).** Shown above the match card while the build runs, checks, fixes, waits, is a draft or can still be finished; otherwise it moves into the Overview tab. The top of the card is a dark console, the **build map** (dark in both app themes). The live line, the stuck box, the finish-now box and the step and page toggles follow under it. Code: `BuildProgressCard.tsx` (data), `BuildMapConsole.tsx` (drawing), `buildMap.ts` (view model, real data only), `build-map.css`. Layout lab: `/panel-lab.html?view=map&state=planning|building|checking|fixing|done&theme=light|dark` (dev server only).

- **Header:** the Manasites mark, **manasites · <build name> · store build / theme zip**. On the right: the status word in colour (Not started, Waiting, Preparing, Planning, Building, Checking, Fixing, Done, Needs a look, Paused, Stopped, Failed, Checked) and the timer, "MM:SS so far" while it runs or "last run" when it rests. A draft that never ran has no timer.
- **Status line** (the old card's words): "Step N of M: <step>", "Step: <step>", "N of M steps done", "Working through the plan", "Planning the pages first"; while checking, the check stage, for example "Comparing sections: 9 of 16 pages · about 15 min left". At rest: "Every planned page is built. The latest check: 94% match.", "Every planned page is built. Run a check to see how well it matches.", "N sections still to write" or "Not planned yet". A thin bar under it shows the share of planned sections written.
- **Stage rail:** Prepare, Plan, Theme, Store, Pages N/M, Wrap up, Check (round N). A filled dot = done, a ringed dot that pulses = now, a hollow dot = not reached, an amber dot = failed. Under each stage: its time. Times come from the step start and end times the server records (`startedAt`/`endedAt` in the step list, since 2026-12-06) and, for Check, from this run's check and fix rounds. Older builds have no times: the space stays empty. Steps of an unknown kind get their own stage.
- **Map** (a picture for screen readers, with a one-line summary as its label): one block per planned page (not the 404 page), in plan order, at most 24 (6 on a phone, then "+N more pages"). Each section is a row of braille texture (at most 10 rows per page, 120 in all; more sections share a row). Dim = not written, bright = written, a yellow cursor and blue glow = the page being built, a short flash = a section file that changed in the last seconds (Live code). After a check: green rows = sections that matched, amber rows with **D1…Dn** = sections with a difference; differences that are not about one section show as D tags under the page. Section marks only appear when the check saw as many sections as were planned. Notes under a page: "skipped for now", "will try again". A last block, **theme files**, counts files per folder (one lit dot per file).
- **Counters:** N/M pages (or "N pages started"), N/M sections (or "N sections written"), N theme files, N helpers at work, N background jobs, N/M pages compared (while checking), the cost ("$X of $Y credits", or "AI cost $X" on the desktop app), and the time left ("About N min left", "Working out the time left", "All pages are built", "Waiting"). The cost line now shows online too.
- **Funnel** (only after a check): "N differences found › N fix rounds › N fixed · N still open". It reads the last 3 check rounds.
- **At work** (while helpers or background jobs run): each one as "Helper/Job <label> … <latest step> <time>", at most 4 rows, then **and N more** (opens the rest). On the right: "N at work · N finished".
- **Differences** (after a check): D1…D6 with a state glyph (□ found, ◰ being fixed, ◩ fix tried, ■ fixed and struck through), the page and the plain-language difference. Under it: "and N more in “Still different”", "and N more fixed", or both counts. The legend shows only the glyphs in use. Differences marked "It's fine" are left out.
- **Motion:** while something runs, the active stage ring pulses, the cursor writes along the row, changed files flash and a soft light sweeps the map during a check. CSS only (transform and opacity). At rest the map is still. `prefers-reduced-motion` stops all of it. There is no Calm setting in this app.
- Toggles under the console:
  - **See all N steps (D done)** / **Hide steps**: only for builds that report a step list.
  - **See all N pages** / **Hide pages**: each page has a done tick or a dot, a small bar, and "built/planned" (88b).
- **Live status** while building (one line under the console):
  - "Working · N min" or "Working, with N helpers · N min";
  - "Running: <command> · N min";
  - "Waiting for N helpers and N background jobs to finish · N min. Nothing for you to do.";
  - "Nothing has happened for N min and nothing is running. The build may be stuck." (amber; after 10 quiet minutes).
  - A note when Shopify limits page loads: "Shopify is limiting how fast the draft theme's pages can be loaded, so checks run slower for a while. The build waits and retries by itself."
- **Stuck box** (after 10 quiet minutes): "You can carry on in the same AI session, from where it stopped — nothing built is lost. Or finish now and keep what is built." Buttons **Continue where it stopped** (toast "Carrying on in the same session") and **Finish now**.
- **Finish now** box:
  - paused or waiting with pages built: "2 of 2 pages are built. You can finish the build here and keep what is built, or press Resume to carry on." with **Finish now**;
  - every page built and only checking: "Every planned page is built. The build is checking its work now — you can finish here and check it yourself later."
  - It asks first: "Finish "<name>" now?" / "The build stops where it is and counts as finished. Everything built so far stays on the draft theme, which is not published. The build's remaining checks don't run — press Run check (free) afterwards to see how well it matches." with **Finish now**; toast "Build finished".
- Removed on 2026-12-06 (now in the console): the "Build progress" title, the big "NN% WRITTEN" figure (now the thin bar), the four stat boxes (now counters), the separate cost line (now a counter) and **See what is running** (now the At work list).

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

**4. Tabs.** **Overview**, **Compare**, **Differences** (with a count badge after a check) and **Live code** (with a live dot while building; tooltip "Building now — watch it live"; opens the full-window workspace below). The panel opens on Overview; a build that has been checked opens on Compare.

- **Overview (15, 16, 90, 93):**
  - A summary box: **STATUS** (the badge and the plain status text), **CREDITS** ("**$1.94** used of the $10.00 budget", plus " · updating live" while it runs), and **WHAT TO DO** when there is something to say:
    - Draft: "Press Start when you are ready."
    - Waiting: "Nothing — it starts by itself as soon as there is room."
    - Building: "Nothing — it keeps going even if you close this page."
    - Paused by you: "Press Resume to carry on from where it stopped."
    - Stopped by you: "Press Rebuild to start it again, or delete the build."
  - **Problem box** (amber for Paused needs you, red for Failed and Stopped) (93). First line: the server's status text in plain words, or "The build stopped.". Second line:
    - budget reached: "Everything built so far is kept." (If the budget was raised since: "This build's budget is now $X, so $Y is left." with **Resume**; else **Raise budget** opens the Cost and budget pop-up, since 2026-12-08.)
    - cost estimate (since 2026-12-11, `src/factory/CostMeter.tsx`): under "Spent $X of $Y credits", while the pages build: "**$3.50** used · about **$5.00** to go (4 of 9 pages built)" (amber with ", a little above the estimate"); "Estimate from the plan: about **$9.00**, at most **$14.00**." (with the promise switch on: "you pay at most"); with checking on, "A fix round uses about **$1.50**, at most **$2.50**."
    - "Your website is bigger than we counted: 16 pages, not 8. New estimate: about $19, at most $27 of credits. Press Continue to build it, or Stop. If you stop, you pay only the planning step." with **Continue · up to $27** (Resume) and **Stop here** (only with "Budget from the estimate" on). With the promise switch on, a stop at the limit says "We paused this build to check it. Everything built is kept. You pay no more than $14 of credits." and "The Manasites team has been told. You don’t need to do anything." Pictures: `_deliverables/2026-12-11_cost-estimate-plan/screens/job-*`.
    - website or store could not be loaded: "Manasites couldn't load your website or the store to compare them — one may be down, behind a password, or showing a blank page. Open both in your browser, then press Resume. Nothing built so far is lost."
    - a failed check: "The check couldn't run. Press Resume to try again. Nothing built so far is lost."
    - otherwise: "Everything built so far is kept. Press Resume to carry on from where it stopped." (Failed or Stopped: "Press Retry to try again. Anything already built on the draft theme is kept.")
    - online, since 2026-12-06: a **Failed** build adds "The run that failed is not charged." (the Cloud charges $0 for a run that ends as failed). A build that is paused or blocked because of credits shows an **Add credits** form in the box (with card payments on).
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
- **Live code: the full-window workspace (since 2026-12-16; chat v2 shell the same day; web app and desktop app; the separate Chat tab is gone):** the **Live code** tab opens a workspace over the whole window (the app rail and the build header too). `src/factory/BuildChat.tsx` with `src/factory/chat/` (TopBar, ChatRail, Thread, Composer, VersionMenu, ShareMenu, PublishDialog, PreviewPane, shortcuts.ts, versions.ts); API `GET/POST /jobs/:id/chat…` and `/jobs/:id/chats…`. **Back** (or Esc) closes it and goes back to the tab you came from, with the page as you left it. It opens during a build too: then the right side shows the code and the chat waits.
  - **Layout (wide window):** a 48 px top bar; under it the chat list (its own 264 px column at 1680 px and wider), the chat column (about 30 %, 360–560 px; drag the line, arrow keys move it, double-click resets; remembered in the browser) and the right side, which gets the rest. The chat column and the right side each have a 44 px head.
  - **Top bar:** **Back**, the chat list button (▯, Ctrl+B), the build name (cut with "…", full name on hover), **Match NN%** (or a "Building" dot while it runs), then **Desktop / Phone / Code**, the version button **V5 ▾**, **Share**, **Publish…** (store builds), the full preview button (⤢, Ctrl+\\: hides the chat column) and **⋯** (Keyboard shortcuts). Under 1100 px Share and Publish… move into **⋯** and Desktop / Phone / Code show their icons only.
  - **Version list (V5 ▾):** "Versions", "N chat changes · Spent $X" (desktop app: "AI cost $X"), then newest first: the V badge (lime = current), the name, "Current" / "Undone" / "Older version" / "The theme as built", the time, "Made in “chat name”" for a version from another chat, a View (eye) button, **Roll back · Free**, or a lock with the reason when the build changed those files later. On a phone it is a sheet from the bottom.
  - **Share:** **Copy preview link** ("Opens the draft theme. Works for people who can open this store."; off with "The draft theme is not ready yet.") and **Download theme zip** (off with "The theme zip is not ready yet."). A theme zip build has the zip only.
  - **Publish…:** a dialog, never a one-click publish: "Publish this theme in Shopify", "Manasites does not publish for you. Your current theme stays live until you press Publish in Shopify.", three steps (open your themes, find the draft theme “name”, press Publish there), the note that the chat can no longer change a published theme, **Close** and **Open Themes in Shopify**. A theme zip build has no Publish.
  - **Chat list (chat v2 servers only; an older server shows one chat and no list):** "Chats N", **New chat** (Alt+N; off at the cap with "This build has 50 chats. Delete one to start a new chat."), a search field (6 chats or more, or Ctrl+K: names at once, then the server also searches the messages; "No chat matches “…”."), the chats newest first in **Today / Yesterday / Last 7 days / Older**, each with its time or a lime dot while it runs. The open chat has a line on its left. A row's **⋯**: **Rename** (F2; Enter saves, Esc cancels, at most 60 characters) and **Delete** (Delete key; off while that chat runs, "Stop the run first."). Delete asks first: "Delete this chat?", the name, "The messages and pictures in this chat are deleted. This cannot be undone. Versions it made (V4 and V5) stay in the theme and in the version list." Under 1680 px the list slides in over the chat column (Ctrl+B or the chat title); on a phone it is a sheet from the left.
  - **Chat column head:** the open chat's name (a button that opens the list when the list is not a column), what the chats cost so far ("Spent $X" / "AI cost $X"), and a New chat icon.
  - **Left, the chat (thread and box; agent C's part, see the Thread and Composer files):**
    - Empty: "Ask for a change to this theme." with three steps, chips **From the last check** (up to 3 open differences; a click puts "Fix this: …" in the box), the **V1 · As built** card and the **Theme files** card (**View code**, **Download theme zip**).
    - Your messages: grey bubbles on the right, with the part you pointed at ("Home · Hero", " · phone" when you asked in the Phone view).
    - AI engine replies: a "Changed hw-hero.liquid" row, a short reply, then a version card.
    - **Plan card:** "Plan · nothing changed yet", the plan cost, the steps, the files (a new file says "(new)"), warnings, **Cost: about $X · at most $Y** (desktop app: **AI cost**), **Apply change**, **Change the plan**, **Cancel**. While it applies: "Applying" and the last lines of what the AI engine does; the part being changed glows lime on the page ("· changing now"). Ended plans: "Applied → V3", "Not applied. The files were put back." with "Not charged" (a failed apply is never charged) or the charge.
    - **Version card:** name, **V3**, **Current** (lime) or **Undone** (grey, keeps its number), "Home · 1 file · Cost $0.63 · 4:12 PM", "Checking the page…" or **Match 5 of 7 parts, words 88% → 6 of 7 parts, words 91%**, notes, then **Undo · Free** (the current version, when nothing runs), **Roll back to V3 · Free** (older versions that can be restored), a lock line with the reason for older ones that can't, **View** (shows that version's picture on the right) and **See the code**.
    - **Rollback confirm:** "Roll back to V3?" "V4 and V5 will be undone. Free: no AI is used. This puts back the theme files the chat changed. It does not restore store data or edits made in Shopify’s theme editor." While it uploads: "Putting the files back · free".
    - **Undo rows:** the server's line ("Rolled back to V2. V3 and V4 are undone and stay in the chat."), with **Undo rollback** on the newest rollback of more than one version, or **Redo V5** on the newest single Undo.
    - **The box:** a page chip, the part chip with ×, "Ask for a change…", a growing text box (Enter sends, Shift+Enter is a new line), **+** (Point at a part of the page; From the last check), the line "A plan costs at most $X." (desktop app: "A plan’s AI cost is at most $X."; owner on the web: "Owner account: no credits are used."; with an open plan and new text: "A new request replaces the open plan.") and a round send button (**Plan it**).
    - **Waiting:** before the theme is built and checked, the line "You can ask for changes once the theme is built and checked." and the box is off. While the chat works: "The chat is working on a change. Wait until it is done."
  - **Right side:** **Desktop / Phone:** the page head has a page picker ("Home · 86%"), "Click a part to point at it", **New picture** (free, about a minute; chat v2 servers only) and **Open draft theme** (opens the same page). The frame shows "store · draft theme · not live" and the picture's age ("Picture from 2:32 PM · V5", "From check round N"). The frame keeps its place while the picture loads ("Loading the page picture…") and an old picture stays until the new one is there. Each section is a click area with its name. **View** on an older version shows a lime bar "You are looking at V3. Current is V5." with **Back to current** and **Roll back to V3 · Free**. **Code:** the live code window (below).
  - **Phone (under 840 px):** one pane at a time: the top bar has the back arrow, the build name over the open chat's name (tap: the chat list), **V5 ▾**, **⋯** (Share items, Publish…, Open draft theme), and a **Chat / Page / Code** switch under it. The page head has its own Desktop / Phone switch.
  - **Keys (? shows the list):** Enter sends, Shift+Enter new line, Esc closes the open menu or dialog (else Back), ↑ edits the last request (empty box), / puts the cursor in the box, Alt+N new chat, Ctrl+B chat list, Ctrl+K search chats, Ctrl+\\ chat column, Alt+1 / 2 / 3 Desktop / Phone / Code, F2 rename, Delete delete (asks first). On a Mac: ⌘ for Ctrl. No key applies a plan, publishes or stops a run.
  - **Motion:** the workspace fades and scales in (220 ms) and out (160 ms) on Back and Esc; the page under it does not move or load again. Menus 120 ms in / 90 ms out, dialogs 180 / 120 ms, the chat list slides in 200 ms / out 160 ms, a chat switch fades the thread, a new picture fades in. None with Calm (Settings → Animations off) or reduced motion: everything opens and closes at once.
- **Live code, the code window (19, 89; inside the workspace since 2026-12-16):**
  - A dark code window: a tab with the file path and a "writing" tag; "N new · N lines"; **Pause replay**; a file tree grouped by folder (sections, templates, …) with counts and green "new" dots; code with line numbers.
  - While waiting: "The AI is studying your website before it writes the theme", then "Getting started". Status words such as "Syncing with the store", "Running a check", "Searching the website code".
  - Clicking a file pins it, with **Back to live**. **See the code** on a version opens its file here.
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

**Stepper.** Theme-zip build: one 3-part ruler, **01 Website**, **02 Delivery**, **03 Review & start**. Store build: one 4-part ruler, **01 Website**, **02 Store**, **03 App keys**, **04 Review & start**. The labels switch when the choice on the delivery screen changes. The current part is highlighted; done parts get a check. On a phone only the current part is named ("01 Website 02 03 04") (73p). Done parts of the store screens can be clicked to go back.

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
- **Done:** the card text changes to "This is the home page of the link you gave. Make sure it is the right website." (an upload that runs: "This is the home page made from the files you uploaded. …"). The home-page picture shows with the address underneath and a quiet **Take a new picture** link on the right. (Not in the old screenshots; new pictures: `_deliverables/2026-12-13_overnight-batch/wizard/after-1-*`.)
- **The picture is kept (since 2026-12-13, owner: "No matter how many times I do Next or Back it shouldn't take time to show the screen").** The wizard keeps the run's id and its source (the files or the link) in its draft. Coming back to this screen shows the same picture at once, with no new run. A run that is still going keeps going while the user is on later screens; it stops only on Cancel or when the wizard closes. After a reload the screen asks the server for the kept run. A new run starts only for a new zip, another link, or **Take a new picture** (it sends `fresh: true`). (`src/factory/keptPreview.ts`)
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
- **Locked store (since 2026-12-13).** When the server refuses a start with `422 { error, field: 'storefrontPassword' }` (the store shows a password page and no password was given), the wizard closes the budget pop-up, comes back to this screen, shows the server's reason in red under the field, and puts the cursor in it. The label changes to **Store password (this store needs it)**. Typing clears the reason. Desktop and web.
- Footer: **Cancel**, **← Back** and **Next →**. Back returns to the picture (shown again at once), or to the first screen.

#### 03 App keys: Store connection (79–80, 79b, 79c) — store builds only

**Skipped when a connected store was picked** in 02: Next goes straight to Review.

- Card **"Connect Manasites to your store"** / "Manasites needs the two keys from the app you created for this store in Shopify's Dev Dashboard (your app → Settings). Manasites stores them encrypted and never shows them again."
- Under the card text (desktop and web): **How to get the two keys**. Since 2026-12-13 it shows **one step at a time** (owner: "it shows all 6 instructions at once"; `src/factory/StoreKeysGuide.tsx`, `store-keys-guide.css`):
  - The head says "Step N of 6 · about 3 minutes, once per store" (or "N of 6 done" when no step is open), with a quiet **I already have the keys: skip** on the right.
  - Six numbered lines: **Open the Shopify Dev Dashboard**, **Create an app**, **Give it permissions**, **Install it on your store**, **Copy the two keys**, **Press Test connection**. Only the current step is open; it grows in about 200 ms (no motion with Calm or reduced motion). A ticked step shows a check and opens again on a click.
  - Each open step has its text and a **Done, next step** button (the last one: **Done**), which opens the next step not ticked yet. There is an empty place for a short video per step later; there is no play button now.
  - Step 1 keeps the **dev.shopify.com** link inside its sentence, and the store address in bold.
  - Step 3 shows the whole permission list, wrapped after each comma (nothing cut off), in a box with its own **Copy the list** button. The button says "Copied" only after a real copy; if the browser refuses, the list is selected and the button says to press Ctrl+C (`src/copy-text.ts`).
  - Step 4 has the amber note "Is “Install app” greyed out? The store has no Shopify plan yet. Pick a plan (the $1 starter is enough), then try again."
  - Last line: "Another store you own? Install the same app on it (step 4) and use the same two keys."
  - One left edge: the step text, the notes, the permission box and the last line start where the step titles start. The numbers are centred on the first line of each title.
  - **The key boxes** (Client ID, Client Secret, Test connection) show only from step 5, after the skip, or with a saved store.
  - **Both keys pasted:** the guide folds to one line "All steps done" with **Show the steps**, and the cursor goes to **Test connection**. After the skip the line says "You have the keys: paste them below".
  - The ticks are kept per store in the browser (`manasites-keys-guide`, the last 20 stores). Coming back for the same store shows the one line "All steps done". A new store starts at Step 1 of 6.
- **With connected stores**, a dropdown **Stores you connected before**: "Enter new keys…" or a store. Help: "Pick one and you do not need to paste anything." (79)
- **Client ID**, placeholder "186c0a1b…". With a saved store picked it is disabled and shows the masked ID "••••2a90". Errors: "A Client ID is 32 letters and numbers — check what you pasted." and "Please paste the Client ID." (79c)
- **With a saved store (79):** a box "**Client Secret already saved.** Nothing to paste." (plus "A storefront password is saved with this store too."), with a **Use different keys** button.
- **Otherwise (79b):** a **Client Secret** password field with a show/hide eye (aria "Show secret" / "Hide secret"), placeholder "shpss_…". Errors: "The Client Secret starts with shpss_ — check what you pasted." and "Please paste the Client Secret."
- Button, enabled once the keys look valid: **Test connection**. (The old **Test with a tiny edit** button is gone since 2026-12-13: it wrote to the live theme. Theme write access is read from the granted permissions.)
- Test result box (80): "Connected to "<shop name>" — Manasites is allowed to edit themes", or the error. In the demo: "Local demo: Manasites does not contact Shopify stores here. Connect a real store on the hosted service." Permission badges (✓ granted, ✗ missing, ~ recommended), an "Edit test: …" line, and, when recommended permissions are missing, "The amber permissions are optional but recommended: without them Manasites may not be able to set up menus, pages, or blog posts. You can add them in the Dev Dashboard and reinstall the app."
- After a successful test with typed keys: "**Remember this store.** Next time you will not have to paste the keys again." with a switch (on by default). When on, the store is saved on start.

#### 04 Review & start (81–83, 81p, 86)

Since 2026-12-13 (owner: "looks bland"; `src/factory/ReviewSummary.tsx`, `review-step.css`) this is one card: the picture on the left, one flat list on the right. Pictures: `_deliverables/2026-12-13_overnight-batch/wizard/after-3-*`.

- **Left: the website picture** in a browser frame: three dots and the address (the host, or "Your website’s files" for an upload without a link). It is the picture kept from "Is this your website?". It stays in view while the list scrolls (sticky). On hover it pans slowly down the page (not with Calm or reduced motion).
  - No picture: a clean place-holder "No picture yet" / "The build takes its own pictures as it works."
  - Picture still being taken: "Taking a picture of your home page…" / "It shows here as soon as it is ready."
- **Right:** a small "Ready to build" over the project name, then one row each (label with a small icon on the left, value on the right):
  - **Website**: the host, or "Your website’s files".
  - **Store**: the store address; theme-zip build: "None needed: you get a theme zip".
  - **Pages**: the number, and **see them**, which opens the page names in place (at most 12, then "+N more"; they fade in one by one). From a zip scan that counts pages made from data: "see the N designs". Without pages: "counted when it plans".
  - **Cost** (web only): "About $X" and "at most $Y · you pay only what it uses" (from `GET /api/hosted/quote`); amber when the free credit is below the estimate. Without a quote: "you set the budget next".
  - **Goal**: "92% match" and "up to 5 fix rounds"; with checking off: "No check: you review it yourself".
  - **You get**: store build "A draft theme in your store. Your live theme stays live until you publish."; theme-zip build "A theme zip and a setup pack. Your current theme stays live until you publish."; with auto-publish on (amber) "A new theme in your store, published live when it passes its check."
  - **Check and fix**: "On · quiet check" (or "On · browser check", "Off", plus "· publish when it passes"), with a **Change** button. **The options open inside this row** (Change → Close). They grow in about 200 ms; nothing below jumps; no motion with Calm or reduced motion.
- Under the list: credit alerts ("You have **$X** of free credit. A build needs at least **$1.00**." or "…less than the estimate.") with **Add credits**, and **How it works** (closed): the estimate line, the fix-round cost, "It builds each page, compares it with your website and fixes what differs, then checks again.", "The match counts sections (50%), text (30%) and buttons and links (20%).", and where the theme goes.
- **Widths.** Two columns down to a 640 px card, one column below that (the picture first). On wide screens the review uses more room: the column is up to 1560 px (1800 px on screens 2200 px and wider).
- **The options** (inside the Check and fix row; the old separate **Options** card is gone):
  - **Demo only:** "**Local demo:** checking the result against your website needs a real Shopify store, so it is off here — the build runs on a scripted stand-in for the AI."
  - **Production only** (not in the screenshots):
    - **Check and fix automatically**, a switch, on by default: "After the copy, compare both sites and fix differences until they match. Recommended."
    - When it is on, a choice of how to check: **Quiet automatic check** (recommended) or **Also look at the pages in a browser**.
    - **Publish live when it passes**, a switch, off by default: "Off means the result stays a draft theme for you to review first. Keep it off unless you are sure." Turning it on asks first: "Publish the new theme live automatically?" / "When the build passes its checks, the new theme replaces your store's live theme right away — customers see it immediately, without you reviewing it first. Keep this off if you want to look before it goes live." with **Yes, publish automatically**.
  - **Advanced settings — for developers**, collapsed (83). A "needs attention" badge shows when something in it is invalid.
    - **Section prefix (2-3 chars)**, filled from the name. Errors: "Lowercase, 2-3 chars, starts with a letter." and "Required".
    - **Draft theme name**, default "<name> (Manasites draft)". Error: "Required".
    - Production with checking on: **What to check** ("Layout + clickable things (recommended)", "Layout only", "Clickable things only"), **Maximum fix rounds** (slider 1–10, default 5), **Good enough when the match reaches** (slider 50–100%, default 92%; "Checking stops once the sites match at least this closely.").
- **Footer (since 2026-12-13).** It sticks to the bottom of the window, so it never moves away from the pointer (on a phone it stays in the page). The rights box has its own row; under it **← Back** and **Cancel** (quiet) on the left and the big **Start building** on the right.
- **Steady click (since 2026-12-13, owner: "the button go down and when i click it, it auto clicked the start").** **Start building** reacts only to a full click that starts and ends on it while the page is still: not when the page changed less than 0.4 s before the press (Change, the page list), and not when the button moved under the pointer. Enter and Space always work. (`src/factory/steadyClick.ts`)
- **No sideways jump.** The main scroll area keeps room for its scroll bar (`scrollbar-gutter: stable` on `.glass-main`), so no page moves sideways when it gets taller. This also covers the build page's **Overview / Activity ↔ Live code** switch and its **Show live activity** switch.
- **Rights checkbox** (82): "**I own this website, or have the owner's permission**", with the tooltip "Manasites copies the site's design and content into a Shopify theme. Only build sites you have the rights to." The server refuses builds without it.
- **Start building**, a large button. Disabled until the box is ticked (tooltip "Confirm you have the rights to this site first").
  - Online, it opens the **Cost and budget** pop-up first (since 2026-12-08, `src/hosted/BudgetDialog.tsx`):
    - Title "Cost and budget for this build", and "<name> · <site> → theme zip" (or the store).
    - "Estimate: about **$7**, at most **$14** of credits for 7 pages, from past builds." Without a page count: "…for a typical site of 5 to 8 pages. The build counts the pages when it plans them." Route: `GET /api/hosted/quote` (with the upload id when there is one). With the owner switch "Budget from the estimate" on, this pop-up is skipped: the build holds its "at most".
    - **Budget for this build**: three buttons (the low end, the high end marked "recommended", and a roomy one, rounded to whole dollars, then to $5 above $10) and an **Other** amount field ($1 to $500). It starts on the account's chosen starting budget, else the recommended one.
    - A bar with the estimate shaded in lime and a dot for the budget.
    - "You pay only what the build uses. If it reaches the budget, it pauses and keeps everything. Raise the budget and press Resume to carry on."
    - Below the estimate's "at most" (amber): "This budget is below the estimate’s “at most”, so the build may pause before it finishes."
    - "Free credits **$22.00** → **$7.00** while this build runs. What it does not use comes back when it ends." When the budget is more than the free credit: "Only $X is free, so this run can use up to $X. Add credits to give it the whole budget." and **Add credits**. Under $1 free (red): "You have $X of free credit. A build needs at least $1.00 to start." and **Add credits**; the start button is off.
    - A box, unticked: "Use $15 as my starting budget for new builds".
    - **Back** and **Start build · up to $15**. An error shows in red inside the pop-up.
  - The button creates the build: `POST /api/factory/jobs` with `budgetUsd` (and `rememberBudget`). Credits are checked and it is queued. Its credits are held when it starts, not while it waits.
  - Success: the app goes to Builds, where the new card appears.
  - Failure: a red box **"Could not start the build"** above the footer, with the server's reason (86). For a credits or budget reason it adds **Open Settings →**, and (with card payments on, since 2026-12-06) an **Add credits** form under the box. Reasons include:
    - "Another active job ("<name>") already targets <store>. Two clones writing one store would corrupt it." (this account already has an unfinished build on that store; 86)
    - "<store> already has a build running. Wait for it to finish, or use another store." (another account's build)
    - "New builds are paused for today: the service has reached its daily AI limit. Please try again tomorrow." (or "… for the rest of this month: the service has reached its monthly AI limit.")
    - "That upload is not available any more — upload your project again."
    - not enough free credit.
  - If credits run short between the check and the hold, the build is created as a **Draft**.
- Cancel opens "Throw away what you entered?" / "Everything on these steps is cleared and the saved draft is removed." with **Throw it away** (84). It also stops a website picture that is still being taken.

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

**Purpose.** Credits with their history, and how the app looks. Since 2026-12-08 the **Build engine** card (nothing to set) and the **Budget per build** card are gone: each build gets its own budget in the **Cost and budget** pop-up (section 4.4).

**How you get there.** Rail or tab bar **Settings**, or the credits pill.

**Layout (since 2026-12-13, owner: "too many things shown at once").** The same topic layout as the desktop app's Settings (`src/settings/SettingsLayout.tsx`, styles `settings.css`): a topic list on the left (on screens under about 720 px wide, a row of chips on top), one topic on screen, a 150 ms fade between topics (none with Animations off or reduced motion). Heading: "Settings" / "Your credits, and how Manasites looks." Topics:

- **Credits** (wallet icon, opens first): everything below.
- **General** (sliders icon): **Look** with two choices, **White** ("Ink on white.") and **Dark** ("Light text on onyx."), "Applies at once. The account menu has the same switch."; and **Show animations** (a switch with an "i" tip; "Turn this off if Manasites feels slow or your computer gets hot."). The same two rows as the desktop app's General topic.

No keys, engines, models or AI prices on the web Settings.

**Topic: Credits (41, 62; the screenshots show the card before 2026-12-13).** A head with the wallet icon, "Credits" and one line:

- With card payments on: "Credits pay for builds. Buy more below by card. You choose each build's budget when you start it, and it is charged only what it uses." With them off: "…Ask for more below and Manasites adds them. …"
- Three amounts in one flat row: **BALANCE**, **IN USE BY RUNNING BUILDS** and **FREE TO START BUILDS** (on a phone, three lines with the amount on the right).
- One line (since 2026-12-08): "Starting budget for new builds: **$10.00**. You change it when you start a build: tick "Use as my starting budget" in the budget pop-up." New accounts start at $10 (a server setting).
- **Add credits** (since 2026-12-05; only when the Cloud has a Stripe key, `GET /api/hosted/topups`):
  - Preset buttons **$25**, **$50**, **$100**, **$250** (the chosen one is filled).
  - Field **Or any amount (USD)**: whole dollars from $10 to $1,000. Errors: "Type an amount in dollars.", "Use whole dollars.", "From $10.00 to $1000.00."
  - An unticked box: "Make these credits usable now. I understand that if I cancel within 14 days, I get a refund only for the credits I have not used."
  - **Pay $25.00 by card**: off until the amount is valid and the box is ticked. It opens Stripe's payment page (`POST /api/hosted/topups`).
  - Small print: "You pay on a secure Stripe page, then come back here. One dollar paid gives one dollar of credits; tax may be added where the law asks for it. Credits don't expire, and you can ask for a refund of unused credits within 14 days."
  - Back from Stripe (`?topup=<session>` or `?topup=cancelled`): a toast **"Credits added"** / "$25.00 of credits are on your account now.", **"Payment in progress"**, **"Payment not finished"** or **"Payment cancelled"** / "Nothing was charged." The page then removes `?topup=` from the address.
  - **Save this card for auto-recharge** (since 2026-12-06), an unticked, optional box under the first: "Save this card for auto-recharge. Stripe keeps the card. We charge it only after you turn on auto-recharge in Settings → Credits. You can remove the card there at any time. (Optional.)" Pay does not need it.
  - **Test mode** (Stripe test key, the payment pilot): a sand-coloured note with a flask icon above the presets: "**Test mode: no real money is taken.** Pay with the test card **4242 4242 4242 4242**, any future date and any CVC. Each account can buy up to $50.00 of test credits; you can buy $X more." The presets are **$10** and **$25**, and the most per top-up is $25. Past the limit the form says so and Pay stays off. Screenshots: `_deliverables/2026-12-06_stripe-test-pilot/01`, `02`, `03`.
- **Back to your build** (since 2026-12-06): a top-up started from a build's page or the new-build wizard remembers that page for the tab. Back from Stripe, a banner on top of Settings says "Your build is waiting. Go back to it to start or resume it." with **Back to your build** and **Stay here** (from any other page: "Credits added. Go back to where you were." with **Go back**) (pilot screenshot `14`).
- **Auto-recharge** card (since 2026-12-06; only when card payments are on): a title with an **On**/**Off** badge and "When a build leaves your free credits below the low mark, your saved card pays to bring them up to the refill amount. Builds then don't stop for credits." (test mode adds "Test mode: the test card is charged, no real money.").
  - No saved card: "To use it, add credits once with "Save this card for auto-recharge" ticked."
  - With a card: "Saved card: Visa •••• 4242" and **Remove card** (toast "Card removed" / "Auto-recharge is off."). A card issued in India: "Cards issued in India can't be charged automatically. Add credits by hand instead."
  - **Turn on auto-recharge** (checkbox), **Low mark (USD)** (whole dollars $5–$1,000) and **Refill to (USD)** (at least the low mark + $10, up to $2,000).
  - When it is turned on, or the amounts change while it is on, an unticked consent box shows the full text with the amounts and limits ("I let Manasites charge my saved card when my free credits fall below $10.00 after a build: enough to bring them up to $50.00, at most $25.00 a payment, 2 payments a day and $200.00 a month. …"). **Save** stays off until it is ticked. Toasts: "Auto-recharge is on" / "Auto-recharge is off".
  - After a failure: "Auto-recharge turned off: <reason>." in amber. After any attempt: "Last auto-recharge: $25.00, paid on 12/6/2026." (or "in progress", "did not go through").
  - Routes: `GET` and `PUT /api/hosted/auto-recharge`. Screenshots: pilot `05`–`08`.
- **Billing** card (since 2026-12-06; only once the account has paid by card): "See your invoices, change your card, or cancel a desktop plan on a secure Stripe page. You come back here after." (test mode adds "Test mode: the page shows test payments only.") and **Manage billing** (opens Stripe's customer portal; `POST /api/hosted/billing-portal`). Desktop-plan subscribers reach it here too, after they sign in to app.manasites.com with the same email.
- **Request credits** (only when card payments are off): amount and note; one open request at a time.
- **Credit history:** the last 30 entries, newest first. Each row has a coin icon and a label, a date in the browser's short format ("11/28/2026"), and a signed amount ("+$15.00" in green, or "−$1.94"). Test credits have a small amber **Test** badge after the label (since 2026-12-06).
  - Labels: "Build: <name>" for build charges. Otherwise the entry's note, or a default: "Welcome credits", "Credits bought", "Credits refunded", "Added by Manasites", "Adjusted by Manasites", "Auto-recharge".
- The credits pill's panel has the same **Add credits** form (narrow layout), opened by its **Add credits** button. Its text adds "A run that fails because of a problem on our side costs nothing."

**Phone (44).** One column; the topics are chips on top, and the three amounts are three lines. In the credit history the date moves under the label, so the label has room (pilot screenshot `07`). After pictures of 2026-12-13: `_deliverables/2026-12-13_overnight-batch/settings-engine/after-web-*.png`.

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

1. **Start, Resume, Retry, Rebuild, or Fix differences:** a **hold** is placed for the build's own budget (else the account's starting budget, for builds made before 2026-12-08) minus what this build was already charged (never more than the free credits). The top bar shows "$X credits · $Y in use", and the free credits drop by the hold (87). "Run check" holds nothing.
2. **While running:** the card shows the coins figure and the Overview shows "**$X** used of the $Y budget · updating live". The figure is the credits already charged for earlier runs plus this run's AI cost × markup, never above the hold.
3. **When the run ends** (done, paused, stopped, failed or blocked): the Cloud **charges the AI cost × markup**, never more than the hold, and **frees the rest**. The pill updates within about 5 s. Settings → Credit history gets a line "Build: <name> −$X". A build that runs several times (pause and resume, rebuild, fix) gets one line per run.
4. **Budget reached:** the AI engine stops at hold ÷ markup. The build becomes "Paused, needs you" with "This build stopped at its budget: what is left is not enough for its next step. Raise this build's budget to carry on." (93). **Raise budget** opens the pop-up as "Raise this build's budget" (buttons: the budget now +$5, +$10 recommended, +$20) and **Resume · up to $X** saves and resumes. Resume holds only "budget − already charged". On a running build the cost meter's **Raise budget** saves only ("This run keeps its budget. The new budget applies when the build resumes…"); route `PUT /api/hosted/jobs/:id/budget`.
5. **Delete:** any open hold is settled first.

---

## 6. Money in the UI

| Concept | Rule | Where it appears |
|---|---|---|
| **Credits** | US dollars, two decimals ("$13.06"); "—" when unknown. Stored per account in the Cloud. | Top bar pill, welcome card, Settings, cards, Overview, wizard review |
| **Balance** | Everything on the account. | Settings "Balance"; pill tooltip |
| **Held / in use** | Credits reserved by running builds. | Pill " · $Y in use"; Settings "In use by running builds" |
| **Free (available)** | Balance − held. **The pill shows this number.** | Pill; Settings "Free to start builds"; welcome card |
| **Build budget** | The most one build may charge, chosen per build in the Cost and budget pop-up (since 2026-12-08). $1–$500. A change applies to the next run that starts. | Cost and budget pop-up; Overview "of the $Y budget" |
| **Starting budget** | What a new build's pop-up starts on when the account ticked "Use as my starting budget"; also the budget of builds made before 2026-12-08. Default $10 for new accounts. | Settings → Credits (one line) |
| **Usable for one build** | The budget, or all the free credit when that is less. A build needs at least $1 of free credit to start. | Wizard review credit line |
| **Hold** | Placed when a run starts: usable amount − already charged for this build. Holds left open by a crashed server expire after 48 h and are not charged. | Not named in the UI; seen as "in use" |
| **Charge** | Real AI cost × **markup**, capped at the hold; the rest is released. | Credit history "Build: <name>"; card cost |
| **Markup** | ×3 by default since 2026-12-05 (`CLOUD_CREDIT_MARKUP`; the admin can change it). Customers no longer see it: the "= up to $X of AI work" help lines were removed on 2026-12-05. | Owner Usage "×3 markup" |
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

10. **The budget-reached box contradicts itself.** (Old wording; since 2026-12-08 the box sends people to the build's own budget pop-up.) Its first line says "what is left is not enough for its next step. Raise "Budget per build"…", and the second line says ""Budget per build" is now $2.00, so $0.59 is left for this build. Press Resume to carry on." although the budget was not raised. The timeline also shows that stop as a red "First build · Failed" round (93).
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
- **No Connections page since 2026-12-13** (owner: "put what is on Connections into the side rail"). Its parts moved: the stores list is the **Stores** rail item (`src/StoresPage.tsx`: one row per store, Store admin, remove; "No stores yet…" + **New build** when empty); the AI account is the rail's AI engine card; the account is the rail's account menu (e-mail, plan, theme, **Sign out of this computer**); **Build folder** (Change) and the **Developer tools** switch (internal copies) are the "This computer" rows in Settings → General (`src/BuildFolderCard.tsx`); the app version is the **version line** at the rail's bottom: "Version 1.0.12 · Up to date" (a click checks), "Checking…", "Check failed" (a click tries again), and in lime "Update to 1.0.13", "Downloading 42%", "Preparing the update", "Restart to update", "Open the installer" (`src/rail/VersionLine.tsx`; it replaces the lime rail row of 2026-12-11). The old address `#settings` opens Stores.
- **Settings (desktop, `#preferences`; since 2026-12-13, owner: "Settings is overwhelming").** No Speed / Quality / Advanced tabs any more. A topic list on the left (chips on top under about 720 px), one topic on screen, a 150 ms fade (none with Animations off). Each topic has a head (its own icon, name, one line, **Reset this section** where it has settings; off while on the defaults), then 1–3 main choices, then the exact values under a closed **Fine-tune** (its summary shows the values, for example "2 at once · 2 pages each · 90s apart"). A hand-set value shows **Custom** instead of a choice. One line of help per option; more in a small "i" tip. Changes wait in a bottom bar "Unsaved changes · **Undo** · **Save settings**"; Look and Animations apply at once. Topics (`src/factory/SettingsPanel.tsx`):
  - **General:** Look (White / Dark), Show animations, and "This computer" (Build folder, Developer tools on internal copies).
  - **AI & speed:** an "AI engine" row (engine and model in use, **Open AI engine**); **How much runs at once**: Steady (1 store, 1 page), Balanced (2 and 2, Recommended), Fastest (3 and 3); Pause when my AI usage limit is reached. Fine-tune: stores at the same time 1–5, pages at once 1–4, wait between starting builds 0–600 s.
  - **Quality:** **Match needed to finish**: Standard (92%, 5 fix rounds, Recommended), Strict (97%, 8), Quick (85%, 3); Stop early if it isn't improving. Fine-tune: the match 50–100%, fix rounds 1–10, smallest improvement 0–20%, and **What the match score looks at**: one bar in three parts that always adds up to 100% (Every section is there / Same words / Buttons and menus work; drag the two handles or use the arrow keys, 5% a step; a legend with the percentages).
  - **Time limits:** Short (first build 2 h, frozen step 10 min), Standard (4 h, 20 min, Recommended), Big sites (8 h, 40 min). Fine-tune: the four limits. Locked values say "Locked: set by an environment variable."
  - **Privacy & storage:** Hide store keys in logs; **Screenshots kept**: Least disk (1), Standard (3), Keep more (10). Fine-tune: 1–20.
  - **System:** System check (Builds folder, AI engine program, Browser tools, each with **Check**; Checking browser; Match check self-test) and a closed **Developer options** (extra allowed commands).
  - **Danger zone:** Stop all builds, Cancel waiting builds, Reset all settings (each asks first).
  - Gone from Settings: the store bot's "Store setup (AI helper)" model (the bot is gone since 2026-12-11), and "Which AI does the work", the build engine and "Budget per build" (now on the AI engine page).
- **AI engine page (desktop, `#engine`; since 2026-12-13, owner: "no pop-up at all … make a separate page").** The rail's **AI engine** item (and the phone's More → AI engine) opens it like any page; there is no AI engine pop-up any more. `#engine/<part>` opens a part (`#engine/budget`: the build page's "Raise Budget per build" link). Heading "AI engine" / "Which AI builds your themes, how it signs in, and what it has used." (`src/engine/EnginePage.tsx`, styles `engine.css`).
  - **Status card:** "ENGINE IN USE", the engine's name (**Claude Code** or **Manasites Engine**) with **Connected** (green), **Not connected** (red), **Paused: limit reached** (amber) or "Status unknown"; one line with the account or key in use ("Signed in as <e-mail> · <plan> plan", "API key ••••1234", "Not signed in yet.", "No API key yet. Add one under Sign-in & keys."); one main button: **Sign in**, **Add API key** (opens the key form), **Try again** or **See usage**.
  - A small section list that stays on screen while the page scrolls (chips on top on narrow screens) and follows the scrolling: **Engine · Sign-in & keys · Models · Budget · Usage**.
  - **Engine:** "Which engine runs your builds": Claude Code ("Runs on your own AI plan. You sign in with your account.", Default) or Manasites Engine ("Pay per use with an API key, with a cap per build."); saves at once. A closed "Other AI providers" lists the coming engines.
  - **Sign-in & keys:** the Claude Code sign-in row (Switch, Sign out with an inline "Sign out of Claude Code on this computer? …" confirm, or Sign in) and the Anthropic API key row (Add key / Replace / Remove; the key is checked first and never shown again in full). A closed "Other providers" holds the other sign-ins and keys.
  - **Models:** "Which AI does the work": Best quality (Opus, Default), Balanced (Sonnet), Fastest (Haiku); saves at once.
  - **Budget** (Manasites Engine only): "Budget per build": $10, $25 (Default), $50; Fine-tune: a slider $1–$200 with Save.
  - **Usage:** Tokens / AI time / Est. cost, and 7 days / 30 days; **CSV**; four totals (Tokens, AI time, Est. cost, Sessions with the number of builds); a per-day column chart (one axis, a readout on hover or keyboard focus, today's label in bold, a hidden table for screen readers); **By build** and **By model** tables; a usage-limit note ("Usage limit hit 2 h ago. The AI engine said it resets 5pm. Waiting builds pause until then."); "These numbers count only Manasites' own use. Your plan's full allowance is in your AI engine account. Costs are estimates at list prices." Empty: "No usage yet" / "After your next build you'll see tokens, AI time and cost here, day by day."
  - Wording: the page says "AI engine"; a provider's name shows only as a name (the "Claude Code" engine, the sign-in and key rows).
  - Pictures (before and after): `_deliverables/2026-12-13_overnight-batch/settings-engine/`.
- **Terminal** and **Browser** panes, and **developer mode** (Log and Reports tabs; "Compare side by side" and "Terminal in project" panel actions).
- **AI engine** item in the rail (opens the AI engine page above; a dot shows the state, and a word only for a problem: "Not connected", "Paused") and the **onboarding gate** (AI connection plus workspace folder picker).
- **Server-health pill** in the top bar and the **intro splash**.
- **Global queue controls** (Pause queue / Resume queue, and the queue-paused banner).
- **No store bot since 2026-12-11** (owner: "completely remove the bot part"): the desktop New build goes Website → Store → App keys → Review & start, like the web. The "How should the Shopify store be set up?" choice, "Ready to go", the "Setting up <store>" screen, the key-fetching bots, the "Keys collected!" screen, the Manasites browser (Settings → Accounts, Connections → "Shopify sign-in") and the home feed of the setup are gone. The keys screen (desktop and web) shows **How to get the two keys**: six steps in Shopify's Dev Dashboard, a "Copy the list" button for the access scopes, and two notes ("Install app" greyed out = no plan; another store you own = the same app and keys) (`src/factory/StoreKeysGuide.tsx`). The store admin opens in the user's own browser. Pictures: `_deliverables/2026-12-11_store-bot-removed/`.
- **Local folder inputs** ("The project is already a folder on this computer", "Website source folder (optional)") and the local project preview that runs the project.
- **"Show me the window while it checks"** and **"Check in my own Chrome"** with its one-time setup; the "One-time download needed" checking-browser install.
- **Open project folder** (panel … menu) and **website thumbnails** on build cards.
- **Fix-round cost estimates** in the Fix differences menu, and the operator's engine usage screens.
- The **"Watch how it works"** video button in the wizard heading.
- The **Claude Code** build engine choice (the web always uses the Manasites AI engine).

## Appendix B: landing page sections

`site/index.html`: branded **Manasites**, title "Manasites: turn your website into a Shopify theme". Every "Sign in", "Start building" and "Buy" link goes to the web app or the checkout. (Not re-checked on 2026-11-28; see the site itself for the current copy.)

1. **Top nav:** links to How it works, What you get, Pricing and FAQ; **Sign in** and **Start building**. On a phone the links collapse into a menu.
2. **Hero:** "Your website, rebuilt as a *Shopify theme*." with **Start building** and "See pricing", a note that sign-in needs no password, and an illustration of a page broken into numbered sections next to a draft theme's section list.
3. **How it works:** "Show it your website", "Connect your Shopify store", "Press start, then review".
4. **What you get:** sections and blocks you can edit; pages, menus, blog and products; checked against your website; a themes mock-up with the new theme as a draft next to the current one.
5. **Pricing:** one-time credit packs (Starter, Growth, Agency) that never expire, three promises ("Set a limit", "Pay what it uses", "Stopped early?") and a desktop offer. *(This item is older than the current pricing section: Desktop app plans Solo, Studio, Agency, and Web app sizes with "Price soon".)* **Payment pilot (since 2026-12-06):** while the Cloud has a Stripe **test** key, everyone sees "Card checkout soon" and no buy buttons. A visitor who opens the page with `?pilot=1` (remembered for the browser tab) sees the **Subscribe** buttons and the note "Test mode: no real money is taken. Pay with the test card 4242 4242 4242 4242, any future date and any CVC." Pilot screenshots `10` (public) and `11` (pilot).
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

- The website picture ("Is this your website?" done) and the picture on the review card. Pictures with a mocked run (2026-12-13): `_deliverables/2026-12-13_overnight-batch/wizard/`. The shots 79–83 show the screens before the 2026-12-13 changes (keys guide, Review & start); run `scripts/ui-context/capture.mjs` again to retake them.
- Production-only controls: auto-check, the check choice, auto-publish, the sliders, scope badges and the edit test.
- Results after a real check: a match score, the Differences list, Compare pictures, and Fix differences rounds.
- "Continue with Google", invite-only and closed sign-up modes, a valid invite code.
- Connect automatically (the browser extension).
- The boot error card, the Reconnecting pill and Cloud-outage states.
- "Needs a look", "Failed", "Stopped", "Draft" and "Checked" statuses; the stuck box.
- The start error for missing credits, and the red "A build needs at least $1.00" review line.
- The Usage page with spend limits set; credit-pack ledger lines.

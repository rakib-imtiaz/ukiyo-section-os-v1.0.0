# Manasites / Manasites web app: UI context for a redesign

This document describes the web app as it exists on **2026-10-20**: every page, option, label, message and rule. It is written for a designer (or a design AI) who will redesign the interface. It describes what is there. It does not propose a new design, and it says nothing about colours, fonts or styles on purpose.

- **Source of truth:** the code in `src/hosted/*`, `src/factory/*`, `src/Sidebar.tsx`, `src/App.tsx`, `server/hosted/*` and `server/factory/routes.ts`, plus a walk through the local demo.
- **Screenshots:** `docs/ui-context/` (94 PNGs). Desktop shots are 1440×900; phone shots are 390×844. The full list is in [Appendix C](#appendix-c-screenshot-index).
- **All screenshots come from the local demo.** The demo shows a **Local demo** badge, uses a scripted stand-in for the AI and never contacts Shopify. That is why some controls look disabled or show "Local demo" notes. [What is different in production](#what-differs-between-the-local-demo-and-production) lists each difference.
- Quoted text in `"…"` is the exact on-screen wording. `<name>`, `$X` and similar mark values that change.

---

## Contents

1. [Product in brief](#1-product-in-brief)
2. [App map](#2-app-map)
3. [Global elements](#3-global-elements)
4. [Pages](#4-pages)
   - [4.1 Sign in](#41-sign-in)
   - [4.2 Builds (list)](#42-builds-list)
   - [4.3 Build detail panel](#43-build-detail-panel)
   - [4.4 New build wizard](#44-new-build-wizard)
   - [4.5 Your store](#45-your-store)
   - [4.6 Settings](#46-settings)
   - [4.7 Usage (owner only)](#47-usage-owner-only)
5. [Build lifecycle](#5-build-lifecycle)
6. [Money in the UI](#6-money-in-the-ui)
7. [Current UX problems](#7-current-ux-problems)
8. [Appendix A: desktop-only features hidden on the web](#appendix-a-desktop-only-features-hidden-on-the-web)
9. [Appendix B: landing page sections](#appendix-b-landing-page-sections)
10. [Appendix C: screenshot index](#appendix-c-screenshot-index)

---

## 1. Product in brief

**What it is.** **Manasites** (domain manasites.com, web app at app.manasites.com; formerly ThemeBot, then Vibeport) rebuilds a website made with AI coding tools, such as a React or "vibe-coded" site, as an **editable Shopify theme in the customer's own Shopify store**. A build also sets up pages, menus, blog posts and, when the site shows them, products. The new theme is added as a **draft theme**. The store's current (live) theme stays live until the owner publishes the new one in Shopify. Every screen in the app still says **Manasites**.

**Who uses it.** Founders, store owners and agencies, who are mostly **not developers**. They:

1. sign in with an email code;
2. connect a Shopify store by pasting two keys from a small custom app they create in Shopify's Dev Dashboard;
3. start a build;
4. watch it;
5. review the draft theme and publish it in Shopify.

**How they pay.** With **credits**, which are US dollars. Each build **holds** the account's "Budget per build" from the free credits. The build is charged the **real AI cost × markup** (the markup is ×2 today), and whatever it did not use goes back to the balance. See [Money in the UI](#6-money-in-the-ui).

**The core promise.** "Your website, as a Shopify theme." (sign-in screen), and "Sign in, connect your store, and Manasites builds it."

**Truthfulness rules the UI must keep.** These come from the project rules (`CLAUDE.md`). Some current screens break them; see section 7.

- **No fake testimonials, stats or logos.**
- **Never say "your store is untouched"** or anything like it. A build adds pages, menus, blog posts and products to the store. The correct claim is: **your current theme stays live until you publish the new one.**
- **The store's Client Secret is never shown again** after it is saved, not even to the owner. Only the last 4 characters of the Client ID are ever shown back.
- **Say "AI engine", never "Claude"** in customer-facing UI. (The owner-only Usage page does name models and Anthropic, because it is an internal cost tool.)
- **Every AI call is visible on the owner's Usage page.**
- **Only build sites you have the rights to.** A rights checkbox is required before every build.

---

## 2. App map

### 2.1 Pages and routes

The web app is one page with hash routes. The server runs in "hosted mode" (`THEMEBOT_HOSTED=1`).

| Route | Page | Who sees it | Shown in the sidebar as | Screenshots |
|---|---|---|---|---|
| (signed out, any route) | Sign in | Everyone who is signed out | (no sidebar) | 01–07 |
| `#builds` (the default) | Builds list, plus the build detail panel as an overlay | Every signed-in account | **Builds** | 10–28, 60, 85–98 |
| `#new` | New build wizard | Every signed-in account | **New build** | 70–86 |
| `#store` | Your store | Every signed-in account | **Your store** | 30–37, 61 |
| `#settings` | Settings | Every signed-in account | **Settings** (bottom of the sidebar) | 40–44, 62 |
| `#usage` | Usage | **Owner accounts only**: emails listed in `THEMEBOT_ADMIN_EMAILS` | **Usage** (only for owners) | 50–51 |

Routing rules:

- An unknown hash opens Builds.
- The hash is rewritten in place with `replaceState`, so moving between pages adds no browser-history entries. The browser **Back button leaves the app**; it does not go to the previous page.
- Editing the hash by hand while the app is open does not change the page until a reload.
- The build detail panel has **no URL of its own**. A build cannot be linked to or bookmarked.
- A non-owner who opens `#usage` sees an empty page: the top bar is shown, the main area is blank, and no sidebar item is highlighted (64). The server answers that account's usage request with 404.

### 2.2 Navigation

- **Sidebar, desktop:** a vertical rail on the left. From the top:
  - the brand mark and the word "Manasites";
  - **Builds**, **New build**, **Your store**, and **Usage** for owners only;
  - pinned at the bottom: **Settings** and a **Dark mode** switch.
- **Sidebar, phone (under 900 px wide):** a single horizontal row that scrolls sideways. It shows the brand mark only, and the Dark mode switch loses its label. Usage, Settings and the Dark mode switch sit off-screen to the right, with no hint that the row scrolls (25, 63b).
- **Top bar:** see [3.1](#31-top-bar).
- **In-page links between pages:**
  - Builds empty state "Start a build" → New build.
  - Builds header "New build" → New build.
  - Your store "Start a build" → New build.
  - The credits pill in the top bar → Settings.
  - Wizard help text mentions the "Your store" page, but is not a link.
  - Error messages tell people to go to "Settings", but are not links.

### 2.3 Main user journeys

**A. First visit to a published theme in Shopify**

1. The visitor opens app.manasites.com (from the landing page's "Start building" or "Sign in") and sees **Sign in** (01).
2. They type an email and press **Email me a code**. The screen changes to **Check your email** (03).
3. They type the 6-digit code from the email and press **Sign in**. A new email creates an account at this first sign-in; new accounts may receive "Welcome credits".
4. They land on **Builds**, which is empty (60): "No builds yet" with a **Start a build** button.
5. **Connect the store.** They open **Your store** (61) and follow "How to get the two keys", a 6-step guide:
   - open Shopify's Dev Dashboard;
   - create an app;
   - paste the permissions;
   - release the app;
   - install it on the store;
   - copy the Client ID and Client Secret.

   Then they fill in the store address, paste the keys (by hand, or with **Paste keys**), and press **Test & connect**. Manasites tests the keys with Shopify, saves them encrypted, and shows the toast "Store connected" (36).
6. **New build** (70):
   - step 1 "About your website": a project name, plus a website link and/or a project .zip;
   - step 2 "Is this your website?": Manasites opens the link and shows a picture; they press **Yes, that's my website** (75);
   - step 3 "Your store & start", which has three inner steps: pick the store (78), the store connection (79), and **Review & start** (81). They tick **I own this website, or I have the owner's permission** and press **Start building**.
7. The toast "Build started" appears and they are taken to Builds. The new card shows **Building** (87). The top bar shows the credits being held ("· $5.00 in use").
8. **Watch the build.** They click the card to open the build panel (88): build progress, cost so far, live activity, live code (89), differences and pictures.
9. **Result.** The card turns **Done**. When automatic checking is on, the match score is shown.
10. **Publish in Shopify.** In the panel they press **Themes**, which opens the store's Shopify admin → Themes in a new tab. The draft theme is called "<project name> Clone (dev)" by default. They preview and publish it there. Manasites itself has **no publish button**. The one exception is the optional "Publish live when it passes" switch in the wizard, which is hidden in the demo.

**B. Add credits.** There is **no way to buy credits inside the app**.

- Settings says: "Credits pay for builds. Credit packs come with the Manasites website; until then, Manasites support can add credits to your account."
- The landing page has "Buy Starter / Growth / Agency" buttons that go to the checkout. Packs bought there are credited to the account.
- Owners add credits by hand with an admin command (see `docs/HOSTED.md`).
- In the app, the only effect is a new line in **Settings → Credits** ("Credit pack", "Added by Manasites", …). The balance in the top bar refreshes within about 5 seconds.

**C. Change the budget.** Settings → **Budget per build** → type an amount from $1 to $500 → **Save**. The toast "Saved" appears with "Each build can use up to $X of credits." The new budget applies to the next run that starts.

**D. Delete a build.**

- On Builds, open the card's ⋮ menu → **Delete**. Delete is disabled until the build is finished, cancelled or paused; its tooltip is "Stop the build first".
- A dialog asks: "Delete "<name>"?". It has an optional "Also delete its files from Manasites" checkbox.
- Press **Delete build**. The dialog shows progress steps.
- The card collapses away and the toast reads ""<name>" deleted" (95–98).
- A running build must be stopped first: ⋮ → **Stop** → "Stop build".

**E. Sign out.** **Sign out** in the top bar.

- It ends the session in the Cloud and clears the cookie.
- It clears any unfinished New build draft from the browser, because a shared computer should start clean.
- The app returns to Sign in, with the last email pre-filled.

---

## 3. Global elements

### 3.1 Top bar

The top bar sits at the top of the main area, right-aligned. It **scrolls with the page content but floats over it without a background**, so page text slides underneath the pills (75, 31b). From left to right:

| Element | Shows | Behaviour |
|---|---|---|
| **Local demo** pill | The text "Local demo". Tooltip: "No Shopify store is contacted and the AI is a scripted stand-in". | Only in the local demo. It does nothing when clicked. |
| **Credits pill** (button, aria-label "Credits") | A wallet icon, then **free credits** (`availableUsd`) as "$11.64", then the word "credits". While builds hold credits, it adds " · $5.00 in use" (87). Tooltip: "Balance $X · $Y held by running builds". | Click → **Settings**. Shows "—" if credits are unknown. |
| **Email** pill | The signed-in email. Tooltip: "Signed in". | Hidden below 720 px wide, so not on phones. Long emails are cut with an ellipsis. |
| **Sign out** button | A log-out icon and "Sign out". | See journey E. On a phone it wraps onto its own line under the pills (25). |

### 3.2 Sidebar

See [2.2](#22-navigation).

- The active page is highlighted. On Settings, the Settings item at the bottom is highlighted and no top item is.
- The New build page highlights **New build**.
- The sidebar has no badges, counts or account info.
- In hosted mode the desktop app's AI-account card is not shown.

### 3.3 Page header

Every page except the New build wizard has a large title and a one-line description:

- Builds: "Builds" / "Every store Manasites is building or has built."
- Your store: "Your store" / "The Shopify store Manasites builds your theme in."
- Settings: "Settings" / "How builds run and what they may cost."
- Usage: "Usage" / "Every AI call and what it cost: per build, per customer, per model, plus internal calls."
- The wizard has its own heading instead (see 4.4).

### 3.4 Toasts

- They appear at the **bottom-right**, about 22 rem wide.
- At most 5 are on screen; the oldest drops off.
- Each one disappears **after 5 seconds**, whatever its kind, and has an × button (aria "Dismiss notification").
- There are four kinds: default (info icon), success (check), destructive (cross), warning (triangle).
- Each toast has a bold title and an optional detail line.
- Toasts belong to the page that raised them. **Changing pages removes them.**
- Build status changes raise toasts **only while the Builds or New build page is open**. A build that reaches a final status, or "Paused, needs you", raises "<build name>: <status label>" with the server's status text as detail. Examples: "Golden Crumb Spring: Cancelled / Canceled by user" (96).

### 3.5 Dialogs and panels

- **Confirm dialogs.** A centred card over a dimmed backdrop, with a title, a description, optional extra content and two buttons: **Cancel** and a confirm button, which is red when the action is destructive.
  - Escape or a click on the backdrop cancels, unless the action is already running.
  - While a confirmed action runs, the dialog swaps its text for a **checklist of progress steps** with a moving bar, and locks its buttons. The confirm button then reads "Deleting…" or "Stopping…" (95b, 97b).
- **Side panel ("sheet").** The build detail slides in from the right.
  - On desktop it is about 768 px wide; on a phone it is full width.
  - It has a close × (aria "Close panel"). Escape closes it, and so does a click on the dimmed area.
- **Dropdown menus.** The ⋮ and … buttons open a small list under the button. A click outside or Escape closes it.
- **Video modal.** "Set up your Shopify store & connection" / "All the steps in under two minutes — from signing in to pasting the keys." It contains a 1:44 video, and the × is labelled "Close video" (70b).

### 3.6 Loading, error and offline states

| Situation | What the user sees |
|---|---|
| App boot | A centred spinner on an empty page. |
| App server unreachable at boot | A card: **"Could not reach the Manasites server"** / "The initial session request failed. Retrying automatically with backoff (attempt N)…" with a **Retry now** button. It retries by itself at 2 s, 4 s … up to every 30 s. |
| Account service (Cloud) unreachable | The Sign in screen with an error line: "Manasites can't reach its account service right now. Try again in a moment." (or "Could not reach Manasites."). **This also happens to someone already signed in** when the 5-second account refresh fails, because the server then answers "signed out". |
| Session expired or revoked | Within about 5–15 seconds the app shows Sign in again. There is no message. |
| Builds list fails to load | **No error is shown.** The page shows the empty state "No builds yet", because a failed load looks the same as an empty list. |
| Build detail loading | The panel title says "Loading…" and a grey placeholder block is shown. |
| Builds list loading | Grey placeholder tiles: 4 stat tiles and 4 cards. |
| Settings or Usage loading | A centred spinner. |
| Usage fails to load | A card with the error text. |
| Your store list loading | A spinner inside the "Your stores" card. |

### 3.7 Dark mode

- The **Dark mode** switch is at the bottom of the sidebar (sun or moon icon, label "Dark mode"; on a phone, the switch only).
- It switches the whole app at once with a short animation. The choice is saved in the browser (`localStorage 'factory-theme'`) and kept after sign-out.
- The Sign in page follows the saved choice but has **no switch of its own** (07).
- In light mode the app sits on a large blurred mountain photograph. In dark mode the background is plain dark (23, 24).

### 3.8 Automatic refresh

| What | How often |
|---|---|
| Account, credits and owner flag (the top bar) | Every **5 s** while signed in and the tab is visible. The credits pill moves while builds hold and charge credits. |
| Builds list | Every 3 s. |
| Open build panel (status, rounds) | Every 3 s. |
| Build progress card | Every 3 s while building, every 30 s otherwise. |
| Live activity | Every 3 s while building, every 15 s otherwise. |
| Live code | Every 2.5 s while building, every 15 s otherwise. |
| Pictures | Every 5 s. |
| Usage page | Every 30 s, plus a **Refresh** button. |

Every refresh pauses while the browser tab is hidden. Settings and Your store load once when opened, and refresh after each save.

---

## 4. Pages

### 4.1 Sign in

**Purpose.** Sign in, or create an account, with an emailed 6-digit code. There are no passwords.

**Who and when.** Anyone who is signed out, at any route.

**Layout (desktop, 01).**

- A two-column card.
- **Left:** a decorative crystal image (a different image in dark mode), with the caption **"Your website, as a Shopify theme."** / "Sign in, connect your store, and Manasites builds it."
- **Right:** the Manasites logo ("manasites."), the form, a demo hint, an error line and a footer line.
- On a phone, the image column is hidden and only the form is shown (06).

**Step 1: email (01, 02).**

- Title **"Sign in to Manasites"**. Text: "Enter your email and we'll send you a 6-digit code. New here? The same code creates your account."
- Field **Email**, placeholder "you@company.com". It is focused on load and pre-filled with the last email used in this browser.
- Button **Email me a code**, with a spinner while sending.
- Validation, checked on press: an empty or malformed email shows **"Enter your email address."** (02).
- Server errors appear in the error line:
  - "Enter a valid email address."
  - "Too many attempts. Wait a few minutes and try again." (at most 5 code requests per 15 minutes)
  - "Manasites can't reach its account service right now. Try again in a moment."
- Route: `POST /api/hosted/auth/start`. The answer is always "sent", whatever the email, so the screen never reveals whether an account exists. After 15 codes in a day **no email is sent, but the screen still moves to the code step**.

**Step 2: code (03–05).**

- Title **"Check your email"**. Text: "We sent a 6-digit code to **<email>**. It works for 10 minutes."
- Field **Code**, placeholder "123456". It accepts digits and spaces only, at most 7 characters, uses the numeric keyboard on phones, and supports one-time-code autofill.
- Button **Sign in**.
- Secondary buttons: **Different email** (back to step 1) and **Send a new code** (sends again to the same address).
- Messages:
  - not 6 digits: **"The code is the 6 digits from the email."** (04);
  - wrong code: **"That code isn't right. Check the email and try again."** (05);
  - after 5 wrong tries: "Too many wrong tries. Ask for a new code.";
  - expired: "That code has expired. Ask for a new one.";
  - more than 30 wrong codes in a day: "Too many wrong codes for this email today. Try again tomorrow, or contact support.";
  - inactive account: "This Manasites account is not active."
- Route: `POST /api/hosted/auth/verify`. It sets an httpOnly session cookie that lasts about 30 days.

**Always shown.**

- In the demo only: a hint "Local demo: no email is sent — the code is printed by Manasites Cloud in the terminal running `npm run hosted:dev`."
- An error line with an alert icon.
- The footer: a lock icon and "Your store keys are stored encrypted and never shown again."

**States.** While a request runs, the buttons are disabled and show a spinner. There is no success screen: the app opens on Builds.

**Must keep.**

- The no-password, code-only flow.
- The same code creates an account.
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
  - the primary button **New build**, with a plus icon.

**Stat tiles (10).** Four tiles. Each has an upper-case label, a large number that rolls when it changes, and an icon.

| Tile | Counts builds with status |
|---|---|
| **Building** | Preparing, Building, Checking, Fixing differences |
| **Waiting** | Waiting to start |
| **Done** | Done |
| **Needs you** (the icon turns to a warning colour when the count is above 0) | Needs a look, Paused needs you, Stopped, Failed |

- **Draft, Paused by you, Cancelled and Checked builds are counted in no tile.**
- Clicking a tile filters the list to that group (tooltip "Show only: <label>"). Clicking it again shows all.
- While filtered, a bar reads "Showing N build(s) building / waiting / done / needing you", with **× Show all** (13).
- An empty filter shows "No builds building right now." (or "waiting", "done", "needing you") in a dashed box (14).

**Draft card (85).** It appears when an unfinished New build wizard draft is saved in this browser.

- Text: "Draft in progress — "<name>"" / "You left off on step N of 3. Everything you entered is saved locally."
- Buttons: **Resume where I left off →** and **Discard draft**.
- Known bug: it can say "step 4 of 3".

**Build cards (10, 94).** A grid of 3 columns on wide screens, 2 on medium, 1 on a phone. Each card has:

- **A picture area.** Online there is no website picture: it shows a layout icon and the build name. A **status badge** sits in the top-left, with a live dot while running. A **match ring** (0–100) appears in the top-right once the build has been checked; tooltip "How closely the store matches your website".
- **The name**, with an arrow, and a **⋮ menu** (aria "Actions for <name>").
- **One line of detail**:
  - the server's status text in plain words (for example "Clone complete — checking skipped (auto-checking off)", "Building the theme…", "This build used its whole budget. Raise "Budget per build" in Settings, then press Resume.");
  - or, when there is none, "<website> → <store>.myshopify.com".
  - It is cut to one line.
- **A score bar and a small history line**, only after at least 2 checks.
- **A footer:**
  - progress: "Finished" (Done), "Stopped" (Cancelled, Failed or Stopped), "Round N of M" (while checking/fixing rounds run), otherwise "First build". "First build" is also shown for paused and blocked builds.
  - "Match NN% / 92%", once checked. The first number is highlighted when it reaches the goal. Tooltip: "Stops once the store matches your website this closely: 92%".
  - a coins icon and **the cost so far in credits**, for example "$3.36". Tooltip: "Credits this build has used, of its $5.00 budget — still running".
  - a timer: "Xm so far" while running, else "last run Xm". Tooltip: "Latest run: started <date time>, ended <date time>. Rebuild starts the clock again."

Clicking a card, or pressing Enter on it, opens the [build detail panel](#43-build-detail-panel).

**Card ⋮ menu (11, 87b).** All items are always listed; the unavailable ones are greyed out.

| Item | Enabled when | What it does | Route |
|---|---|---|---|
| Open details | always | Opens the panel | `GET /api/factory/jobs/:id` |
| Rebuild from the start | not running, and status is Done, Needs a look, Failed, Stopped or Cancelled (tooltip "Start a finished or cancelled build again, on the same store") | Starts the build again from step one; **holds credits**; toast "Rebuilding" | `POST /jobs/:id/rebuild` |
| Retry / resume | Paused needs you, Paused by you, Needs a look, Failed or Stopped (tooltip "Available for blocked, paused, exhausted, failed, or aborted jobs") | Re-queues the build to carry on; **holds credits**; toast "Job re-queued" | `POST /jobs/:id/retry` |
| Pause | running or waiting | Stops the build after its current step; toast "Job paused" | `POST /jobs/:id/pause` |
| Stop (red) | any status that is not final | Opens the dialog "Stop "<name>"?" | `POST /jobs/:id/cancel` |
| Delete (red) | final status, or Paused by you (tooltip "Stop the build first") | Opens the dialog "Delete "<name>"?" | `DELETE /jobs/:id` |

**Stop dialog (95).**

- "Stop "<name>"?" / "Manasites stops working on this store. Anything already built on the draft theme is kept, and you can delete the build afterwards."
- Button **Stop build**.
- Progress steps: "Telling Manasites to stop", "Saving what was already built", "Stopped".
- Toast: ""<name>" stopped" / "Anything already built on the draft theme is kept."
- Failure toast: "Could not stop the build".

**Delete dialog (97).**

- "Delete "<name>"?" / "Removes this build and its history from Manasites. Your Shopify store and its draft theme are not touched."
- Checkbox: "Also delete its files from Manasites".
- Button **Delete build**.
- Progress steps: "Stopping anything still running", "Removing the build history", ("Deleting the project folder"), "Tidying up".
- The card collapses, then the toast ""<name>" deleted" appears, with detail "The build and its project folder are gone." or "The build and its history are gone. The project folder is kept."
- Failure toast: "Could not delete the build".
- Before deleting, the server charges whatever the last run still held.

**Empty state (60).**

- A dotted box with an icon. **"No builds yet"** / "Connect your Shopify store, give Manasites your website, and it rebuilds the website as a Shopify theme."
- Big button **Start a build**.
- With a draft saved: "No builds yet — but your draft is ready" / "Resume the draft above to finish setting up your first build.", with the button **Resume draft**.

**Data.**

- Money is shown as "$3.36".
- Durations are "Xm" or "Xh Ym" on cards, but "N min" in the panel.
- Status labels are listed in [section 5](#5-build-lifecycle).

**Phone (25, 63, 63b).**

- The tiles form a 2×2 grid, and cards stack.
- The header button and the status pill wrap.
- The first card starts below the fold.

---

### 4.3 Build detail panel

**Purpose.** Everything about one build: controls, links to the store, progress, cost, match with the website, and live views.

**How you get there.** Click a build card or its "Open details" menu item. It opens over the Builds page.

**Panel header (15).**

- The build name.
- A status pill with an icon: a spinner while running, pause bars when "Paused by you", a check when "Done".
- The match score with one decimal ("92.5%") once checked.
- Close ×.

**1. Action row (big buttons).** Only the buttons that apply are shown. Each locks while its request runs.

| Button | Shown when | What it does | Route |
|---|---|---|---|
| **Start** (primary) | status Draft | Queues the build and holds credits; toast "Build started"; switches to the Live code tab | `POST /jobs/:id/start` |
| **Pause** | running or waiting (tooltip "Pause the build — you can resume it later") | Toast "Build paused" | `POST /jobs/:id/pause` |
| **Resume** (primary) | Paused by you, or Paused needs you (tooltip "Carry on from where it stopped") | Holds credits and continues; toast "Build resumed"; switches to Live code | `POST /jobs/:id/retry` |
| **Retry** (primary) | Needs a look, Failed or Stopped | Same as Resume; toast "Build restarted" | `POST /jobs/:id/retry` |
| **Rebuild** (primary) | not running, and Done, Needs a look, Failed, Stopped, Cancelled or Checked (tooltip "Start this build again from the first step, on the same store") | Opens a confirm dialog (22): "Rebuild "<name>"?" / "Manasites starts this build again from the first step, on the same store with the same connection. The last run's reports are kept in the project folder; its rounds are cleared from this timeline." with the button **Rebuild**. Holds credits; toast "Rebuilding" | `POST /jobs/:id/rebuild` |
| **Cancel** (red outline) | any non-final status (tooltip "Cancel this build") | Confirm (92): "Cancel "<name>"?" / "Manasites stops working on this store. Anything already built on the draft theme is kept, and you can delete the build afterwards." with the button **Cancel build**; toast "Job canceled" | `POST /jobs/:id/cancel` |
| **…** (More actions) | always | Menu with **Open your website** (opens the website link in a new tab; tooltip shows the address) (17) | — |

If an action fails, a toast "<label> failed" carries the server's message. For example, "Build resumed failed" with "This build has used its whole budget ($5.00 of credits). Raise "Budget per build" in Settings, then press Resume."

**2. Store links (a row of 3 tiles).** Each opens a new browser tab.

- **Store · Storefront ↗**: the live storefront, `https://<store>.myshopify.com`. Tooltip "The live store, as shoppers see it". It does **not** open a preview of the draft theme.
- **Environment · Admin**: the store's Shopify admin. Tooltip "The store's Shopify admin, in a new tab".
- **Theme · Themes**: Shopify admin → Themes. Tooltip "The store's themes — the theme Manasites builds shows up here". **This is the only route to preview and publish.**

**3. Build progress card (15, 88, 88b, 90).**

- Title **"Build progress"**, with a status line:
  - while building: "Step N of M: <step>", "Step: <step>", "N of M steps done", "Working through the plan" or "Planning the pages first";
  - when resting: "Every planned section is written — run a check to see how well it matches", "N sections still to write" or "Not planned yet".
- A big percentage, "NN% written". Tooltip: "Share of the planned sections that exist in the theme — not a quality score". It shows "—" before planning. A progress bar sits underneath.
- **Cost line:** "Cost so far **$X** of the $Y budget (credits)", plus " · updating live" while running. Tooltip: "Credits this build has used — you are charged what it actually used".
- Four stat boxes:
  - "N/M pages done";
  - "N/M sections";
  - "N theme files";
  - time: "N min" or "H h M min", with a caption of "About N min left", "Estimating time left…", "All planned sections are built" or "so far" while running, else "last run" / "last run · all built". Tooltip: "Time of the latest run — Rebuild starts the clock again".
- Toggles:
  - **See all N steps (D done)** / **Hide steps**: only for builds that report a step list. Each step is marked "to do", "working on it", "done", "will try again" or "skipped for now".
  - **See all N pages** / **Hide pages**: each page has a done tick or a dot, a small bar, and "built/planned" (88b).
- **Live status** (added 2026-10-27; `live` in GET /jobs/:id/progress, from `server/factory/live-status.ts`). While building, a line under the bar says what the build is doing right now:
  - "Working · N min" or "Working, with N helpers · N min";
  - "Running: <command> · N min" (a check or script the session waits on);
  - "Waiting for N helpers and N background jobs to finish · N min. Nothing for you to do.";
  - desktop only: "Your AI plan’s usage limit is reached. It opens again at <time>. Everything built is kept." (amber);
  - "Nothing has happened for N min and nothing is running. The build may be stuck." (amber; after 10 quiet minutes).
- Notes under the line:
  - "Shopify is limiting how fast the draft theme’s pages can be loaded, so checks run slower for a while. The build waits and retries by itself." (after a Shopify 429);
  - desktop only: "Your AI plan has used N% of its 5-hour / weekly allowance…" (from 85%).
- **See what is running (N)** / **Hide what is running**: each helper (bot icon) or background job (terminal icon), with its latest step and how long it has run. The list opens by itself while waiting on it is all the build does.
- The time estimate ("About N min left") is hidden while the build waits.
- **Stuck box** (after 10 quiet minutes): "You can carry on in the same AI session, from where it stopped — nothing built is lost. Or finish now and keep what is built." Buttons:
  - **Continue where it stopped**: POST /jobs/:id/restart-session. Stops the session and resumes the same AI session with a "carry on" note.
  - **Finish now**.
- **Finish now** also shows:
  - when every planned page is built and the build is only checking ("Every planned page is built. The build is checking its work now — you can finish here and check it yourself later.");
  - on a paused or waiting build with pages built ("N of M pages are built. You can finish the build here and keep what is built, or press Resume to carry on.").

  It asks first: "Finish “<name>” now?". It then marks the build **Done** with "Finished early by you — the build’s last checks didn’t run. Press Run check (free) to see how well it matches." It writes a short final report if the build had not, and keeps everything on the draft theme.
- **Resume** of an interrupted local build (a restart, Pause → Resume, Continue where it stopped) now carries on in the **same AI session** (`claude -p <note> --resume <id>`, id saved in `factory/logs/clone-session.json`). If that session can't be continued, it starts a fresh one. The activity feed says which.

**4. Match card (15).**

- A score ring and **"Match with your website"**. Its status line is one of:
  - "Not checked yet — run a check to see how close it is";
  - "Checking against your website…";
  - the fixing status, for example "… — 4 differences";
  - "Good enough to move forward (goal 92%)";
  - "Goal 92% — N points to go".
- A progress bar.
- Buttons:
  - **Run check** with a "free" tag. Tooltip: "Compare the draft theme with your website — a scripted check, no AI cost". It is enabled only when the build is resting, not draft or queued. In the demo it is disabled, with tooltip "The local demo has no real store to check". Route: `POST /jobs/:id/check`. It **holds no credits**.
  - **Fix differences ▾** menu (18). Before a check it has one disabled item, "Run a check first — fixes work from its report". After a check it offers "1 round", "Up to 3 rounds (recommended)" and "Up to 5 rounds". Tooltips: "One AI round on what the last check found, then check again" and "Check and fix until the goal, at most N rounds". Route: `POST /jobs/:id/fix {rounds}`. It **holds credits**.
  - While checking or fixing, both are replaced by **Stop**, which pauses the run.
- Draft-theme sync line (shown when resting). One of:
  - "N files not on the draft theme yet — upload" (a button; `POST /jobs/:id/sync`);
  - "Draft theme is up to date";
  - an error text. In the demo this reads "Local demo: Manasites does not contact Shopify stores here. Connect a real store on the hosted service."
- Upload prompt, shown when Run check is pressed with files out of date: "**N theme files aren't on the draft theme yet.** A check now would test the old version. Uploads go to the unpublished draft theme only — your live store isn't touched." Buttons: **Upload & check**, **Check anyway**, **Cancel**.
- Upload toasts:
  - "Uploaded N files to the draft theme", plus, if some failed, "N could not be uploaded — see factory/logs/sync.log";
  - "Upload failed".

**5. Problem box.** Shown only for Failed, Paused needs you and Stopped (93).

- First line: the server's status text in plain words, or "The build stopped."
- Second line:
  - For Failed or Stopped: "Press Retry to try again. Anything already built on the draft theme is kept."
  - For Paused needs you, one of:
    - "Manasites couldn't load your website or the store to compare them — one may be down, behind a password, or showing a blank page. Open both in your browser, then press Resume. Nothing built so far is lost."
    - "Your store and everything built so far are kept. Press Resume once this is sorted — the build carries on from the step where it stopped."
    - "The check couldn't run on this computer. Press Resume to try again — if it keeps happening, run the QA self-test in Settings. Nothing built so far is lost." (The QA self-test does not exist on the web.)
    - "Your store and its connection are fine. Press Resume to carry on from where it stopped."

**6. Tabs.** **Activity**, **Live code** (with a live dot while building; tooltip "Building now — watch it live"), **Differences** (with a count badge after a check) and **Pictures**. Activity is selected when the panel opens.

- **Activity (15, 16):**
  - **"Live activity"** with an on/off switch (aria "Show live activity"). The choice is remembered in the browser and is on by default. Description: "Every file the build writes and every step it takes, as it happens." or, when off, "Turned off — switch it on to watch the build work."
  - A dark log box titled **"What the build is doing"**, with "N calls" and filter chips: **Steps** ("Stages, commands and results"), **Network calls** ("Every request Manasites makes"), **Everything** ("Also the raw program output"). It also has a copy button ("Copy the whole log").
  - Each log line shows time (HH:MM:SS), a symbol (▸ step, $ command, ⇄ network, ✓ ok, ✗ error, • info) and the text. It auto-scrolls unless the user scrolls up. Empty texts: "Waiting for the build to write its first files…", "No activity recorded for this build.", or, if the feed can't load, "Live activity is not available yet — it switches on the next time Manasites restarts (restarting now would stop this build). The build keeps working in the meantime."
  - **Timeline of rounds** under the log: a time ("12:54 AM"), an icon, the kind ("First build", "Checked against your website", "Fixed differences"), "round N", a score badge ("92.5%", with "↓" when worse), and a sentence such as "Done", "In progress", "Stopped part-way (paused or Manasites restarted)", "Got worse than the round before" or "Stopped — nothing happened for too long", plus " · N differences". Subscore chips read "presence NN%", "text NN%" and "interaction NN%". Empty: "Nothing has happened yet."
- **Live code (19, 89):**
  - **"Live code"** / "Every theme file the AI writes, typed out as it happens." (while running) or "The theme files this build wrote. Start the build to watch it write live."
  - **Pause replay / Resume replay** while running.
  - A code window: a tab bar showing the file path (or "waiting for the first file…") with a "writing" tag; stats "N new · N lines"; a file tree on the left grouped by folder (sections, templates, …) with counts and "new" dots; and code with line numbers on the right.
  - While waiting: "The AI is studying your website before it writes the theme", then lines such as "Getting started".
  - A "Now <activity>" strip. Clicking a file pins it: "Reading <file>. Back to live".
  - Empty: "No theme files yet." / "Nothing written yet."
- **Differences (20):**
  - Before any check: "No issue reports yet — the QA pass writes `sections-<iter>.json` and `interactions-<iter>.json` after its first comparison."
  - After checks:
    - a "Round N" picker;
    - **By kind / By page** tabs;
    - "N scoring · N informational";
    - filter chips per kind: Missing page, Missing section, Text drift, Extra section, Missing interaction, Wrong target, Dead control, Extra interaction, Coverage gap, Catalog unseeded;
    - issue cards with a kind badge, an optional "informational" badge, the page path, a title and a detail.
  - Clean round: "No differences found in round N — the store matched everything that was checked."
- **Pictures (21):**
  - Before any check: "No screenshots yet — QA captures them after the first comparison pass."
  - After checks:
    - a "Round N" picker;
    - "React (source of truth) vs Shopify (clone), per route and viewport.";
    - per page and viewport: a route label, a desktop/mobile badge, and two pictures side by side, "React · source" and "Shopify · clone" (click to open full size). A missing side shows "Not captured".
    - Others are listed under "Other captures".

**States in the screenshots.**

| State | Screenshots |
|---|---|
| Done | 15–22 |
| Building | 88, 88b, 89 |
| Paused by you | 90 |
| Cancel dialog | 92 |
| Paused, needs you (budget reached) | 93 |
| Dark | 24 |
| Phone | 27, 28, 88p |

**Must keep.** Pause, resume and cancel must never lose work. "Anything already built on the draft theme is kept" is true.

---

### 4.4 New build wizard

**Purpose.** Create a build: the website (a link and/or a project .zip), a confirmation picture, the store, keys, a review, and the rights confirmation.

**How you get there.** Sidebar **New build**, the Builds header **New build**, **Start a build** buttons, or **Resume where I left off**.

**Draft saving.** Everything typed is saved in the browser as the user goes. Store secrets are never saved. Leaving and coming back resumes at the same step. The draft is cleared after a successful start, by **Discard draft**, or by Sign out.

**Page heading (70).**

- **"Build a Shopify store from your website"**
- "Give your project a name and your website, pick the store you connected, and Manasites builds the theme."
- A **Watch how it works 1:44** button, which opens the video modal (70b). It is shown only if the video file exists on the server.

**Outer stepper.** Three numbered steps with connecting lines and "Step N of 3":

1. "About your website"
2. "Is this your website?"
3. "Your store & start"

Steps cannot be clicked. Step 3 contains a **second, inner stepper** (see below), so two steppers are stacked (76, 81p).

#### Step 1: About your website (70–73, 73b, 73c)

- Card **"About your website"** / "Then you pick the store it goes into."
- **Name this project** (store icon), placeholder "Wild & Sacred". It is focused on load. Help: "Any name you like — it names the build and its draft theme." Error: **"Give the project a name."** (fewer than 2 characters).
- **Link to your website (optional)** (globe icon), placeholder "https://my-website.vercel.app". Help: "If the website is already online somewhere, paste its address. Manasites compares its work against it." Error: **"That does not look like a web address — it should start with https://"** (72).
- **Your website's files**, plus " (optional)" once a link is typed. It is a drop zone, "Drop your project .zip here, or click to choose it" / "The zip of your website's source code (the folder your developer or AI tool gave you)."
  - While uploading: "Uploading… NN%" with a bar, then "Unpacking and reading your project…".
  - Success (73b): "**Project received: <name>**" / "Built with Vite + React · 2 pages found (/Home, /About)", with a **Change** button. A warning is appended when the project has no start command: " · This project has no start command, so Manasites will not be able to run it for the preview."
  - Errors:
    - **"Please choose a .zip file (right-click your project folder → Compress / Send to → Compressed folder)."** (73c)
    - "Please upload a .zip file of your project."
    - "The zip could not be read."
    - "The upload failed — check that Manasites is still running."
  - The upload limit online is 200 MB. Route: `POST /api/factory/intake/upload`.
- Under the files: "Manasites uses your project's files while it builds, for a more exact copy. The link is what it compares against."
- When both are missing after pressing Next: **"Add a website link or upload your project files (or both)."** (71)
- Footer: **Cancel** and **Next →**.
  - Cancel with something typed opens "Throw away what you entered?" / "The store name, link, and uploaded project are cleared. You can start again any time." with **Throw it away** (84). It says "store name" although the field is the project name.
  - Next goes to step 2 when a link was given. When only a .zip was given there is nothing to picture, so it **skips straight to step 3**.

#### Step 2: Is this your website? (74, 75)

- Card **"Is this your website?"** / "Manasites is opening the link you gave and taking a picture of the home page, so you can make sure it is the right one."
- **While working (74):**
  - an animated scene of a browser being built;
  - a caption ("Waiting for your website to answer…", "Taking a picture of the home page…") with "Ns so far";
  - stage chips ("Wait for it to answer", "Take a picture", with timings);
  - an orange **Play while you wait** button ("Catch the boxes, dodge the bugs", or "Beat your best: N"), which opens a small catch-the-boxes game over the scene;
  - a "What's happening" log, the same component as Live activity.
- **Done (75):** the home-page picture with the address underneath.
- **Failed:** an error icon, "We could not show your website.", and the reason. Server reasons include:
  - "Manasites can only open websites that are online — not one on your own computer or network."
  - "Manasites could not find <host>. Check the website link."
  - "Give the link to your website first."
- Buttons:
  - **Yes, that's my website** (enabled only when the picture is ready) → step 3;
  - **No, wrong one** → back to step 1, with the toast "No problem" / "Upload the right project (or fix the link) and try again.";
  - on failure, also **Try again** and **Skip this check**.
- Footer: **Cancel**, **← Back** and **Next →**. On this step Next behaves like Skip.
- Route: `POST /api/factory/intake/preview`, then polling. A throw-away browser on the server takes the picture.

#### Step 3: Your store & start

Step 3 holds an **inner stepper** with its own "Step N of 3": "Your store", "Store connection", "Review & start". The outer footer is replaced by the inner one: **Cancel**, **← Back** and **Next →**, or **Start building** on the last inner step. **Back** on the first inner step returns to the picture step, which takes the picture again, or to step 1. Cancel with changes opens "Throw away what you entered?" / "Everything on these steps is cleared and the saved draft is removed." with **Throw it away**.

**3a. Your store (76–78b, 76b).**

- Card **"Which store should the theme go in?"** / "The new theme is added to this store as a draft theme — your live store is not touched."
- If no link was given in step 1, it asks for one here: "You gave Manasites your website's files. For the manual way it also needs the address where the website runs online.", with the field **Link to the website to copy** (placeholder "https://wild-sacred.vercel.app"). Errors: "That does not look like a web address — it should start with https://" and "Please paste the website address." (76b)
- **Your Shopify store**:
  - **With connected stores (76):** a dropdown with "Pick a store…", one row per store ("Golden Crumb demo (golden-crumb-demo.myshopify.com)", or just the domain when it has no name), and "**Another store…**". Help: "The stores you connected on the "Your store" page." Error: **"Pick the store to build in."** (77). Confirmation in green: "Building in golden-crumb-demo.myshopify.com" (78).
  - **"Another store…"** swaps the dropdown for a text field (78b). There is no way back to the list on this screen.
  - **Without stores, or after "Another store…":** a text field, placeholder "wild-sacred.myshopify.com". It accepts the bare name, the .myshopify.com address or an admin URL. Help: "Tip: connect the store once on the "Your store" page and just pick it here next time." (no stores) or "Paste the address from your Shopify admin, or just the store's myshopify.com address." Errors: "Paste the store address — it looks like something.myshopify.com" and "Please paste your store address." Confirmation: "Building in <store>.myshopify.com".
- **Storefront password (optional)**, a password field. Help: "Only needed if visitors need a password to see your store (new stores usually do). Manasites uses it to check its work." When the picked store already has one: "A storefront password is already saved with this store — leave blank to reuse it."

**3b. Store connection (79–80, 79b, 79c).**

- Card **"Connect Manasites to your store"** / "Manasites needs the two keys from the app you created for this store in Shopify's Dev Dashboard (your app → Settings). Manasites stores them encrypted and never shows them again."
- **With connected stores**, a dropdown **Stores you connected before**: "Enter new keys…" or a store ("Pick one and you do not need to paste anything.").
- **Client ID**, placeholder "186c0a1b…". When a saved store is picked, it is disabled and shows the masked ID "••••cdef". Errors: "A Client ID is 32 letters and numbers — check what you pasted." and "Please paste the Client ID."
- **With a saved store (79):** a box "**Client Secret already saved.** Nothing to paste." (plus "A storefront password is saved with this store too."), with a **Use different keys** button.
- **Otherwise (79b, 79c):** a **Client Secret** password field with a show/hide eye (aria "Show secret" / "Hide secret"), placeholder "shpss_…". Errors: "The Client Secret starts with shpss_ — check what you pasted." and "Please paste the Client Secret."
- Buttons, enabled once the keys look valid:
  - **Test connection** (`POST /validate-creds` or `/stores/:id/test`);
  - **Test with a tiny edit**. Tooltip: "Makes a tiny harmless edit on your store and removes it again, to prove Manasites is allowed to edit themes."
- Test result box:
  - "Connected to "<shop name>" — Manasites is allowed to edit themes", or the error. In the demo this is "Local demo: Manasites does not contact Shopify stores here. Connect a real store on the hosted service." (80).
  - Permission badges: ✓ granted, ✗ missing (required), ~ missing (recommended). An "Edit test: …" line.
  - When recommended permissions are missing: "The amber permissions are optional but recommended: without them Manasites may not be able to set up menus, pages, or blog posts. You can add them in the Dev Dashboard and reinstall the app."
- After a successful test with typed keys: "**Remember this store.** Next time you will not have to paste the keys again." with a switch (on by default). When on, the store is saved on start.

**3c. Review & start (81–83, 81p, 86).**

- Card **"Review & start"** / "Everything below is a sensible default. Change it only if you know why."
- **"What will happen"** box:
  - "Manasites copies **<link>** into a new draft theme on **<store>.myshopify.com**."
  - With checking on: "It then compares the two sites (quietly, in the background) and fixes differences, up to **5** rounds, until they match at least **92%**." The parenthesis reads "(also looking at them in its own browser)" for the browser option. With checking off: "Automatic checking is turned off — you review the result yourself."
  - "Your live store is not changed — the result stays a draft theme until you publish it.", or, when auto-publish is on, "**When it passes, the new theme is published live automatically.**"
  - "It can use up to **$5.00** of credits (your "Budget per build") — you are charged only what it actually uses."
- **Demo only:** "**Local demo:** checking the result against your website needs a real Shopify store, so it is off here — the build runs on a scripted stand-in for the AI."
- **Production only** (not in the screenshots):
  - **Check and fix automatically**, a switch, on by default: "After the copy, compare both sites and fix differences until they match. Recommended."
  - When it is on, **"How should Manasites check its work?"** asks the user to choose between two cards:
    - **Quiet automatic check** (Recommended): "Runs in the background with its own hidden browser. Nothing to install, nothing to sign in to."
    - **Also look at the pages in a browser**: "Manasites Engine opens the pages in its own browser and looks at them like a person would. Slower; nothing to set up."
  - **Publish live when it passes**, a switch, off by default: "Off means the result stays a draft theme for you to review first. Keep it off unless you are sure." Turning it on asks first: "Publish the new theme live automatically?" / "When the build passes its checks, the new theme replaces your store's live theme right away — customers see it immediately, without you reviewing it first. Keep this off if you want to look before it goes live." with **Yes, publish automatically**. The server refuses auto-publish without checking.
- **Advanced settings — for developers**, collapsed (83). It shows a "needs attention" badge when something in it is invalid.
  - **Section prefix (2-3 chars)**, filled from the name. Errors: "Lowercase, 2-3 chars, starts with a letter." and "Required".
  - **Draft theme name**, default "<name> Clone (dev)". Error: "Required".
  - Production with checking on:
    - **What to check**: "Layout + clickable things (recommended)", "Layout only", "Clickable things only";
    - **Maximum fix rounds**: a slider from 1 to 10, default 5;
    - **Good enough when the match reaches**: a slider from 50% to 100%, default 92%. Help: "Checking stops once the sites match at least this closely."
- **Rights checkbox** (always): "**I own this website, or I have the owner's permission**" / "Manasites copies the site's design and content into a Shopify theme. Only build sites you have the rights to." The server refuses builds without it: "Confirm that you own this website or have the owner's permission before building."
- **Start building**, a large button. It is disabled until the box is ticked (tooltip "Confirm you have the rights to this site first").
  - On press it creates the build: `POST /api/factory/jobs`. Credits are checked first; then the build is prepared, the first run's credits are held, and it is queued.
  - Success: the toast **"Build started"** / ""<name>" begins as soon as a slot is free.", and the app goes to Builds.
  - Failure: the toast **"Could not start the build"** with the server's reason (86), for example:
    - "A build needs up to $50.00 of credits ("Budget per build") and $11.64 is free. Add credits or lower "Budget per build" in Settings."
    - "New builds are paused for today: the service has reached its daily AI limit. Please try again tomorrow." (or "… for the rest of this month: the service has reached its monthly AI limit.")
    - "<store> already has a build running. Wait for it to finish, or use another store."
    - "That upload is not available any more — upload your project again."
    - the link errors above.
  - If credits run short between the check and the hold, the build is created as a **Draft** with the message "Not enough credits — add credits, then press Start."

**Phone (73p, 81p).** The steppers wrap vertically. Together they take about a full screen before the first field.

---

### 4.5 Your store

**Purpose.** Connect the customer's Shopify store by pasting the two keys of a custom app, and manage the connected stores. *(This page was redesigned on 2026-10-20; this is the new version.)*

**Who and when.** Every signed-in account. It is needed before the first build, although the wizard also accepts keys directly.

**Card 1: Connect your store (61, 61b, 30).**

- Description: "Manasites builds the new theme in your store as a draft — your current theme stays live until you publish the new one. A build also adds the pages, menus, blog posts and products your site needs. It works through a small app you create in Shopify's Dev Dashboard (about 3 minutes, once per store)."
- A collapsible **"How to get the two keys"** panel. It is **open by default until the account has a store**, and closed afterwards (30). It has 6 numbered steps:
  1. **Open Shopify's Dev Dashboard**: "Sign in with the Shopify account that owns your store." with a link **dev.shopify.com ↗**.
  2. **Create an app**: "Apps → **Create app** → **Start from Dev Dashboard**. Name it **Manasites**, then Create."
  3. **Give it the permissions it needs**: "In the new version, paste this list into **Access scopes** (the first box). Themes, pages, menus, blog, files and products — what a full rebuild sets up." Button **Copy permissions**, which becomes "Copied — paste it in Shopify" (37). The copied list has 31 permissions.
  4. **Release it**: "Click **Release**, then **Release** again in the box that opens (the version name can stay empty)."
  5. **Install it on your store**: "App **Overview** → **Install app** → pick your store → Install. Install greyed out? The store needs an active plan — a development store works."
  6. **Copy the two keys**: "App → **Settings**: copy the **Client ID**, click **Reveal client secret** and copy the secret. Then paste both below." Then: "Faster: drag [**Grab keys → Manasites**] to your bookmarks bar once. On the app's Settings page, click it — it copies both keys — then press **Paste keys** below." The pill is a draggable bookmarklet (tooltip "Drag me to your bookmarks bar"). Clicking it in the app does nothing.
- Form:
  - **Store address** (store icon), placeholder "wild-sacred.myshopify.com". It accepts the name, the .myshopify.com address or any admin URL. Confirmation in green: "Connecting <store>.myshopify.com" (32). Error: "Paste the store address — it looks like something.myshopify.com".
  - **Paste keys** (outline button), with the note "Fills both keys from what you copied (works with the Grab keys bookmark)." It reads the clipboard and fills whichever keys it finds. Toasts:
    - "Both keys pasted" (31c);
    - "Client ID pasted — the secret is still missing";
    - "Secret pasted — the Client ID is still missing";
    - "No keys found" / "Copy the Client ID and secret from the app's Settings page (or use the Grab keys bookmark), then try again."
    - If the browser blocks clipboard access, a field appears instead (31b): **Paste the copied keys here** (placeholder "Paste here") / "Your browser didn't allow reading the clipboard — paste with Ctrl+V / ⌘V instead." Keys are read as soon as text is pasted.
  - **Client ID** (key icon), placeholder "186c0a1b…". Error: "A Client ID is 32 letters and numbers."
  - **Client Secret** (shield icon), a password field, placeholder "shpss_…". Help: "Stored encrypted. Manasites never shows it again — not even to you." Error: "The Client Secret starts with shpss_".
  - **Storefront password**, a password field. Help: "Needed when your store shows a password page — development stores always do (Online Store → Preferences). Manasites uses it only to check the rebuilt pages." It is not marked optional, but it is not required.
  - **Name (optional)**, placeholder "My store". Help: "How the store shows in your lists."
  - Errors appear only after the first press of Test & connect (31).
  - A test-result box after a test:
    - success: "Connected to "<shop name>" — Manasites can build themes in this store.";
    - failure: the reason, or "The keys did not work.", plus a hint. Missing permissions: "Add the missing permissions in the app (step 3), release a new version (step 4), then test again." Wrong app or not installed: "Check that the app is installed on this store (step 5) and that both keys come from that app's Settings page."
    - Changing any field clears the result.
  - Buttons:
    - **Test & connect** (primary; plug icon; reads "Testing with Shopify…" while testing). It tests first and saves only if the test passes. Routes: `POST /api/factory/validate-creds`, then `POST /api/factory/stores`.
    - **Test only** (outline): tests without saving. Hidden in the demo.
    - Demo note: "Local demo: the keys aren't tested with Shopify." In the demo, saving skips the test.
  - Success: the form clears, the guide closes, and the toast **"Store connected"** / "<store>.myshopify.com is ready for your builds." appears (36).
  - Failure toast: "Could not connect the store" with the reason. For example: "You can connect up to 50 stores.", "The store URL must be a *.myshopify.com domain.", "The Client ID must be a 32-character hex string.", "The Client Secret must start with shpss_." Connecting the same store again replaces its keys.

**Card 2: Your stores (30, 36b).**

- "Pick one of these when you start a build."
- Empty: "No store connected yet."
- One row per store:
  - a link icon and the **name**;
  - "<store>.myshopify.com · Client ID ••••cdef · secret saved", plus " · storefront password saved" when one is saved;
  - a green **Connected** badge (always shown; it is not re-checked);
  - **Test** (tooltip "Checks the keys with Shopify"; `POST /stores/:id/test`), which shows the same result box under the row (33);
  - a trash icon (aria "Remove <store>").
- **Start a build** (outline) → New build. Shown when at least one store exists.

**Remove dialog (34).**

- "Remove <store>.myshopify.com?" / "Manasites forgets this store's keys. Builds that already run keep their own copy; new builds can't use the store until you connect it again."
- Button **Remove store**.
- Toasts: "Store removed" / "Manasites forgot the keys for <store>." or "Could not remove the store".
- Route: `DELETE /api/factory/stores/:id`.

**Must keep.**

- The secret is never shown again; the Client ID only as ••••last4.
- "Your current theme stays live until you publish."
- Test before save in production.

**Phone (35).** One column. The guide makes the page very long.

---

### 4.6 Settings

**Purpose.** The build engine, which is fixed online, the budget per build, and credits with their history.

**How you get there.** Sidebar **Settings**, or the credits pill.

**Card: Build engine (40, 62).**

- "Manasites online always builds with Manasites Engine — our own AI agent. You don't need an AI account of your own; builds are paid with credits."
- A box: "**Manasites Engine**" / "Claude Code is only available in the Manasites desktop app." with a green **In use** badge. There is nothing to change.

**Card: Budget per build (40, 42, 43).**

- "The most one build may use, in credits. A build needs this much free credit to start; it is charged only what it actually uses, and stops (keeping everything it built) if it reaches the budget."
- Field **Budget per build (USD)**: a number from 1 to 500 in steps of 0.5, pre-filled like "5.00".
  - Help: "About $2.50 of AI work at today's rate (×2)." This is the budget ÷ the markup.
  - Error: **"Between $1 and $500.00."** (42).
- **Save** is enabled only when the value is valid and has changed.
  - Toast **"Saved"** / "Each build can use up to $6.00 of credits." (43), or "Could not save" with the reason ("Budget per build must be between $1 and $500.").
  - Route: `PUT /api/hosted/settings`.
- New accounts start at $10 (a server setting).

**Card: Credits (41, 62).**

- "Credits pay for builds. Credit packs come with the Manasites website; until then, Manasites support can add credits to your account."
- Three tiles: **Balance**, **In use by running builds**, and **Free to start builds**.
- **Credit history:** the last 30 entries, newest first. Each row has a coin icon and a label, a date in the browser's short format ("10/20/2026"), and a signed amount ("+$15.00", or "−$3.36").
  - Labels: "Build: <name>" for build charges. Otherwise the entry's note, or a default: "Welcome credits", "Credit pack", "Credit pack refunded", "Added by Manasites", "Adjusted by Manasites".
- **There is no button to add credits.**

**Phone (44).** One column; the three tiles stay side by side.

---

### 4.7 Usage (owner only)

**Purpose.** The owner's view of every AI dollar the service spends: per build, per customer, per model and for internal calls. It also shows what customers were charged, the margin, and the service-wide spend limits.

**Who.** Only accounts listed in `THEMEBOT_ADMIN_EMAILS`. Everyone else gets no sidebar item and a blank page at `#usage`.

**Toolbar (50b).**

- Range buttons **7 days**, **30 days** (the default), **90 days** and **This month**.
- "Updated <Oct 20, 01:34 AM> · UTC days".
- **Refresh**, and **CSV**, a download of every AI call in the range (`GET /api/hosted/admin/usage.csv`).

**Notice.** If the Cloud's charge data is missing: "Charges couldn't be loaded from the account service (<reason>). AI costs below are complete."

**Tiles.**

- **Today (AI cost)** and **This month (AI cost)**: the amount, "N AI calls", and a limit meter showing "$X of $Y limit". The meter warns at 80% and reads "— new builds are paused" at the limit. With no limit it shows "No limit set".
- **Charged to customers**: "N build runs in this range · ×2 markup", plus " · N from before cost tracking" when relevant.
- **Margin**: "NN% of what was charged", or "Charged minus AI cost…".

**AI cost per day (50b).**

- A stacked bar chart: builds and internal calls, one bar per UTC day.
- The legend text reads "$X in this range: builds $Y · internal calls $Z · all time $W".
- Hovering a day shows a tooltip with the day, "Builds $X", "Internal $Y" and "Total $Z · N AI calls". On the far right the tooltip runs past the card edge.
- Empty: "No AI calls in this range yet. Every build, fix round and internal call will show up here."

**Builds table (50-2).**

- "What each build cost in AI, what the customer was charged, and the margin. Newest first."
- Columns: Last activity, Build, Customer, Status (the **raw internal status**, for example "converged"), Runs, AI cost, Charged, Margin, and "Where the AI cost went" (chips per model, such as "opus 5.5 $1.68", and per purpose: Build, Fix round, Store setup, Internal).
- Empty: "No builds in this range."

**By AI model** (calls, input, output and cache-read tokens, cost) and **By customer** (runs, AI cost, charged, margin; header text "Build runs that finished in this range · credits added: signup $75.00") (50-3).

**Internal AI calls**: "AI used outside any customer build (service checks, maintenance). $X in this range." Columns: When, What, Model, Tokens, Cost. Empty: "None in this range."

**Spend limits (50-4).**

- "The most AI cost the whole service may run up per UTC day and per month, across all customers. When a limit is reached, new builds can't start until the next day (month); builds already running finish within their own budget. Leave empty for no limit."
- Fields **Daily limit (USD)** and **Monthly limit (USD)**, placeholder "No limit". Error: "A positive amount, or empty."
- **Save limits** shows the toast "Limits saved" / "Daily $X · monthly none." Route: `PUT /api/hosted/admin/limits`.
- Footnote: "AI cost is worked out from each response's token counts at Anthropic's list prices; the Anthropic console stays the final bill. Set a spend limit on the API key there too."

**Formats.** Costs below one cent show 4 decimals ("$0.0042"). Token counts use thousands separators. Dates look like "Oct 20, 12:54 AM", and chart labels like "Sep 20".

**Phone (51).** The tiles stack and the tables scroll sideways.

---

## 5. Build lifecycle

| Status (internal) | Label shown | Meaning in plain words | In tile | Panel buttons | Card menu enabled |
|---|---|---|---|---|---|
| `draft` | **Draft** | Created but not queued, usually because credits ran short when it was created. The detail text says why. | — | Start, Cancel | Stop |
| `queued` | **Waiting to start** | Waiting for a free slot. Credits are already held. Detail: "Waiting for its turn to start". | Waiting | Pause, Cancel | Pause, Stop |
| `scaffolding` | **Preparing** | Setting up the build's workspace (a few seconds). | Building | Cancel | Stop |
| `cloning` | **Building** | The AI engine is writing the theme. Detail: "Building the theme…". | Building | Pause, Cancel | Pause, Stop |
| `qa_running` | **Checking** | Comparing the draft theme with the website. | Building | Pause, Cancel, (Stop in the match card) | Pause, Stop |
| `fixing` | **Fixing differences** | AI fix rounds on what the last check found. | Building | Pause, Cancel, (Stop) | Pause, Stop |
| `converged` | **Done** | Finished: all planned pages built, and, with checking on, the match goal was reached. | Done | Rebuild | Rebuild from the start, Delete |
| `exhausted` | **Needs a look** | Checking and fixing stopped without reaching the goal: rounds used up, the score stalled, or it got worse twice. The server text is technical, for example "Iterations exhausted at 85.0% (< 92%). Report: …". | Needs you | Retry, Rebuild | Rebuild, Retry / resume, Delete |
| `blocked` | **Paused, needs you** | Stopped and waiting for the user. Causes: the budget was reached, the website or store could not be loaded for a check, several restarts, a service problem. A warning box explains (see 4.3 §5). | Needs you | Resume, Cancel | Retry / resume, Stop |
| `aborted` | **Stopped** | The build refused to continue, for example when the site did not match the expected project. | Needs you | Retry, Rebuild | Rebuild, Retry / resume, Delete |
| `failed` | **Failed** | An error stopped it. Red box: "Press Retry to try again. Anything already built on the draft theme is kept." | Needs you | Retry, Rebuild | Rebuild, Retry / resume, Delete |
| `paused` | **Paused by you** | The user pressed Pause. | — | Resume, Cancel | Retry / resume, Stop, Delete |
| `canceled` | **Cancelled** | The user stopped it. Detail: "Canceled by user". | — | Rebuild | Rebuild, Delete |
| `checked` | **Checked** | Resting after a check or fix that the user started by hand. It has a fresh score; if the user stopped it: "Stopped by you — check not finished". | — | Rebuild, Cancel | Stop (Rebuild is **not** offered in the card menu) |

Final statuses are Done, Needs a look, Stopped, Failed and Cancelled. Delete is allowed only for these and for Paused by you.

**How cost and credits show during and after a build.**

1. **Start, Resume, Retry, Rebuild, or Fix differences:** a **hold** is placed for the "Budget per build" minus what this build was already charged. The top bar shows "$X credits · $Y in use" and the free credits drop by the hold (87). "Run check" holds nothing.
2. **While running:** the card shows the coins figure and the progress card shows "Cost so far $X of the $Y budget (credits) · updating live". The figure is the credits already charged for earlier runs plus this run's AI cost × markup, never above the hold.
3. **When the run ends** (done, paused, cancelled, failed or blocked): the Cloud **charges the AI cost × markup**, never more than the hold, and **frees the rest**. The pill updates within about 5 s. Settings → Credit history gets a line "Build: <name> −$X". A build that runs several times (pause and resume, rebuild, fix) gets one line per run.
4. **Budget reached:** the AI engine stops at hold ÷ markup. The build becomes "Paused, needs you" with "This build used its whole budget. Raise "Budget per build" in Settings, then press Resume." (93). Resume holds only "budget − already charged". When that is nothing, Resume is refused: "This build has used its whole budget ($5.00 of credits). Raise "Budget per build" in Settings, then press Resume."
5. **Delete:** any open hold is settled first.

---

## 6. Money in the UI

| Concept | Rule | Where it appears |
|---|---|---|
| **Credits** | US dollars, two decimals ("$11.64"); "—" when unknown. Stored per account in the Cloud. | Top bar pill, Settings, cards, progress card, wizard review |
| **Balance** | Everything on the account. | Settings "Balance"; pill tooltip |
| **Held / in use** | Credits reserved by running builds. | Pill " · $Y in use"; Settings "In use by running builds" |
| **Free (available)** | Balance − held. **The pill shows this number.** A build needs free ≥ budget to start. | Pill; Settings "Free to start builds" |
| **Budget per build** | The most one build may charge. $1–$500 (input steps of $0.50); default $10 for new accounts. Applies to the next run that starts. | Settings; wizard review "It can use up to $X of credits"; progress card "of the $Y budget" |
| **Hold** | Placed when a run starts: budget − already charged for this build. Refused when the free credits are lower ("A build needs up to $X of credits ("Budget per build") and $Y is free. Add credits or lower "Budget per build" in Settings."). Holds left open by a crashed server expire after 48 h and are not charged. | Not named in the UI; seen as "in use" |
| **Charge** | Real AI cost × **markup**, capped at the hold; the rest is released. | Credit history "Build: <name>"; card cost |
| **Markup** | ×2 by default (`CLOUD_CREDIT_MARKUP`; the admin can change it). **It is shown to customers** in Settings: "About $2.50 of AI work at today's rate (×2)". | Settings help; owner Usage "×2 markup" |
| **AI-engine budget** | Hold ÷ markup in engine dollars. It **appears in the customer's live activity log** as "Build budget: $0.00 of $2.50 used so far." (16, 88), which looks like it contradicts the "$5.00 budget". | Live activity |
| **"Run check"** | Free: a scripted comparison with no AI. | Match card "Run check · free" |
| **Spend limits** | Owner-only daily and monthly AI-cost caps for the whole service. At a limit, new runs are refused: "New builds are paused for today: the service has reached its daily AI limit. Please try again tomorrow." Running builds finish. | Usage page; wizard error toast |
| **Credit sources** | Welcome credits at sign-up (a server setting; $15 in the demo, $0 by default in production), credit packs bought on the landing page (Lemon Squeezy), and credits added by Manasites support. Refunding a pack takes its credits back. | Credit history labels |

---

## 7. Current UX problems

An honest list from the code and the walk-through, roughly by impact. "(NN)" points to a screenshot.

> **Update 2026-10-22:** a polish pass fixed most of this list in the code. The fixed items are 1, 2, 4–12, 14–29 and the text of 13. The screenshots above still show the old screens. The changes that matter for a redesign:
>
> - Online the product is "Manasites". Draft themes are named "<name> (Manasites draft)".
> - The wizard has one stepper: Your website → Your store → Review & start.
> - The build panel's first tab is **Overview** (status, credits, what to do, a "preview and publish" box when done), then the live log.
> - The stat tiles are Building / Waiting / **Finished** / Needs you, and every status counts in one of them.
> - The cancelled status reads "Stopped by you". The actions are Stop, Resume (paused), Retry (ended) and Rebuild.
> - Pages have hash history (`#builds`, `#new`, `#store`, `#settings`, `#usage`), and a build has `#builds/<id>`.
> - On a phone the menu has two rows, with every item visible.
>
> Item 3 is resolved: the permission list no longer includes any storefront customer or checkout access. Still open: 13, a real way to buy credits.

**Truthfulness and naming (rule breaks)**

1. **"Claude" appears in customer UI.**
   - Settings shows "Claude Code is only available in the Manasites desktop app." (40, 62).
   - The live activity of every build starts with "Session started (Manasites Engine · claude-opus-5-5)" (16, 88).
   - The rule is "AI engine", never "Claude".
2. **"Store not touched" wording is still used in several places, although the Your store page was fixed.**
   - Wizard step 3: "your live store is not touched" (76).
   - Review: "Your live store is not changed" (81).
   - The upload prompt: "your live store isn't touched".
   - The Delete dialog: "Your Shopify store and its draft theme are not touched".
   - Builds add pages, menus, blog posts and products, so these claims are wrong. The approved line is: "your current theme stays live until you publish".
3. **Permissions vs. the landing page.**
   - The permission list the store guide copies includes `unauthenticated_*_customers` and `*_checkouts` storefront scopes.
   - The landing FAQ says "It doesn't ask for orders, customers or payments."
   - Worth checking which is true before the redesign repeats either claim.
4. **Brand.** Every screen says Manasites ("THEMEBOT" on Sign in, and "Manasites" in the sidebar, copy and toasts), while the product is now Manasites. The default draft theme name is "<name> Clone (dev)", which customers will see in Shopify.

**New build wizard**

5. **Two stacked steppers.** "Step 3 of 3" and "Step 1 of 3" are shown at the same time (76). On a phone they fill most of the first screen (81p).
6. **A redundant step.** With a saved store picked in "Your store", the next "Store connection" step only shows a disabled, masked Client ID "••••cdef", "Client Secret already saved. Nothing to paste." and two test buttons (79). It is an extra click with nothing to do.
7. **"Optional" link that is in fact required.** Step 1 says "Link to your website (optional)". A zip-only build is then asked for the link again at step 3a, because the server needs a link to compare against (76b).
8. **The heading is wrong for the web.** "Build a Shopify store from your website": it builds a theme in an existing store. The discard text says "The store name…" for what is the project name.
9. **Draft bugs.**
   - The Builds draft card says "You left off on step 4 of 3" (85).
   - **Throw it away** inside step 3 does not remove the draft card: a leftover "Draft in progress" card stayed on Builds (visible behind the dialog in 97b).
10. **"Another store…" is one-way.** Choosing it swaps the store dropdown for a text field, with no way back except Back to the previous step, which takes the website picture again (78b).
11. **Errors appear only as 5-second toasts.** For example, "Could not start the build" when credits are short (86). There is no inline message near Start and no link to Settings or to adding credits.

**Money and status clarity**

12. **The budget story contradicts itself.**
    - After a pause and resume, a build showed "Cost so far $3.98 of the $5.00 budget" and "This build used its whole budget" at once (93).
    - The live log shows engine dollars ("$0.00 of $2.50") next to the credit budget ($5.00).
    - "×2" markup arithmetic is shown to customers in Settings.
13. **There is no way to add credits in the app.** Settings says packs "come with the Manasites website; until then, Manasites support can add credits". The credits pill leads to Settings, which has no action. This is a dead end when credits run out.
14. **Contradictory or doubled messages.**
    - The "Paused, needs you" box says both "This build used its whole budget…" and "Your store and its connection are fine. Press Resume…" (93).
    - A Done build's log ends with "✗ Session ended with an error" (16).
    - Stopping a build raises two toasts, "Golden Crumb Spring: Cancelled / Canceled by user" and ""Golden Crumb Spring" stopped", with two spellings of cancelled (96).
    - The blocked hint can tell web users to "run the QA self-test in Settings", which does not exist online.
15. **The same action has different names in different places.**
    - Card menu "Stop" / "Stop build" vs panel "Cancel" / "Cancel build".
    - "Retry / resume" vs "Resume" / "Retry".
    - "Rebuild from the start" vs "Rebuild".
    - Toasts say "Job re-queued", "Job paused" and "Job canceled", where everything else says "build".
    - Failure toasts read awkwardly, for example "Build resumed failed".
16. **Durations disagree.** The card shows "last run 0m" while the panel shows "1 min" for the same build (10, 15). The blocked card shows "First build · last run 2m".
17. **Stat tiles miss statuses.** Paused, Draft, Cancelled and Checked builds are counted in no tile, so the four numbers don't add up to the number of cards.

**Developer jargon and desktop leftovers in customer screens**

18. **Jargon.**
    - Differences empty state: "the QA pass writes `sections-<iter>.json` and `interactions-<iter>.json`…" (20).
    - Pictures: "QA captures them…" (21).
    - The log: "Writing qa/state/inventory.json".
    - Card detail: "Clone complete — checking skipped (auto-checking off)".
    - "React · source / Shopify · clone", "Section prefix (2-3 chars)".
    - Log filters "Network calls" / "Everything".
    - The upload warning: "see factory/logs/sync.log".
    - Exhausted texts with "Report: <path>".
19. **Desktop wording.**
    - Delete toast: "The build and its project folder are gone." (98).
    - Rebuild dialog: "reports are kept in the project folder" (22).
    - Upload error: "check that Manasites is still running".
    - Zip error: Windows "right-click → Compress / Send to" steps (73c).
    - "no start command, so Manasites will not be able to run it for the preview" (online the project is never run for the preview anyway).
20. **The setup video is for a different flow.** "Watch how it works" opens a desktop/manual setup video ("9 steps · $1/month · about 5 minutes") that doesn't match the 6-step guide on Your store (70b).

**Navigation, layout and phone**

21. **The top bar floats over content.** Scrolled text runs under the transparent pills (75, 31b).
22. **Phone navigation hides items.** The nav is a sideways-scrolling strip. Usage, Settings and Dark mode are off-screen with no hint, and the active page can be scrolled out of view (25, 51, 63b). Sign out sits alone on a second row, and the email is hidden.
23. **No real history or deep links.** Back leaves the app. A build has no URL. Editing the hash does nothing until a reload.
24. **Silent failures.**
    - If the builds list fails to load, it shows "No builds yet".
    - A Cloud hiccup sends signed-in users back to Sign in.
    - A non-owner at `#usage` gets a blank page (64).
    - Toasts vanish after 5 s, even errors, and are lost when changing pages.
25. **No "what next" at the end.** A finished build doesn't say how to preview or publish the draft theme. "Storefront" opens the live store, not a preview of the draft. "Environment · Admin" is an odd label for customers. Publishing happens only in Shopify, through **Themes**.
26. **The "Connected" badge is static.** It stays green even when that store's Test fails (33).
27. **The build panel is crowded and long.** It stacks actions, links, progress, match, the problem box, then four tabs, and the live log takes the first tab. On a phone the content of the first tab starts several screens down (27, 28).
28. **Busy decoration.** A mini-game, animated scenes and live "typing" code compete with the few things a non-developer needs: status, cost, what to do next.
29. **Owner Usage page.** The raw status shows ("converged"). The chart tooltip overflows the card at the right edge (50b).

---

## Appendix A: desktop-only features hidden on the web

These exist in the same code but are switched off when `isHosted()` is true, or are not mounted on the hosted server.

- **Home** screen (fleet overview, journey animation) and **Projects** page (workspace project cards, search, sort, filters).
- **Connections** page (AI account, workspace, developer mode toggle) and the factory **Settings panel** (models, concurrency, timeouts, QA weights, extra permissions, QA self-test).
- **Terminal** and **Browser** panes, and **developer mode** (Log and Reports tabs; "Compare side by side" and "Terminal in project" panel actions).
- **AI-account card** in the sidebar (the desktop's own AI sign-in) and the **onboarding gate** (AI connection plus workspace folder picker).
- **Server-health pill** in the top bar ("All systems normal" / "Could not reach Manasites") and the **intro splash**.
- **Global queue controls** (Pause queue / Resume queue, and the queue-paused banner).
- **"Let Manasites do it"**: creates a new Shopify store and app with a bot in Manasites' own browser (the "How should the Shopify store be set up?" choice, and the "Setting up "<store>"" progress screen with sign-in prompts).
- **Key-fetching bots and setup checklist** in the wizard (Chrome keys card, "Keys collected!" screen, "Remove all keys for <store>?" purge).
- **Local folder inputs** ("The project is already a folder on this computer", "Website source folder (optional)") and the local project preview that runs the project.
- **"Show me the window while it checks"** and **"Check in my own Chrome"** with its one-time Chrome + extension setup; and the "One-time download needed" checking-browser install.
- **Open project folder** (panel … menu), **website thumbnails** on build cards, and the store admin opened in Manasites' own window.
- **Fix-round cost estimates** in the Fix differences menu (from the operator's usage log), and the operator's engine usage screens.
- **Claude Code build engine** choice (the web always uses Manasites Engine).

## Appendix B: landing page sections

`site/index.html`: already branded **Manasites**, title "Manasites: turn your website into a Shopify theme". Every "Sign in", "Start building" and "Buy" link goes to the web app or the checkout.

1. **Top nav:** links to How it works, What you get, Pricing and FAQ; **Sign in** and **Start building**. On a phone the links collapse into a menu.
2. **Hero:**
   - "Your website, rebuilt as a *Shopify theme*."
   - "Paste your site's link and connect your store. Manasites rebuilds every page as sections you can edit, and adds it to your store as a draft. Your current theme stays live until you publish."
   - Buttons **Start building** and "See pricing".
   - A note: "Sign in with your email, no password. You buy credits only when you're ready to build."
   - An illustration: a "goldencrumb.com" page broken into 5 numbered sections next to a "Golden Crumb · Draft theme" section list (Header, Hero, Product cards, Call to action, Footer), captioned "Each part of your page becomes a Shopify section, with its text, images and buttons as settings you can edit."
3. **How it works:** "Three steps, then Manasites does the work." Its steps:
   1. "Show it your website" (a link, a picture check, an optional .zip);
   2. "Connect your Shopify store" (a custom app, two keys, "encrypted and never shown again");
   3. "Press start, then review" (header, footer and pages, compared and fixed over rounds, "A small site takes about an hour", a draft theme to review).
4. **What you get:** "A real Shopify theme, built the way Shopify expects." Three points: "Sections and blocks you can edit", "Your pages, menus and blog come too" (plus products), and "Checked against your website". A themes mock-up shows "Current theme · Live" next to "Golden Crumb · Added by Manasites · Draft" with Preview and Publish: "The new theme waits as a draft next to your current one. Your customers see it only after you press publish."
5. **Pricing:** "Buy credits once. They never expire." A typical small store uses about $20–35 of credits.
   - **Starter:** $39 one-time, $40 credits, about 1–2 builds.
   - **Growth** (Recommended): $99, $110 credits (+$11), about 3–5 builds.
   - **Agency:** $299, $360 credits (+$61), about 10–18 builds.
   - Three promises: "Set a limit", "Pay what it uses", "Stopped early?". Then "Top up whenever you like."
   - A desktop offer: "Manasites Desktop … with your own Claude subscription", $29 a month per computer.
6. **FAQ ("Good to know before you start"):**
   - What do I need?
   - What happens when I click Start building?
   - What can Manasites access in my store?
   - Will it change what my customers see?
   - Which websites can it rebuild?
   - How long does a build take?
   - Is the result an exact copy?
   - Can I edit the theme afterwards?
7. **Final call to action:** "See your website as a Shopify theme." with **Start building**.
8. **Footer:** nav links, the trademark note ("Shopify is a trademark of Shopify Inc. and Claude is a trademark of Anthropic. Manasites is an independent product…"), and a phone dock: "Start building · Credits from $39 · they never expire".

## Appendix C: screenshot index

All files are in `docs/ui-context/`. "D" means desktop 1440×900 and "P" means phone 390×844. All come from the local demo. Accounts: **owner** = owner@themebot.test (has Usage); **new** = newcustomer@themebot.test (a fresh account with $15 of welcome credits).

> Images 87–98 and 88p were taken once, during the single extra demo build. They had to be compressed harder, so **status badges and buttons in them look greyer than on screen**. Layout and text are accurate.

| File | View | What it shows |
|---|---|---|
| [01-signin-email.png](ui-context/01-signin-email.png) | D | Sign in, email step |
| [02-signin-email-error.png](ui-context/02-signin-email-error.png) | D | "Enter your email address." |
| [03-signin-code.png](ui-context/03-signin-code.png) | D | Code step "Check your email" |
| [04-signin-code-error.png](ui-context/04-signin-code-error.png) | D | "The code is the 6 digits from the email." |
| [05-signin-wrong-code.png](ui-context/05-signin-wrong-code.png) | D | "That code isn't right…" |
| [06-phone-signin.png](ui-context/06-phone-signin.png) | P | Sign in on a phone |
| [07-signin-dark.png](ui-context/07-signin-dark.png) | D | Sign in, dark mode |
| [10-builds-list.png](ui-context/10-builds-list.png) | D | Builds with one Done build (owner) |
| [11-builds-card-menu.png](ui-context/11-builds-card-menu.png) | D | Card ⋮ menu (finished build) |
| [13-builds-filter-done.png](ui-context/13-builds-filter-done.png) | D | Filtered by the Done tile |
| [14-builds-filter-empty.png](ui-context/14-builds-filter-empty.png) | D | Filter with no results |
| [15-detail-activity.png](ui-context/15-detail-activity.png) | D | Build panel, Done: actions, links, progress, match |
| [16-detail-activity-scrolled.png](ui-context/16-detail-activity-scrolled.png) | D | Live activity log and timeline |
| [17-detail-more-menu.png](ui-context/17-detail-more-menu.png) | D | "…" menu: Open your website |
| [18-detail-fix-menu.png](ui-context/18-detail-fix-menu.png) | D | Fix differences menu before a check |
| [19-detail-livecode.png](ui-context/19-detail-livecode.png) | D | Live code tab |
| [20-detail-differences.png](ui-context/20-detail-differences.png) | D | Differences tab, empty (jargon text) |
| [21-detail-pictures.png](ui-context/21-detail-pictures.png) | D | Pictures tab, empty |
| [22-detail-rebuild-dialog.png](ui-context/22-detail-rebuild-dialog.png) | D | Rebuild confirm |
| [23-builds-list-dark.png](ui-context/23-builds-list-dark.png) | D | Builds, dark mode |
| [24-detail-dark.png](ui-context/24-detail-dark.png) | D | Build panel, dark mode |
| [25-phone-builds.png](ui-context/25-phone-builds.png) | P | Builds on a phone (nav strip, wrapped top bar) |
| [27-phone-detail.png](ui-context/27-phone-detail.png) | P | Build panel on a phone |
| [28-phone-detail-scrolled.png](ui-context/28-phone-detail-scrolled.png) | P | Build panel on a phone, scrolled |
| [30-store-page.png](ui-context/30-store-page.png) | D | Your store with a saved store (guide collapsed) |
| [31-store-validation.png](ui-context/31-store-validation.png) | D | Field errors after Test & connect |
| [31b-store-paste-fallback.png](ui-context/31b-store-paste-fallback.png) | D | "Paste the copied keys here" fallback |
| [31c-store-keys-pasted.png](ui-context/31c-store-keys-pasted.png) | D | Keys filled, toast "Both keys pasted" |
| [32-store-ready.png](ui-context/32-store-ready.png) | D | Form complete, "Connecting …" confirmation |
| [33-store-test-result.png](ui-context/33-store-test-result.png) | D | Saved store Test result (demo message) |
| [34-store-remove-dialog.png](ui-context/34-store-remove-dialog.png) | D | Remove store confirm |
| [35-phone-store.png](ui-context/35-phone-store.png) | P | Your store on a phone |
| [36-store-connected-toast.png](ui-context/36-store-connected-toast.png) | D | Toast "Store connected" |
| [36b-store-list.png](ui-context/36b-store-list.png) | D | "Your stores" list after connecting |
| [37-store-guide-copied.png](ui-context/37-store-guide-copied.png) | D | Guide open, "Copied — paste it in Shopify" |
| [40-settings.png](ui-context/40-settings.png) | D | Settings: engine and budget (owner) |
| [41-settings-scrolled.png](ui-context/41-settings-scrolled.png) | D | Credits tiles and history |
| [42-settings-budget-error.png](ui-context/42-settings-budget-error.png) | D | Budget error "Between $1 and $500.00." |
| [43-settings-saved-toast.png](ui-context/43-settings-saved-toast.png) | D | Toast "Saved" |
| [44-phone-settings.png](ui-context/44-phone-settings.png) | P | Settings on a phone |
| [50b-usage-tooltip.png](ui-context/50b-usage-tooltip.png) | D | Usage top: range, tiles, chart with tooltip |
| [50-usage-2.png](ui-context/50-usage-2.png) | D | Usage: Builds table |
| [50-usage-3.png](ui-context/50-usage-3.png) | D | Usage: by model, by customer, internal calls |
| [50-usage-4.png](ui-context/50-usage-4.png) | D | Usage: spend limits |
| [51-phone-usage.png](ui-context/51-phone-usage.png) | P | Usage on a phone |
| [60-empty-builds.png](ui-context/60-empty-builds.png) | D | Builds empty state (new; no Usage in the nav) |
| [61-empty-store.png](ui-context/61-empty-store.png) | D | Your store, first visit: guide open |
| [61b-empty-store-form.png](ui-context/61b-empty-store-form.png) | D | Your store, first visit: form and empty list |
| [62-empty-settings.png](ui-context/62-empty-settings.png) | D | Settings for a new account (welcome credits) |
| [63-phone-empty-builds.png](ui-context/63-phone-empty-builds.png) | P | Empty Builds on a phone |
| [63b-phone-nav-scrolled.png](ui-context/63b-phone-nav-scrolled.png) | P | Phone nav strip scrolled to Settings and Dark mode |
| [64-nonowner-usage-blank.png](ui-context/64-nonowner-usage-blank.png) | D | Non-owner at #usage: blank page |
| [70-new-step1-empty.png](ui-context/70-new-step1-empty.png) | D | New build, step 1 empty |
| [70b-new-video-modal.png](ui-context/70b-new-video-modal.png) | D | "Watch how it works" video modal |
| [71-new-step1-errors.png](ui-context/71-new-step1-errors.png) | D | Step 1 errors |
| [72-new-step1-invalid-link.png](ui-context/72-new-step1-invalid-link.png) | D | Invalid link error |
| [73-new-step1-filled.png](ui-context/73-new-step1-filled.png) | D | Step 1 filled |
| [73b-new-step1-zip-received.png](ui-context/73b-new-step1-zip-received.png) | D | Zip uploaded: "Project received" |
| [73c-new-step1-zip-error.png](ui-context/73c-new-step1-zip-error.png) | D | Not-a-zip error |
| [73p-phone-new-step1.png](ui-context/73p-phone-new-step1.png) | P | Step 1 on a phone |
| [74-new-step2-loading.png](ui-context/74-new-step2-loading.png) | D | Step 2 working (scene, Play while you wait) |
| [75-new-step2-preview.png](ui-context/75-new-step2-preview.png) | D | Step 2 picture ready (top bar overlapping) |
| [76-new-step3-store.png](ui-context/76-new-step3-store.png) | D | Step 3a: pick a store (double stepper) |
| [76b-new-step3-no-saved-store.png](ui-context/76b-new-step3-no-saved-store.png) | D | Step 3a, zip-only and no store: link and store fields |
| [77-new-step3-error.png](ui-context/77-new-step3-error.png) | D | "Pick the store to build in." |
| [78-new-step3-picked.png](ui-context/78-new-step3-picked.png) | D | Store picked: "Building in …" |
| [78b-new-step3-another-store.png](ui-context/78b-new-step3-another-store.png) | D | After "Another store…" |
| [79-new-step4-connection.png](ui-context/79-new-step4-connection.png) | D | 3b Store connection with a saved store |
| [79b-new-step4-keys-empty.png](ui-context/79b-new-step4-keys-empty.png) | D | 3b with typed keys (empty) |
| [79c-new-step4-keys-errors.png](ui-context/79c-new-step4-keys-errors.png) | D | 3b key errors |
| [80-new-step4-test.png](ui-context/80-new-step4-test.png) | D | Test connection result (demo) |
| [81-new-step5-review.png](ui-context/81-new-step5-review.png) | D | 3c Review & start |
| [81p-phone-new-review.png](ui-context/81p-phone-new-review.png) | P | Review on a phone (stacked steppers) |
| [82-new-step5-review-bottom.png](ui-context/82-new-step5-review-bottom.png) | D | Rights checkbox and Start building |
| [83-new-advanced-open.png](ui-context/83-new-advanced-open.png) | D | Advanced settings open |
| [84-new-discard-dialog.png](ui-context/84-new-discard-dialog.png) | D | "Throw away what you entered?" |
| [85-builds-draft-card.png](ui-context/85-builds-draft-card.png) | D | Draft card ("step 4 of 3") |
| [86-new-start-insufficient.png](ui-context/86-new-start-insufficient.png) | D | Toast "Could not start the build" (credits) |
| [87-builds-building.png](ui-context/87-builds-building.png) | D | Builds with a running build; pill "in use" |
| [87b-builds-card-menu-running.png](ui-context/87b-builds-card-menu-running.png) | D | Card menu while running |
| [88-detail-building.png](ui-context/88-detail-building.png) | D | Panel while building (progress, cost updating live) |
| [88b-detail-building-pages.png](ui-context/88b-detail-building-pages.png) | D | Progress with the pages list open |
| [88p-phone-detail-building.png](ui-context/88p-phone-detail-building.png) | P | Building panel on a phone |
| [89-detail-building-livecode.png](ui-context/89-detail-building-livecode.png) | D | Live code while building |
| [90-detail-paused.png](ui-context/90-detail-paused.png) | D | Paused by you; toast "Build paused" |
| [92-detail-cancel-dialog.png](ui-context/92-detail-cancel-dialog.png) | D | Cancel build confirm |
| [93-detail-budget-reached.png](ui-context/93-detail-budget-reached.png) | D | Paused, needs you: budget reached |
| [94-builds-needs-you.png](ui-context/94-builds-needs-you.png) | D | Builds with a "Needs you" build |
| [95-builds-stop-dialog.png](ui-context/95-builds-stop-dialog.png) | D | Stop build confirm |
| [95b-builds-stopping-steps.png](ui-context/95b-builds-stopping-steps.png) | D | Stop dialog progress steps |
| [96-builds-stopped-toast.png](ui-context/96-builds-stopped-toast.png) | D | Two toasts after Stop |
| [97-builds-delete-dialog-checked.png](ui-context/97-builds-delete-dialog-checked.png) | D | Delete confirm with "Also delete its files" |
| [97b-builds-deleting-steps.png](ui-context/97b-builds-deleting-steps.png) | D | Delete progress steps (a stale draft card behind) |
| [98-builds-deleted-toast.png](ui-context/98-builds-deleted-toast.png) | D | Toast ""…" deleted" |

### What differs between the local demo and production

| Area | Local demo (the screenshots) | Production |
|---|---|---|
| Top bar and sign in | "Local demo" pill; the sign-in hint about the terminal | Neither is shown |
| Build panel | "Run check" disabled; demo notes in the match card | "Run check", sync status and uploads to the draft theme all work |
| Review step | Shows the demo note | Shows "Check and fix automatically", the check-mode choice and "Publish live when it passes" |
| Store keys | Store tests answer with the demo message, and saving skips the test | "Test only" is shown and saving requires a passing test |
| AI | A scripted stand-in; builds take about 20 seconds | Real builds take about an hour |

### Not captured (documented from code only)

- Production-only controls: auto-check, the check mode, auto-publish, the sliders, scope badges and the edit test.
- Results after a real check: a match score, the Differences list, before/after Pictures, and the Fix differences rounds.
- The boot error card and Cloud-outage states.
- Toast variants for spend limits and duplicate stores.
- "Needs a look", "Failed", "Stopped", "Draft" and "Checked" statuses.
- The Usage page with set spend limits.
- Credit-pack ledger lines.

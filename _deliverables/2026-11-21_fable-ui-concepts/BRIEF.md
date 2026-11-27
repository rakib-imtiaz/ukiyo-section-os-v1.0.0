# Brief: five new interfaces for the Vibeport desktop app

## 1. What you are designing

**Vibeport** is a desktop app for Windows and Mac. Until recently it was called ThemeBot. It turns a website that a customer already has (often a React site built with an AI site builder) into a Shopify theme in the customer's own Shopify store.

How a build works, in plain steps:

1. The customer gives the app the link to their website and connects their Shopify store.
2. The AI engine reads the website and plans its pages and the parts (sections) of each page.
3. The AI engine builds the theme in the store **as a draft**. The current theme stays live.
4. The app checks the draft against the original website and gives a **match score** (%). It does this in rounds and fixes the differences after each round.
5. The customer looks at the result, asks for fixes if needed, and **publishes** the theme only when they are happy.

**Who uses it:**
- freelancers and small agencies who move client sites to Shopify;
- store owners who built a site with an AI tool and now want to sell on Shopify.

It is a paid work tool. People keep it open while builds run, sometimes for an hour. They come back to it to see what happened, what needs them, and what it cost.

**Window size:** a desktop window, mostly 1440×900. It must also work at 1280×800, and wider.

## 2. Your freedom

Everything about the look and the interaction is yours:

- the layout and the navigation pattern;
- the type, colour and space;
- the motion and the 3D.

Nothing in this brief tells you how it should look, and that is on purpose. The only fixed things are the **content** (section 6) and the **rules** (sections 3 and 4).

## 3. What the owner asked for (their words, cleaned up)

- **Fully creative.** "Let it draw its own imagination." Every variant must be an original idea.
- **Do not use the styles that are now everywhere on the internet**, not even as a starting point. This includes:
  - minimalism, brutalism, neumorphism, glassmorphism, claymorphism, skeuomorphism;
  - bento grids, editorial or magazine layouts, Swiss grid;
  - aurora or mesh gradients, a dark dashboard with neon, cyberpunk or HUD, retro, Y2K or vaporwave;
  - the "clean SaaS" look of well-known products. Do not make a reskin of any known product.
- **Use the new 3D tools.** You can use three.js (with WebGPU and TSL), and GLB models that you make yourself.
- **Not too sci-fi.** If an idea makes the app hard to use, drop it. This must stay a professional tool that a business pays for.
- **Do not overdo anything.**
- **Research first.** Search the web for ideas before you design. Record what you looked at and what you took from it.
- **Make 5 variants.** Each variant is a different idea, not the same idea in 5 colour sets.

## 4. Rules

### Isolation: keep your mind free

- Do not load any design skill (for example `frontend-design`, `taste-skill`, `impeccable`, `ui-ux-pro-max`, `design-taste-frontend`, `emil-design-eng`, `apple-design`). These skills push the stock styles that the owner does not want.
- Do not open the current app's code, styles, screenshots or docs. Do not open the landing page or any other project. All the content you need is in this brief.
- You may read anything on the public web for research.

### Files and this computer

- Work only inside this folder: `C:\patrick_workspace\SHOPIFY_APP\themebot-desktop\_deliverables\2026-11-21_fable-ui-concepts\`. Do not change any file outside it.
- Do not download files from the internet: no 3D models, textures, images, font files or packages. Make 3D models in code. You can save them as `.glb` in your folder, for example with `GLTFExporter` from the local three.js.
- Fonts: you may link fonts from Google Fonts with a `<link>` tag.
- three.js r183 is already in `vendor/three/` (`three.module.min.js`; the add-ons are in `vendor/three/addons/`, the same layout as `three/examples/jsm/`). Load it with an import map, for example `"three": "../vendor/three/three.module.min.js"` and `"three/addons/": "../vendor/three/addons/"`.
- Do not run `npm install`, and do not leave servers running. This PC is low on memory. Use one headless browser at a time and close it after each check.
- Do not deploy or publish anything, anywhere.

### Copy and content

- The product name is **Vibeport**.
- Say "AI engine". Do not say "Claude", "Anthropic" or "Claude Code" in the interface. The one exception: the AI engine panel may name each provider in its provider list (Claude, OpenAI, Gemini, Kimi…). Where the inventory says **[say "AI engine"]**, rewrite the copy that way.
- Keep the copy truthful: no fake stats, testimonials, customer logos or reviews.
- Never write "your store is untouched". Write "your current theme stays live until you publish".
- Use the sample data in section 6. Use the existing copy where it is good; you may improve wording if the meaning stays the same.

### Quality

- Every variant must work with the keyboard and must have readable text contrast.
- If the user asks for reduced motion, stop the motion.
- The 3D must never make the app slow or block it. Pause the rendering when it is off screen or the tab is hidden.
- WebGPU may not work in a headless browser. Give the 3D a WebGL fallback (`WebGPURenderer` falls back to WebGL 2 by itself).

## 5. What to deliver (in this folder)

- `RESEARCH.md`: what you searched and read (with links), and the ideas you took. Keep it short.
- `v1/` … `v5/`: one variant each. Each variant has an `index.html` and its own files.
  - It covers **every screen in section 6**, with working navigation. The developer-only screens (Terminal, Browser) and the mini-game can be simple; spend your effort on the customer screens. The user can go between screens, open a build, go through the new-build steps, and open the settings tabs.
  - It uses the sample data. The live parts behave as if live: log lines come in, a running build moves forward.
  - It keeps every feature in the list, including the dark-mode switch. How the dark mode looks is your choice.
  - You may share one content file (for example `shared/data.js` with the sample data) across the variants. Share content only, not styles.
- `index.html` (in this folder): a chooser page that links to the 5 variants with one line about each.
- `README.md`: for each variant, give:
  - its name and the idea in 2–3 sentences;
  - where it uses 3D and why;
  - what came from your research.
- `shots/`: screenshots of every screen of every variant at 1440×900, plus the Home screen of each variant at 1280×800.

**How to view:** run `node serve.mjs` in this folder, then open http://127.0.0.1:5301/. `serve.mjs` is already here. ES modules and `.glb` files do not load from `file://`, so always test through this server. Stop the server when you finish a check.

**Checks (headless):**

```js
import { chromium } from 'file:///C:/patrick_workspace/SHOPIFY_APP/themebot-desktop/node_modules/playwright/index.mjs';
const browser = await chromium.launch({ channel: 'chrome' });
```

Put your check scripts in `_qa/` in this folder. For each variant:

1. Take the screenshots.
2. Read the console. There must be no errors.
3. Look at every screenshot yourself, and fix what is broken or unclear.
4. Do this again until it is right.

**Writing style for `README.md` and `RESEARCH.md`:** short sentences, common words and the active voice.

## 6. Content: every screen, its parts, data and purpose

(The screen inventory follows below. It lists what the app shows and does. It says nothing about the look, on purpose.)

Source: the current desktop app. The brand name is Vibeport everywhere. Quoted copy is the app's current wording.

The code also still says "Claude" in places (the onboarding gate, EngineCard panel, build-engine setting, QA setup). Per brief, the UI must say "AI engine". Those spots are marked **[say "AI engine"]**.

The text of every status word is taken from the code.

---

## 0. Global shell and global elements

### App boot (before the shell renders)
- **Loading:** a loading state with no copy while the session loads.
- **Server unreachable:**
  - Heading: "Can't reach the server".
  - Body: "Check your internet connection. Trying again automatically (attempt N)…"
  - Button: "Retry now".
  - It auto-retries with backoff of 2s, 4s, up to 30s.
- **Gate:** if the AI engine is not connected or no workspace folder is chosen, the app shows the Onboarding gate (section 11) instead of the shell.
- **Online mode:** a hosted flag swaps in a separate hosted app, which is out of scope.

### Sidebar (always present in the shell)
- **Brand name** at the top: "Vibeport".
- **Primary navigation, in order:**
  1. Home
  2. Builds
  3. Projects
  4. Connections
  5. Terminal. Developer mode only, and never in the customer edition.
  6. Browser. Developer mode only, and never in the customer edition.
- **Pinned to the bottom, in order:**
  1. **AI engine card.** A button reading "AI engine" with a status line:
     - "Connected"
     - "Not connected"
     - "Status unknown" when the status call failed
     - "Paused — limit reached" when a usage limit hit in the last 12 hours and nothing has run since
     - Clicking it opens the AI engine panel (section 9).
  2. **Settings.** Opens the factory Settings panel (view `preferences`).
  3. **Dark mode toggle.** A switch labelled "Dark mode".
- **Dark mode behaviour:** the choice is saved on this computer. It changes only on an explicit click.

### Top bar: status pill
This is one pill with role "status".
- Online: "All systems normal"
- Offline: "Could not reach Vibeport"
- Checking: "Checking…"
- Account servers unreachable (desktop build that needs the cloud account): "Can't reach Vibeport — check your internet". Tooltip: "New builds start again as soon as Vibeport is back online."
- Health is polled every 30 seconds and paused while the window is hidden.

### Notices and toasts
- **Notice bar** (shell-level):
  - Shows a single message with a × button.
  - Auto-dismisses after about 5 seconds.
  - Example: "<name> has no Vibeport build yet — opened its folder instead."
  - Other examples: "Could not open <name>." and "<name> — opening its build."
- **Toasts** (inside Builds, New build, Settings):
  - Variants are default, success, warning and destructive.
  - Each has a title and an optional detail line.
  - Default and success last 5 seconds, warning 10 seconds, destructive 12 seconds.
  - At most 5 are shown at once.
  - Automatic toasts fire when a build reaches a final state or "Paused, needs you":
    - Title: "<name>: <status label>", detail: the status detail.
    - Success for Done, warning for Needs a look or Paused, needs you, destructive for Stopped or Failed.
- **Common action toasts:**
  - Title "Build paused", "Build resumed", "Retrying the build", "Build started", "Rebuilding", "Build finished", "Queue paused", "Queue resumed".
  - Failure titles: "Could not pause the build", "Could not start the check", "Could not delete the build" and similar, with the reason as detail.
  - Also "Settings saved" with "They apply straight away.", and "Upload failed".
  - "“<name>” deleted" with detail "The build and its project folder are gone." or "The build and its history are gone. The project folder is kept."
  - "Uploaded N files to the draft theme".

### Confirm modal (shell-level)
- Title, optional body, and two buttons: "Cancel" and a confirm label. The confirm button can be styled as dangerous.
- Escape cancels. Enter confirms.
- Used for:
  - "Log out of the AI account?" Body: "Vibeport will forget its AI connection and return to the start screen. Sign-ins on this computer itself are not affected." Button "Log out".
  - "Switch workspace?" Body: "You will return to the workspace picker. Indexed project summaries stay cached in each folder." Button "Switch".
  - "Remove <store> from Vibeport?" (Connections page).

### Routing and shortcuts
- **Hash routes:** `#home`, `#builds`, `#new`, `#projects`, `#settings` (the Connections page), `#preferences` (the factory Settings panel), `#terminal`, `#browser`.
  - The legacy `#factory` maps to `#builds`.
  - `#builds/<jobId>` deep-links an open build panel.
  - An unknown hash falls back to `#home`.
- **"New" view:** sidebar Builds stays highlighted while on `#new`.
- **Keyboard shortcuts:**
  - Escape closes modals, panels and the usage dialog, and clears the project search.
  - Enter or Escape/Space dismisses the intro splash.
  - Enter confirms in the confirm modal.
  - Cards act as links via Enter.
  - There are no global shortcuts.
- **Intro splash:** see section 12.

---

## 1. Home (`#home`, sidebar "Home")

**Purpose:** answers "what is happening with my stores, and what do I do next?" Builds that need the user come first, then the latest builds with one main action each, then one way to start a new build. It refreshes every 4 seconds.

**Blocks, top to bottom:**
1. **Heading:** "Your stores" with the subline "See what is happening and what needs you."
2. **Error banner**, if builds can't be loaded:
   - "Could not load your builds."
   - "Vibeport is not answering right now. It will keep trying."
   - Button "Retry now".
3. **Loading line:** "Loading your stores…"
4. **First-time empty state**, shown when there are no builds:
   - Card title "Build your first store".
   - Body: "Give Vibeport a website and a name. It creates the Shopify store, connects it, and rebuilds your website as a Shopify theme."
   - Three numbered steps: "Tell us about your store" / "Confirm your website" / "Press Start".
   - Rotating tagline: "Turns any [React site | Lovable app | Bolt project | Kimi page | Next.js site | landing page] into a Shopify store."
   - Button "Build a new store".
   - A video card ("Video guide": "See how Vibeport works" / "From signing in to your first build, step by step. No technical knowledge needed." with length 1:44). It is hidden if the video file is unavailable.
5. **"Needs you" alerts.** One per build whose status is Paused, needs you / Needs a look / Failed / Stopped.
   - Build name plus its status label.
   - One plain sentence from the build's status detail.
   - A single action button (see the status table in section 13).
6. **Latest builds table** (the 5 most recently updated builds):
   - Columns: Name, Store, Status, Match, Round, action.
   - Name is a button that opens that build.
   - Store is the host only, e.g. `pwsmq4-ta.myshopify.com`.
   - Match is a rounded %, or "—".
   - Round reads "Round 4 of 5".
   - The action button label comes from the status.
7. **Live activity panel** ("Vibeport · Live activity"):
   - Header badge "Live" or "Idle".
   - A two-option look setting for this panel (you decide what the two options are).
   - A title line: "Idle", "Building <name>", or "Setting up <store>".
   - A timestamped log of up to 9 lines with levels info/ok/warn/run/dim.
   - **Lines while a build runs:**
     - "Build started for pwsmq4-ta.myshopify.com"
     - "Round 3 checked · 78% match"
     - The current status detail.
     - Status changes "<name> · Checking → Fixing differences".
   - **Lines while a store is being set up:** the setup bot's log, and "Waiting for you — sign in to Shopify in Chrome".
   - **Lines when idle:**
     - "Last build: <name> · Done (2 h ago)"
     - "Best match so far: 94%"
     - "Nothing is running right now"
   - **Lines when no builds exist:** "No builds yet — start one and it shows up here live".
8. **Footer actions** (when builds exist):
   - Primary button "Build a new store".
   - Link "How it works" (video).
   - Link "See all builds" (goes to Builds).
9. **Journey strip** (a decorative explainer, shown only with a caption). Purpose: shows the idea "your website → the engine → your Shopify store". Its three captions are "Your website", "Vibeport", "Your Shopify store". The caption line has three states:
   - Idle: "Give Vibeport a website — it becomes a Shopify store."
   - Running: "Vibeport is turning <name> into a Shopify store right now."
   - Done: "Your website is now a Shopify store."
   - Inside the strip it labels example sections (Hero, Gallery, Pricing, FAQ, Reviews, Team, Contact, Footer) and their files (e.g. `hero.liquid`).

---

## 2. Builds (`#builds`, sidebar "Builds")

**Purpose:** lists every store the engine is building or has built, and lets the user control each one.

**Header:**
- Heading "Builds" with the subline "Every store Vibeport is building or has built."
- Scheduler pill: "N building now" or "Nothing building", plus " · queue paused" when paused.
- Button "Pause queue" / "Resume queue". It is hidden when there are no builds, and in the online app.
- Primary button "Build a new store" ("New build" online).

**Blocks:**
1. **Loading skeletons:** 4 stat tiles and 4 cards.
2. **Queue paused banner:** shows the pause reason or "Queue paused.", with button "Resume queue".
3. **Four filter tiles.** Each is a count, and clicking one filters; clicking again shows all.
   - "Building" counts Preparing, Building, Checking, Fixing differences.
   - "Waiting" counts Waiting to start and Paused by you.
   - "Finished" counts Done, Checked and Stopped by you.
   - "Needs you" counts Draft, Paused-needs-you, Needs a look, Failed and Stopped.
   - When a filter is on, a line reads "Showing N builds building|waiting|finished|needing you" with a "Show all" button.
   - An empty filter shows "No builds <filter> right now."
4. **Draft-in-progress card** (a saved, unfinished new-build wizard):
   - "Draft in progress — “<name>”".
   - "You left off on step N of 3. Everything you entered is saved in this browser."
   - Buttons "Resume where I left off" and "Discard draft".
5. **Empty state:**
   - "No builds yet" (or "No builds yet — but your draft is ready").
   - Description: "Give Vibeport a website and a name. It creates the Shopify store, connects it, and rebuilds your website as a Shopify theme."
   - Button "Build a new store" (or "Resume draft").
6. **Build cards.** Each card shows:
   - A thumbnail picture of the project's home page.
   - A status badge with the status label, with a live marker while building.
   - A match ring (the %) once a score exists.
   - The build name.
   - A subline: the plain status detail, or the fallback "react-host → store-host".
   - A progress bar plus a score sparkline, when there are 2 or more scored rounds.
   - A footer with:
     - **Position:** "Finished" / "Stopped" / "Paused" / "Not started" / "Round 2 of 5" / "First build".
     - **Match:** "Match 94% / 92%" (current / goal).
     - **Credits used:** shown only in the online app, e.g. "$3.20".
     - **Time:** "12 min so far" / "last run 1 h 5 min" / "not run yet".
   - A "⋮" menu with: Open details, Retry (or Resume), Rebuild, Pause, Stop, Delete. Unavailable items are disabled. Delete's tooltip is "Stop the build first" when it can't run.
7. **Confirm dialogs:**
   - **Stop "<name>"?** Body: "Vibeport stops working on this store. Anything already built on the draft theme is kept, and you can delete the build afterwards." Confirm "Stop build".
   - **Rebuild "<name>"?** Body: "Vibeport starts this build again from the first step, on the same store with the same connection. The last run's reports are kept in the project folder; its rounds are cleared from this timeline." Confirm "Rebuild".
   - **Delete "<name>"?**
     - Body: "Removes this build and its history from Vibeport. The draft theme, and the pages, menus and other content the build added, stay in your Shopify store; your current theme stays live until you publish."
     - Checkbox: "Also delete the project folder on this computer".
     - Confirm "Delete build".
     - While deleting, a stepped progress list: "Stopping anything still running" → "Removing the build history" → ("Deleting the project folder") → "Tidying up".
   - Stopping also shows a step list: "Telling Vibeport to stop" → "Saving what was already built" → "Stopped".

---

## 3. Build detail panel (opens over Builds from a card, Home row, Projects card, or `#builds/<id>`)

**Purpose:** one build's status, controls, match score, progress, activity and differences.

**Panel title:** the build name, a status pill (with a paused or running or done marker), and the last score as e.g. "94.0%". It shows "Loading…" while loading.

### Blocks, top to bottom

1. **Action bar.** Buttons appear only when they apply:
   - "Start" (draft only; jumps to the Live code tab).
   - "Pause" (tooltip "Pause the build — you can resume it later").
   - "Resume" for Paused or Paused-needs-you, or "Retry" for Needs a look, Failed or Stopped. Tooltip: "Carry on from where it stopped".
   - "Rebuild" (tooltip "Start this build again from the first step, on the same store").
   - "Stop" (dangerous; tooltip "Stop this build").
   - "More actions" menu: "Open your website", "Open project folder", and in developer mode "Compare side by side" and "Terminal in project".
2. **Three links:**
   - "Store · Storefront": the live storefront.
   - "Shopify · Admin": the store admin, opened in the app's own signed-in window.
   - "Theme · Themes": the store's themes list, where the draft theme shows.
3. **Build progress card:**
   - Title "Build progress". Its subline is one of:
     - "Step 4 of 11: <label>"
     - "Planning the pages first"
     - "Working through the plan"
     - "N sections still to write"
     - "Every planned section is written — run a check to see how well it matches"
     - "Not planned yet"
   - **Big figure:** the share written, e.g. "62%" with "written" and the tooltip "Share of the planned sections that exist in the theme — not a quality score".
   - **Live sentence**, with a tone of ok, wait or stuck:
     - "Working · 4 min"
     - "Working, with 2 helpers and 1 background job · 4 min"
     - "Running: <command> · 2 min"
     - "Waiting for 2 helpers to finish · 3 min. Nothing for you to do."
     - "Your AI plan's usage limit is reached. It opens again at 6:00 AM. Everything built is kept."
     - "Nothing has happened for 12 min and nothing is running. The build may be stuck."
   - **Notes:**
     - "Shopify is limiting how fast the draft theme's pages can be loaded, so checks run slower for a while. The build waits and retries by itself."
     - "Your AI plan has used 80% of its weekly allowance. If it runs out, the build pauses and keeps everything built."
   - **Stuck alert:**
     - Copy: "You can carry on in the same AI session, from where it stopped — nothing built is lost. Or finish now and keep what is built."
     - Buttons "Continue where it stopped" and "Finish now".
   - **Toggle** "See what is running (N)" lists helpers and background jobs, each with a label, its last line and elapsed time.
   - **Finish-here prompts:**
     - "N of M pages are built. You can finish the build here and keep what is built, or press Resume to carry on."
     - "Every planned page is built. The build is checking its work now — you can finish here and check it yourself later."
     - Each has a "Finish now" button.
   - **Cost line** (desktop on the engine):
     - "AI cost so far $4.10 of the $25.00 budget · updating live".
     - The word "(credits)" is used online.
   - **Four stats:**
     - "pages done" (e.g. 3/5)
     - "sections" (e.g. 18/24)
     - "theme files" (e.g. 31)
     - Time: "12 min" with "so far", or "last run" or "all built". The time can also read "About 20 min left" or "Estimating time left…".
   - **Toggles:**
     - "See all N steps (X done)" lists each step with status words: to do / working on it / done / will try again / skipped for now.
     - "See all N pages" shows page name, a bar and a count, e.g. "Home 4/4".
4. **Match card (Check panel):**
   - "Match with your website", a ring showing the %, and a bar.
   - **Status line:**
     - "Checking against your website…"
     - "Fixing differences…" (the detail text with "N differences")
     - "Not checked yet — run a check to see how close it is"
     - "Good enough to move forward (goal 92%)"
     - "Goal 92% — 6 points to go"
   - **Buttons (idle):**
     - "Run check" (tag "free"; tooltip "Compare the draft theme with your website — a scripted check, no AI cost").
     - "Fix differences" menu with "1 round · ~$0.80, ~6 min", "Up to 3 rounds (recommended)" and "Up to 5 rounds".
     - If unchecked: "Run a check first — fixes work from its report".
   - **Buttons (running):** "Stop checking" or "Stop fixing".
   - **Draft-theme sync line:**
     - "N files not on the draft theme yet — upload" (button).
     - "Draft theme is up to date".
     - Or an error.
   - **Upload prompt before checking:**
     - "N theme files aren't on the draft theme yet. A check now would test the old version. Uploads go to the unpublished draft theme only — your current theme stays live until you publish."
     - Buttons "Upload & check", "Check anyway", "Cancel".
5. **"What to do now" box:**
   - **For failed, paused-needs-you or stopped builds:** the plain reason, plus a hint:
     - "Everything built so far is kept. Press Resume to carry on from where it stopped."
     - For a failed check capture: "Vibeport couldn't load your website or the store to compare them — one may be down, behind a password, or showing a blank page. Open both in your browser, then press Resume. Nothing built so far is lost."
     - For Failed or Stopped: "Press Retry to try again. Anything already built on the draft theme is kept."
   - **For Done, Checked or Needs a look (the publish step):**
     - Heading "Your draft theme is ready to look at." For Needs a look: "The match stopped short of its goal — Differences shows what is still off. You can look at the draft theme as it is."
     - "1. Preview it on your store: Preview the draft theme" (link). Without a theme id: "Preview it in Shopify: Online Store → Themes, then Preview on “<draft name>”."
     - "2. When you're happy, publish it in Shopify under Online Store → Themes. Your current theme stays live until you publish. Open Themes".
     - There is no publish button in the app.
6. **Tabs.** Tab names: Activity (called "Overview" online), "Live code" (with a live marker while building), "Differences" (with an issue count), "Pictures", plus developer-only "Log" and "Reports".
   - **Activity tab:**
     - **Live activity toggle:** "Live activity". On: "Every file the build writes and every step it takes, as it happens." Off: "Turned off — switch it on to watch the build work." The feed is titled "What the build is doing".
     - **Feed empty text:**
       - "Waiting for the build to write its first files…"
       - "No activity recorded for this build."
       - "Live activity is not available yet — it switches on the next time Vibeport restarts (restarting now would stop this build). The build keeps working in the meantime."
     - **Timeline of rounds.**
       - Empty: "Nothing has happened yet."
       - Each row has a time, a kind label ("First build" / "Checked against your website" / "Fixed differences"), "round N", a score badge (e.g. "78.4%", with "↓" when it regressed), a status line ("Done" / "In progress" / "Failed" / "Stopped part-way (paused or Vibeport restarted)" / "Got worse than the round before" / "Stopped — nothing happened for too long" / "Stopped by you" etc.), "N differences", and for checks the subscores "presence / text / interaction" as %.
     - **Online-only overview box:** Status / Credits ("$3.20 used of the $25.00 budget · updating live") / "What to do" with one of:
       - "Press Start when you are ready."
       - "Nothing — it starts by itself as soon as there is room."
       - "Nothing — it keeps going even if you close this page."
       - "Press Resume to carry on from where it stopped."
       - "Press Rebuild to start it again, or delete the build."
   - **Live code tab:**
     - "Live code": "Every theme file the AI writes, typed out as it happens." (idle: "The theme files this build wrote. Start the build to watch it write live.").
     - A list of recently changed theme files, each with "written 12s ago".
     - A code viewer with a "writing" indicator and a "Pause replay" / "Resume replay" button.
     - When pinned to one file: "Reading <file>. Back to live".
     - Empty states: "No theme files yet." / "Not available yet." / "The AI is studying your website before it writes the theme" / "Getting started" / "Nothing written yet."
   - **Differences tab:**
     - Empty: "No differences yet — they show up here after the first check compares the draft theme with your website."
     - A round chooser ("Round 4"), and a group-by choice "By kind" / "By page".
     - A summary "6 scoring · 2 informational".
     - Filter chips by kind with counts.
     - Zero issues: "No differences found in round 4 — the store matched everything that was checked."
     - **Issue row** has a kind badge, an "informational" tag, the page route (e.g. `/pricing`), a title and optional detail.
     - **Issue kinds:** Missing page, Missing section, Text drift, Extra section, Missing interaction, Wrong target, Dead control, Extra interaction, Coverage gap, Catalog unseeded.
   - **Pictures tab:**
     - Empty: "No pictures yet — they are taken during the first check against your website."
     - A round chooser and "Your website next to the draft theme, page by page, on desktop and mobile."
     - Per page, a route label and a "desktop" or "mobile" badge, with "Your website" beside "Draft theme". A missing capture shows "Not captured".
     - Extras sit under "Other captures".
   - **Log tab** (developer): a chooser such as "qa — iteration 3", an "auto-follow" checkbox, and "No log yet for this run."
   - **Reports tab** (developer): a chip per report file, and "No reports yet — they appear as the clone and QA runs progress."
7. **Extra dialog, "Finish “<name>” now?":** "The build stops where it is and counts as finished. Everything built so far stays on the draft theme, which is not published. The build's remaining checks don't run — press Run check (free) afterwards to see how well it matches." Confirm "Finish now".

---

## 4. New build flow (`#new`, via "Build a new store" or "New build")

**Purpose:** gather the website and store details and start a build. It is a single stepper with three phases.

**Stepper labels (desktop):**
- "Your website" → "Set up the store" → "Ready to go" (the script path) or "Review & start" (the manual path).
- Online: "Your website" → "Your store" → "Review & start".
- Completed steps are clickable to go back.
- It shows "Step N of 3".

**Page heading:** "Build a Shopify store from your website" (online: "Build a Shopify theme from your website"). Sub: "Give your project a name and your website. Then Vibeport sets up the Shopify store for you — or you connect one yourself — and builds the theme." A "Watch how it works" button appears.

**Footer controls on every screen:** "Cancel", "Back", "Next" ("Continue manually" on the store-choice screen when manual is chosen). Cancel asks "Throw away what you entered?" ("The store name, link, and uploaded project are cleared. You can start again any time.", confirm "Throw it away"). Drafts are saved automatically.

### Step 1: "About your website"
- Sub: "The only thing you have to fill in. You choose how the Shopify store is set up in a moment."
- **Fields:**
  - "What should the store be called?" Placeholder "Wild & Sacred". Help "This becomes the name of your Shopify store and of this project." Error "Give your store a name." (Online label "Name this project".)
  - "Link to your website (optional)". Placeholder "https://my-website.vercel.app". Help "If the website is already online somewhere, paste its address. Vibeport compares its work against it." Error "That does not look like a web address — it should start with https://". (Online it is required, with error "Paste your website's address — Vibeport compares the new theme with it.")
  - "Your website's files (optional if a link is given)". This is a drop zone: "Drop your project .zip here, or click to choose it", with help "The zip of your website's source code (the folder your developer or AI tool gave you)."
    - **Upload states:** "Uploading… 40%" → "Unpacking and reading your project…".
    - **Error:** "Please choose a .zip file (right-click your project folder → Compress / Send to → Compressed folder)."
    - **Alternate:** a link "The project is already a folder on this computer" swaps to a path field with button "Use folder", and "Upload a .zip instead" swaps back.
    - **Received:** "Project received: <name>". It shows "Built with Next.js · 6 pages found (/, /about, …)" and the warning "This project has no start command, so Vibeport will not be able to run it for the preview." A button "Change" clears it.
  - **Rule:** at least a link or files are needed. Error "Add a website link or upload your project files (or both)."
  - **Help:** "Vibeport runs your project on this computer to see exactly how it should look."

### Step 2: "Is this your website?"
Skipped if there is nothing to preview.
- **Description:** "Vibeport is running the project you uploaded and taking a picture of its home page, so you can make sure it is the right one." Or "Vibeport is opening the link you gave and taking a picture of the home page…"
- **Content:** the home-page picture, with its URL below. While working, a stage animation shows the captions "Reading your project files" / "Installing what your project needs" / "Switching your website on" / "Waiting for your website to answer" / "Taking a picture of the home page". A "Play while you wait" mini-game offer is desktop-only (see section 8). A "What's happening" feed shows Steps / Network calls / Everything filters and a copy-log button.
- **Phase texts:**
  - "Getting ready…"
  - "Installing what your project needs (first time only — this can take a few minutes)…"
  - "Starting your website…"
  - "Taking a picture of the home page…"
  - "Here is what we found."
  - "We could not show your website."
  - "Stopped."
  - A "N s so far" counter and an install package count are shown while it works.
- **Buttons:**
  - "Yes, that's my website" (enabled only when done).
  - "No, wrong one" (returns to step 1 with the toast "No problem" / "Upload the right project (or fix the link) and try again.").
  - On failure, also "Try again" and "Skip this check".

### Step 3: "How should the Shopify store be set up?" (desktop only)
- Sub: "Your website is ready. Now the store it goes into."
- **Choice 1 (recommended):** "Let Vibeport do it". "Vibeport opens its own browser window, creates a new Shopify store called <name>, connects it and saves the keys. You only sign in to Shopify once." Bullets: "No store yet? No problem." / "No card, no technical steps."
- **Choice 2:** "I'll do it manually". "You already have a store and its connection app. Paste the store address and the two app keys yourself." Bullets: "Works with any existing store." / "Step-by-step guide included."

### Step 4a: "Ready to go" (script path)
- **Description:** "Press Start and Vibeport does the rest in its own browser window. The first time only, sign in to Shopify when it asks."
- **QA choice block** (see section 7).
- **"Is this the right store?" card**, shown only when an earlier attempt already made a store:
  - Eyebrow "Using an existing store — is this the right one?"
  - The store name plus domain.
  - **Status line:**
    - "Checking which Shopify account the Vibeport window uses…"
    - "Signed in as <account> — this account can open it."
    - "Signed in as <account>, which can't open this store. It was probably made under a different Shopify login."
    - "The Vibeport window isn't signed in to Shopify yet — it will ask when you press Start."
    - "The Vibeport window is open, so it can't be checked. Close it, then check again."
    - "The setup bot is busy — check again when it finishes."
    - "Couldn't check right now. Open the store to look, or check again."
  - **Buttons:** "Open store", "Yes, use this one", "Make a new one", "Check again". Hint after opening: "Opened in the Vibeport window. Close that window before pressing Start."
  - **Confirmed state:** "Using <store name> · <domain>" with "Change".
- **"What happens next" list:** 1 "Create the store <name>" (or "Use your store <domain>"), 2 "Connect Vibeport to it", 3 "Test the connection", 4 "Compare with your website", 5 "Build your Shopify theme".
- **Warnings and notes:**
  - "You skipped the "is this your website?" check."
  - "No card needed, and your other stores are never touched."
- **Rights check** (required; see below).
- **Start button:** "Start building". It is disabled until the rights box is ticked, any existing store is confirmed, and the one-time Chrome setup is done if chosen. The tooltips explain which one is missing.

### Step 4b: manual store setup (title "Use my own store" in its standalone form)
This has three sub-screens, with the stepper labelled "Your store / Store connection / Review & start" when standalone.
- **4b-1 "Which store should the theme go in?"**
  - Description: "The new theme is added to this store as a draft theme — your current theme stays live until you publish. A build also adds the pages, menus and blog posts your site needs (and its products, if it shows any)."
  - **Fields:**
    - "Your Shopify store". Placeholder `wild-sacred.myshopify.com`. It accepts a bare handle, an admin URL, or the domain. Error "Paste the store address — it looks like something.myshopify.com". OK message "Building in wild-sacred.myshopify.com". Online it is a picker listing connected stores plus "Another store…" and "Pick one of your connected stores instead".
    - "Storefront password (optional)". Help "Only needed if visitors need a password to see your store (new stores usually do). Vibeport uses it to check its work." (If saved: "A storefront password is already saved with this store — leave blank to reuse it.")
    - "Website source folder (optional)", standalone only.
- **4b-2 "Connect Vibeport to your store"**
  - **Description:** "Vibeport needs the two keys from the app you created for this store in Shopify's Dev Dashboard (your app → Settings). They are stored encrypted on this computer and never leave it."
  - **Get your Shopify app credentials card**, with a method choice: Manual paste / Bookmarklet / Scripted bot / AI bot / Partner API.
    - A live status panel shows a log and an elapsed timer; "Stop the bot" is briefly disabled.
    - Pasted-key errors: "No 32-character Client ID found in what you pasted." / "Found the Client ID but no shpss_ Secret — reveal the Secret and copy again."
    - **System notifications:** "Vibeport — login needed ⏸" / "Vibeport — keys collected 🎉" / "Vibeport — the bot needs you".
    - **When keys already exist:** the fetch is locked ("Keys are already on file for this store"), with "Change key" and "Remove keys". Removing asks "Remove all keys for <store>?" with the body "Deletes the saved store (and its secret), wipes the keys from every build that uses this store, and clears the bot's memory…" and confirm "Remove everywhere".
  - **Setup checklist, 8 steps with tick boxes ("N/8 steps done"):**
    1. Log in to Shopify
    2. Create your store — name it after your project
    3. Activate the $1/month starter plan — do NOT skip (critical)
    4. Open the Dev Dashboard
    5. Create the app — name it after your project too ("<project>_bot")
    6. Add the access scopes (a copyable scope list)
    7. Release and install
    8. Copy the credentials
    - Plus "Prefer watching? 2-minute video of all the steps" (modal "Set up your Shopify store & app — 9 steps").
  - **Fields:**
    - "Stores you connected before" (picker; first option "Enter new keys…").
    - "Client ID". Placeholder "186c0a1b…". Error "A Client ID is 32 letters and numbers — check what you pasted."
    - "Client Secret". Placeholder "shpss_…". It has a show/hide control. Error "The Client Secret starts with shpss_ — check what you pasted." If saved: "Client Secret already saved. Nothing to paste." with "Use different keys".
  - **Buttons:** "Test connection", and "Test with a tiny edit" (tooltip "Makes a tiny harmless edit on your store and removes it again, to prove Vibeport is allowed to edit themes.").
  - **Result:** "Connected to "<shop>" — Vibeport is allowed to edit themes", or the failure detail. It shows permission chips such as "✓ write_themes" (required granted, "✗" missing, "~" recommended missing). It also shows "Edit test: …" and the note "The marked permissions are optional but recommended: without them Vibeport may not be able to set up menus, pages, or blog posts. You can add them in the Dev Dashboard and reinstall the app."
  - **After success:** a switch "Remember this store." with "Next time you will not have to paste the keys again."
  - **Success popup:** "Keys collected! 🎉" / "The bot fetched the Client ID and Client Secret and filled them in for you…" with the button "Show me the keys".
- **4b-3 "Review & start"** ("Everything below is a sensible default. Change it only if you know why.")
  - **"What will happen" list:**
    - "Vibeport copies <site> into a new draft theme on <store>."
    - "It then compares the two sites (quietly, in the background) and fixes differences, up to N rounds…"
    - "Your current theme stays live until you publish the new one. The build also adds the pages, menus and blog posts your site needs (and its products, if it shows any)." Or, if auto-publish is on, a warning "When it passes, the new theme is published live automatically."
    - Online, a line shows the credit budget.
  - **Controls:**
    - Switch "Check and fix automatically". Help "After the copy, compare both sites and fix differences until they match. Recommended."
    - QA choice block (section 7).
    - "One-time download needed". "The checking step needs a small browser (about 150 MB) that is not installed yet. Install it once and you are set." Button "Install now" / "Installing…". The ready state reads "Checking is ready to run".
    - Switch "Publish live when it passes". Help "Off means the result stays a draft theme for you to review first. Keep it off unless you are sure." Turning it on asks "Publish the new theme live automatically?" ("…customers see it immediately, without you reviewing it first…", confirm "Yes, publish automatically").
    - **"Advanced settings — for developers":**
      - "Section prefix (2-3 chars)"
      - "Draft theme name" (default "<name> (Vibeport draft)")
      - "What to check": "Layout + clickable things (recommended)" / "Layout only" / "Clickable things only"
      - "Maximum fix rounds" (1–10)
      - "Good enough when the match reaches" (50–100%, default 92%)
    - **Rights check** (required).
    - A start error box titled "Could not start the build" with the reason.
    - **Start button:** "Start building". The success toast reads "Build started" with the detail ""<name>" begins as soon as a slot is free."

### Rights check
- A required checkbox: "I own this website, or I have the owner's permission".
- Sub: "Vibeport copies the site's design and content into a Shopify theme. Only build sites you have the rights to."
- The server refuses customer builds without it, and records who confirmed and when.

### Script-path live setup (shown in place of the form once Start is pressed)
- **Heading:** "Setting up "<name>"". Sub: "Sit back — Vibeport does the store, the connection, and the build. It only stops if it needs you to sign in."
- **Card headline by phase:**
  - running: "Vibeport is setting everything up…"
  - needs_login: "One thing first: your Chrome needs to be ready"
  - done: "All set — your theme is being built"
  - canceled: "Setup stopped"
  - failed: "Something needs your attention"
- **Descriptions:**
  - running: "Store "<name>". A Chrome window opens on this computer and the bot works in it — hands off. If Shopify asks for a sign-in, log in there and the bot carries on by itself."
  - done: "Your store <shop> is connected and the build has started. Follow it on the Dashboard."
  - canceled: "You stopped the setup. Nothing else was changed — pick up where it left off whenever you like."
- **Progress list of 7 steps:** sign in, store, app, keys, test, site, clone. Each step is in state pending, active, done, failed or skipped, with an optional detail line. The default step labels come from the server.
- **Feed:** "What the setup bot is doing" (empty text "The bot's actions show up here as soon as it starts.").
- **Needs-login box:**
  - Steps: "1. Press Open the sign-in window — a normal Chrome window opens (Vibeport's own profile, nothing is controlling it). 2. Sign in to Shopify there the way you always do — Google sign-in works. 3. Close that window, then press I've signed in — continue. You only do this once."
  - Buttons "Open the sign-in window" (or "Open Shopify in Chrome" for the AI-bot method) and "I've signed in — continue".
- **Buttons by phase:**
  - "Go to the Dashboard"
  - "Stop the setup"
  - "Continue from where it stopped" / "Try again"
  - "Let the AI bot try instead" (tooltip: "Uses the AI bot in your own Chrome instead of the script — slower, but copes with Shopify page changes.")
  - "Back to the fast script"
  - "Back to the form"

### Shopify sign-in gate (a standalone component)
- **States:** "Checking whether you are signed in to Shopify…" / "You are signed in to Shopify" / "Please sign in to Shopify first" / "Shopify sign-in".
- **Body:**
  - Signed in: "Vibeport will use this sign-in to create your store and connect it. You will not be asked for it again."
  - Otherwise: "Vibeport works inside its own built-in browser. Sign in there once, and it can create the store, connect it, and build the theme for you. Nothing starts until you are signed in."
- **Buttons:** "Open Shopify sign-in", and "I've signed in — check again" (or "Check again" once signed in).
- **Hint:** "The sign-in page opens in the Browser tab on the left. Log in there like you normally would (Shopify may ask you to prove you are human), then come back here and press check again."
- **Error fallback:** "Could not check the sign-in."

---

## 5. Projects (`#projects`, sidebar "Projects")

**Purpose:** shows every website-to-theme project folder found in the chosen workspace, and each project's saved record. Each card opens its build, or its folder if it has no build yet.

**Blocks:**
1. **Heading:** "Projects", with the subline "N project(s) in <workspace name or "your workspace">." and a button "Switch folder" (opens the workspace switch confirm).
2. **Toolbar** (when projects exist):
   - Search field. Placeholder "Search projects — name, store, or anything in the summary". Clear with × or Escape.
   - Sort menu: "Recently worked on" (Latest activity first) / "Oldest worked on" (Least recent activity first) / "Newest started" (Most recently created first) / "Name A–Z" (Alphabetical). The hint "Best match first while searching" shows while a search is active. The choice is remembered.
   - Status filter group: "All" plus one option per status found (underscores become spaces), each with a count.
   - A count line "N of M projects" when filtering.
3. **No match:** "No projects match “<query>”" / "Try fewer letters or a different word."
4. **Project cards:**
   - A home-page thumbnail.
   - The project name; the full folder path is in the tooltip.
   - A date line: "Last worked on Today / Yesterday / 5 days ago / 12 Nov 2026", or "Started 3 Nov 2026".
   - A button "Open build" or "Open folder". Tooltips: "Open this build" / "No build yet — opens the project folder".
5. **Saved-projects section** (signed-in, below):
   - Error line "Projects could not be loaded." or "Could not reach the server." with "Retry".
   - A second search: "Search projects by name or handle…" with an "N of M" count.
   - Cards: a "CLONE PROJECT" badge, name, handle, description, a footer "<status> · Updated 21/11/2026" and an "Open" button (goes to Builds with the notice "<name> — opening its build.").
   - Loading: "Loading your projects…"
   - Empty: "No clone projects yet." / "Start your first clone job in the Factory to see it here." (Note: "Factory" is old wording; use "Builds".)
   - No search match: "No projects match “<query>”."
- **Project record fields:** the workspace project has path, name, reactUrl, storeUrl, status, summary, sectionsCount, createdAt and updatedAt. The saved project has id, name, handle, description, kind, status, clone_meta (react_url, store_url, status, status_detail, last_score), factory_job_id, created_at and updated_at.

---

## 6. Connections (`#settings`, sidebar "Connections")

**Purpose:** shows everything the app is signed in to, what each is used for, and the one action you would want on each.

**Heading:** "Connections" / "What Vibeport is signed in to, and what each one is used for." Every card has a title, a state pill, and a "Used for" line.

1. **Vibeport account** (only when the account is required):
   - Pill: "Signed in" or "Can't reach Vibeport".
   - Used for "your Vibeport plan. New builds start only while Vibeport can check it, so stay online while you build."
   - Fact "Signed in as <email>" (or "Checking…").
   - Note "To use Vibeport on another computer, sign out here first: Help → Sign out of this PC."
2. **AI engine:**
   - Pill: "Connected" or "Not connected".
   - Used for "the AI that builds your themes and checks them against your website. See which one is connected, sign in, or add API keys under Manage."
   - Fact "Builds are saved in <folder name or "No folder chosen">".
   - Buttons "Change folder" (workspace switch) and "Manage AI engines" (opens the AI engine panel).
3. **Vibeport browser:**
   - Pill: "Checking…" / "Status unknown" / "In use now" / "Signed in" / "Not signed in yet".
   - Used for "signing in to Shopify (and Google) to create your stores and connect them. It's a separate window: your everyday Chrome is never touched."
   - Buttons "Manage accounts" (opens Settings → Accounts) and "Open Shopify" (disabled while in use).
   - Error: "Could not open the window."
4. **Your stores:**
   - Pill: "N connected" or "Checking…".
   - Used for "putting the finished theme on each store. Every store has its own keys, saved encrypted on this computer."
   - **Store row:** the label or handle, the domain (e.g. `pwsmq4-ta.myshopify.com`), "Keys saved", a link "Store admin", and a remove button. Remove is disabled while a build uses the store (tooltip "A build is using this store right now"). Removing asks "Remove <name> from Vibeport?" with the body "Vibeport forgets this store's keys, so it can no longer update its theme. The store itself stays on Shopify, untouched. To delete the store, do that in Shopify." Confirm "Remove". Error "Could not remove the store."
   - **Empty:** "No stores yet. When you build one, Vibeport connects it here automatically."
   - **Button:** "Build a new store".
5. **Developer tools** (not shown in the customer edition):
   - Pill: "Shown" or "Hidden".
   - Used for "fixing Vibeport itself. Adds Terminal and Browser to the sidebar. You don't need them to build stores."
   - Checkbox "Show developer tools".

---

## 7. Settings (`#preferences`, sidebar "Settings")

**Purpose:** the factory settings panel, which controls how the engine builds, checks and keeps things safe.

**Heading:** "Settings" / "How Vibeport builds, checks, and keeps things safe."

**Four tabs** (the last-used one is remembered). Each has an intro line:
- **Accounts:** "The Google and Shopify accounts Vibeport signs in with to set up your stores."
- **Speed:** "Which AI builds your themes and how many stores are built at once."
- **Quality:** "How closely the store must match your website before a build is done."
- **Advanced:** "Time limits, system checks and developer options. The defaults suit most people."

**Floating save bar:** it appears when there are unsaved edits: "Unsaved changes" with a button "Save settings". Settings locked by environment variables show "Locked: set via environment variable."

### Accounts tab: "Vibeport browser"
- **Description:** "The separate Chrome window Vibeport signs in with when it sets up your stores. Your everyday Chrome is never touched."
- **Warning while in use:** "The setup is using this browser right now. Wait for it to finish before changing accounts."
- **Rows (label, help, button):**
  - "Add a Google account" — "Sign in with another Google account the setup can use." — "Add account"
  - "Remove Google accounts" — "See which Google accounts are signed in and remove the ones you don't want." — "Manage"
  - "Shopify accounts" — "Switch, add or log out of Shopify accounts." — "Manage"
  - "Open Shopify admin" — "Opens the window on Shopify, the page the setup starts from." — "Open"
  - "Sign out of everything" — "Starts the Vibeport browser fresh, signed out of every Google and Shopify account. Close its window first." (or "Nothing is signed in yet.") — "Sign out". It confirms with "Sign out of every account?" ("The Vibeport browser forgets all its Google and Shopify sign-ins…").
- **Toast after opening:** "Look for the new Chrome window."

### Speed tab
- **"Animations":** "All the motion in the app." Switch "Show animations" — "Turn this off if Vibeport feels slow or your computer gets hot. Everything still works — it just stops moving." If the OS reduces motion: "Your computer is set to reduce motion, so animations are already off."
- **"Which AI does the work":** "Pick speed or care. Opus is slower but makes the fewest mistakes."
  - "Building your theme" — a model choice: "Opus — Most reliable · default" / "Sonnet — ~2–3× faster" / "Haiku — Fastest · least careful".
  - "Store setup (AI helper)" — same choice. Help "Only used when you choose "Let the AI bot try instead" during store setup. The normal setup script doesn't use AI."
  - Warning: "Sonnet and Haiku usually refuse the store-setup job and stop straight away. Keep this on Opus."
- **"Build engine":** **[say "AI engine"]** The code currently reads "What runs the builds. Claude Code uses your own Claude plan. Vibeport Engine is Vibeport's own AI agent on the Claude API — paid per use with an Anthropic API key, with a hard cap per build."
  - Choice: "Claude Code — Your Claude plan · default" / "Vibeport Engine — Claude API · capped per build".
  - "Budget per build" slider ($1–$200, default $25). Help "The most one build may spend on the Claude API, across all its sessions. When it is reached the build stops (nothing is lost) — raise it and press Resume."
- **"How many at once":** "Building more stores together finishes sooner but uses up your AI plan faster."
  - "Stores built at the same time" (1–5; "2 is a good balance. More than 3 uses up your AI plan quickly.")
  - "Pages built at once" (1–4)
  - "Wait between starting builds" (0–600s) — "Spaces out new builds so they don't all start at the same moment."
  - Switch "Pause when my AI usage limit is reached" — "Waiting builds hold instead of starting and failing one after another."

### Quality tab
- **"When a build counts as done":** "After building, Vibeport compares the store with your website and fixes differences until it's close enough."
  - "Match needed to finish" (50–100%, default 92%; "92% is recommended; 100% is rarely reachable.")
  - "Most fix rounds per build" (1–10, default 5)
  - Switch "Stop early if it isn't improving" — "Ends the fix rounds when two in a row improve the match by less than 0.5%."
  - "Smallest improvement that counts" (0–20%)
- **"What the match score looks at":** "How much each check counts. They're balanced automatically on save (now 50% / 30% / 20%)."
  - "Every section is there" — "Does the store have all the parts of your website?"
  - "Same words" — "Does the text match your website word for word?"
  - "Buttons and menus work the same" — "Do links, buttons and menus behave like on your website?"
  - Defaults are weights of 0.5 / 0.3 / 0.2.

### Advanced tab
- **"Time limits":** "If a step runs longer than this, Vibeport stops it and marks the build "Needs you". You can press Retry to carry on."
  - "Stop if nothing happens for" (5–120m, default 20) — "Catches a build that has frozen."
  - "Longest first build" (30–720m, default 240)
  - "Longest fix round" (10–240m, default 60)
  - "Longest check" (5–120m, default 30)
- **"Privacy & storage":**
  - Switch "Hide store keys in logs" — "Store passwords and access keys are replaced with *** before anything is saved. Keep this on."
  - "Screenshot rounds to keep" (1–20).
- **"System check":** "Make sure everything Vibeport needs is installed on this computer."
  - Path checks with a "Check" button: "Builds folder", "AI engine program", "Browser tools".
  - "QA browser (Chromium)" with "Installed — QA can run." / "Not installed — install to enable QA." and buttons "Install" / "Re-check".
  - "QA scoring self-test" — "Scores a known-good fixture through the full pipeline (Playwright, segmentation, alignment, scoring). Takes up to 5 minutes." Button "Run QA self-test" / "Running…". Result: "QA pipeline is trustworthy on this machine · score 96%" or "QA self-test failed", with presence/text/interaction chips and "Show log" / "Hide log".
- **"Developer options":** "Only change these if you know what they do."
  - "Extra allowed commands" (one per line, e.g. `Bash(python:*)`).
- **"Danger zone":** "Each of these asks you to confirm first."
  - Buttons: "Stop all builds (N)", "Cancel waiting builds (N)", "Reset settings to defaults".
  - Confirm titles: "Stop N running build(s)?" / "Cancel N waiting build(s)?" / "Reset all settings?"
  - Toasts: "All running jobs paused" / "Queue cleared" / "Settings reset to defaults".

### QA choice (a reusable block, seen on Ready-to-go and Review)
- **Question:** "How should Vibeport check its work?" It has two options.
  - "Quiet automatic check" (tag "Recommended") — "Runs in the background with its own hidden browser. Nothing to install, nothing to sign in to." Under it, a checkbox "Show me the window while it checks (slower, but you can watch)" (desktop).
  - "Check in my own Chrome" — "The AI also opens the pages in your everyday Chrome and looks at them like a person would. Slower, and needs a one-time Chrome setup." When the app brings its own browser, this option reads "Also look at the pages in a browser" instead — "Vibeport Engine opens the pages in its own browser and looks at them like a person would. Slower; nothing to set up."
- **One-time Chrome setup card** ("One-time setup — about 3 minutes"). **[say "AI engine"]**
  - Intro: "Chrome keeps these sign-ins itself, so you only do this once. Vibeport just remembers that it is done."
  - It has five items:
    1. "Google Chrome is installed" (auto-detected; "Install Google Chrome, then press Check again.")
    2. "The Claude for Chrome extension is installed" (auto-detected; link "Open the Chrome Web Store")
    3. "I am signed in to Chrome" (tick)
    4. "I am signed in to the extension" (tick)
    5. "I am signed in to Shopify in Chrome" (tick)
  - **Buttons:** "Open Chrome to sign in", "Check again", "Save — setup done" (disabled until everything is done; tooltip "Finish every step first"), "Keep the old setup".
  - **Done state:** "Your Chrome is set up (since 21/11/2026). The AI uses the sign-ins Chrome already remembers." with the button "Redo the setup".
  - Toast "Setup saved": "Vibeport will use your Chrome from now on and will not ask again."
  - If the setup is missing at start: "Finish the one-time Chrome setup" / "Or pick the quiet automatic check instead."

---

## 8. Idle-time diversions and decorative components (one line each)
- **Build stage scene (BuildScene):** shown while the "Is this your website?" check runs, with the stage captions listed above and an elapsed timer.
- **"Play while you wait" mini-game (CatchGame):** an optional idle-time diversion that keeps a personal best score ("Beat your best: N" or "Catch the boxes, dodge the bugs"). It is desktop-only, and has an exit.
- **Home journey strip (HomeJourney):** a decorative explainer of website → engine → store (captions in section 1).
- **Intro splash:** see section 12.
- **Connecting animation:** purpose only. It shows the AI engine sign-in check is in progress.
- **Story path (StoryPath):** the setup steps, each with its state. It is used for the setup progress list.

---

## 9. AI engine panel (opens from the sidebar card, Connections "Manage AI engines", or an internal "open engines" event, which opens it on the Accounts tab)

**Heading:** "AI engine" / "Which AI builds your themes, and how much Vibeport has used." It has a Close button, and Escape closes it. It shows "Loading…" or "Could not reach Vibeport. Try again in a moment."

**Four tabs:** Engines / Accounts / API keys (with a count of keys saved) / Usage.

1. **Engines:** "Which AI builds your themes".
   - A single-choice list. Each row shows the name, the maker, and the account plus "<plan> plan" if connected, or "Not signed in".
   - **Right-hand state:** "In use" / "Use" / "Soon". Unavailable engines show a note instead and are disabled.
   - **Engine ids:** claude, openrouter, openai, gemini, kimi, glm, meta, deepseek, qwen, mistral.
   - Footer: "Connect more providers in Accounts or API keys."
2. **Accounts:** "Sign in with an account you already have".
   - Rows for claude, openai, gemini and kimi. **[say "AI engine"]** Each has a name, "via <app>", and one of:
     - "Signed in · <account> · <plan> plan"
     - "Signed in on this computer · <account> — ready to use"
     - Help text.
   - **Buttons:**
     - The primary engine: "Sign in", or "Switch" / "Log out". Log out confirms "Log out of Claude? Vibeport will return to its start screen until an AI account is connected again."
     - Others: "Use this sign-in" / "Unlink" / "Not signed in".
   - Note: "Vibeport never sees your passwords or tokens. It only notices when a provider's own app is signed in on this computer, and uses that sign-in when you say so."
3. **API keys:** one row per provider (anthropic, openrouter, openai, gemini, kimi, glm, deepseek, qwen, mistral).
   - States: a hint (no key), "Key ••••1234 · works · $2.40 used of $10.00 · free tier", or an error note.
   - **Buttons:** "Add key", "Replace", "Remove", "Save", "Cancel".
   - The input placeholder is "Paste your <name> API key".
   - Note: "Each key is checked with its provider before it's saved, then stored encrypted on this computer. It's never shown again in full."
4. **Usage:** "Vibeport's usage".
   - Empty: "No usage yet" / "After your next build you'll see tokens, time and cost here, day by day."
   - Three stats: "Today" (tokens, sessions, cost), "Last 7 days", and "Est. cost" (with "last 7 days · 1h 20m AI time").
   - A tokens-per-day chart (7 bars).
   - Link "View all usage".
   - Limit warning: "Usage limit hit 2 h ago — Claude said it resets <time>. Waiting builds pause until then." **[say "AI engine"]**
   - Note: "Vibeport's own use only — your plan's overall allowance is in your <engine> account."

**Data fields:**
- Totals: sessions, tokens, input/output/cacheRead/cacheWrite tokens, costUsd, estUsd, minutes, turns.
- Usage: today, week, days[], byModel, builds[] (jobId, jobName, lastAt), lastLimit {at, reset}, trackedSince.

### View all usage (a dialog opened from the Usage tab)
- **Heading:** "AI usage" / "Everything Vibeport's builds used, by day, model, build and session."
- **Controls:** a range choice "7 days" / "30 days" / "All time", a "CSV" download link, and Close.
- **Empty states:** "Loading…" / "No AI usage in this range yet."
- **Four KPI tiles:** "Tokens" ("38k written by the AI"), "Est. cost" ("at API list prices"), "AI time" ("across all sessions"), "Sessions" ("N builds").
- **"Tokens per day":** a chart, with day labels when 10 days or fewer.
- **Tables:**
  - "By model": Model, Read, Written, Est. cost.
  - "By build": Build, Sessions, Tokens, Est. cost, with "<m> AI time" under the name.
  - "Sessions" (the latest 60): When, Build, Step ("First build" etc.), Tokens, Time, Est. cost. A tag "cut short" appears on sessions stopped early, with the tooltip "This session was stopped before it finished (pause, cancel or restart); its numbers are estimated from what it did."
- **Footer note:** "Costs are estimates at API list prices, useful for comparing builds. Sessions marked "cut short" were stopped before they finished, so their numbers are estimated from what the AI had done by then."

---

## 10. Developer-only screens

### Terminal (`#terminal`, sidebar "Terminal", developer mode only)
- **Purpose:** real shell sessions in the project folder.
- **Tab bar:** a title "Terminal", one tab per shell, named "Shell 1", "Shell 2" or a project label. Each tab shows its connection state (connecting / connected / closed) and a "Close shell" button. A "New shell" button adds one.
- **Per shell:** buttons "Clear" and "Reconnect". The disconnected message reads "[disconnected — press Reconnect]".
- **Footer:** "Real shells in the project or job workspace directory · localhost-only · each tab is an independent session · changes sync to the app automatically."
- **Hand-off:** a build's "Terminal in project" opens a new tab in that folder.

### Browser (`#browser`, sidebar "Browser", developer mode only)
- **Off state:**
  - Title "Browser is off". Body "Nothing is running right now, so zero CPU and memory are used. Start it when you need it — it opens on google.com."
  - Button "Start browser" ("Connecting…" / "Starting…").
  - Launching: "Launching browser…" / "Spinning up the managed engine and opening Google…"
  - No engine: "No browser engine found" / "Download the isolated Chromium (no system Chrome required) to use the integrated browser." with button "Install isolated browser" (and "Installing isolated browser…" log text).
  - A line "<extension names> extension(s) will load".
  - Footer "Managed browser · stopped · localhost-only · Claude can start and drive it via local MCP tools." **[say "AI engine"]**
- **Running toolbar:**
  - Back / Forward / Reload.
  - An address bar. Placeholder "Enter a URL or search…".
  - Zoom out / "Fit" or a % / Zoom in.
  - "Split view (compare two tabs)", an engine label with an isolated marker, and "Claude" (opens the extension panel). **[say "AI engine"]**
  - "Extensions" menu: "No extensions loaded.", an "Open" button for the AI extension, a "loaded" tag, a help paragraph, and "Open extensions manager".
  - "Window" toggle (headed vs headless, tooltip "Headless streams only; headed also opens a real OS window").
  - "Bring OS window to front", "QA", a panel show/hide, and "Stop" (tooltip "Stop browser — closes every tab and frees CPU & RAM").
  - A connection dot (connected or disconnected).
- **Tab strip:** a pinned "Shopify" shortcut (focuses a Shopify tab or opens accounts.shopify.com), the tabs (title or "New tab", loading state, "Close tab"), and "New tab".
- **Dismissible note:** a sign-in tab note about the extension being stuck on a "Just a moment…" check.
- **QA row:** fields "URL to QA (e.g. http://localhost:5173)" and "Compare URL (optional)" with a button "Run QA".
- **Split view:** each pane has a tab chooser and its URL.
- **Side panel, tabs Console / Network / QA** (with counts):
  - Console rows show level and text.
  - Network rows show status or "ERR", method and URL.
  - QA report shows the verdict "No issues found" / "N issue(s)", the issue list, and a per-page card with load time, node count, console errors and failed requests, and a screenshot.
  - **Empty texts:**
    - "Console is empty" / "Navigate or reload a page to see logs, warnings, and errors here."
    - "No network activity" / "Requests the page makes appear here as it loads."
    - "No QA run yet" / "Run QA on a URL to capture load time, console errors, failed requests, and a screenshot."
  - Error overlay: "Browser problem".
- **Footer:** "Managed isolated browser · N tab(s) · split view · localhost-only · Claude drives the same view via local MCP tools." **[say "AI engine"]**
- **Hand-off:** a build's "Compare side by side" opens the site and the draft theme in two panes.

---

## 11. Onboarding gate (full screen, before the shell)

It appears until the AI engine is connected and a workspace folder is chosen.

**Frame:**
- **Left side:** a tagline "Clone React sites into Shopify." / "Design, QA, and ship — from one cockpit."
- **Top:** the brand name "VIBEPORT" and a 3-step list: "Connect your AI" → "Choose workspace" → "Index projects". Done steps show a check mark.
- **Footer on every step:** "Credentials are encrypted and never leave this machine."

**Step 1: "Connect your AI"** **[say "AI engine" throughout; the code currently says Claude / Claude Code]**
- **Intro:** "Vibeport needs an AI account to build your stores. Sign in with the one you use — more providers are coming."
- **A. Checking:** "Checking the AI connection…"
- **B. Engine missing:**
  - Heading "AI engine not found".
  - "Vibeport builds with an AI engine that runs on this computer (today: Claude Code). Install it with the command below, sign in once, then press Re-check."
  - A copyable install command (differs by operating system), "Run it in PowerShell." (or "Terminal.") and "Vibeport looks for it at <path>."
  - Button "Re-check".
- **C. Choose how to sign in:**
  - If a sign-in already exists on the computer:
    - "Use my Claude CLI login" (becomes "Checking your Claude sign-in…" with a short test-message note: "Vibeport is sending a tiny test message to your Claude account and waiting for the reply. This takes a few seconds.")
    - "Sign in with a different account (browser)"
    - The note "You're already signed in to the Claude CLI on this machine — Vibeport won't use it until you choose to here."
  - Otherwise: "Sign in with Claude (browser)".
  - Both show "Opening the sign-in page…" while working.
  - Third option: "Use an API key instead".
  - A reason hint can show, e.g. "Info <reason>".
- **D. Login in progress:** "Complete the sign-in in the browser window that opened…" plus a live output stream.
- **E. API key form:** "Anthropic API key" (placeholder "sk-ant-…"), buttons "Back" and "Connect". Note "The key is encrypted on this machine and never shown again."
- **Errors:** "Could not start sign-in." / "Your Claude sign-in could not be used. Try signing in again in the browser." / "The key did not work."

**Step 2: "Choose a working directory"**
- "Vibeport initializes and remembers this folder. Existing clone projects inside it are discovered automatically, and new builds are saved here."
- **Desktop button:** "Choose a folder…" (the system folder picker).
- **"Recent"** folder chips.
- **In-app folder browser:**
  - A path bar with "Up" and "Refresh".
  - A list of subfolders or drives. "This PC" shows at the top level. Empty: "No subfolders here."
  - Buttons "New folder here" (a name field "new-folder-name" with "Create & open" / "Cancel") and "Use this folder".
- **Errors:** "That folder could not be opened." / "Could not select that folder."
- **Link:** "Back".

**Step 3: "Setting up your workspace"**
- "Discovering and indexing projects with a quick AI scan. This continues in the background — you can enter now."
- A progress stream (empty text "Waiting for output…").
- Button "Preparing…", then "Enter Vibeport" once ready.

---

## 12. Intro splash and setup video
- **Intro splash:** shown once per browser session on first open, and skipped with reduced motion.
  - Content: the brand name "Vibeport", the tagline "Your website, turned into a real Shopify store.", and a "Skip" button.
  - It ends on its own after about 3.4 seconds. Escape, Enter, Space or a click also ends it.
- **Setup video modal** (opened from the Home empty-state card, "Watch how it works", the "How it works" link, or "Watch the 2-minute setup video"):
  - Title "Set up your Shopify store & connection".
  - Sub "All the steps in under two minutes — from signing in to pasting the keys."
  - Length 1:44. It has a Close button and Escape closes it.
  - Missing file: "The video has not been rendered on this computer yet. The written steps in the setup guide cover the same ground."
  - Entry points hide themselves if the file isn't present.

---

## 13. Reference: all build statuses and data fields

### JobStatus values (14)
`draft`, `queued`, `scaffolding`, `cloning`, `qa_running`, `fixing`, `converged`, `exhausted`, `blocked`, `paused`, `aborted`, `failed`, `canceled`, `checked`.

### Status labels, tone, Home action and Builds-tile group

| Status | Label | Tone | Home action | Builds tile |
|---|---|---|---|---|
| draft | Draft | neutral | "Continue" (opens the new-build flow) | Needs you |
| queued | Waiting to start | neutral | "View" | Waiting |
| scaffolding | Preparing | in progress | "View" | Building |
| cloning | Building | in progress | "View" | Building |
| qa_running | Checking | in progress | "View" | Building |
| fixing | Fixing differences | in progress | "View" | Building |
| converged | Done | success | "Open store" (opens the storefront) | Finished |
| exhausted | Needs a look | warning | "See what differs" | Needs you |
| blocked | Paused, needs you | warning | "Retry" | Needs you |
| paused | Paused by you | neutral | "Resume" | Waiting |
| aborted | Stopped | danger | "Retry" | Needs you |
| failed | Failed | danger | "Retry" | Needs you |
| canceled | Stopped by you (Home table says "Cancelled") | neutral | "View" | Finished |
| checked | Checked | info | "See the match" | Finished |

- **Final states:** converged, exhausted, aborted, failed, canceled.
- **Action rules** (the same on the card menu and the panel):
  - Start: draft only.
  - Pause: running or queued.
  - Resume: idle and paused or paused-needs-you.
  - Retry: idle and Needs a look, Failed or Stopped.
  - Rebuild: idle and Stopped by you, Done, Needs a look, Failed, Stopped or Checked.
  - Stop: any non-final state.
  - Delete: final or Paused by you.
- **Job fields:** id, name, slug, workspace_path, react_url, store_url, prefix, dev_theme_name, autoswap, auto_qa, qa_mode, status, status_detail, iteration, max_iterations, score_threshold (a fraction, e.g. 0.92), last_score (a fraction or null), score_history [{iter, score, at}], error, created_at, updated_at, started_at, finished_at, running, and (online only) cost {creditsUsd, budgetUsd, live}.
- **Round (iteration) fields:**
  - id, job_id, iteration, kind (clone | qa | fix), status.
  - **Round status words:** running → "in progress", succeeded → "done", failed, timed_out → "stopped — nothing happened for too long", aborted → "stopped", canceled → "stopped by you", regressed → "got worse than the round before", blocked → "paused, needs you", interrupted, killed → "stopped (paused)".
  - score, breakdown (includes the number of issues and the subscores presence/text/interaction), report_path, log_path, started_at, finished_at.
- **QA and score fields:**
  - **Subscores:** presence, text, interaction (each a fraction or null).
  - **Score weights:** default 0.5 / 0.3 / 0.2. The match is shown as a rounded % (one decimal in the panel title and timeline).
  - **Issue:** id, kind, page, title, detail. Informational issues are separate from scoring issues.
  - **Reports:** a sections report (presence, text, issues) and an interactions report (interaction, issues, informational).
  - **Settings:** defaultScoreThreshold 0.92, defaultMaxIterations 5, noProgressEpsilon, earlyStopOnNoProgress.
  - **Early-stop details** (written as plain sentences in the app):
    - "Done — 94% match after 4 rounds"
    - "Stopped at 88% match (goal 92%): no fix rounds left."
    - "Stopped: the match got worse twice in a row (now 71%). Have a look at the differences."
    - "Stopped: the match stayed at 85% for two rounds."
    - "Theme built — automatic checking was off"
  - **Other detail sentences:**
    - "Paused: nothing happened for 20 minutes"
    - "Paused: this step ran longer than 60 minutes"
    - "Paused: your AI plan's usage limit is reached. It opens again at 6:00 AM."
    - "Paused because Vibeport restarted"
    - "Paused by you"
    - "Waiting for its turn to start"
    - "Building the theme"
    - "Anything already built on the draft theme is kept."
    - "The check couldn't run: <reason>"
    - A budget message (online and engine): "…raise it and press Resume."
- **Live state:** working / running_command / waiting_jobs / waiting_ai_limit / quiet.
- **Progress fields:** step, planned, pages [{route, name, planned, built, hasTemplate}], totals {pagesPlanned, pagesStarted, pagesDone, sectionsPlanned, sectionsBuilt, changedThisRun}, files by type, elapsedMs, etaMs, cost, steps (each pending / running / done / failed / skipped), stepTotals.
- **Duration format:** "under 1 min", "12 min", "1 h 5 min".
- **Other types:**
  - **Preview phases:** queued, installing, starting, capturing, done, failed, stopped.
  - **Preview stages:** prepare, install, start, check, capture (each pending / active / done / failed / skipped).
  - **Activity event kinds:** step, cmd, net, out, ok, err, info.
  - **Setup steps** (ids signin / store / app / keys / test / site / clone): pending / active / done / failed / skipped. **Setup run phases:** running / needs_login / done / failed / canceled.
  - **Store-access results:** yes / no / signed-out / unknown.
  - **Framework labels:** Next.js, Vite + React, Create React App, Remix, Gatsby, Astro, "a JavaScript project".
  - **Saved store:** id, label, shop_domain, client_id, has_storefront_password, created_at, updated_at.
  - **QA engines:** playwright (quiet), headed (watch), chrome (own Chrome).
  - **Build engines:** claude-code, themebot. **Models:** opus, sonnet, haiku.
  - **Scheduler:** running ids, queuePaused, queuePausedReason.
- `shared/types.ts` holds Shopify section-contract types (setting types, section manifest, compile result). It is not user-visible.

---

## 14. Sample data

Four builds, consistent with the types.

1. **Wild & Sacred**
   - react_url `https://wild-sacred.vercel.app`, store `pwsmq4-ta.myshopify.com`
   - status `converged` (Done), match 94% of goal 92%, "Round 3 of 5"
   - draft theme "Wild & Sacred (Vibeport draft)"
   - started yesterday 14:05, last run 47 min, updated 2 h ago
   - Rounds: First build; Round 1 check 71.2%; fix; Round 2 check 86.8%; fix; Round 3 check 94.0%
   - Subscores in Round 3: presence 100%, text 92%, interaction 88%
   - Detail: "Done — 94% match after 3 rounds"
   - Activity lines:
     - `14:05:12 ▸ Build started for pwsmq4-ta.myshopify.com`
     - `14:51:40 · Round 1 checked · 71% match`
     - `15:08:03 · Round 2 checked · 87% match`
     - `15:30:27 ✓ Round 3 checked · 94% match`
     - `15:30:28 ✓ Wild & Sacred · Fixing differences → Done`
2. **Lumen Candles**
   - react_url `https://lumen-candles.lovable.app`, store `lumen-candles-2k.myshopify.com`
   - status `fixing` (Fixing differences), match 78% of goal 92%, "Round 2 of 5"
   - started 18 min ago, "18 min so far", score history 61% then 78%
   - Detail: "Fixing differences — 9 differences"
   - Live sentence: "Working, with 2 helpers · 6 min"
   - Progress: 5/6 pages done, 31/36 sections, 48 theme files, "About 8 min left", 86% written
   - Activity lines: `Round 1 checked · 61% match`, `Round 2 checked · 78% match`, and a live "Lumen Candles · Checking → Fixing differences"
   - Top issues:
     - Missing section — `/pricing` — "Comparison table"
     - Text drift — `/` — "Hero headline differs"
     - Dead control — `/` — "Newsletter button does nothing"
3. **Ridgeline Outfitters**
   - react_url `https://ridgeline.bolt.host`, store `ridgeline-outfit.myshopify.com`
   - status `blocked` (Paused, needs you), match 66%, "Round 1 of 5"
   - Detail: "Paused: your AI plan's usage limit is reached. It opens again at 6:00 AM." followed by "Everything built so far is kept. Press Resume to carry on from where it stopped."
   - The AI engine card shows "Paused — limit reached".
   - Home alert button "Retry"; the panel button is "Resume".
   - Toast: "Ridgeline Outfitters: Paused, needs you" (warning).
4. **Nimbus Studio**
   - react_url `https://nimbus.vercel.app`, store `nimbus-studio-9x.myshopify.com`
   - status `exhausted` (Needs a look), match 88% of goal 92%, "Round 5 of 5"
   - updated 3 days ago, last run 1 h 5 min
   - Detail: "Stopped at 88% match (goal 92%): no fix rounds left."
   - Home action "See what differs"
   - The panel shows "The match stopped short of its goal — Differences shows what is still off. You can look at the draft theme as it is."

**Other sample values:**
- **Projects page:** workspace "Shopify clones", "4 projects in Shopify clones.", status filter "All 4 / converged 1 / fixing 1 / blocked 1 / exhausted 1".
- **Connections:**
  - Account email `owner@example.com`.
  - Stores: `pwsmq4-ta.myshopify.com` ("Keys saved"), and `lumen-candles-2k.myshopify.com`.
- **AI engine:** "Claude · Anthropic · you@example.com · Max plan" **[say "AI engine"]**, with a today figure of "412k tokens, 3 sessions · $4.80".
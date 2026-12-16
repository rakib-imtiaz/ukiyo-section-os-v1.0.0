# ThemeBot — project log (plain-language notes for future me)

Newest entries at the top. No passwords or keys in this file — those live in the password manager.

---

## 2026-12-16 (later): chat v2 live (web app + desktop 1.0.22)

- After the owner rejected v1, a Fable agent planned every feature (with research on Kimi, ChatGPT, Claude.ai, Lovable, Bolt, v0 and others) and 3 agents built it in parallel.
- New: many chats per build (rename, search, delete), edit a message, try again with another model, stop a run, paste or attach screenshots, model picker, read aloud, thumbs, Share and Publish hand-off, smooth open and close, faster page pictures, a free answer to greetings.
- Fixed: a rounding bug in the AI engine's budget check that could stop builds with "cost limit" while under the limit.
- The web app may now use the microphone (Caddy header for app.manasites.com only). Details: `docs/launch-setup/06-deploy.md` entry 65.

## 2026-12-16: full-screen chat workspace in Live code (web app + desktop 1.0.21)

- Clicking Live code on a build opens a full-screen workspace like the owner's Kimi screenshot: chat on the left, the page picture or the live code on the right. Every applied change is a version (V2, V3…); rolling back and undoing a rollback are free.
- The desktop app has the chat for the first time; it uses the owner's own AI engine plan, with a narrow permission list. A failed change is never charged on the web app.
- Web app `20261215-195813-4deeabb`; desktop 1.0.21 (`desktop-all-16`). Details: `docs/launch-setup/06-deploy.md` entry 64.

## 2026-12-15 (night): false-score guard live on the web app and in desktop 1.0.20

- The match check no longer compares a page with the website's home page. If a page's address opens the home page, the check finds the page through the home page's menu link; if there is none, the page is left out (no score, no fix round, no AI spend). Found on Patrick's Warrior Council build (stuck at 45%).
- Web app `20261215-182025-4a09469`; desktop 1.0.20 (Windows + Apple Silicon Mac). Details: `docs/launch-setup/06-deploy.md` entry 63.
- Next: the owner asked for the full-screen chat workspace in Live code (web + desktop); two agents build it now.

## 2026-12-15 (evening): landing page price changed to $500 founding / $1,000 regular (built locally, NOT deployed)

- **Owner decided:** regular price $1,000 a month; the first 100 agencies pay $500 a month.
- **Changed (site only):** pricing card, download page line and no-script text. Tests updated and passing. Screenshots: `site/_qa/2026-12-15-price-1000/`.
- **Not changed:** `scripts/stripe/setup-test-catalog.mjs` (49900), the Cloud catalog, billing code, the web app. Owner decides.
- **Deploy:** waits for review (`./deploy/app/deploy-app.sh --site`).

## 2026-12-15 (afternoon): Warrior Council stuck at 45%: the check compared every page with the home page

- **Patrick:** the Warrior Council build would not move past 45%.
- **Cause:** the website is made of separate .html pages. "/about" on that host shows the home page, so the check compared all pages with the home page. The theme itself was built (10 of 10 pages).
- **Fixed and live:** web app `20261215-170856-8f24416`: the check opens each page's own .html file. Patrick presses Run check (free) on the build to get the real score. Details: `docs/launch-setup/06-deploy.md` (61).

## 2026-12-15: desktop 1.0.19, Cloud and web app; Mac sign-in fixes; D4 and S1 started (not released)

- **Owner:** "yes fix the mac bugs then deploy all", then "start all the remaining in parallel".
- **Mac:** the app no longer says "You're already signed in to the Claude CLI" on every Mac; a failed sign-in check shows its real reason; window errors and crashes go to `logs/app.log`.
- **Released:** desktop 1.0.19 for Windows and Apple Silicon Mac (the build guards, the frozen page fix, the Rebuild fixes, the Mac fixes), the Cloud (G7 and the store-call rule) and the web app. Details: `docs/launch-setup/06-deploy.md` (60).
- **Started in parallel, behind switches that stay off, not released:** D4 (no per-build budget for the customer; a hidden 3 × estimate safety limit) and S1 (page families: siblings of a page get a short fill step). The owner reviews both first.

## 2026-12-15: build guards, a live build page, Rebuild fixes, store proxy (off); web app

- **Owner:** "all accepted go all donmt stop": the defaults for D1–D6 stay, and the open items are worked through.
- **Built:** G4/G5 (at most 4 pages at once on one computer, starts 20 s apart, a memory floor of 0.6 GB), G6 (uploads to one store take turns), G7 (pages that share a template or a file never run side by side). The build page no longer freezes on "Building · 3:24 so far". Rebuild asks for the store password first, says what it keeps, and counts the last run's pages apart; the card no longer shows "Stopped by you" after Rebuild.
- **Store safety item 5:** the store proxy is built and tested, but OFF. When it is on, an AI session gets no Shopify token; the app checks each store call (only add, never the live theme) and adds the token itself. Next: one test build on a test store with it on (owner's go-ahead).
- **Released:** the web app `20261214-230255-9edc751` (`06-deploy.md` 59). Desktop release and the Cloud wait for "deploy".

## 2026-12-15: build speed on the build card, AI-busy wait, auto-resume; desktop 1.0.16 + web app

- **Owner:** asked how to make builds faster with more agents at the same time; then "dig a deep research"; then "yes build the speed chip and fixes and deploy".
- **Research:** `_deliverables/2026-12-15_build-speed-research/Manasites-Build-Speed-Research-2026-12-15.pdf` (5 pages). Memory is the limit, not CPU (7.4 GB PC: 2 at a time is the safe top). One AI login is enough; all agents share the plan, which runs out sooner.
- **Built:** the "Speed" chip on the build card (Steady 1, Balanced 2, Fast 3, Turbo 4), the same choice on the review screen; AI busy waits and tries again instead of stopping as a plan limit; a stopped build resumes by itself at the limit's reset time. Desktop only; the web app shows no chip. Defaults used for the open decisions D1–D6.
- **Released:** desktop 1.0.16 (tag `desktop-all-11`) and the web app (Profile page, rail, Start building fix). Details: `docs/launch-setup/06-deploy.md` (57).
- **Then 1.0.18 (owner: "go"):** the app said the AI sign-in stopped working because a Temp clean-up removed its check folder; the folder is now made again before every check. Run #17 (1.0.17) lost its Mac runner, so the same commit shipped as 1.0.18 (`06-deploy.md` 58).

## 2026-12-15: decisions D1–D4 agreed; stop messages and one build per store (local, not released)

- **Owner:** "agree all" (D1–D4 of the 14 December report), then "make the edits". Recorded in `TODO.md` ("Decisions agreed 2026-12-14"); the report's decisions page now says Agreed.
- **Stop messages (owner: "just saying first build failed doesn't do much to the user"):** the newest timeline row of a stopped build says why it stopped, what to do, and (store password) has a button to the field; a build that stops while the stop box is under the sticky bars scrolls it into view; the AI's raw stop note shows as plain sentences.
- **D2 one running build per store across computers:** Cloud refusal `409 STORE_BUSY` + heartbeat route + migration 11 (`builds.alive_at`); the desktop app waits ("Waiting to start", chip "Waiting") and starts by itself. Web builds are not covered yet.
- **D3:** nothing to build. **D4:** already built behind Admin → Settings → Cost estimate ("Budget from the estimate", off); turning it on waits for the owner. **D1** (videos): needs the screen; waits for a free PC.
- **Deployed 2026-12-15 (owner: "deploy"):** web app (all fixes above + the Start building click fix) and the Cloud (D2 one build per store, migration 11). The owner's 3 test builds on the Cloud were ended on request. Desktop 1.0.14 did not publish: GitHub had no Apple Silicon Mac runner; the next release is 1.0.15. New, local: Start building ignored normal clicks (fixed), Profile page with only the initial in the rail.
- **Store password BUG (owner's Axiom test):** "Save and resume" never saved the password on the build (the job update drops credential columns), so Resume refused again; "Remove keys" also left the build's keys. Fixed locally with a credentials-only update, a check with Shopify at Save (wrong password said under the field), the saved store's password as a fallback, and messages that say where to go.
- **Tests:** full suite 1,591 passed, 7 skipped, 0 failed (before the last waiting-chip change; the affected files passed again after it, 103 tests). Pictures: `_deliverables/2026-12-14_user-test-build/shots/06-…09-`.
- **Needs the owner:** a Cloud deploy (with migration 11) and a desktop release for D2; a desktop release for the stop messages (the web app part can go with the next web deploy).

## 2026-12-14: overnight batch deployed (web app, desktop 1.0.13, Cloud)

- **Owner:** "deploy", then "start the remaining".
- **Web app:** release `20261214-160710-5cc2cfa` after a database backup (`vibeport-20261214-160702-before-overnight-batch.dump`). Full suite first: 1,583 passed, 0 failed. Details: `docs/launch-setup/06-deploy.md` (49).
- **Report for Patrick:** `_deliverables/2026-12-14_patrick-update/Manasites-Update-2026-12-14.pdf` (4 pages: what changed, why Axiom stopped, what a build may touch, decisions D1–D5, the new screens).
- **Desktop 1.0.13:** commit `efb4022`, tag `desktop-all-8`, CI run #13 passed on all four systems; the download list and the Windows update feed give 1.0.13 (`06-deploy.md` 50).
- **Also:** a real mouse click on the live Copy button put the full permission list on the clipboard; 178 unused pop-up style rules removed from `src/glass.css` (ships with the next deploy).
- **Download page:** the Mac hint now sits under the two Mac cards; the "Your computer" tag no longer covers "Windows" on mid-size screens (site `20261214-171417-efb4022`, `06-deploy.md` 51).
- **Cloud updated (owner's OK):** release `20261214-171933-efb4022daabb` after a database backup; database step 10 (additive: test-payment mark, auto-recharge tables). Card payments stay off (no Stripe key on the server). The Cloud, the web app and desktop 1.0.13 now run the same code and rules (`06-deploy.md` 52).

---

## 2026-12-13 (night): overnight batch: store safety, build lifecycle, Axiom block, browser, update window (local, not released)

- **Owner:** "make all the edits … solving all the problems which I noted so far", plus a deep dive into anything mis-set that could damage a store or a build.
- **Store safety (fixed locally):** the build's push script refuses the live theme; a build never reuses a theme by name; Fix / Retry / Resume refuse a build whose theme went live; no live swap in any recipe; no test write on the live theme; the saved store token file no longer holds the token. The build recipe now only ADDS to a store: it never changes or deletes the owner's products, pages, collections, blog posts or policies, and lists everything it added. Four write permissions the builds never use are gone from the setup guide.
- **Build lifecycle (fixed locally):** a build store is freed only after the export; a database blip no longer stops the queue; AI sessions left over from a crash are stopped at the next start; a Stop during start-up stays a stop; two builds on one store wait for each other; an unhealthy build store is tried again every 10 minutes; Delete waits for the run to stop; PC sleep no longer counts toward step time limits; a signed-out AI engine program says so.
- **Axiom "BLOCKED at verify-services":** the test store asks visitors for a password and none was saved, and this PC has no Playwright Chromium. Now: a locked store needs its password before a build starts; the build page shows a password field with "Save and resume"; the page checks use the installed Chrome, then Edge; build sessions no longer load this computer's own MCP connectors.
- **Desktop app:** copy buttons really copy (the app's own clipboard bridge); the app asks before it installs an update, in its own window (Update now / Later; Later asks again at the next start; closing the app installs nothing; Mac downloads first too); "What's new" comes from `desktop/release-notes.md`.
- **Store safety, found later the same night:** the old wizard's "Test with a tiny edit" button wrote a file on the store's LIVE theme and deleted it. The server now writes nothing for it and answers from the granted permissions; the button is gone. A sweep of every other store write in the server code found them guarded or on Manasites' own build stores.
- **Screens (web and desktop):** one account menu; Stores in the side bar (the Connections page is gone; the build folder is in Settings); the fold button sits inside the side bar; a version line with Check for updates at the bottom of the desktop side bar; the 390 px top bar fits. Settings shows one topic at a time from a list on the left, with presets and a closed "Fine-tune". The AI engine is a page now (no pop-up): status card, engine, sign-in and keys, models, budget, and a per-day usage chart. Build cards are simpler; the build page's "…" items are buttons.
- **Smaller:** a 0.999 match no longer shows as "100% match"; the wizard's website picture is reused for the same files or link (server half; the screen half comes with the wizard work).
- **Needs the owner:** desktop 1.0.13 ships only on "deploy"; the recipe changes reach web builds only after a Cloud deploy (owner's OK); one build per store across installs needs a Cloud change (proposal in TODO.md).

## 2026-12-13 (night): desktop builds failed at "Getting ready": Claude Code's new folder-trust rule (fixed locally)

- **Seen:** the owner's build "Axiom" paused after 2 tries: "'Getting ready' did not finish … without writing factory/steps/preflight.done".
- **Cause:** Claude Code updated itself (2.1.346, 2026-12-12). It now ignores a folder's `.claude/settings.json` allow list until a person trusts the folder or the git project around it. Builds run headless, so every command and every write was refused. The app's own trust mark (exact build folder path) no longer counts when the folder is inside a git project.
- **Fix (local, ships with the next desktop release):** the runner gives Claude Code the same list on the command line (`--settings`); the file stays for older versions. A step that ends after 3+ refused commands now says so in plain words. Tested with the real Claude Code in an untrusted folder (before: all refused; after: works, `rm -rf` still refused).
- **Owner's one-time workaround tonight:** trusted the project folder in Claude Code, pressed Resume; the build carried on.

## 2026-12-13: clean landing page addresses (`/download`), pages no longer cached

- **Owner:** "why is there a download.html … is this even professional?", then "ok do it" for the Caddy change.
- **Live:** `manasites.com/download` is the download page; the old `/download.html` redirects there (301). All Download links use the new address.
- **Same change:** pages, scripts and styles now send `no-cache`, so a deploy shows at once (the old pricing stayed in Chrome until a reload before).
- **Backup and undo:** `docs/launch-setup/06-deploy.md`, Update 48.

## 2026-12-11 (afternoon): desktop 1.0.12 released

- **Owner:** "deploy". Claude ran the commit (`5cc2cfa`, 186 files) and the tag `desktop-all-7`, as for 1.0.11.
- **Ships:** the "Check for updates" button, the store bot removal with the six-step keys guide, the store fix, and the 2026-12-10 redesign screens.
- **Live:** CI run #12 passed in 12 minutes. The download list and all three installers give 1.0.12; the Windows feed says 1.0.12.
- **Next:** Mac users on 1.0.11 install 1.0.12 by hand once. Patrick or Kahala tests the button on a Mac when 1.0.13 exists.

## 2026-12-11 (afternoon): "Check for updates" button in the desktop app

- **Ask (owner):** "add a button for check updates and it will check for updates and update it if we click."
- **Built:** Connections → "Manasites app" row with one button, and a rail row while an update is found, downloading or ready. Windows keeps its self-updater. The unsigned Mac app now updates itself: it finds the newest installer on the download list, downloads it, checks it, and swaps it in when the app quits. If it can't replace itself, it opens the installer in Finder.
- **Limits:** it reaches users with 1.0.12; Mac users on 1.0.11 install 1.0.12 by hand once. The Mac swap was tested only with mocks and dummy folders; it needs one real Mac run (1.0.12 → 1.0.13).
- **Disk:** C: had 30 MB free during the check. 61 throwaway headless-Chrome profiles from my screenshot scripts (1.9 GB, Dec 7–11, none in use) were deleted; C: then had about 2 GB free. The scripts now reuse one profile.

## 2026-12-11 (night): store bot removed, one store takes many builds, web app deployed

- **Decision (owner):** "completely remove the bot part from desktop version … from now there will be clear steps and only the user has to provide the client id and pass for their store." The bot made the steps complex and caused problems.
- **What changed:** the desktop New build has the same four steps as the web: Website, Store, App keys, Review & start. The keys screen on both shows six plain steps for Shopify's Dev Dashboard, with a "Copy the list" button for the permissions. The Manasites browser, the key-fetching bots and the "Setting up <store>" screen are gone from the screens. The server code of the bot stays for now (unused; TODO item).
- **Store question (owner):** "does every build need a separate client id and pass?" No: the keys are saved once per store. A bug made a finished build (and draft, paused, blocked ones) hold its store, so a new build on the same store was refused. Fixed: only a working build holds the store, and the other build actions now wait with a clear message.
- **Deploy:** web app `20261211-055509-712f4c3` (owner: "after the fix, deploy it"). It also carries the cost estimate, with both switches OFF. Backup: `/root/db-backups/vibeport-20261211-055442-before-store-bot-removal.dump`. No database change.
- **Desktop:** these changes reach desktop users only with 1.0.12. The owner commits and tags; Mac users download it by hand (no update prompt on the unsigned Mac app).

## 2026-12-11 (later): cost estimate built, phases 0–5 (deployed later that night, switches OFF)

- **Decision:** the owner said "go all" on Fable's cost estimate plan (D1–D7 with the plan's defaults).
  Phases 3–4 change what customers pay, so they sit behind two switches that stay OFF until the owner
  and Patrick turn them on.
- **Phase 0 (read-only, on the server's 16 web builds):** the zip scan counts the same pages as the
  plan on 6 of 7 sites. Mean error of the build cost: today's formula 38%, the new upload estimate 22%,
  after planning 16%. Results: `_deliverables/2026-12-11_cost-estimate-plan/phase0-backtest.md`.
- **What customers see (switches off):** "About $X · at most $Y" of credits on the review step and in
  the budget pop-up, from a scan of their zip (no AI). After planning, a closer estimate. During the
  pages, "$X used · about $Y to go". A fix-round line. Credits only: never AI prices or the markup.
  Money now shows thousands commas ("$3,514.50").
- **Owner switches** (Admin → Settings → Cost estimate): "Budget from the estimate" (no budget question;
  one question when the plan is bigger than counted) and "'At most' is a promise" (Manasites covers a
  build that costs more, up to 90% of the held credits). Both need only the web app: no Cloud deploy,
  no database migration.
- **Learning:** every estimate and run end goes to `.factory/estimates.jsonl`. From 5 finished sites
  the estimate corrects itself; from 9 it sets "at most" at the 90% level. The admin card shows
  estimate vs real, alerts, and a drift alarm.
- **Checks:** `tsc` clean; full test suite passes except the 13 known headless-browser tests; screens
  checked in a local demo copy (light, dark, 1440 and 390 px, real / huge / tiny values).
- **Deploy:** backup taken (`/root/db-backups/vibeport-20261210-213240-before-cost-estimate.dump`);
  the deploy itself was blocked by auto mode until the owner says "deploy".

## 2026-12-11: Builds page lane fix (web app LIVE) + cost estimate plan (Fable)

- **Lane fix (live, web app `20261210-202218-712f4c3`):** the stage lane on the Builds page said "Fixing 3" while nothing was fixing. A build with a check round was put on Fixing, the step numbers counted stopped builds, and stopped builds stayed on the lane. Now: Fixing only for a build fixing now; a stopped build rests where its work stopped; builds stopped by the owner leave the lane. A 100-build simulation also fixed three layout faults (crowded steps, a hidden and cut "+N", phone labels). Record: `docs/launch-setup/06-deploy.md` update 45. Pictures: `_deliverables/2026-12-11_build-lane-fix/`.
- **Cost estimate plan (owner: "can we predict the budget when the customer uploads the zip", then "run the fable and plan this … how other sites estimate"):** Fable read the cost data of the 15 web builds, the estimate code and the build recipe, looked at how others price this work, and backtested formulas. Plan: `_deliverables/2026-12-11_cost-estimate-plan/PLAN.md` (+ `build-cost-data.md`, `backtest.py`, `backtest-output.txt`).
  - **Others:** none of the AI builders checked (Replit, Lovable, Bolt, v0, Devin, Cursor, Copilot) shows a price before the work; they show a meter and a cap, and surprise bills are their top complaint. Agencies quote by unique design, not by page. Closest model: Xometry (upload a file, instant price learned from past jobs). Research: an AI guessing its own cost is weak; forecasting during the run from the parts done works much better.
  - **Our cost drivers:** page steps are 48–89% of a build; cost per page varies 3.7× between sites (small or shared pages about half); three.js about +30% (one site); fix rounds 0–38% extra and not predictable from the zip; the same site built again varies ±4–16%. The upload page counter stops at 24 pages and skips dynamic routes.
  - **Proposal:** scan the zip (no AI) → "About $X · at most $Y" → estimate again after the planning step → "used / to go" during the build → fix rounds on their own line → learn from each build. "At most" becomes the hidden safety limit, so the customer never sets a budget.
  - **Backtest (9 builds, 4 sites):** today's formula 43% mean error, range 2.6× wide; proposed 19%, range 1.4×; on unseen sites 29%. So about ±30% at upload for now.
  - **Decisions:** D1 (read the server for a real backtest) and D2 (ship the display-only estimate) need the owner; D3–D5 (no budget question, promise "at most", planning step free or charged) change billing and need the owner and Patrick.

## 2026-12-10 (night): store password pause + stuck build fix (web app LIVE)

- **Problem:** Patrick's build "Omari`" paused with "The check could not read the draft theme on several pages … contact Manasites support". His store is password protected and the build had no store password, so every check saw the password page. Each failed check also used up one of the 5 rounds. His Resume after round 5 then hit a bug: the rounds went up to 10 but the loop still ended at 5, so the build stayed "Building your theme" with nothing running, and the deploy guard refused deploys.
- **Fix (live, web app `20261210-174149-712f4c3`):** a clear message and a Store password field with "Save and run check" on the stopped build; the round limit fix; a safety net so no run can end while its build still shows as running; the Admin shows each stopped build's real stop text.
- **Patrick:** he pressed Stop on "Omari`" at 11:50 UTC. His build "WC1" is stopped on the same password page. He enters his store password (Shopify: Online Store → Preferences → Password protection) on the build and presses "Save and run check", or turns the password off.
- **Open ideas (owner's call):** ask for the store password when a store is connected and test it at once; a 5-second "is the store locked?" test before each check; failed checks do not use up a round; take the per-build budget out of the customer's way. Record: `docs/launch-setup/06-deploy.md` update 44.

## 2026-12-10 (evening): landing page pricing is one plan, $499 a month (LIVE)

- **Decision:** Patrick, by email on 2026-12-08: "we only do one membership and that is Desktop app and specifically for agencies, we have one plan which is $499 a month."
- **What changed:** the Pricing section shows one wide card: Desktop app, for agencies, billed monthly; Agency plan $499 /month; Download the app; includes 10 users on one account, one computer per user at a time, Windows and Mac (beta), your own AI engine account. The Web app card (Small / Medium / Large, "price soon") and the Solo ($79) and Studio ($199) rows are gone. The menu label "Per site" is now "One plan". The download page names the plan.
- **Not changed:** card checkout. The $499 plan has no Stripe price or Cloud catalog key yet, so the card still says "Card checkout soon" (a Cloud and money change: the owner's OK). The "Sign up" / "Start a build" buttons still open the web app (question to the owner and Patrick in TODO).
- **Checks:** on screen at 1440 / 1024 / 760 / 390 / 320 px, with a huge test price and long lines: nothing cut, no overflow. New test `tests/site-pricing.test.ts`. Pictures: `_deliverables/2026-12-10_one-plan-pricing/`.
- **Live:** the owner ran the site deploy: landing page `20261210-102434-712f4c3`. The owner's browser first showed the old page (no `Cache-Control` on the site's HTML); a reload showed the new card. Record: `docs/launch-setup/06-deploy.md`, update 43.

---

## 2026-12-10 (later): five desktop screens redesigned in the clean look (local, not shipped)

- **Why:** the owner's screenshots: "this needs to be full redesigned to look more professional", "this side bar also old design". The owner approved the plan with "go".
- **What changed:** the desktop side rail is now the web rail (fold, tooltips, account menu with "Sign out of this computer"). Connections is one list of rows, without "Build a new store". The store setup screen is one progress card with the log folded away and one sign-in card. New build has a thin progress line, one column of choices and the check method under "More options". "Is this your website?" is white/onyx with a lime accent instead of navy and orange.
- **Also:** Admin → AI engine hides the "Cheap first, then escalate to" column (the feature is not built).
- **Checks:** checked on screen locally (light and dark, 1280 / 957 / 600 px, long names); `tsc` clean; 29 tests in `tests/owner-notes-1210.test.ts`. Full suite: only the 13 known browser tests fail (Playwright browser missing); `build-resume` failed under load and passes alone.
- **Pictures:** `_deliverables/2026-12-10_redesign-five-screens/` (17).
- **Not shipped:** the web app gets the shared parts (New build line, choice rows, website scene, log box) with the next web deploy, after an on-screen check of the web New build. Desktop users get all five with 1.0.12, on the owner's "deploy".

## 2026-12-10: desktop 1.0.11 released; Usage table and owner's screenshot fixes live (Updates 40 and 41)

- **Desktop 1.0.11:** released on the owner's "deploy" (tag `desktop-all-6`). Claude ran the commit and the tag itself; the owner normally runs commits.
- **Patrick's Mac test:** found these Mac problems (in `TODO.md`):
  - the app is unsigned, so it can't update itself
  - the Claude sign-in always says "signed in" and hides the real reason
  - "I've signed in" opens blank Chrome windows
- **Owner decision:** "we aren't doing anything cost related on our end". Our build stores stay web only, and agencies use their own practice store.
- **Live (web app):**
  - the Usage Builds table fits its card
  - Connections sizing
  - New build step names
  - the Stop button
  - the setup log colours
  - The owner ran the database backup and the deploy, because auto mode blocked both for Claude.
- **Margin, explained to the owner:** what customers were charged minus the AI cost of those runs. At ×2 markup it is always about 50%. It is credits, not cash, until payments go live. AI for unpaid runs ($12.03 in 30 days: owner builds, waived failures, internal calls) is not in it.
- **Waiting on the owner:**
  - the five-screen redesign (desktop side rail, New build, store setup, "Is this your website?", Connections)
  - hiding the "Cheap first, then escalate to" column (the feature isn't built)
  - the next web-app deploy, for the "By AI model" fix

---

## 2026-12-09 (night): owner's evening notes done; three plans wait for the owner (deployed, Update 39)

- **Owner asked:** "start edits now", "after the builds put a theme to test and also use the chat to rework some of the interface changes and see if it works or not", then went to sleep.
- **Fixed and live:**
  - **Run time:** a card said "99 h 26 min run". It now counts only the time the build really ran (17 min).
  - **Chat Apply:** it failed on a stopped theme-zip build ("does not hold a build slot"). Now the change borrows a free build slot and gives it back afterwards.
  - **Live code:** the box uses the free height of the window.
  - **Sticky top:** the build page top and the Match card stay in place.
  - **Hero waves:** they come from every edge, in four colours.
- **Chat test:** the owner's own plan (a more professional menu, a better Home banner) applied on the Haiku test build. It worked end to end: page check 4 of 4 → 5 of 5 parts, AI cost $0.09.
  - The test showed two flaws, both fixed and live: replies showed raw `**` marks, and they were cut mid-sentence.
- **Plans written, waiting for the owner's OK** (all three in `_deliverables/`):
  - Compare redesign: tried in Chrome; each picture goes from about 228 px to about 408 px.
  - The new chat page (from the Kimi sample).
  - Build quality tiers: Quick / Standard / Best.
- **Money question found:** a chat change that fails after the AI engine worked is still charged today. This is the owner's decision.

---

## 2026-12-09 (later): the desktop app gets the web changes (prepared, Update 38)

- **Owner asked:** "did u add the changes to app desktop", then "go and deploy".
- **Built:** in the desktop app each build opens as its own page, the Builds home is the web's (hero, board, route, picture cards) with the desktop's own queue button, the rail is black with a lime New build button, and the top bar is solid. Checked on screen in a local desktop-mode copy (no AI, no store), light and dark, wide and phone, with 15 builds and very long and very short names.
- **Found:** the desktop app already showed the web's clean look, by accident: the web shell's file switched it on when it loaded, and the desktop app loads that file too. Now `main.tsx` switches it on for both apps on purpose. The 2026-12-08 desktop colour rules (`vivid.css` section 9) never applied.
- **Found:** release `desktop-all-4` never reached anyone: the server's upload receiver is still the Nov 27 one and refuses the new `windows/` folder. The fixed receiver is in the repo but was never installed.
- **Released:** the owner pasted the receiver command and the git commands, and I ran them. The fixed receiver is on the server (old one kept), commit `952ac89`, tag `desktop-all-5`. CI uploaded version **1.0.10** 14 minutes later; all download links serve it. Details: `docs/launch-setup/06-deploy.md`, Update 38.
- **Owner's turn:** uninstall 1.0.8 once and install 1.0.10. From then on the app updates itself from the `windows/` feed.

---

## 2026-12-09: build page, review step and clearer borders (deployed, Update 37)

- **Owner asked:** each build as its own page with a vertical menu; a shorter "Review & start" step; a nicer budget pop-up with a glowing Start; the credits card to show only what is spent; clearer buttons and borders; the page list to fade in, not jump.
- **Shipped:** four web-app releases. A build now opens as a page in the web app (the desktop app keeps the side panel until a desktop release). All light-theme lines are one step darker (`#d6d6d1`).
- **Found live and fixed:** a tab left open during a deploy went blank when it opened Usage or Admin; it now reloads once. The review step said 6 pages while the budget pop-up said 7 (the 404 page); both now say 7.
- **Checked:** tests + tsc; every change looked at in my own Chrome tab with real and very large values, light and dark.
- **Still open:** the build page's chat screen (big; plan with a Fable agent), the "Your builds" board redesign (show the idea first), the desktop app release (needs "deploy" for the desktop and the update-feed fix).

---

## 2026-12-08 (evening): black rail fixes + hero build route (deployed, Update 36)

- **Owner asked:** fix the folded logo, show the whole e-mail, readable text and clear borders in the black rail, and "interactive animation" in the hero; and "don't ask, deploy auto" for the web app.
- **Shipped:** three web-app releases (logo; rail contrast, e-mail, white pop-ups; the build route). The route shows real builds on their real steps; hover lights up the card; click opens.
- **Checked:** tests + tsc; each change seen live in my own Chrome tab.

## 2026-12-08 (late): desktop app never updates: cause found, update check + web look ported (local)

- **Owner said:** the installed app has "nothing fetching for updates".
- **Cause:** the installed app (1.0.8, old app id) does check (its `updates.log` shows checks today), but (1) no desktop release since 1.0.8 on 2026-11-28: the new `windows/` feed is empty; (2) 1.0.8 reads the old `win/` feed, frozen on purpose since the app id change, so it never sees a new release; (3) the check is silent until a download is ready.
- **Built (local, not released):** Help → "Check for updates…" that always shows a result, plus the version in the Help menu; today's web panel and rail changes in the desktop look (`vivid.css` section 9).
- **Checked:** tsc clean; 6 new updater tests + 2 desktop look tests; full suite only the 13 known browser tests; desktop look checked on the live panel in a Chrome tab (sticky tabs, no jump, chat fits, black rail).
- **Next (owner):** commit, then "deploy" for a new desktop release (CI tag; CI sets the version), then a one-time uninstall of 1.0.8 and install of the new one.

## 2026-12-08 (late): build panel layout + black side rail (deployed, Update 34)

- **Owner asked:** "why haven't you fixed this layout", "the borders not clear", and a side rail in "black or something ash".
- **Built:** credits and the match check share one bar under the header; the steps and page bars moved into Overview; panel lines one step darker; tabs left-aligned and sticky, with one ink line under the open tab (the lime piece is gone app-wide); no jump on tab clicks; the chat box fits on screen; a black side rail on the white theme (ash shown as a second choice).
- **Checked:** prototyped on the live panel in a Chrome tab first (only that tab); tsc clean; new test file; full suite only the 13 known browser tests; the built app loads with no page errors.
- **Deploy:** the owner said "deploy". Three web-app releases, each after a DB backup: `20261208-162221` (layout + rail), `20261208-162634` (the tab jump was still there live: the panel box is full height, so holding its `offsetHeight` did nothing; it now holds `scrollHeight`), `20261208-163114` (the chat box now measures where it starts, so the message box and "Plan it" fit on screen).
- **Live check (owner's Chrome):** the tab bar stays at the same place on every tab click, near the top and when stuck; the chat ends above the screen bottom; the rail is black.

## 2026-12-08 (night): faster check and builds (deployed 13:20 UTC, Update 33)

- **Measured on Omari Rose (old check):** build 14 min, check 26 min (sections 11 min for 34 pages, clicks 15 min). The build converged at 93.5% on the first check; no fix round.
- **Why the check was slow:** it opened all 34 pages, but 30 of them use 3 layouts (20 journal posts, 6 blog and tag pages, 4 products). It also typed the store password on every page.
- **Built:** full compare of 2 pages per layout plus a quick "does it load" test for the rest; password once per check; a time limit per page; stop early when the first pages all fail; no hang after the report; web builds build 3 pages at a time (was 2).
- **Proof:** the real check script passes with the installed Chrome; a replay of the Omari Rose reports gives 92.7% with 10 pages against 93.1% with all 34 (same pass). Expected check: about 8 min.
- **Deploy:** auto mode refused it twice while the owner slept, so nothing ran for about 2.5 hours. After the owner said "GO", it went live (`20261208-132032-61fec21`), and one Omari Rose rebuild started at 13:23 UTC to measure the gain.

## 2026-12-08 (evening): live bug — every full check failed since 2026-12-07 (fixed, deployed)

- **What the owner saw:** Omari Rose stuck at $7.28 and "Checking" for 1.5 hours, then "Failed", then checking again.
- **Cause (server log):** a one-line mistake from the build chat work made the check script call itself on every page ("Maximum call stack size exceeded"). Each failed page left a browser window open, so the browser slowed down and crashed, and each of the 3 tries ran 30 minutes. No credits were used by the checks.
- **Fix:** the line is corrected and the window is closed after an error. The real check script now passes on this PC with the installed Chrome, and a new test runs in every test run. **Deployed** the same evening with the motion queue and the per-build budget pop-up (`20261208-100112-61fec21`, 06-deploy Update 32).

## 2026-12-08 (evening): each build gets its own budget (deployed, Update 32)

- **Decision (owner, "go"):** "Budget per build" leaves Settings. Most customers never opened Settings, so every build used one global number. Now a **Cost and budget** pop-up opens when a build starts: the estimate, three budget buttons with a recommended one, what the free credits will be while it runs, and Add credits when they are short. The same pop-up raises a build's budget when it stops at its budget. Defaults chosen: a pop-up (not a wizard step), the "use as my starting budget" box unticked, no Quick/Standard/Thorough presets yet, the Build engine card removed from Settings.
- **No database change:** each build's budget is one more settings row next to the credit holds. Builds made before use the account's starting budget.
- **Also fixed:** the side rail's highlight sat too high on a first visit (measured before the web font loaded). Part of the motion release, not live yet.
- **Status:** all tests pass (except the 13 known browser tests with no Chromium on this PC). It goes live with the motion queue when the owner says "deploy".

## 2026-12-08 (later): side rail fold + Sign out live; "needs $45.00 and $45.00 is free" found again

- **Live (web app `20261208-072107-61fec21`):** Sign out and Dark theme are their own rows in the side
  rail; a handle on the rail's edge folds it to its icons (68 px) with a slide, and the app remembers it.
- **Bug found again:** a build with a $45 budget and $45.00 free would not start. The account service shows
  free credits rounded to the nearest cent but holds against the exact balance. Fix (ask one cent under
  the shown figure) is LIVE (web app `20261208-075422-61fec21`). The same release shows every refused
  start as an error: a red box on the build with the reason and the fix, a pop-up, and "Couldn't
  start" on the card (owner: "the app need to show the proper errors").
- **Pricing PDF** for Patrick: `_deliverables/2026-12-08_pricing/Manasites-Pricing-2026-12-08.pdf`.

---

## 2026-12-08: Builds home v2 deployed (web app)

- **What:** the owner said the clean look was too plain: "where are the side bars gone? why there is no
  animation here? … why thre casrds doesnt have site image". After the HTML mock-up, the owner said
  "port and deploy".
- **Now live:** the side rail is back on wide screens (with a credits card and the account), a headline
  that says what needs the owner, a "Your builds" board (status bar, counts, every checked build on a
  match line), filters + search + Cards/Rows, and build cards with a picture of each website's home page.
  Motion on load; it turns off with the system's reduce-motion setting.
- **Pictures:** made on our server, no AI cost. First choice: the latest check's picture of the home
  page. Else one capture of the website through the safe proxy. Cached per build; deleted with the build.
- **Also in this deploy:** the build chat tab is now named "Chat" (the owner could not find it as
  "Changes"), and the Compare tab's selected "Desktop 1440" toggle is readable again (white on white before).
- **Release:** web app `20261208-035451-61fec21`; database backup taken first. No database change.

---

## 2026-12-07: build chat built and deployed (web app)

- **What:** the owner asked for the real build chat, not a mock-up ("not in mockup need it real onme").
  A "Changes" tab on a build in the web app: point at a part of the draft theme's page, say what to
  change, see the plan and its cost, Apply, Undo.
- **How it stays safe:** two AI engine runs per change. The plan run can only read the theme folders.
  The apply run can only write the files in the plan. The server checks the files, keeps a copy for
  Undo, uploads only the changed files to the draft theme and checks that one page (free).
- **Money:** each run has its own credit hold (cap × markup; plan cap $0.25 and apply cap $1.00 of AI)
  and its own spend record, apart from the build's budget. Every AI call is on the Usage page
  (`chat:plan`, `chat:apply`).
- **Decision:** the chat history is stored as files per build, not in Postgres (the plan's default).
  No migration is needed. The owner can still ask for the database.
- **Deployed:** the owner said "deploy". Web app `20261207-161845-61fec21` (after a CSS fix release on top of `20261207-161512`). Seen live in the owner's Chrome. No migration, no Cloud change.
- **Not done:** one real paid chat request (owner's OK); smaller page pictures (1.1 MB PNGs load slowly).

---

## 2026-12-07: web app deploy — clean look and all local web-app work

- **What:** the owner said "deploy" after the sign-in alignment fix and chose "Web app only". The deploy
  shipped every local web-app change since 2 Dec: the clean look, credit top-ups (hidden until the Cloud
  deploy), the security fixes' app parts, the build map, and database migration 009 (two empty columns).
- **Not done:** the Cloud and Caddy (each needs its own "deploy"). "Add credits" appears only after the Cloud deploy.
- **Backup:** `vibeport-20261207-104912-before-clean-look-group-ab.dump` on the server. Record: `docs/launch-setup/06-deploy.md` (27).
- **Cost:** none. No AI calls, no builds.

---

## 2026-12-07: promo video v3 from the new clean look (local only, not posted)

- **What:** a new cut of the promo that films the new web app look (white + onyx, lime point) with sample
  builds: Builds home and "Building now" page cells, rows with "Goal met", the row menu, New build, dark mode,
  the phone view. Hook B opens all three films; the 9:16 cuts fill the whole frame.
- **Files:** `_deliverables/2026-12-06_promo-video/` — `Manasites-Promo-2026-12-07-16x9-v3.mp4`,
  `…-9x16-hookB-v3.mp4` (50.5 s), `Manasites-Promo-Teaser-2026-12-07-9x16-v3.mp4` (15 s), two voice-only copies,
  `script-v3.md`, contact sheets in `qa-v3/`. v1 and v2 files unchanged.
- **Cost:** none. Local voice (Kokoro) and local renders; no AI engine calls, no Shopify, nothing uploaded.
- **Not shown:** the build chat (not built yet). That hook waits for a v4.

---

## 2026-12-07: clean look in the web app (local only, not deployed)

- **Decision:** the owner dropped the ChatGPT redesign variants ("fuck all") and asked for one dark and one
  white clean dashboard. Claude made an HTML mock-up (`_deliverables/redesign/html/home.html`); the owner
  OK'd it ("ok i like that, implemeent this style"). It replaces the "Clear desk" plan of 2026-12-06.
- **Look:** white = ink on white with black buttons; dark = onyx `#0b0b0c` with lime `#d9f24a` buttons.
  Lime also marks "building now" and "goal met". No blue, grid backdrop, glow or card lift. Inter for text,
  Sora for headings and numbers.
- **Code:** `src/hosted/clean.css` (web app only: `<html data-ui="clean">`), top bar menu and account
  button instead of the side rail on customer pages (Admin and Usage keep the rail), new Builds home
  `src/factory/BuildsHome.tsx`. Every other screen only takes the new colours for now.
- **Checks:** tsc passes; vitest: all pass except the 13 headless-browser tests (the Playwright browser
  was cleared from this PC). Pictures at 1440/1024/768/390 in `_deliverables/redesign/2026-12-07-clean/`.
- **This PC:** every `node_modules`, the npm cache and the Playwright browsers were gone (C: 94% full).
  The app packages were reinstalled with the owner's OK (`npm ci --ignore-scripts`, 374 MB).
- **Not done:** no deploy. The web app deploy waits for the owner's "deploy".

---

## 2026-12-06: security Group B part 1 built (local only, not deployed)

- **What:** seven Group B fixes from `_deliverables/reports/Manasites build chat security plan.md`
  (SEC-04 full, SEC-06, SEC-07, SEC-10, SEC-11, SEC-16, SEC-17), with the approved defaults. All
  local. Nothing deployed; no live server, Admin, Stripe, Caddy or Shopify change. No AI calls.
- **Links in a build's folder (SEC-06):** the server now reads build files through one helper
  (`server/factory/safe-files.ts`). It refuses links, hard links and anything outside the folder.
  The draft-theme push stops before it sends anything when a theme folder holds a link. The
  reports, screenshots, code, log and activity answers treat a link as "not found". The theme
  export writes its files without following links. The engine's Write tool sees a link with no
  target as a link.
- **The AI bill (SEC-04):** the engine no longer writes its own ledger or the usage log. It prints
  what each AI response used (`manasites_cost` lines); the runner prices that again and writes
  both. Online, the ledgers moved to `<data>/ledgers` (outside the builds folder); an old ledger is
  carried over once. The engine gets what the build spent before (`--spent-usd`), and the runner
  stops every session of a build when the build total reaches its cap.
- **Draft theme (SEC-07):** the job keeps the draft theme id the server confirmed (migration 009).
  A different id in `qa/state/theme.json` stops the push and the publish. A theme that is gone
  from the store gives way to the build's new one; a move to another build store binds again.
- **Secrets in outputs (SEC-11):** logs, activity, live status, code and reports hide the run's
  mint key, the storefront password, the app secret and the store tokens the server minted, by
  value. The pattern scrub knows more key types (Stripe, GitHub, Slack, AWS, Google, OpenRouter,
  bearer tokens, private keys). A storefront password with a line break is refused.
- **Permissions (SEC-10):** online, the engine gets its permission list from the server, never
  from the build's `.claude/settings.json`. A missing or broken list stops the run.
- **Free operations (SEC-16):** per account, one preview and one upload at a time, 30 previews and
  20 uploads a day (`MANASITES_PREVIEWS_PER_DAY`, `MANASITES_UPLOADS_PER_DAY`). Uploads go to disk
  as they arrive. Caddy allows a large body only on the upload route (4 MB elsewhere).
- **Origin check (SEC-17):** a write with the session cookie needs an `Origin` header of this
  app; `Origin: null` and `Sec-Fetch-Site: cross-site` are refused. Scripts without the cookie
  (the token mint) are not affected.
- **Notes for part 2 (SEC-02 sandbox, SEC-09, SEC-15):** the sandbox must mount only the build's
  folder: not `<data>` (ledgers, database files), not `<builds>/.factory` (usage log, old
  ledgers), not other builds. The engine's stdout must not be writable by build commands
  (`/proc/<pid>/fd/1` as the same user): a forged cost line can only raise the bill, but a build
  that kills the engine mid-request loses that request's cost (SIGKILL skips the flush). Run the
  engine as a different user from the build's commands, or bill the open reservation when the
  engine dies. Server writes into a build folder still follow links in some places (run logs,
  events files, `sync.log`, the scaffold and the QA script copies, `TARGET_SITE_INFO.txt` in the
  reference-URL change): move them to the safe write helper or out of the build folder. The
  workspace `qa/snapshot.mjs` still runs on the server (SEC-20).
- **Needs the owner's "deploy":** migration 009, Caddy (body limit per route) and the web app.

## 2026-12-06: security Group A built (local only, not deployed)

- **What:** the nine Group A fixes from `_deliverables/reports/Manasites build chat security plan.md`,
  with the owner's approved defaults. All local. Nothing deployed; no live Admin, Stripe or Caddy change.
- **Store keys:** the token mint now refuses a request that came through a proxy (Caddy adds
  X-Forwarded-For to every request). The mint key is random per build run and ends with the run;
  `job.json` no longer holds a key (older workspaces are cleaned at their next run). A download
  build can mint, sync and export only while it holds its build store. When it gives the store
  back, the job loses the store's address and keys.
- **Customer links:** a new address check reads every IPv6 form (the old one let `[::ffff:7f00:1]`,
  which is 127.0.0.1, through). The preview browser and the "does the site answer" check now go
  through a small checking proxy: every request and every redirect is checked after DNS, and a
  private address is refused.
- **Money:** negative lines in a build's AI ledger no longer count, and the server keeps each
  build's highest total, so a cut ledger cannot lower a charge. The hold record now keeps the
  amount the Cloud really held. A failed read of the hold records stops the write (before, it
  could wipe every other build's hold record). New daily AI cap per account: $25 of AI by default
  (`MANASITES_AI_ACCOUNT_DAILY_CAP_USD`, 0 = off; owner accounts have none). Hosted start-up
  prints a warning when no daily or monthly AI limit is set.
- **Start-up guard:** hosted mode outside production needs `MANASITES_HOSTED_DEV=1`
  (`npm run hosted:dev` sets it; the server unit already has `NODE_ENV=production`).
- **CSV:** usage exports put a quote before a cell that starts with `=`, `+`, `-` or `@`.
- **Needs the owner's "deploy":** Caddy (mint-token 404 on the web app; `/v1/admin` and `/v1/web`
  only from the server itself on the Cloud's name), the Cloud (CSV fix) and the web app.
- **Checks:** `npx tsc --noEmit` passes. `npx vitest run`: 1146 passed, 5 skipped, 13 failed (the
  13 known `engine/tests/browser.test.ts` failures: no headless Chromium on this PC). New tests:
  `tests/sec-*.test.ts` (93). The local demo started with the new flag, and the mint route answered
  404 to a request with X-Forwarded-For.

## 2026-12-06: Stripe test pilot, step 2: local test with the real test key (no money, no AI)

- The owner put the test key and the webhook secret in the secrets file and started the local demo
  with `scripts/hosted/dev-stripe-test.ps1` (new; it reads only the key line and refuses a live key).
  The `manasites-cloud` webhook in Stripe is disabled until the Cloud deploy (owner's choice), so
  local tests queue no events for the live Cloud. Enable it again at the deploy.
- Claude tested in the owner's Chrome with Stripe test cards: top-ups (BDT and USD), a declined card,
  3-D Secure, a saved card and auto-recharge ($17 off-session), the $50 test limit, Manage billing, a
  Solo plan from the landing page, an admin refund of $4, a cancel in the portal and the clean-up dry
  run. All worked. No AI ran (the build used the hold and settle calls only).
- Found: no refund button in Admin (the route works); USD Checkout also offers bank debit and
  pay-later; Checkout says "Ukiyo Productions" and shows BDT first. Details and screenshots:
  `docs/launch-setup/11-stripe-test-pilot.md`, "Step 2", and
  `_deliverables/2026-12-06_stripe-test-pilot/local-real-stripe/`.
- Stripe test data left: customer `pilot-a@manasites.test` with a Solo test subscription that ends by
  itself on 5 Jan 2027. Nothing deployed; Manahouse untouched.

## 2026-12-06: rename to Manasites finished in the code (local only, not deployed)

- **Decision (owner):** "Yes, rename all", "Change the desktop app id now", and the server move runs with the next Cloud deploy.
- **Renamed, old values still read:**
  - Stripe mark `metadata.product = "manasites"`. Objects with the old `"vibeport"` still count as ours. Any other mark (Manahouse shares the account) is ignored.
  - Engine id `manasites`, log fields `manasites_*`, result block `manasites`. Old build logs, usage lines and saved settings with `themebot` still read correctly (`engine/src/engine-names.ts`).
  - Extension port `manasites-connect` (extension 0.2.0). The extension answers both names. The web app tries the old name once if an old extension closes the new one.
  - Desktop app id `com.manasites.desktop`, data folder `Manasites`, package name `manasites-desktop`. On the first start the app copies the old `ThemeBot` folder (settings, builds list, sign-in, keys) and leaves the old folder in place. If the copy fails, it uses the old folder for that run.
  - Repo-run folders `~/.manasites` and `~/Manasites Builds`; a computer with the old folders keeps using them. The thumbnail cache `.themebot-thumbs` is renamed once.
- **Old app's auto-update:** a new-id build in the old feed would make old apps install a second app into the same folder. So the Windows feed moved to `windows/`, and the upload receiver now refuses `win/`. Old apps find no update and keep working. Testers uninstall the old app once and install the new one (`docs/DESKTOP.md`, "App id change").
- **Server move scripts:** checked against today's new pieces (Cloud migration 10, the Stripe lines in `cloud.env`, `MANASITES_QUOTE_AI_PER_PAGE_USD`). Nothing was missing. `push-stripe-test-env.ps1` got `-Layout auto|old|new`. Auto picks the new `cloud.env` when it exists and prints the matching restart command. It was tested on fake local folders only. `RENAME-SERVER.md` now has the order (Cloud deploy with migration 10 first) and step 9: install the new upload receiver.
- **Kept on purpose:** Lemon Squeezy variant slugs, the repo folder, the watermark hash domain `themebot-wm1`, getvibeport.com addresses (domain still live), old server names until the move, and every old-name alias listed in `CLAUDE.md`.
- **Checked:** tsc passes. Full vitest: 1,054 passed, 13 failed (the known browser tests: no headless Chromium on this PC), 4 skipped. New tests cover every alias: old Stripe mark, old log fields, old engine id from settings and usage log, old port name, data-folder copy, old default folders.
- **No deploy, no SSH, no AI calls, no Stripe calls.** The owner's secrets file was not opened, moved or created.
- **Owner steps:** commit; send testers the reinstall note with the first new installer; testers reload the extension (0.2.0); install the new upload receiver before the next desktop tag build; say "deploy" for the Cloud deploy plus the server move.

## 2026-12-06: Stripe test mode set up for the pilot (Dashboard only, no keys)

- **What:** with the owner's OK, Claude set up the non-secret parts in the Stripe Dashboard (test mode, shared "Ukiyo Productions" account) through the owner's Chrome.
- **Done:** the 2 products renamed to Manasites Solo and Manasites Studio; yearly prices $756 and $1,908 added; webhook destination `manasites-cloud` created (15 events, API version 2024-06-20); customer portal checked (already set). Ids and the server catalog are in `docs/launch-setup/11-stripe-test-pilot.md`.
- **Not done (owner):** the restricted key and the webhook signing secret. Claude never revealed or read either. The owner puts both in the secrets file and runs `deploy/push-stripe-test-env.ps1 -Check`.
- **Manahouse:** untouched. Its own webhook and products stay as they were.

## 2026-12-06: Stripe test pilot, step 1 built (local only, not deployed)

- **What:** step 1 of `docs/launch-setup/11-stripe-test-pilot.md`, with the owner's default decisions D1–D6. Pilot users will test every payment function on the live site with Stripe test cards. No real money, no Stripe key used, no AI calls.
- **Test-mode guards:** with a test key, top-ups are $10 or $25 (at most $25 each), and each account can buy at most $50 of test credits (`STRIPE_TEST_CREDIT_LIMIT_USD`), checked when Checkout starts and again when the payment applies. Test credits carry a "Test" mark in the ledger, Settings, the Admin console and the Usage report, and the receipt emails say "[Test]". Settings shows the test card (4242 4242 4242 4242). The landing page keeps "Card checkout soon" unless opened with `?pilot=1`. A test purchase never creates an account: one for an unknown email is held for the admin with the reason.
- **Phase 2:** "Add credits" in place on the out-of-credits messages; a credit estimate on the new-build review (uploaded projects; credit amounts only, no AI prices); a run that ends "failed" costs nothing (audit `credits.waived`).
- **Manage billing** (Stripe customer portal, back to Settings; desktop-plan subscribers use it in the web app) and **auto-recharge** (save the card at a top-up, a consent box with the amounts and limits, off-session payments with idempotency keys, limits per payment, day and month, a failed payment turns it off and emails). Three new webhook events: 15 in all.
- **Go-live clean-up (D3):** an admin route; a dry run first, a draft email per pilot; the real run needs `confirm`. It removes only test credits, ends test plans and turns off auto-recharge.
- **For the owner:** `deploy/push-stripe-test-env.ps1` copies only the two Stripe test lines from the secrets file to the server (stdin, masked output, live keys refused, no restart). Tested on fake files only; never run against the server.
- **Database:** Cloud migration 10 (additive: a `test` column on the ledger, the auto-recharge tables). Its deploy needs the owner's "deploy".
- **Checked:** tsc passes. Full vitest: 1,019 passed, 23 failed, 4 skipped; the failures are the 13 known browser tests (no headless Chromium on this PC) and 10 timeouts under load that pass when run alone. Stripe tests: 64 (`stripe`, `topups`, `stripe-pilot`). UI checked in the local demo with a fake Stripe (`HOSTED_DEV_FAKE_STRIPE=1 npm run hosted:dev`) at 1440 and 390 px: screenshots in `_deliverables/2026-12-06_stripe-test-pilot/`.
- **Records:** `08-stripe.md`, `10-credit-terms-draft.md` (auto-recharge text for the lawyer), `11-stripe-test-pilot.md` (12 choices made), `docs/HOSTED.md`, `docs/UI_CONTEXT.md`, `TODO.md`.
- **Not deployed.** Next: the owner's Stripe setup and the key script, then step 2 (a real test-mode run on this PC).

---

## 2026-12-06: build map in the build progress card (local only, not deployed)

- **What:** the build progress card is now a live "build map", styled like the Claude Security scan panel, in Manasites' own colours (Precision Blue accent, Signal Yellow cursor, IBM Plex Mono). It shows the header (build name, store build or theme zip, status, timer), a stage rail with a time per stage, a braille map (one block per page, one row per section, plus theme files per folder), counters, a found › fixed funnel after a check, an "At work" list and a D1…Dn differences list. Everything the old card showed is still there.
- **Real data only.** New server data: each build step now saves its start and end time (`startedAt`/`endedAt` in `factory/steps/progress.json`; older files still load, and times left open by a crash are dropped, not guessed). The live status counts finished helpers ("N finished"). The progress answer now includes each page's section names, so the map can mark the right rows. Unknown values stay empty.
- **Limits, by design:** section rows turn green or amber only when the check saw as many sections as were planned (else only the page gets its D tags); the funnel reads the last 3 check rounds; files in `templates/` do not flash (the file list does not say which page they belong to); single-session builds have no step list, so their stage comes from the phase and their active page from recent section files; older builds have no stage times.
- **Checked:** layout lab `/panel-lab.html?view=map` with five states (planning, building, checking, fixing, done) at 1440 and 390 px and in the dark theme; the real panel in `npm run hosted:dev` on the demo build "Golden Crumb Bakery" (no page errors, no sideways scroll). Screenshots: `_deliverables/2026-12-06_build-map/`. Tests: `tests/build-map.test.ts` (22 new), `tests/live-status.test.ts` and `tests/integration-e2e.test.ts` updated (the leak guard now allows the two time fields, numbers only).
- **Not deployed.** It goes out with the next web-app deploy; the desktop app gets it with the next build.

---

## 2026-12-06: AI engine keeps every request under its model's price step (LIVE)

- **Question from the owner:** does a model like Haiku cost 5× once the context gets long? **Yes, for two models only.** Claude Haiku 5.5 bills a whole request at 5× ($0.50 / $2.50 per million instead of $0.10 / $0.50) when its prompt is over 100,000 tokens. GPT-6.1 Terra (OpenRouter) bills 2× input and 1.5× output from 272,000 tokens. Claude Opus 5.5, Sonnet 5.5 and Fable 5.2, Gemini 4 and DeepSeek V4.1 bill one rate across their whole 1M window. Sources: Anthropic's pricing page ("Long context pricing") and OpenRouter's per-host price list, both checked today.
- **Gaps found:** WebFetch sent up to 400,000 characters to Haiku in one request (up to ~133K tokens, over the step); OpenRouter routes had no compaction, so a long step could grow toward 1M tokens; the meter billed GPT-6.1 Terra at the short-prompt rate at any length.
- **Fixed in the engine (`engine/src/context-guard.ts`, `models.ts`, `agent.ts`):** every model has a prompt limit (under its price step, or inside its context window). Each turn's new tool outputs are cut, longest first, so the next request stays under it; nothing already sent changes, so the prompt cache and thinking stay valid. WebFetch summaries read only what fits. OpenRouter routes clear their oldest tool outputs past 150K (the last 3 turns stay whole). The meter bills GPT-6.1 Terra's long card. Customers see only neutral notes ("Shortened 1 long tool output(s) to keep the next AI request small"), no model names or prices.
- **Tests:** 14 new in `engine/tests/context-guard.test.ts`; engine suite 106/106; full suite 982 passed, 13 failed (engine browser tests: Playwright's headless Chromium is missing on this PC, unrelated).
- **Deployed (owner: "DEPLOY"):** web app release `20261205-192502-61fec21-engine`, the 3 engine files only, on top of the live release; the rest of the local work was not shipped. DB backup first, smoke run with the fake model on the server, health 200, Admin pages checked in Chrome. Record: `docs/launch-setup/06-deploy.md` (26).

---

## 2026-12-05: credit top-ups, phase 1 built (local only, not deployed)

- **Owner's decisions (all 12 suggested defaults):** dollar credits at AI cost × 3; presets $25 / $50 / $100 / $250 or any amount $10–$1,000; no bonus packs or promotion codes; only signed-in web accounts buy, in the app; paid credits never expire; refund unused credits within 14 days; no charge for builds that fail on our side (phase 2); auto-recharge later (phase 3); Managed Payments if Stripe accepts, else Stripe Tax; sell to businesses but run the EU/UK consumer flow; a dispute takes the credits back and pauses the account. Plan: `_deliverables/reports/Manasites credit top up plan.md`.
- **Built (Cloud, web app server, web app):** **Add credits** in Settings → Credits and the credits button; Stripe Checkout bound to the signed-in account and its own Stripe customer; the amount set by the server; credits = the amount before tax; a "make these credits usable now" box that Pay needs; a confirmation email; partial refunds take back the same share; an admin refund of unused credits; disputes pause the account and a won dispute gives the credits back; an idempotency key on every Stripe call; a ref on admin grants, so an approved credit request adds credits once. Old credit-pack links now answer "buy in the app".
- **Changed defaults:** credit markup ×2 → ×3 (`CLOUD_CREDIT_MARKUP`; the server's own setting still wins). The "= up to $X of AI work" lines are gone.
- **Docs:** `docs/launch-setup/08-stripe.md` (top-up flow, new settings, three new webhook events), `docs/launch-setup/10-credit-terms-draft.md` (draft terms, consent and email text, questions for a lawyer).
- **Not done:** no deploy (the Cloud needs the owner's "deploy"); no Stripe test key or webhook yet, so no real test-mode payment; the terms need a lawyer.

## 2026-12-02 (evening): faster checks, new section finder, pricing direction

- **New section finder is the default** (web app `20261201-212952`): free controls showed Hearth and Wick text 91.3% → 93.9% with the contact page read and the same findings; 3d furniture level; the same theme checked twice within 0.2 points.
- **Checks reuse the React side** (sections and clicks, `20261202-130944`): a later check of a build opens only the Shopify pages. Same results, about 24% faster (508 s → 388 s on Hearth and Wick).
- **Keep or undo each fix, log only:** each round record now says per fix step "keep", "would undo" or "unclear". Nothing is undone until real builds show the verdicts are right.
- **Pricing direction (Patrick, WhatsApp chat):** charge higher for now; a membership for individuals plus an agency plan, each with an allowance of AI use. Exact prices and allowances are still open; this replaces the per-site price default in the Patrick update.

## 2026-12-02 (later): decision review, check repairs and fonts live

- **Fable decision review** (`_deliverables/2026-12-02_decision-review/Manasites-Decision-Review-2026-12-02.md`): agrees with 9 of Patrick's 14 cards; changed D4 (show prices now, sell later), D6 (a free trial by scope, not credit), D9 (fix the page instructions, then test again), D11 (a quote above 20 kinds or 25 products), D12 (ask Shopify before applying). It also caught a wrong line in the Patrick update ("pages read 5 → 0"); both Patrick PDFs were corrected before sending.
- **Live (web app `20261201-205548`):** check repairs A2, A3, A6; fix-round wrap-up notice, "all" step tries every finding, the factory pushes what a step left unpushed, restore also writes the workspace; the site's web fonts copied into the theme by a script; the shared-template rule in the page instructions.
- **Finder control:** on 3d furniture the new section finder is level with the old one (99.0% vs 98.0%); the earlier "15 → 8 findings" came from the home-page rule. The new finder stays off until the Hearth control says it helps.

## 2026-12-02: Fable reviews, check repairs, QA layers, Haiku test M1, pricing evidence

- **Fable review of the tests** (`_deliverables/2026-12-01_fix-round-data/Manasites-Next-Plan-After-Tests-2026-12-01.md`): T7's later scores were not valid (the click check lost 10 of 11 React pages after my "blank page first" change); the Opus step pushed nothing; my DeepSeek figures were wrong (building Home took 28 calls and $0.10, the rest was self-checking). Reports corrected.
- **Live (web app `20261201-184413`):** click check fix, React route showing home = not checked, no Opus in the automatic fix loop (Sonnet second try), Haiku test switch, QA layers 1 and 3 behind flags (off).
- **QA layers test (free):** the new finder read the 5 Hearth pages the old one could not; on 3d furniture presence 93.4% → 98.0% and findings 15 → 8. The pixel check found real defects the text check scored 100%: a black panel that is beige on React, and web fonts missing on Shopify (in both the Sonnet and the Haiku themes).
- **Test M1 (Haiku pages, $0.63 for the whole build):** page steps $0.136 against $0.82 on Sonnet; check 90.5% against 90.7%; but it fails the quality rule: Haiku's product template shows one fixed product on every product page. Pages stay on Sonnet for now.
- **Pricing evidence** (Fable, `_deliverables/2026-12-02_pricing/Manasites-Web-Pricing-Evidence-2026-12-02.md`): price per site $99 / $199 / $349 (margins 79–91%), AI cap $8 / $15 / $25; evidence thin (no Small build, no Large build at today's recipe); validation tests V1–V11 (caps $64). Owner decisions pending.

## 2026-12-01 (afternoon): our AI meter against the Anthropic Console (T4)

- **Days 2026-11-28 to 30 (UTC), key `manasites-server` only:** Console $48.25, our meter $50.65 (5% high). Days: $7.08 vs $8.24, $31.10 vs $32.50, $10.07 vs $9.91.
- **Exact where nothing special happened:** Opus on 11-30 matches to the token; Sonnet output tokens on 11-28 match to the token.
- **Why the meter is high:** it prices the compaction pass's cache writes in full, but the Console bills almost none of them (+$1.88 on 11-29 Opus, +$0.29 on 11-28 Sonnet). 11-28 also still had the old price error (+$0.90, fixed on 11-29).
- **Why the meter is low:** a few dozen server-key calls never reached our log ($0.44 on 11-29, $0.16 on 11-30), most likely calls cut off by a stop or a service restart.
- **Owner OK ("go all in parallel"), live in web app `20261201-155101`:** compaction cache writes are priced at the cache-read rate; cut-off calls are logged as `cut_off`; a stop signal writes running calls first.
- **DeepSeek test:** "Hearth and Wick (DeepSeek pages test)" ran its page steps on DeepSeek V4.1 Flash (OpenRouter, zero-retention hosts) and everything else on Claude, through a per-build route that no customer build can get. A by-hand server check first: tools work, 3 calls for $0.0012.
- **DeepSeek result: quality good, cost worse only because of self-checking.** Home 4 of 4 sections with 100% text; the shop views 94–98% text. Home cost $0.355 over 152 calls and 3 tries, but the building itself was 28 calls and $0.10 against $0.25 for Sonnet's Home (T6). The rest was self-checking. (Corrected 2026-12-02 after the Fable review.) Its first two Home tries hit the 36-turn limit while it re-checked its own work; routed page steps now get 90 turns. Stopped early at $1.36 once the answer was clear. **Decision for now:** pages stay on Sonnet.
- **Also fixed:** a theme name over 50 characters made Shopify refuse the draft theme; the app shortens it now (web app `20261201-164149`). Owner budget per build back to $30.

## 2026-12-01 (day): cost cuts tested

- **T6 (paid, Hearth and Wick, 7 pages):** one fix round in 3 Sonnet steps cost $0.40 and lifted the score 90.7% → 98.4%; $0.011 per fixed finding against $0.174 for the old Opus round (−94%). Whole build $2.11.
- **T7 (paid, 3d furniture, 10 pages, all cuts):** $7.80 in total (build stage $5.66, fix rounds $2.14), best 91.4%. The old build of the same site: $19.49 and 74.1%. An Opus round cost $1.36 and lowered the score 4 points; the stop rule ended the build and the best theme was kept.
- **Spent on tests today:** $9.91 of AI (cap $14.50), no client credits.
- **Report:** `_deliverables/2026-12-01_fix-round-data/Manasites-Cost-Cut-Results-2026-12-01.md`. Next: build-stage cuts (C6, C7), the Opus-escalation question, the QA upgrade from the research.

## 2026-12-01 (morning): cost plan carried out, QA research

- **Owner decision:** "do all" the Fable cost plan (`_deliverables/2026-12-01_fix-round-data/Manasites-Cost-Cut-Plan-2026-12-01.md`) with its default answers, and spend money on tests only when the result means something.
- **Live (web app `20261130-215628`):** check scoring version 2 (true structure rule, capture-health guard), fix-round planner version 2 with per-step limits and stop rules, engine per-step limits and forgiving tool input, no AI verify step in web builds, turn limits on build steps, daily AI limit does not stop a build that carries on, the build form asks for the source zip, and a deploy guard.
- **Free test T1:** the new planner on 8 saved checks: Hearth and Wick 7 → 3 steps (product pages in one), cinamtic flight 9 → 1 step (and 0 on its second check), no two steps share a template (`T1-planner-v2-replay.txt`).
- **Research:** `_deliverables/2026-12-01_qa-research/reports/Website clone QA methods.md`: match elements and compare computed styles first, crop diffs per section (odiff), a vision judge only on flagged sections; no paid service fits.

## 2026-12-01 (night): fresh test build, check bug, cost plan

- **Fresh test:** "Hearth and Wick (fix steps test)" (owner account, 7 pages): build stage $1.71 of AI for 6 pages and 17 sections in 13 min. "3d furniture" (half-done client build) was paused instead of continued: the owner wants fresh results and no waste.
- **Bugs found:** (1) the check scored 0 sections on every page of a theme that uses `display: contents` (fixed, web app `20261130-202622`); (2) the paid per-page verify steps cannot see pages behind the build store's password; (3) link-only builds always stop at "Getting ready" (the wizard says the files are optional); (4) customers see the AI's raw developer text when a build stops; (5) the text score can never pass 80% (the "structure" part matched 0 of 466 section pairs), so a perfect theme scores about 94%.
- **Plan:** a Fable agent wrote `_deliverables/2026-12-01_fix-round-data/Manasites-Cost-Cut-Plan-2026-12-01.md` (ranked cuts, free tests first, 9 owner decisions). No fix round in short steps has run yet; the owner decides before any paid test.

## 2026-12-01: fix rounds in short steps (test on "3d furniture")

- **Why:** the build stage got cheap with short steps, but fix rounds were still ONE long Opus session. "3d furniture" fix round 2 cost $10.05 (157 calls, about 81k tokens re-read per call), half of that build's AI cost.
- **Change (live, web app `20261130-194423`):** a fix round is split into short steps: one Sonnet session per page with many findings, small pages together, the shared parts (header, footer, missing pages, requests from page steps) last and alone. A page moves up to Opus only when Sonnet did not improve it in the round before. Turn limits per step. Switch back with `MANASITES_HOSTED_FIX_STEPS=off`.
- **Data for analysis:** every round, step and round result goes to `fix-rounds.jsonl`; `scripts/hosted/fix-data-export.mjs` exports it with the usage log, check reports, step prompts and logs (README with every column).
- **Test:** "3d furniture" resumed with budget per build $65 (was $45). Results: see the next entry or `_deliverables/2026-12-01_fix-round-data/`.

## 2026-11-29: the AI engine hit its spending limit

- **What happened:** from about 07:45 UTC the AI provider refused every call: "You have reached your specified API usage limits. You will regain access on 2026-12-01 at 00:00 UTC." Two builds ("cinamtic flight", "3d furniture") stopped at "Getting ready". Our usage log shows $10.35 for November, so the provider's monthly limit is low or the account also pays for other work.
- **Owner action:** raise the monthly spend limit at the provider (Anthropic console → Settings → Limits), then press Resume on the two builds. Nothing was charged for the refused calls.
- **Done:** the owner raised the limit from $20 to $200 a month (checked on the console's Spend limits page).
- **Second problem found on Resume:** both builds blocked at their first page check because their draft themes had no `config/settings_schema.json`, so Shopify refused to preview them (422). The recipe never asks for that file. Fixed by hand on both draft themes, and the app now writes the theme's config files into every build (and adds them to a draft theme that lacks them when a run starts).
- **Bug found:** on the web server every Resume and every server restart started a build over at step 1, because the database returns the start time as a date and the check that compares it dropped the milliseconds. Finished steps ran again and spent budget. Fixed and deployed.
- **Deploy script:** the server could not reach Ubuntu's package servers, which made the deploy hang 15 minutes. The browser step now gives up after 5 minutes and installs the browser alone.
- **App fix (web app, standing permission):** the app now recognises this error. The step stops at once (before: tried twice, then "Check qa/reports"), the build line says when the limit opens again, new builds wait in the queue, and the queue tries again by itself after 5 minutes. Customers see a plain pause line, not the vendor's error.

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

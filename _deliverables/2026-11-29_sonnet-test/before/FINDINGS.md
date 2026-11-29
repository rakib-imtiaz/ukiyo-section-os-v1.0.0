# Hearth and Wick (before): findings log

Test build of the 7-page test store on today's setup (one long AI session, Claude Sonnet 5.5), theme-zip delivery on build store `manasites-build-1`. Job `a6e42aee-42db-4cf8-b0e8-48bb3bea37c9`, started 2026-11-28 21:18:48 UTC. Live copy of the site: `https://site1.179-197-243-215.sslip.io`.

Evidence in this folder:

- `frames.jsonl`: one frame every 30 s (status, step text, score, files, AI calls/tokens/cost, last log lines).
- `raw/`: collected at the end by `_qa/sonnet-test/collect.sh` (AI stream log, usage lines, ledger, QA reports, file list; keys removed).
- `screens/`: screenshots of the build pages.
- `../before-midrun/raw/`: the same collection taken mid-run at 21:30 UTC.

Newest first. Times are UTC.

## Findings

- **22:00 — Owner: "why can't I download the theme from here?"** A stopped theme-zip build offers no download, though all 7 pages were built. The zip is only made when a build converges or uses up its rounds (`finishDownloadBuild`). And when the build ends, the build store is released, so another build may later wipe the theme. Fix: make the zip (and setup pack) on every stop, block or budget stop too, labelled "what was built so far". (`screens/2026-11-29T0400-owner-no-download-after-stop.png`)
- **22:00 — "2 files not on the build's draft theme yet — upload" is unexplained.** It doesn't say which files, why they differ, or what uploading does. On a theme-zip build, the customer never sees the draft theme, so this link means nothing to them.
- **21:49 — Build stopped by the owner** after the critical check bug, before any fix round. Final totals: AI $1.68 by the meter (one copy session, 32 calls; about $1.41 at the corrected price), $3.35 of credits. Check round 1 took 21:27–21:49 (22 min) and never finished: the section check took about 5 min, then the click test ran 9 of 16 pages before the stop. Every click reloads the page, passes the password page and lands on home again, which is why the check looked stuck in a loop. Final evidence collected in `raw/`.
- **21:49 — After the stop, the panel shows "2 files not on the build's draft theme yet — upload"** next to Run check, with no explanation of which files or why.
- **21:52 — CRITICAL: the match check compared every page with Shopify's HOME page.** The check's own Shopify screenshots for About, FAQ, Contact, Shop and the Fig Leaf product all show the home page. The URL map is right (`/about` → `/pages/about`). Cause, in `qa-shared.mjs` `gotoRoute()`: the locked build store sends the check to `/password`, the check enters the store password, and Shopify then lands on the home page. The check never re-opens the page it asked for. So round 1's scores (About 0%, FAQ 0%, Home 77% …) and its 78 "differences" are invalid, and a fix round would pay the AI to "fix" pages against the wrong target. Probably the same in every hosted build on a password-protected store, Eco Eli included. **Fixed locally:** after the password, open the page again; also hide Shopify's preview bar, which sat over every draft screenshot (`templates/factory/qa/qa-shared.mjs`, `templates/factory/qa-capture/capture-lib.mjs`). Not deployed yet. (`screens/2026-11-29T0352-check-*.png`)
- **21:50 — Escape closes the whole build panel** while the ⋯ menu is open. It should close only the menu.
- **21:50 — The ⋯ menu has one item ("Open your website")**: no "Preview the theme", no "Download theme zip", no "Copy build link".
- **21:50 — The page list counts "Not Found" as one of the 7 pages** ("7/7 pages done").
- **21:50 — The Live activity log hides real file names behind "build notes"**: it shows `$ node build notes` and `grep: build notes: No such file`. That hides which command ran and makes errors unreadable.
- **21:50 — The Live activity log spams "Saved build notes"** (7 identical lines in the same second, many times).
- **21:50 — Preflight reports a false failure:** "FAIL missing read_themes" although the app has `write_themes`, which includes read. The AI had to reason past it. Preflight should treat `write_X` as covering `read_X`.
- **21:50 — `push.mjs` pushed `footer-group.json` before the `haw-footer` section existed**, so Shopify answered 422. The AI pushed again. Push order should be sections → section groups → templates.
- **21:50 — The seed script failed on the two theme images** ("filename" field error). The AI uploaded them a second way.
- **21:50 — The build's own command `env ONLY=… node push.mjs` was refused** by the allowed-command list, so the AI retried without `env`. Minor, but it costs a turn.
- **21:47 — Correction: "a link to `#job/<id>` opens the Builds list" was my mistake.** The build link format is `#builds/<id>`, and it works.
- **21:45 — Owner: "what's the use of this tab… I'm just seeing a bunch of errors which I can't interact with".** The Differences tab is the fixer AI's to-do list shown raw to the customer. Nothing in it can be acted on. Worse, most "Text drift" items are not real differences:
  - "You may also like" on every product page: Shopify picks and orders related products differently from the React site, and prices show "Tk" because the build store uses BDT. Same content, different order and currency.
  - "Meadow Reed Diffuser … 10% match": the same product text, split into different blocks.

  The fix round sends this list to the AI, so **money is spent "fixing" noise**. Fix: (1) the scorer ignores related-product order and currency symbols, and compares product pages by template; (2) the customer sees a short "What's still different" list in plain words, with actions per item: **Show me** (jumps to the spot in Compare), **Fix this**, and **It's fine** (marks it accepted so the fixer skips it). The raw list moves to a developer view. (`screens/2026-11-29T0345-owner-differences-text-drift.png`)
- **21:42 — Owner: "it's the first iteration and I'm clueless what is happening in the background".** For 15+ minutes the page shows only "Checking against your website…". The server log (`qa-1.log`) shows two parts:
  - 21:27–21:32, section check of 16 routes: presence 0.414, text 0.413, 78 issues.
  - 21:32 to at least 21:42, click test (`interaction-verify.mjs`), 6 of 16 routes done after 10.5 min, about 1.7 min per route, so roughly 28 min for the click test alone.

  None of these stages or counts reach the page. Fix: stream the check's stages to the page ("Comparing sections: 9 of 16 pages · Testing clicks: 6 of 16 pages · about 15 min left"), and speed up the click test (product pages share one template: test one product page fully, then the others lightly). (`screens/2026-11-29T0342-owner-compare-67.png`, `-68.png`)
- **21:42 — Compare tab: the per-page scores (Home 77%, About 0%, FAQ 0%) show while the round is still running,** with "needs a look" on every page and no total. The About page at 0% looks broken, but the side-by-side shows the pages are close. The 0% scores come from the section matcher, not from what a person sees.
- **21:40 — Owner: the Match meter at the top sits idle from the start.** It shows "—" on an empty 0–100% ruler for the whole build: through the copy (about 9 min) and through check round 1 (12+ min). Meanwhile the Differences tab already lists 78 items from the same check. So the page has data but the meter shows nothing. Show a real number as soon as a page is scored ("Round 1: 4 of 16 pages checked, 61% so far"), or hide the meter until the first score. (`screens/2026-11-29T0340-owner-match-idle.png`)

- **21:40 — Owner: the Compare / Differences / Live code tabs show while they're of no use, and the layout isn't user-friendly.** Earlier, while the copy ran, Compare and Differences had nothing to show. Now the Differences tab lists 78 raw items ("Extra section 52, Missing section 17, Text drift 9") with developer detail ("React band at y=2209 (340px, 5 media, 0 links)"). (`screens/2026-11-29T0340-owner-differences-tab.png`)
- **21:40 — On this build the progress counters work: "7/7 pages done, 7/7 sections, 37 theme files".** On Eco Eli they stayed at 0. So the counters break only in some builds, probably when the AI doesn't write the progress file the counters read. Check this while fixing the counters.
- **21:40 — "Extra section 52" is far more than the site has sections.** The 10 product pages each count 3–4 "extra" Shopify sections. The scorer probably compares the theme's product template, with its header, footer and related products, against React bands that it splits differently. That pulls the match score down for no real difference. Check the scorer before trusting this build's score.
- **21:40 — The match bar shows the 92% goal as a big green tag at the right**, with no score yet, while the panel says "100% WRITTEN". Two different percentages with no labels confuse the reader.

- ~~**21:31 — Opening `#job/<id>` shows the Builds list, not the build.**~~ Wrong: I used the wrong link format (see 21:47).
- **21:31 — Card text reads "Iteration 1/5 — running checking comparison".** A word swap ("QA" → "checking") made the sentence broken.
- **21:27 — The copy session reports "error_during_execution / aborted" after it finished.** The AI wrote `qa/reports/final.md`, and the factory then stopped the session on purpose ("Session finished"). The iteration is stored as "succeeded", but the session result still says error. Anyone reading the logs or the Usage page is misled.
- **21:27 — Build store currency is BDT ("Tk"), not USD.** `manasites-build-1` was created with taka as its currency, so every product price on the theme shows "Tk". The match check will count these as text differences. Fix: set the build stores' currency to USD (Settings → Store details → Store currency), or match the source site's currency at store-setup time.
- **21:27 — Copy step: 32 AI calls, 8.7 min, $1.68 by the meter** (about $1.41 at the corrected cache price), all 7 pages written. For comparison, Eco Eli (17 pages) used 106 calls and $4.72 in 19 min with no page finished. The long session grows expensive on big sites. On a 7-page site it stayed small: about 83k tokens of history re-read per call on average (2.65M cache reads ÷ 32 calls).
- **21:27 — The match check found 16 routes, not 7 pages.** Every product page (`/product/...`, 10 of them) plus `/collections/bestsellers` counts as its own route. The scorer compares more pages than the site has page types.

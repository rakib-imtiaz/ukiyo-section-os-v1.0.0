# Manasites: plan to cut the AI cost of a build

Date: 2026-12-01. Plan only. No code changed. No build run. No AI call. No server access.

Data: `_deliverables/2026-12-01_fix-round-data/data-snapshot-before-plan/` (6 builds, 1,544 AI calls).
I ran small read-only scripts on these files to count tokens, tool uses and findings.

---

## 0. Short answer

1. **The biggest cost is not the AI. It is the check.** The check sends the AI after findings that are not real. It also holds every score about 6 points too low. Fix rounds pay for both.
2. **The text score can never pass 80%.** A "structure" part of the text score was 0 in all 467 section pairs of 7 checks. So a perfect theme gets about 94%, not 100%. The 92% goal is in fact "98% of what a theme can reach".
3. **The new fix steps can cost more than the old single session.** A replay of the planner on the saved checks gives 9 steps for "cinamtic flight". 6 of the 9 steps hold only false findings.
4. **About 26% of the money of 2026-11-29 was waste from bugs** (about $7 of $27.73). Most of these bugs are fixed. Two guards are still missing.
5. **The repeated prompt is a small cost.** It is 4–11% of a page step. Files that the step reads are 32%. Output is 39%.
6. **The paid verify steps cannot see the pages.** The build stores have a storefront password, and the verify step gets the password form. It costs $0.36–2.36 per build. The free check does the same job after the build.
7. **A check that reads a page wrong must never start a fix round.** Tonight's test build showed "0 of N sections" on every page because of one CSS rule (fixed). The same class of error left 6 pages of cinamtic flight unchecked.
8. **Target after the cuts:** about $4–10 of AI for a 10-page site at 92% or more (today about $9–24). About $1.50–3 for the 7-page site (today about $5–7).
9. **Paid tests needed:** $14.50 maximum for the main path. All other tests are free.

Numbers marked "estimate" are not measured. **No fix round has run in short steps yet. All fix-step costs in this plan are "to be measured".** Section 6 lists what I am not sure about.

---

## 1. Where the money goes now

### 1.1 Totals per build

Source: `stages.csv`, summed per build. Prices are list prices from `engine/src/models.ts`.

| Build | Pages | Build stage | Fix rounds | Total |
|---|---|---|---|---|
| Hearth and Wick (after) | 7 | $1.85 | none | $1.85 |
| cinamtic flight | 14 | $8.67 | $4.35 | $13.02 |
| 3d furniture | 10 | $7.83 | $11.65 | $19.49 |
| Eco Eli (old, one session) | 17 | $4.72 | none | $4.72 |
| Hearth and Wick (before, old) | 7 | $1.68 | none | $1.68 |

- Eco Eli finished 0 pages. Its real cost was about $4.08 (old meter price).
- Hearth and Wick has 7 pages, but the plan made 6 page steps (Not Found is skipped).
- "Hearth and Wick (fix steps test)" is still running. The snapshot holds $0.72 of its build stage only.
- Reported after the snapshot (not in the files): its build stage ended at **$1.71** for 6 pages and 17 sections in 13 minutes, Sonnet steps. That agrees with the $1.85 of the "after" build.

### 1.2 Build stage in short steps

**Clean cost per step kind** (Hearth and Wick (after), the only build with no restart; `stages.csv` rows `build:*`):

| Step | Cost | Share |
|---|---|---|
| Preflight | $0.10 | 5% |
| Inventory | $0.13 | 7% |
| Bootstrap | $0.32 | 17% |
| Store setup | $0.11 | 6% |
| 6 page steps | $0.82 | 44% |
| 6 verify steps | $0.36 | 20% |
| Final (Haiku) | $0.005 | 0% |

**Cost of one page step** (joined from `steps-build.json` and `usage-calls.jsonl` by time):

- Hearth and Wick: $0.09–0.24 per page (1–5 bands).
- cinamtic flight: about $0.30 per page (6–10 bands).
- 3d furniture: about $0.41 per page (7–13 bands).
- Rough formula: **page step ≈ $0.05 + $0.03 × bands** (±20%).
- Rough formula for the build stage: **$0.75 + pages × ($0.10 + $0.03 × bands)**. The $0.10 is the page step's fixed part plus one verify step.

**Where a page step's money goes** (3d furniture, 18 page sessions, $5.62):

| Part | Cost | Share |
|---|---|---|
| Output (the Liquid code) | $2.21 | 39% |
| Cache write: files the step reads | $1.78 | 32% |
| Cache write: output stored again | $0.53 | 9% |
| Cache write: the step prompt | $0.25 | 4% |
| Cache read (history) | $0.85 | 15% |

- The brief said that cache writes are 45% because each session writes its prompt again. The 45% is correct. The cause is different.
- The prompt is only one tenth of the cache writes. A page prompt is about 6,000 new tokens ($0.015–0.018 per session).
- About 4,260 tokens (system text and tools) are already read from the cache across sessions.
- The main cache-write cost is tool results: on average 2,900–3,500 tokens per AI call.

**What repeats in page steps** (`3d_furniture/logs/clone-0.events.jsonl`, 811 tool uses):

- Shared state files: `bootstrap.json` 21 reads, `inventory.json` 17, `handles.json` 16, `images.json` 13, `theme.json` 7. That is 74 of 283 reads (26%).
- React files: 100 reads. Shared components (for example `EditorialBlocks.tsx`, `PageBlocks.tsx`, `data/products.ts`) are read again by each page that uses them.
- cinamtic flight: 189 React reads, `inventory.json` 18 reads.

**Verify steps buy almost nothing.**

- 27 of 30 verify steps changed no theme file (3 builds; time join of `steps-build.json` and `clone-0.events.jsonl`).
- A normal verify step makes 4–9 AI calls and costs $0.035–0.07. It fetches the preview once, searches a few strings, and writes a result.
- **Cause: the verify step cannot see the page.** It fetches the page with `curl`. Build stores have a storefront password, so it gets Shopify's password form.
  - `Hearth_and_Wick_after_/logs/clone-0.events.jsonl`: "[Product] Password-gated; need the password." and "[FAQ] The preview URL redirected (302), likely a password page, so I couldn't check the rendered output."
  - Tonight's test build (reported, after the snapshot): "[Our Story] Source-level checks pass; rendered checks are blocked by the password gate." and "[Shop] … spawned none of the 7 specialist agents … needs_manual_review".
- **It also gives a wrong report.** The final step of tonight's build said "Five of the six pages need manual review". The pages were not broken. The verify step only could not open them.
- Cost of verify per build: $0.36 (Hearth and Wick after), $0.59 (3d furniture), $2.36 (cinamtic flight).
- The free check runs after the build, handles the password, and compares every page.
- Verify steps have no turn limit (`server/factory/runner.ts`, `spawnStep` has no `--max-turns`). Two verify sessions of cinamtic flight made 91 and 68 calls: $1.15 + $0.42 + $0.09 of Haiku helpers.

**Wasted turns in the build logs** (`clone-0.events.jsonl`, "err" lines):

| Problem | 3d furniture | cinamtic flight |
|---|---|---|
| Write refused: "Read X before changing it" | 13 | 11 |
| Search refused: `-A` over 50 | 3 | 0 |
| Search refused: `(?i)` in the pattern | 0 | 3 |
| Write refused: `path`, not `file_path` | 1 | 0 |
| Push refused by Shopify (422, schema) | 2 | 2 |
| Shell refused (`$(…)`, `env X=…`) | 1 | 1 |
| "Session ended with an error" | 7 | 13 |

- The Write refusal comes on reruns: the step writes a report or progress file that exists already. Each one costs 2 turns.

### 1.3 Fix rounds (old mode: one Opus session)

Source: `rounds.csv`, `usage-calls.jsonl` (purpose `fix 1`, `fix 2`), `logs/fix-N.events.jsonl`.

| Round | Cost | Calls | Result |
|---|---|---|---|
| cinamtic flight 1 | $4.35 | 72 | 88.1% → 93.9%, 25 fixed |
| 3d furniture 1 | $1.61 | 36 | no push, session died |
| 3d furniture 2 | $10.05 | 157 | stopped at the budget |

- **cinamtic flight round 1:** $0.17 per fixed finding, $0.75 per score point. All 25 real findings were fixed. The other 58 findings were false (see 1.5).
- **3d furniture round 1 fixed nothing.** The log ends with "Session ended with an error" after 4.4 minutes and has no push. The "64 fixed" in `rounds.csv` come from the scoring changes. I think the web-app deploy `20261129-092420` stopped the session. The log does not prove it.
- **3d furniture round 2:** 54 file reads, 41 searches, 47 node runs, 30 edits. `qa-summary-2.md` (58 KB) was read 6 times. The check scripts were read 3 times, to learn how the check matches things.
- **Compaction is 29–36% of a long round.** In round 2, calls #36, #37, #91 and #92 cost $2.88 of $10.05. In cinamtic flight, calls #53 and #54 cost $1.58 of $4.35. Each pair writes the full context (110,000–145,000 tokens) to the cache two times. This is either real or a meter error (see C9).
- Cost per AI call: $0.045–0.064 at about 80,000 tokens of context. Sonnet page steps cost $0.019–0.028 per call.

**What the round-2 AI spent its turns on** (its own notes in `3d_furniture/logs/fix-2.events.jsonl`):

- It found that many findings were check errors: "the quick view opened on /collection leaks into later pages and is a QA state leak, not a real bug".
- It found that closed FAQ answers count as text on Shopify and not on React (the check reads `innerText`).
- It found that the live React site is newer than `react_files/` and pulled data from the live bundle.
- It built one shared product card and quick view for 6 pages with a generator script. Per-page steps cannot do this (see C3).

### 1.4 Waste caused by bugs (2026-11-29)

| Waste | Cost | State |
|---|---|---|
| Steps that ran again after restarts | about $3.5 | fixed (`sameInstant`) |
| Two verify sessions that looped | about $1.6 | 422 fixed, no turn limit yet |
| Fix round 1 of 3d furniture, killed | $1.61 | no guard yet |
| Page steps stopped at the budget, then redone | about $0.4 | open |
| **Sum** | **about $7.1 of $27.73** | 26% |

- Method for the first row: clean build cost minus measured cost. Clean cost is about $5.4 (3d furniture, measured $7.83) and about $5.6 (cinamtic flight, measured $8.67).
- The brief says about $2 for restarts. My number is higher because it also counts page steps that checked pages already built. The usage log has no step tag for build steps, so both numbers are estimates.

### 1.5 Four findings that change the plan

**Finding A: the text score cannot pass 80%.**

- `templates/factory/qa/qa-shared.mjs` line 613: `pairScore = 0.8 × textScore + 0.2 × (structureMatch ? 1 : 0)`.
- `structureMatch` is true only when the React band and the Shopify band have the same hash of HTML tag names, 3 levels deep (line 605, `shapeOf` at line 330).
- Shopify puts each section in its own `div`. The hash is never the same.
- Count in the saved checks (`checks/sections-N.json`, 7 checks, 4 builds): **0 true, 467 false.**
- Result: text score = 0.8 × real text match. A perfect theme scores about 94%.
- There is no finding for this. No fix round can win these 6 points back.

| Check | Score now | Without this part |
|---|---|---|
| Hearth and Wick (after) 1 | 88.1% | 93.9% |
| cinamtic flight 1 | 88.1% | 94.1% |
| cinamtic flight 2 | 93.9% | 99.8% |
| 3d furniture 2 | 74.1% | 79.8% |
| 3d furniture 3 (not finished) | 84.0% | 90.0% |

- To pass 92% today, a build needs section presence near 100% **and** clicks at about 91% or more.
- Without this part, 3d furniture would need clicks at about 61%, not 91%.
- This changes what "92%" means. It is the owner's decision (card 1).

**Finding B: 6 of 14 pages of cinamtic flight were not checked.**

- `cinamtic_flight/checks/sections-1.json`: the 6 `/pathways/*` pages have `reactSections: 0`.
- The fix session found the cause (`fix-results/fix-complete-1.md`): a direct load of these paths on the React host gives a 404 page.
- The check then reported all 9–10 Shopify sections of each page as "extra section": 55 false findings.
- These pages have no weight in the score. The 93.9% is the score of 8 pages.
- The home page has `reactSections: 2`, but the plan lists 9 bands.

**Finding B2: one CSS rule made the check see 0 sections on every page (tonight, fixed).**

- Reported from the test build "Hearth and Wick (fix steps test)", after the snapshot.
- The theme had `.shopify-section{display:contents}` in `assets/critical.css`. Such an element has no box.
- The section splitter (`segmentSections` in `templates/factory/qa/qa-shared.mjs`, `dumpLayout` in `templates/factory/qa-capture/capture-lib.mjs`) measured every section as 0 px.
- The check said "0 of N matched, N missing" on every page. The Shopify pages were correct (screenshot checked).
- Fixed in web app `20261130-202622`: a `display:contents` wrapper is replaced by its children. Server test: old splitter 0 sections, new 4 of 4.
- **Cost risk:** one full fix round per build, paid to "rebuild" sections that exist. With 7–10 steps that is $3–10 (to be measured).
- **Lesson:** findings B and B2 are the same class of error. One side of the compare was read wrong, and the check still gave a score and findings. The check needs a health guard (C2 point 1).

**Finding C: the new fix steps pay for false findings.**

Replay of `planFixSteps` (`server/factory/fix-steps.ts`) on the saved checks, at no cost:

| Check | Findings | Steps | Steps with only false findings |
|---|---|---|---|
| cinamtic flight 1 | 83 | 9 | 6 |
| cinamtic flight 2 | 58 | 7 | 7 |
| Hearth and Wick (after) 1 | 59 | 7 | 0 |
| 3d furniture 2 | 285 | 10 | 0 |
| 3d furniture 3 | 46 | 4 | 0 |

- "Extra section" findings have no weight in the score. They still get their own steps.
- Hearth and Wick: the 9 product pages use one template. The planner puts them in 3 steps. Two of these can run at the same time and change the same files.
- 3d furniture check 2: 42% of the page findings have a title that is on 3 or more pages ("Close quick view", "Dimensions", "Add to bag" on 7 pages). Each of 8 page steps will meet the same cause.
- Worst case of one round: 10 steps × 60 turns. At about $0.03 per turn this is about $18. The old Opus round cost $10.05.

### 1.6 Expected AI cost today (estimate)

Assumptions:

- Build stage: the formula in 1.2, no restarts.
- One fix step costs $0.60 (range $0.30–1.20). This is **to be measured**: no fix round has run in short steps yet. The number comes from Sonnet page steps: 20–40 calls × $0.02–0.03.
- So every number in the two "Fix" columns is "to be measured". The "Build" column is measured.
- "Easy" site: first check at about 88%, 1 round (7-page site: 1–2 rounds).
- "Hard" site: many buttons and pop-ups, first check at about 70–75%, 3 rounds.
- Scoring as it is today (finding A not fixed).

| Site | Build | Fix, easy | Fix, hard | Total |
|---|---|---|---|---|
| 7 pages, small | $1.9 | $3–5 | n/a | $5–7 |
| 10 pages | $5.2 | $4 | $19 | $9–24 |
| 14 pages | $5.8 | $4.5 | $25 | $10–31 |
| 17 pages | $7.2 | $6 | $30 | $13–37 |

- The default budget is $10 of credits = $5 of AI. Only the 7-page site can finish inside it, and only sometimes.
- The 17-page row has no measured build. Eco Eli is a customer site and its band counts are not in the snapshot.

---

## 2. Ranked cost cuts

Summary. "Hard 10" = the 10-page hard site ($24 today). "Easy 14" = cinamtic flight type ($10 today).

| # | Cut | Saving per build | Effort |
|---|---|---|---|
| C1 | Make the score true (finding A) | $3–12 | 3–5 h |
| C2 | Check health guard, no false findings | $1–10 | 7–10 h |
| C3 | Fix-round planner, version 2 | 35–75% of fix cost | 10–14 h |
| C4 | Stop rules per round | $2–8 on bad builds | 5–7 h |
| C5 | Drop the verify step | $0.05 per page | 2–3 h |
| C6 | Scripts for mechanical steps | $0.18–0.25 | 5–8 h |
| C7 | Smaller inputs for page steps | 10–15% of page cost | 6–10 h |
| C8 | Engine tools: no wasted turns | 3–5% of turns | 3–4 h |
| C9 | Compaction: cap and check the meter | $0.4–0.75 per long step | 2–3 h |
| C10 | Guards against repeat waste | $0.1–1.6 per event | 5–7 h |
| C11 | Budget from an estimate | $4–5 per stopped build | 5–8 h |
| C12 | Prompt order for the cache | $0.1–0.2 | 2–3 h |
| C13 | Cheaper models (later) | $1–2.5 | test first |

### C1. Make the score true

- **Change:** `templates/factory/qa/qa-shared.mjs` (`comparePageSections`, `segmentSections`). Replace the tag-hash test with a test that can pass: the same count of images, links and headings, within a tolerance. The check collects `imgCount`, `linkCount` and `headings` already. Update `tests/qa-scorer-noise.test.ts` and `tests/qa-cloud-parity.test.ts`.
- **Saving:** easy sites pass at the first check: no fix round ($3–4.50 saved; cinamtic flight would have saved $4.35). Hard sites need 1–2 rounds less ($6–12).
- **Risk to quality:** this is the main point. Builds will stop with more open differences than today. Example: cinamtic flight at its first check had 3 missing bands of 62 and 22 click problems of 260. With a true score it is 94.1% and passes. The owner must choose (card 1).
- **If the owner wants the same strictness as today:** fix the formula and set the goal to 97–98%. Then the cost does not change, but the number is true.
- **Verified by:** free replay on the saved checks (table in 1.5), then a free re-check (test T3).
- **Note:** desktop builds use a copy of the scorer in the Cloud. A Cloud deploy needs the owner's OK.

### C2. Check health guard, and no pay for findings that are not real

Changes, all in the check (`templates/factory/qa/`) and the planner (`server/factory/fix-steps.ts`):

1. **A health guard for the capture, on both sides** (findings B and B2). Per page, before any scoring:
   - React side: 0 sections, or a 404 or error page → the page is "not checked". Do not report its Shopify sections as extra. Try a second way to open it (load the home page, then go to the route inside the app, as for hash routes).
   - Shopify side: 0 sections, but the page has much visible text (for example more than 300 characters in `main`) → "capture failed" for this page. Do not report "missing section".
   - Shopify side: the password form, or the home page in place of the route → "capture failed" (the 2026-11-29 password bug was this).
   - Whole check: if the Shopify capture failed on more than 20% of the pages, the check result is "capture failed". **No score, no 0%, no fix round.** The build stops with a plain line and the owner gets an alert. The Cloud path does this already (`QaCaptureError` in `convergence.ts`); the local scripts do not.
   - Show "not checked" pages in the summary and on the build page.
2. **"Extra section" findings never make a fix step.** They have no score weight. List them as a note in the step of that page, when the page has other findings.
3. **Compare click names without spaces.** `interaction-verify.mjs` line 61 builds the key from the name with single spaces. React gave "01The NileDawn departure" and the theme "01 The Nile Dawn departure". 8 of the 25 real findings of cinamtic flight were this.
4. **Reload the React page between hash routes.** Round 2 of 3d furniture found an open quick view that stayed open on 7 pages. I do not know if a later release fixed this. Check `gotoRoute()` in `qa-shared.mjs`.
5. **Hidden text.** Add a lesson to `cloud/recipe/knowledge/lessons.md`: closed accordion text must be `hidden` or `visibility:hidden`. Then the build does it right the first time, and the 7 text findings of 3d furniture do not appear.

- **Saving:** cinamtic flight: 6 of 9 steps (about $3 of $4.50). 3d furniture: 56 or more of 260 page findings (8 titles × 7 pages) if point 4 is still open. A capture failure like finding B2: one full fix round per build ($3–10, to be measured).
- **Risk to quality:** it goes up, not down. Today a step can delete correct sections to remove an "extra section", or rebuild sections that exist. Unchecked pages become visible.
- **Verified by:** T1 (free planner replay), unit tests with three saved pages (a `display:contents` theme, a password form, a React 404 page), and T3 (free re-check).

### C3. Fix-round planner, version 2

Changes in `server/factory/fix-steps.ts`, `cloud/recipe/fix/fix-step.md`, `tests/fix-steps.test.ts`:

1. **Group by template, not by route.** Use the `template` field of `sections-N.json` pages. All product pages go in one step. This also removes the two-sessions-one-file risk.
2. **A "pattern" step first.** Put findings whose title is on 3 or more pages in one step. It runs alone, before the page steps, and may change the sections of those pages. Page steps then get only what is left.
3. **Step size by findings, not by pages.** Today: own step above 4 findings, merged steps up to 12. New: merged steps up to 24, own step above 8. A round with 25 findings or fewer runs as one session.
4. **Turn limit by findings.** Today: 60 for Sonnet. New: `min(45, 12 + 1.5 × findings)`, shared and pattern steps +15.
5. **Two more limits per step:** stop at 100,000 tokens of context (no compaction), and at $1.00 (Sonnet) or $1.50 (Opus).
6. **Tell the step what every fixer looks up.** Add 12 lines to `fix-step.md`: how the check matches names, the 120 px minimum band height, that it reads `innerText`. Add the list of the page's section files with line counts (a script makes it from the template JSON). Forbid reading `qa/factory/*.mjs`, `API.txt`, `push.mjs`, `pull.mjs`.
7. **Escalation.** Keep "Sonnet, then Opus when 80% or more of the findings stay". Add: when Opus also leaves 80% or more, mark these findings "cannot fix here" and do not pay for them again.

Expected plans (from the free replay, with C2 applied):

| Check | Steps today | Steps new |
|---|---|---|
| cinamtic flight 1 | 9 | 2 |
| Hearth and Wick (after) 1 | 7 | 3 |
| 3d furniture 2 | 10 | about 8, smaller |

- **Saving (estimate):** cinamtic flight −75% ($4.50 → about $1.10). Hearth and Wick −55% ($3.30 → about $1.50). 3d furniture −35–45% per round.
- **Risk to quality:** medium for the pattern step (one session changes many pages). The check after the round shows it. Low for the other points.
- **I did not cut the rules and lessons text.** It is about 2,000 tokens ($0.012 per step). Rules 12–14 prevent real bugs.
- **Verified by:** T1 (free), T5 (free, the running test), T6 (paid, $2.50).

### C4. Stop rules per round

Today (`server/factory/convergence.ts` lines 940–967, `settings.ts` lines 59–63): stop at 92%, at 5 checks, after two score drops, or after two flat rounds (under 1 point each). So two flat rounds are paid before the stop.

New rules, before each round:

0. **No round on a failed capture** (C2 point 1). Also no round when the score fell by more than 20 points since the check before and the theme did not change that much: check the capture first.
1. **Reach test.** `reach = score + 50 × (1 − presence) + 30 × (text gap that has findings) + 20 × (1 − clicks)`, counted only over real findings. If `reach` is under the goal, no round can pass. Stop and tell the customer.
2. **Round cost cap.** `cap = min(budget left, steps × mean step cost × 1.5)`. Use the mean step cost from `fix-rounds.jsonl`. Do not start a round that the budget cannot finish.
3. **One flat round is enough.** If a round gains under 1 point, run one more round with Opus on the pages that did not move. If that also gains under 1 point, stop.
4. **Cost per point alarm.** If the last round cost more than $3 per point and the score is more than 4 points under the goal, stop and give the customer the choice.

- **Saving:** one round ($2–8) on each build that cannot reach the goal. It also caps a round like the $10.05 one.
- **Risk to quality:** a build can stop under 92% that one more round would pass. The customer keeps the choice to continue.
- **Verified by:** free replay on the saved score lists, and unit tests.

### C5. Drop the verify step in web builds

- **Fact:** the verify step cannot open the pages of a build store (storefront password). It reviews the source only, and marks pages "needs manual review" (section 1.2).
- **Change:** `cloud/src/steps/plan.ts` (`planSteps`: no `verify:` steps when the build is a web build), `cloud/recipe/manifest.json`, `cloud/recipe/steps/final.md` (the final report must not say "needs manual review" for pages that were only not opened), `tests/step-service.test.ts`.
- **Put in its place, with no AI:** a script after each page push. It checks the push result, the links against `handles.json`, and the section count of the template against the plan. Then the free check (Playwright, with the password) runs after the last page, as today.
- **Option for later:** run the free check for one page right after its page step. Then a broken page is found early, at no AI cost.
- **Saving:** $0.05 per page. That is 20% of a small build stage ($0.36 of $1.85) and 8–12% of a big one. It also removes the $1.57 outlier.
- **Risk to quality:** low. 27 of 30 verify steps changed nothing. The free check compares every page after the build.
- **Verified by:** T7. The first check score must be within 1 point of the old build of the same site.

### C6. Scripts for mechanical steps

- **Preflight:** `preflight.mjs` does the real work already. The AI step runs it and writes two reports. Let `server/factory/step-service.ts` run the script and write the reports. Use the AI step only when the script fails. Saves $0.07–0.10.
- **Store setup:** pages, menus and products come from `inventory.json`. A script can create them. Keep the AI step for cases the script cannot do. Saves $0.09–0.12.
- **Final report:** a template filled by a script. Saves $0.01, and one AI session.
- **Risk to quality:** none for preflight and final. Low for store setup (wrong handles break links; the check finds them).
- **Verified by:** unit tests with a fake store API, then T7.

### C7. Smaller inputs for page steps

1. **Page slice.** A script writes `qa/state/page/<slug>.json`: this page's inventory entry, the handle map, the image entries of this page, the names from `bootstrap.json`. Put it in the prompt (`cloud/recipe/steps/page.md`). The step then needs no `inventory.json`, `handles.json`, `images.json` or `bootstrap.json` read.
2. **Component list.** At inventory time a script writes an outline of `react_files/src/components`: each export with its file and line range. A page step reads only the ranges it needs.
3. **Turn limits for build steps.** Add `--max-turns` in `spawnStep`: page 30, core steps 25. The longest good page step made 24 calls.

- **Saving (estimate):** 2–3 calls and 5,000–10,000 tokens per page: $0.03–0.05 per page, 10–15% of page cost.
- **Risk to quality:** low. The step can still read any file.
- **Verified by:** T7: context per call and cache-write share of page steps.

### C8. Engine tools: no wasted turns

Changes in `engine/src/tools/fs.ts`:

1. Write: allow overwrite without a Read for `qa/reports/**`, `qa/state/progress/**`, `qa/scratch/**` and `factory/steps/**`. Or let the driver delete a step's old outputs before the step starts.
2. Search: use 50 when `-A`, `-B` or `-C` is above 50. Do not refuse.
3. Search: accept a pattern that starts with `(?i)` and treat it as "ignore case".
4. Write, Read, Edit: accept `path` as another name for `file_path`.

- **Saving:** about 25–30 turns per 10–14 page build: about $0.70 per build, 3–5% of turns.
- **Risk to quality:** none.
- **Verified by:** engine unit tests (free).

### C9. Compaction: cap the context and check the meter

- **Fact:** each compaction in the log is two lines that both write the full context: for example call #36 ($0.713) and #37 ($0.854) of 3d furniture round 2. Both show 139,747 tokens written and only 4,255 read.
- **Two possible causes.** (1) It is real: a compaction costs two full writes. (2) The meter counts one write two times (`engine/src/cost.ts`, `billableParts`).
- **Free check:** compare the usage log of 2026-11-29 ($27.73) with the cost in the Anthropic Console for that day. If the Console shows about $2.00 less, cause 2 is true. Then customers were also charged too much, and the fix is in `billableParts`.
- **Change in both cases:** end a step at 100,000 tokens of context (C3 point 5, C7 point 3). The compaction trigger is 150,000 (`models.ts`).
- **Saving:** $0.4–0.75 per Sonnet step that would reach compaction; $1.4–1.6 per Opus session.
- **Risk to quality:** a step that stops early leaves work for the next round. Short steps make this rare.

### C10. Guards against repeat waste

1. **Deploy guard.** `deploy/app/deploy-app.sh --app` asks the app if an AI session is running. If yes, it waits or needs `--force`. Two deploys cut sessions on 2026-11-29 ($1.61 and about $0.80).
2. **Same blocker, no new AI run.** When a step ends with the same `BLOCKED.md` reason two times, do not run it again on Resume until an input changes. Each Resume of a fixed blocker pays for up to 2 sessions (`MAX_TRIES` in `plan.ts`).
3. **Link-only builds.** Preflight stops with "BLOCKED: React source missing" when `react_files/` is empty (`cloud/recipe/steps/preflight.md`, table 0.1). The wizard says the files are optional (`src/factory/EasyFlow.tsx`, `NewJobWizard.tsx`). Every build before tonight had a zip, so nobody saw it. Tonight's tests got the source copied in by hand. Refuse at the form, before any AI call, until link-only builds work (card 6). Saves $0.07–0.20 per try, and a customer who can never finish.
4. **Daily cap and restarts.** `assertSpendAllowed()` (`server/hosted/usage.ts` line 108) is called from `placeRunHold` (`billing.ts`). A build that only carries on after a restart must not be refused. Let a run with earlier charges on the same job pass the daily cap; keep the monthly cap.
5. **Plain words for customers.** A stopped build shows raw AI text. Map the known stop reasons to plain lines with one clear next step. A customer who does not understand the text presses Resume, and that costs money (point 2).

- **Risk to quality:** none.
- **Verified by:** unit tests; point 1 by a dry run of the deploy script on the local demo.

### C11. Budget from an estimate

- **Fact:** the default is $10 of credits = $5 of AI (`server/hosted/config.ts`, `defaultBudgetUsd`). A 10-page build stage alone costs about $5.
- **Fact:** a build that stops at the budget before the first check gives the customer nothing. Eco Eli: $4.08 for 0 pages.
- **Change:** after the inventory step the app knows pages and bands. Estimate `AI = 0.75 + pages × (0.10 + 0.03 × bands) + fix part`. Show "This site needs about $X of credits". If the budget is lower, pause before the page steps and give two choices: raise the budget, or build fewer pages.
- **Change:** show both numbers in plain words ("$10 of credits = up to $5 of AI work"). This item is in `TODO.md` already.
- **Saving:** $4–5 per build that would stop with nothing. No saving on builds that finish.
- **Risk to quality:** none.
- **Verified by:** unit tests on the estimate against the 3 measured builds (error under 25%).

### C12. Prompt order for the cache

- **Fact:** `cloud/recipe/common/header.md` has `{{STEP_TITLE}}` in line 2. So no step can read another step's prompt from the cache.
- **Change:** put the fixed text first (header without the title, rules, lessons, conventions: about 3,000 tokens), then a cache point, then the step's own text. Change `cloud/src/steps/recipe.ts` and `manifest.json`.
- **Change:** update the model names in `cloud/recipe/knowledge/models.md` (it still says Opus 4.8, Sonnet 5, Haiku 4.5).
- **Saving:** about $0.007 per session: $0.10–0.20 per build. Small, but it costs 2–3 hours.
- **Limit:** two sessions that start at the same second both pay the write. Only later sessions read it.
- **Verified by:** the first call of a later page step shows about 7,000 tokens read from the cache (today about 4,260).

### C13. Cheaper models (later)

- **Haiku for simple fix steps.** Steps that hold only click-name and link findings, 15 findings or fewer. Haiku costs 1/20 of Sonnet per token. If the page does not improve, the next round uses Sonnet. Test T6b costs $0.30 at most.
- **Haiku for page steps:** small gain. A simple page costs $0.09–0.14 on Sonnet already. A complex page needs Sonnet.
- **DeepSeek or other models for page steps:** only after C1–C7, only on our own test sites, only through hosts with zero data retention (`REPORT-2-other-models.md`). A weaker page step makes more findings, and fix rounds cost more than page steps.
- Haiku has no large job left once scripts do the mechanical steps.

### Not worth doing

- Cutting the rules and lessons text: $0.01 per step, and it risks real bugs.
- One long session for small sites: after C5 and C6 the step build is cheaper ($1.26 against $1.41 for 7 pages).
- Clearing old tool results inside a session: it breaks the cache. Short steps do the same job.
- Batch API: a batch request cannot run a tool loop.

---

## 3. Test plan

Rule: free tests first. One change per paid test. Paid tests run on our own sites and build stores, on the owner account.

| Test | Cost (max) | Site |
|---|---|---|
| T0 Log analysis | $0 (done) | snapshot |
| T1 Planner replay | $0 | saved checks |
| T2 Score replay | $0 | saved checks |
| T3 Re-check of old drafts | $0 of AI | 3 drafts |
| T4 Meter against the Console | $0 | n/a |
| T5 Read the running test | $0 new | Hearth and Wick |
| T6 One fix round, new planner | $2.50 | Hearth and Wick |
| T6b Haiku on simple steps | $0.30 | Hearth and Wick |
| T7 Full build, all cuts | $12 | 3d furniture source |
| T8 Second size (optional) | $9 | cinamtic flight source |

**T0. Log analysis (done in this plan).** Measures: cost per stage, token types, tool uses, findings. Result: sections 1.2–1.5.

**T1. Planner replay.**
- What: a script `scripts/hosted/fix-plan-replay.mjs` runs `planFixSteps` on every `sections-N.json` + `interactions-N.json` of the snapshot. It prints steps, findings per step, and steps with only false findings.
- Pass: cinamtic flight check 1 gives 3 steps or fewer and 0 false-only steps. Hearth and Wick gives 3 steps or fewer, with all product pages in one step. No two steps of one round share a template.
- Also in T1: unit tests of the health guard with three saved pages (a theme with `.shopify-section{display:contents}`, Shopify's password form, a React 404 page). Pass: each gives "capture failed" or "not checked", no "missing section", no "extra section", and no fix round starts.
- Feeds: C2 and C3 can go to code review.

**T2. Score replay.**
- What: recompute each saved check with and without the structure part (the table in 1.5 is the first result). Add the 5 rows as a test in `tests/qa-scorer-noise.test.ts`.
- Pass: the test repeats the table within 0.2 points.
- Feeds: card 1.
- Limit: a new structure rule needs data that the saved JSON does not hold. T3 gives it.

**T3. Free re-check of old drafts.**
- What: copy a build's workspace folder. Run `section-compare.mjs` and `interaction-verify.mjs` from the copy against the same draft theme. Write the reports to a scratch folder. Do this with the old and the new check scripts.
- No AI. No credits. The customer's build records do not change.
- Measures: findings per kind, pages with 0 React sections, how often the new structure rule passes, the score.
- Pass: 0 false "extra section" findings on pages that the check cannot read; these pages show as "not checked"; click findings with a name that differs only by spaces drop to 0; no real finding of the old report is lost (compare by hand, 20 samples).
- Feeds: C1 and C2 go live. Card 1 and card 2 get real numbers.
- Needs: the draft themes still on the build stores and the React sites still online.

**T4. Meter against the Console.**
- What: the owner opens the Anthropic Console, cost for 2026-11-29 (UTC), and gives the number.
- Pass: within 3% of $27.73, then the meter is right and compaction really costs two writes. If the Console is about $2.00 lower, fix `billableParts`.
- Feeds: C9.

**T5. Read the running test.**
- What: when "Hearth and Wick (fix steps test)" ends, run `scripts/hosted/fix-data-export.mjs` again. Read `steps.csv` and `rounds.csv`.
- Measures, per step: cost, calls, context per call, cache-write share, outcome (`sentinel` or `exit`), findings before and after. Per round: cost per fixed finding, cost per score point.
- This is the first real cost of a fix step. It replaces my $0.60 assumption. Its first real check result was not in when this plan was written.
- Before reading the numbers: make sure the check before the round was a good capture (finding B2 hit this build). A round that ran on "0 of N sections" is not a valid baseline.
- Decision rule: if the mean step cost is above $0.90, do C3 before any other build. If steps end on `exit` (turn limit) with findings left, the turn formula in C3 point 4 needs more turns.

**T6. One fix round with the new planner.**
- What: on the Hearth and Wick test build, put back the theme snapshot from before round 1. Run round 1 again with planner version 2. Run the check. Keep the check scripts the same as in T5.
- Budget per build set so that the round cannot pass $2.50.
- Compare with T5's round 1: same theme, same findings, same scoring.
- Pass: cost per fixed finding at least 30% lower, **and** the score after the round not more than 0.5 points lower.
- A difference under 20% counts as "no difference" (one run has noise). Run it one more time only then (+$2.50).
- Feeds: C3 goes live or goes back to design.
- Needs: an owner-only action "run fix round N again from its snapshot" (3–4 hours; `runSnapshot` in `convergence.ts` does the restore already).

**T6b. Haiku on simple steps (optional).**
- What: same snapshot. Run only the steps that hold click-name and link findings, on Haiku.
- Pass: Haiku fixes at least 70% of what Sonnet fixed in T6 and adds no new finding.
- Feeds: C13.

**T7. Full build with all cuts.**
- What: the 3d furniture source as an owner build on our build store. Cuts C2–C8 live. Budget cap $12 of AI.
- Run it only after T6 passes.
- Pass: build stage $4.60 or less (clean cost today about $5.40). First check within 1 point of the old build under the same scoring. Fix rounds $6 or less in total. Final score 92% or more under the scoring of card 1. No step over its caps.
- If it stops at $12 under 92%: read `fix-rounds.jsonl`, find the step with the highest cost per fixed finding, and fix that before any new paid run.
- Feeds: the target numbers in section 4 and the budget default (card 3).

**T8. Second size (optional).**
- What: the cinamtic flight source, cap $9. Expected: build about $4.20, 0–1 fix round.
- Run it only if T7 passes and the owner wants a 14-page point.
- Feeds: the estimate formula in C11.

**No 17-page test.** We have no own 17-page site. Eco Eli is a customer site. Check the formula against the first real 15+ page build from its logs (free).

**Paid total:** $14.50 for T6 + T7. With every optional test: $26.30.

### Logging that is still missing

| Missing | Add it where | Needed for |
|---|---|---|
| Step id on build-step AI calls | `runner.ts` `spawnStep` `usageTag.tags` | T7, every per-page number |
| Turns, stop reason, top context per session | engine result → step record | T5–T7 |
| Tool-use stats (tool, target, result size, refused) | new `factory/logs/tool-stats.jsonl` | C7, C8 |
| Scoring version in each check report | `sections-N.json`, `interactions-N.json` | all round compares |
| Raw section and click data per page in the reports | the two check scripts | free replays of scorer changes |
| Raw `usage` of a response with compaction | engine debug file | T4, C9 |
| Budget left, reach, planned cap per round | `fix-rounds.jsonl` `round` record | C4 |
| A stable finding id (kind + page + name) | `qa.ts` `issueKey` | fixed and added counts |

- Today only fix steps carry a step id (`spawnFixStep`, tags `step` and `round`). Build steps carry only `build:page` and so on. I had to join them by time.
- The brief's caveat (scoring changed between checks 1, 2 and 3) is why the scoring version must be in every report.

---

## 4. Order of work

Reference builds: "hard 10" (10 pages, many buttons, $24 today) and "small 7" (Hearth and Wick, $5–7 today). All numbers are estimates until T5–T7.

1. **Free checks and decisions (1 day).** T4 (the owner reads the Console). T5 (read the running test). Cards 1–3. No code.
2. **Guards and logging (1–2 days).** C10 (deploy guard, blocker rule, link-only refusal, daily-cap resume), C8 (tool fixes), the logging table above, turn limits for build steps (C7 point 3).
   - Cost after: hard 10 about $23, small 7 about $5–7. This stage stops repeat waste; it does not move the clean cost much.
3. **The check (2 days).** C2 with the health guard first (it protects every build from a wasted round), then C1 as the owner decides. Tests T1, T2, T3 (all free).
   - Cost after, with card 1 = "fix the formula": hard 10 about $12–15, small 7 about $1.90 (no fix round).
   - Cost after, with card 1 = "keep": hard 10 about $19, small 7 about $5.
4. **Fix rounds (3 days).** C3, C4, C9 cap. Test T6 ($2.50), T6b ($0.30).
   - Cost after: hard 10 about $9–11, small 7 about $1.90–3.40.
5. **Build stage (3 days).** C5, C6, C7, C12. Test T7 ($12).
   - Cost after: hard 10 about $8–10 (build $3.90 + fix about $4–6), small 7 about $1.30–2.80.
6. **Budget (1–2 days).** C11 with the numbers from T7. Card 3.
7. **Later.** T8, C13, the admin "who does what" page.

**Target:**

| Site | Today | Target |
|---|---|---|
| 7 pages, small | $5–7 | $3 or less |
| 10 pages | $9–24 | $10 or less |
| 14 pages | $10–31 | $12 or less |
| 17 pages | $13–37 | $14 or less |

- All at 92% or more, under the scoring that the owner picks in card 1.
- In credits (× 2): $6, $20, $24, $28.
- If card 1 stays "keep", add about $3–5 to each target for one more fix round.

---

## 5. Owner decisions

**Card 1. What must "92%" mean?**
- Fact: one part of the text score is always 0. A perfect theme gets about 94%.
- Option A: fix the formula, keep the goal at 92%. Easy sites pass at the first check. More open differences at delivery than today (example: 3 of 62 bands, 22 of 260 clicks).
- Option B: keep it as it is. No change in quality. Fix rounds must reach about 100% bands and 91% clicks.
- Option C: fix the formula and raise the goal to 97%. Same strictness as today, true numbers, no saving.
- **Default: A**, with the list of open differences shown to the customer.
- Cost: A saves $3–12 per build. B and C save nothing.

**Card 2. A page that the check cannot read.**
- Fact: 6 of 14 pages of cinamtic flight were not checked (React side). Tonight's test build showed 0 sections on every page (Shopify side, fixed). The score did not show either.
- Option A: one unread React page → "not checked", left out of the score, shown to the customer. Shopify capture failed on more than 20% of the pages → no score and no fix round; the build stops and the owner gets an alert.
- Option B: stop the build on any page that cannot be read.
- **Default: A.**
- Cost: none. It removes about $3 of false fix steps on a site like cinamtic flight, and one full fix round ($3–10, to be measured) on a capture failure.

**Card 3. Default budget.**
- Fact: $10 of credits ($5 of AI) cannot finish a 10-page site.
- Option A: keep $10. Show the estimate after the plan step. Pause when the estimate is higher than the budget.
- Option B: budget = the estimate × 1.3, set per build, shown before the start.
- Option C: raise the flat default to $30.
- **Default: A now, B after T7** (the estimate needs the T7 numbers).
- Cost: none. It prevents builds that stop with nothing ($4–5 each).

**Card 4. The verify step.**
- Fact: it cannot open the pages (storefront password). 27 of 30 verify steps changed nothing. It costs $0.05 per page, has no limit, and makes the final report say "needs manual review" for good pages.
- Option A: drop it in web builds; a script check after each page, then the free check.
- Option B: keep it, give it the password and a 12-turn limit.
- **Default: A.** Option B pays the AI for a compare that the free check does better.
- Cost: A saves $0.36–0.70 per build (up to $2.36 on a bad one).

**Card 5. When to stop fix rounds.**
- Option A: the rules of C4 (stop after one flat round plus one Opus try; stop when the goal cannot be reached; the customer can continue).
- Option B: as today (up to 5 checks, two flat rounds).
- **Default: A.**
- Cost: A saves $2–8 on builds that do not reach the goal.

**Card 6. Builds with a link and no files.**
- Fact: they always stop at "Getting ready" ("BLOCKED: React source missing"). The wizard says the files are optional. Every earlier build had a zip.
- Option A: the form asks for the files until link-only builds work.
- Option B: build link-only support now (2–3 days, then a test of about $5).
- **Default: A now.** B only when customers ask for it.
- Cost: A is free.

**Card 7. Paid tests.**
- Option A: T6 + T7, $14.50 maximum.
- Option B: A + T6b + one repeat of T6 + T8, $26.30 maximum.
- Option C: no paid test; ship the cuts and read the first customer builds.
- **Default: A.** Each test has a cap and a pass rule (section 3).
- Cost: $14.50.

**Card 8. Other AI models.**
- Option A: not now. Decide again after stage 5.
- Option B: test DeepSeek on page steps now (engine work is in progress, test about $13).
- **Default: A.** Fix rounds cost more than page steps, and a weaker page step makes more findings.
- Cost: A is free.

**Card 9. Cloud copy of the scorer.**
- Fact: desktop builds use the scorer and recipe in the Cloud. C1, C2 and C12 change them.
- Option A: deploy the Cloud after T3 passes.
- Option B: web builds only for now.
- **Default: A**, with your OK at that time (Cloud deploys always ask).
- Cost: none.

---

## 6. What I am not sure about

- **The cost of a fix step in the new mode.** No fix round has run in short steps anywhere yet. All fix numbers in 1.6, section 2 and section 4 use my $0.60 assumption and are "to be measured". T5 replaces it.
- **Findings reported after the snapshot** (the `display:contents` check bug, the verify log lines of tonight's build, its $1.71 build stage): I took them as reported. They are not in the snapshot files. The older logs in the snapshot show the same password problem.
- **Compaction.** I cannot tell from the log if the double write is real or a meter error. T4 answers it.
- **Restart waste.** My $3.5 is higher than the brief's $2. Build steps have no step id in the usage log.
- **3d furniture check 3** was paused. Its 46 findings and 84.0% are not final. I used them only as a planner input.
- **Scoring changed** between checks 1, 2 and 3 of 3d furniture. I did not compare rounds across them.
- **The quick-view state leak** on hash-routed React sites: I do not know if release `20261129-110443` removed it.
- **The new structure rule (C1).** I do not know how often "same count of images, links and headings" will pass. If it passes rarely, the saving is smaller. T3 measures it.
- **The 17-page row.** No own site of this size.
- **The kill of 3d furniture fix round 1.** The time fits a deploy. The log does not name the cause.
- **Section file sizes.** Theme files are not in the snapshot. I could not test a lower Read limit.

---

## Appendix: how the numbers were made

- Cost per stage and per session: `usage-calls.jsonl`, grouped by `jobName`, `purpose` and `session`.
- Token types: each line × the rates in `engine/src/models.ts`. "Prompt" = cache write of a session's first call. "Output stored again" = the output of the call before. "Files the step reads" = the other cache writes.
- Step ↔ session join: `steps-build.json` rows (`issued_at`, `finished_at`) against the session start time. Only the last run of a build is in `steps-build.json`.
- Tool uses: `logs/*.events.jsonl`, lines of kind `cmd` and `err`, with the `[Page]` prefix removed.
- Findings: `checks/sections-N.json` and `interactions-N.json` (`issues`, `pages`).
- Planner replay: the rules of `planFixSteps` (limits 4, 12, 40) applied to the saved findings.
- Score without the structure part: `text ÷ 0.8`, then `0.5 × presence + 0.3 × text + 0.2 × clicks`.
- `TODO.md` was not changed (plan only). Lines to add are the 12 cuts and the 9 cards.

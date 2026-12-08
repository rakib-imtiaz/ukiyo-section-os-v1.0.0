# Manasites: next plan after the tests

Date: 2026-12-01. Review only. No code changed. No build run. No AI call. No server access. No git command.

Data: `_deliverables/2026-12-01_fix-round-data/data-after-deepseek/` (8 builds, 2,278 AI calls).
I ran small read-only scripts on these files to count tokens, tool uses, findings and scores.

Words used here: **check** = the free Playwright compare. **Click check** = the part of the check that tests buttons and links. **Fix round** = the AI work between two checks. **Fix step** = one short AI session of a fix round. **Page step** = the AI session that builds one page.

Note: the file `templates/factory/qa/qa-visual.mjs` (QA layers 1 and 3, behind the flags `QA_FINDER=v2` and `QA_PIXELS=1`) appeared in the working tree at 23:34 while I read. The test data does not use it. I did not run it.

---

## 0. Short answer

1. **The T7 scores are not valid. The check failed, not the theme.** The click check could not open 5 of 11 React pages at check 2, and 10 of 11 at checks 3 and 4 (`3d_furniture_fresh_test_/logs/qa-2.log`, `qa-3.log`, `qa-4.log`). The Opus step pushed no file, so checks 3 and 4 measured the same theme and gave 90.5% and 86.5%. A replay on the saved check files gives 92.4–93.1% for the theme after round 2 (estimate). Repair the check first: about 1 day, $0 of AI.
2. **Short Sonnet fix steps proved out. The Opus second try failed.** T6: $0.40 for 90.7% → 98.4%. T7 rounds 1 and 2: $0.78. The Opus step ($1.36) started on a wrong signal, reached its context limit and changed nothing on the theme. Put one Sonnet retry with notes in its place, on stuck findings only. Let the factory push, check the changed pages, then keep or roll back.
3. **Build stage: output and file reads cost the money, not turns.** T7 page steps are $5.04 of $5.66: output 44%, file reads 27%, cache read 15%, output stored again 11%, prompt 3% (`usage-calls.jsonl`). C6 saves about $0.17 and C7 about $0.5–0.65 per 10-page build (estimates). Both are small.
4. **The large build-stage lever is the model of the page steps.** The T7 page tokens cost $0.38 at Haiku 5.5 prices, against $5.04 on Sonnet (estimate, same tokens). DeepSeek built and pushed Home in 28 calls for $0.10 (Sonnet: $0.25); the other $0.25 of its Home cost was self-check and repeated reading. Test Haiku pages first (cap $1.00). Test DeepSeek without self-check only if Haiku fails on quality.
5. **Meter: three things can still make a charge wrong.** Old charges hold a compaction over-count ($2.23 of AI in this data set). OpenRouter calls are priced at the dearest host, up to 2 times the real price. A customer would pay for work that the factory throws away ($2.02 of AI in T7). Paid tests in this plan: $1.00 sure, $6.00 at most.

---

## 1. What the evidence changed

### 1.1 The morning plan, cut by cut

| Cut | State now | Evidence |
|---|---|---|
| C1 true score | Proved | T3: 86.0% → 90.7%, same theme |
| C2 "not checked" guard | Works, two gaps | T6: 5 pages left out; T7: see 1.3 |
| C2.4 fresh page per `#/` route | Broke the click check | T7 `qa-2/3/4.log` |
| C3 planner v2, Sonnet steps | Proved | T6 $0.40; T7 $0.12 and $0.66 |
| C3.7 Opus second try | Failed | T7 round 3: $1.36, no push |
| C4 stop rules | Fired on noise | T7 stop after check 4 |
| C5 no verify step | Done | T7 build has no verify cost |
| C7.3 turn limits | Work, two side effects | see 1.3 and 1.5 |
| C8 tool fixes | Done, not measured alone | — |
| C9 compaction cut | Void | T4: a meter error |
| C10.1, C10.3, C10.4 | Done, not triggered | — |
| C6, C7.1, C7.2, C10.2, C11, C12 | Not built | — |
| C13 cheaper page model | DeepSeek half tested, Haiku not | section 2.4 |
| T6b, T8 | Not run | — |

Three of my morning numbers were wrong:

- **Build stage.** My formula gave $3.62 for the T7 page steps. The data says $5.04 (+39%). My pass rule "$4.60 or less" was too low.
- **Cheaper models.** I put them last ("later"). With fix rounds at $0.12–0.67, the page steps are now 65% of a build. They come first now.
- **Compaction.** I wrote that compaction is 29–36% of a long round. T4 shows that most of it was a meter error.

### 1.2 T6 (Hearth and Wick, 7 pages): the fix steps work

- One round, 3 Sonnet steps, 28 AI calls, $0.40. Score 90.7% → 98.4%. Findings 48 → 15 (`rounds.csv`).
- Cost per fixed finding: $0.011. The old Opus round of cinamtic flight: $0.174.
- The check was clean: 0 pages with a click error in checks 2, 3 and 4 (`interactions-N.json`). This site uses path routes.
- One step did not help: "Collection pages" ($0.08). It guessed a cause ("Unverified" in its own summary) and its 6 card-link findings stayed (`steps.csv`, `checks/interactions-4.json`).
- The 4 shop category pages are "not checked" because their routes use `?cat=candles`. The DeepSeek build used `?cat=Candles`, and the check read these pages (text 94–98%, `Hearth_and_Wick_DeepSeek_pages_test_/checks/sections-1.json`). So this is a wrong route in the build plan, not a limit of the check. Not verified in the React source.

### 1.3 T7 (3d furniture, 10 pages): the scores are not valid

**a) The click check lost most pages.** The React site uses hash routes (`/#/tables`). The error in the log is: `page.goto: Navigation to ".../#/about" is interrupted by another navigation to "about:blank"`.

| Check | Pages with a click error | Controls scored | Click score | Score |
|---|---|---|---|---|
| 2 | 5 of 11 | 183 | 83.6% | 91.4% |
| 3 | 10 of 11 | 19 | 73.7% | 90.5% |
| 4 | 10 of 11 | 26 | 53.8% | 86.5% |

Source: `3d_furniture_fresh_test_/checks/interactions-2.json`, `-3.json`, `-4.json`, field `pages[].status`.

- Cause, very likely: cut C2.4 as built. `gotoRoute()` in `templates/factory/qa/qa-shared.mjs` (lines 186–193) loads `about:blank` and then the hash route. The second load has no retry. The error text names `about:blank`. I did not run an A/B.
- `interaction-verify.mjs` (lines 340–345) marks such a page "error" and goes on. The click score then comes from the pages that are left. No guard stops this. The C2 guard covers the section capture only.
- Sections and text went **up** in round 2: presence 92.5% → 94.3%, text 94.9% → 95.4% (`sections-2.json`, `sections-3.json`). Only the click score fell, and it fell because check 3 scored 19 controls, not 183.
- The pages `/collection`, `/custom-furniture` and `/dog-kennels` have no click result in any saved T7 check.

**b) The Opus round changed nothing on the theme.**

- The fix step itself must push (`cloud/recipe/fix/fix-step.md`, rule 5: "once at the end"). The factory does not push after a step (`server/factory/convergence.ts`, `runFixSteps`).
- `logs/fix-3.events.jsonl` has 11 edits and 1 copy of local files, and no push command (rounds 1 and 2 have 1 and 3). The step ended on "step context limit of 100000 tokens reached" at $1.36 (`steps.csv`). It did not end on its $1.50 cap.
- So checks 3 and 4 measured the **same theme**. The 4-point drop is check noise: the home page went from 2 of 6 to 2 of 13 controls "same".
- Why the home page is not stable: `settle()` in `qa-shared.mjs` (lines 89–98) scrolls through the page first and switches `scroll-behavior` off after that. The Opus session read the theme and the React hero, and found smooth scroll in `assets/critical.css` and a hero that changes with the scroll position (`fix-3.events.jsonl`, seconds 108–145). I did not see the theme files.
- Keep-best then put back the theme of check 2 (`logs/qa-4.log`: "snapshot restore 2"). The work of round 2 ($0.66) is gone from the theme. Rounds 2 and 3 cost $2.02 for nothing.
- Side effect: the restore writes to the theme only (`templates/factory/workspace/qa/snapshot.mjs`). The workspace still holds the round-2 files and the Opus edits. A later fix step would push them. The restore also does not delete files that a round added (`templates/blog.json`, `sections/fur-blog.liquid`).

**c) Why Opus ran at all: a wrong signal.**

- `modelFor()` in `server/factory/fix-steps.ts` compares counts per step key. Round 1 was one "all" step with 17 findings. Round 3 was one "all" step with 18 findings. 18 is more than 80% of 17, so the planner said "Sonnet did not improve" and picked Opus.
- Round 2 between them fixed 28 of 34 findings, under other keys. The planner did not see it.
- Of the 18 findings of round 3, 8 were new (7 on `/journal`), 4 had got better in round 2, and 6 were stuck: listed to Sonnet two times with no gain.

**d) `/journal` is not a page.** On the React site this route shows the home page. The matched band of `/journal` is React band 6, "The journal", the last band of the home page (`sections-3.json`, `order: [6,0]`). The 6 "missing section" findings on `/journal` carry the titles of the home page bands. They cost 5.7% of the presence score (6 of 106 sections), or 2.8 points of the score.

**e) Replay on the saved check files (estimates, $0).**

| Replay | Check 2 | Check 3 |
|---|---|---|
| As scored | 91.4% | 90.5% |
| Lost click pages keep their last result | 91.4% | 92.4–93.1% |
| And `/journal` "not checked" | 94.7% | 95–96% |

- Row 2: 153 of 177 controls (86.4%) with the home sample of check 3; 153 of 184 (83.2%) with the home sample of check 4.
- All rows above 92% mean: the build could have stopped after round 2 ($6.44) or after round 1 ($5.78), not at $7.80.
- **Limit:** the three pages with no click result held the most click findings in the old build of this site (29, 20 and 15 findings, old scoring, `T1-planner-v2-replay.txt`). The true score can be lower than the replay. Only a new check with the repaired click check can tell (free test F5).

**f) What "28 of 34 fixed" in round 2 holds** (`checks/*-2.json` against `*-3.json`):

- 14 controls on `/seating`, `/storage`, `/tables`: check 3 could not click-test these pages. Not verified.
- 7 home controls: 6 of them are "missing" again at check 4, on the same theme. Noise.
- 4 text findings: better (for example 60% → 83% on `/storage`) but still there. The title holds the percent, so the record counts them as "fixed" and "added".
- 3 real: the `/collection` section pair (a missing space: "What owners say." against "What ownerssay.") and the `/journal` page.

**g) Two smaller facts.**

- Round 1 ("all" step, 17 findings) stopped after 6 calls and $0.12. It fixed 4 header and footer findings and skipped 13 with reasons such as "not addressed" and "not investigated" (`steps.csv`). The prompt says "keep this step short". The step obeyed too well.
- Round 2, step "Collection + Seating + Custom Furniture + Kitchen", pushed at second 61 and then ended on its 23-turn limit with no summary (`logs/fix-2.events.jsonl`). Its work was good: `/collection` went from 11 of 12 to 12 of 12 sections. So "ended on its cap" does not mean "bad work".

### 1.4 T4 (meter against the Console)

- Console $48.25, meter $50.65 for 11-28 to 11-30 (+5%) (results report, section 7).
- The main cause was the price of compaction. The fix is live: compaction cache writes at the cache-read rate (`engine/src/cost.ts`, `compactionRates`).
- Change to the plan: C9 has no saving left. Keep the 100,000-token step limit, but add a warning before it (section 2.3).
- The old baselines are a little too high: 3d furniture $19.49 holds $1.20 of over-count, cinamtic flight $13.02 holds $0.71 (`usage-calls.jsonl`, 5 lines of kind `compaction`).

### 1.5 DeepSeek pages test

The results report says "about 87 calls and $0.20 for Home". The usage log says more:

| Home try | Calls | Cost | End |
|---|---|---|---|
| 1 | 36 | $0.113 | 36-turn limit |
| 2 | 36 | $0.064 | 36-turn limit |
| 3 | 80 | $0.178 | done |
| Sum | 152 | $0.355 | — |

Source: `usage-calls.jsonl`, step `page:home`, job 8ecdeb41; `steps-build.json`.

- **Try 1 built the page.** It wrote 5 sections and the template and pushed them by call 28. Cost to that point: $0.102. Calls 29–36 were self-check. Then the turn limit came.
- **Tries 2 and 3 built nothing new.** They read the files again, wrote Playwright scripts, took screenshots and tuned line heights.
- Per call, DeepSeek cost $0.0025 and Sonnet $0.021 (T6 page steps). That is one eighth, not one quarter.
- Quality at the first check was equal to Sonnet or better on the two pages that were finished. Home: 4 of 4 sections, text 100% on both. Shop: clicks 21 of 33 same (DeepSeek) against 14 of 33 (Sonnet) (`sections-1.json`, `interactions-1.json` against the T6 `-2.json` files). Two pages are a small sample.
- Change to the plan: the cost answer "DeepSeek is dearer" is true only with the self-check. Section 2.4 has the numbers.

---

## 2. The questions in detail

### 2.1 Build stage: where the money goes (question 2)

**By step** (T7, `usage-calls.jsonl`, tag `step`):

| Step | Calls | Cost | Share |
|---|---|---|---|
| Preflight | 7 | $0.07 | 1.2% |
| Inventory | 9 | $0.18 | 3.2% |
| Bootstrap | 7 | $0.25 | 4.4% |
| Store setup | 10 | $0.11 | 1.9% |
| Home (7 bands) | 14 | $0.63 | 11.2% |
| Tables (10) | 13 | $0.67 | 11.8% |
| Seating (11) | 14 | $0.46 | 8.1% |
| Storage (11) | 12 | $0.36 | 6.4% |
| Kitchen (11) | 16 | $0.33 | 5.8% |
| Dog Kennels (12) | 16 | $0.59 | 10.5% |
| Collection (14) | 14 | $0.58 | 10.2% |
| Custom Furniture (10) | 19 | $0.73 | 12.9% |
| About (9) | 10 | $0.40 | 7.0% |
| Woodsmiths (9) | 10 | $0.30 | 5.4% |
| Final (Haiku) | 6 | $0.006 | 0.1% |
| **Sum** | **177** | **$5.66** | |

- The four core steps cost $0.61. In the T6 build and the DeepSeek build they cost $0.52 and $0.58. The core does not grow with the site.
- The page steps cost $5.04 (89%).

**By token type** (the 10 page steps, $5.04):

| Part | Cost | Share |
|---|---|---|
| Output (Liquid, templates, small scripts) | $2.21 | 44% |
| Output stored again in the cache | $0.54 | 11% |
| File reads: React files and state files | $0.77 | 15% |
| File reads: sections of other pages | $0.50 | 10% |
| Search and shell results | $0.09 | 2% |
| Step prompt (first call) | $0.16 | 3% |
| Cache read (the history, 138 calls) | $0.77 | 15% |

- Method: the cache write of a call, minus the output of the call before, is the tool result. I joined each call to its tool uses by time (`logs/clone-0.events.jsonl`). A call with mixed reads goes to the larger group. Error: about ±$0.05 per row.
- **What drives the cost:**
  - Output: 220,726 tokens. Each section file is 3,000–5,000 tokens.
  - Reads: each page reads its React files, the state files and, on this site, 3–12 section files of a page built before.
  - Turns: only the cache read grows with turns. A page step made 10–19 calls. Turns are not the problem.
  - The prompt: 3%. Cut C12 stays small.
- **A rule that holds in three builds:** a band costs $0.048 on Sonnet. T7: $5.04 for 104 bands. T6: $0.82 for 17 bands. Hearth and Wick (after): $0.82 for 17 bands. New estimate for the build stage: **$0.60 + $0.048 × bands**. It gives $5.59 for T7 (measured $5.66).

**The same sections are built again and again.** Tables, Seating, Storage, Kitchen and Dog Kennels use the same React blocks (`EditorialBlocks.tsx`, `PageBlocks.tsx`). The page prompt demands files with the page name (`sections/fur-<page>-*.liquid`, `cloud/recipe/steps/page.md`). So:

- Tables wrote 10 sections ($0.67).
- Seating read all 10 Tables sections, wrote a script that copies them, and wrote 1 new section ($0.46). Storage, Kitchen and Dog Kennels did much the same.
- These 4 copy pages cost $1.74, 34% of the page cost. The theme now has about 100 section files, and about half are copies.
- A copy is also a risk for fix rounds: a fix in one copy does not reach the other copies.

**Build-stage cuts, ranked by dollars per 10-page build** (T7 as the reference; all savings are estimates):

| # | Cut | Saving | Effort | Risk |
|---|---|---|---|---|
| 1 | Haiku 5.5 for page steps | $4.3–4.7 | 2–3 h + test | Quality: the test decides |
| 2 | DeepSeek for page steps, no self-check | $2.5–3.0 | 3–4 h + test | Quality, speed, second host |
| 3 | Page types (shared sections) | $1.0–1.4 | 12–18 h | Medium |
| 4 | C7 page slice + component outline | $0.5–0.65 | 6–10 h | Low |
| 5 | End the session at the done file | $0.15–0.25 | 2–3 h | None |
| 6 | Haiku for preflight and store setup | $0.17 | 0.5 h | Low |
| 7 | C6 scripts (preflight, store setup, final) | $0.17 | 5–8 h | Low |
| 8 | C12 prompt order | $0.07–0.10 | 2–3 h | None |

- **Cuts 1 and 2 are either-or.** They decide the value of cuts 3–8: if the page steps run on Haiku, cut 3 saves about $0.07 and cut 4 about $0.04. So test the page model first, then decide on 3 and 4.
- **Cut 1.** I priced every T7 page call at Haiku 5.5 rates: $0.38, with 14 calls above 100,000 tokens at the 5-times rate (`engine/src/models.ts`). With 3 times the tokens it is still about $1.10. The quality is not known. The research of 2026-11-29 says "Haiku is weak at web design" and also "test Haiku first" (`_deliverables/2026-11-29_ai-cost-research/REPORT-2-other-models.md`). That test was never run.
- **Cut 2.** Section 2.4.
- **Cut 3.** The inventory step marks pages that use the same blocks as one type. The first page of a type builds sections with the type name. The other pages get a short "page data" step: it writes only the template with this page's text and images, plus sections that the type does not have. A script gives it the list of settings of each section, so it reads no section file. Estimate: $0.12–0.15 per data page, against $0.33–0.59 measured. The saving is $0 on a site where no pages share blocks (Hearth and Wick).
- **Cut 4.** Slice: `images.json` is about 12,000–20,000 tokens and 4 pages read all of it; `inventory.json` is about 6,000 and 4 pages read all of it. Outline: `EditorialBlocks.tsx` (about 8,500 tokens) was read in full by 6 pages.
- **Cut 5.** After the done file, each session makes one more call to say goodbye. The last calls of the 20 T7 sessions cost $0.25 (`usage-calls.jsonl`).
- **Cut 6 in place of cut 7.** Preflight and store setup run scripts and write reports. On Haiku they cost about $0.01 together. That is the same saving as C6 for one tenth of the work. Drop C6.

### 2.2 The accept/reject rule for a fix step (question 3)

**Design.**

1. **The factory pushes, not the AI.** When a step ends, with any outcome, the factory finds the theme files that differ from the snapshot of this round (hash compare) and pushes them. A push error (HTTP 422) means: put these files back, verdict "rejected".
2. **No file changed:** verdict "no change". No check runs. The step counts as "no progress".
3. **Map files to pages.** A section file → the templates that use it → their routes. A shared file (layout, header, footer, snippet, asset) → the home page and one page of each template.
4. **Check only these pages** (sections, text, clicks). The React side comes from a capture saved at check 1, so the React side cannot change between checks.
5. **Compare like with like, per page:**
   - Matched sections must not fall.
   - The text score of the page must not fall by more than 1 point.
   - Controls: only a control with a result in both checks counts. "Same" before and a finding now is a loss. A finding before and "same" now is a gain.
   - A page that the check cannot read now keeps its old result. It is "not verified": no gain, no loss.
6. **Verdict.** Accept: one gain or more, no loss. Keep with "no progress": no gain, no loss. Reject: the losses are worth more score than the gains. On reject, the factory puts the step's files back on the theme **and** in the workspace, and deletes files that the step added.
7. **Round score** = the last full check with the re-checked pages replaced. One full check runs before the build says "passed" or "stopped".
8. **Stop rules and keep-best compare only checks with the same coverage.** Today the "regressed" line is 2 points (`convergence.ts`, line 919). Two checks of one theme differed by 4 points.

**Check on the data.**

| Case | What the rule sees | Verdict |
|---|---|---|
| T6 product step | 22 → 0 findings, no loss | Accept |
| T6 collection step | 6 card links still missing, no loss | Keep, no progress |
| T6 shared step | header and footer fixed on all pages | Accept |
| T7 round 2, pages step 1 | text up on 3 pages; 2 pages with no click result | Accept, clicks "not verified" |
| T7 round 2, pages step 2 | `/collection` 11 → 12 sections, text 94.6% → 97.0% | Accept (it ended on its turn limit) |
| T7 round 2, shared step | `/journal` now opens | Accept |
| T7 round 3, Opus | no file pushed | No change, no check |

- **Round 2:** the rule does not reject it, and that is correct. No page that both checks could read lost a section or text. The round score with the rule is 92.4–93.1% (replay, estimate), not 90.5%.
- **Round 3:** with today's code, nothing was pushed, so the rule says "no change" and the 4-point drop never appears. With rule 1 (the factory pushes), the Opus edits would reach the theme and the home page would be re-checked. Then the verdict comes from proof.
- **Honest limit:** both T7 cases were check errors, not theme regressions. The data holds no real regression. So the reject branch has no test case yet. Free test F3 makes one.
- A rule "roll back every step that ends on its cap" would be wrong: it would have thrown away the good work of pages step 2.

**Time.** A full T7 check takes 13–20 minutes, and the home page alone takes about 5 minutes of clicks (`qa-N.log`). The checks were about 60 of the 85 minutes of T7. A check of only the changed pages, with a saved React side, is shorter than today's full check after each round.

### 2.3 What replaces the Opus second try (question 4)

**Recommendation: one Sonnet retry with notes, on stuck findings only. No Opus in the automatic loop.**

Evidence:

- **The only Opus try in the new data ran on a wrong signal** (1.3 c). Fix the signal first: track each finding by its ID (kind + page + title without the percent). A finding is "stuck" when two finished steps listed it and it did not get better.
- **Opus is 3 times the cost per call**: $0.038 (T7 round 3, 36 calls) against $0.011–0.014 for Sonnet fix calls (T7 round 2, T6).
- **Opus used its context on research.** It tried to open two screenshots (refused: over 5 MB), downloaded the live JavaScript bundle and searched it (`fix-3.events.jsonl`). Its diagnosis was good. It reached the 100,000-token limit before the push.
- **Sonnet skipped findings for lack of facts, not for lack of skill.** The skip reasons in `steps.csv` are: "cause unclear", "could not find an overlay source without browser testing", "live React site content differs from react_files source", "probable cause … Unverified". A stronger model does not have these facts either. Better findings and notes give them.

The retry step:

- Input: only the stuck findings (8 at most), each with the old step's skip reason, the files it changed, and what the check saw after it.
- Limits: 20 turns, $0.40.
- After one retry that does not help: mark the finding "cannot fix here" and show it to the customer. Do not pay again.
- Opus stays as a button for the customer or the owner: "Try the strongest model on these N findings, about $1.50".

Three rules for every fix step, any model:

- **Wrap-up notice.** At 3 turns before the turn limit, and at 85% of the context limit, the engine tells the model: "Stop new work. Write the signal file now." With the factory push (2.2 rule 1), no finished edit is lost. This alone would have saved the Opus step's work and the summary of pages step 2.
- **Turn formula.** Add 3 turns per page type in the step. Seven findings on 4 page types got 23 turns. That was too few.
- **The "all" step must try every finding.** Change "keep this step short" to: "Work through every finding. Skip one only with a reason that names what you looked at."

### 2.4 DeepSeek: is a prompt without self-check worth a test? (question 5)

**Calls by kind** (8 page sessions, 319 AI calls, 492 tool uses, `Hearth_and_Wick_DeepSeek_pages_test_/logs/clone-0.events.jsonl`):

| Tool use | Count |
|---|---|
| Shell commands (`ls` 49, `grep` 15) | 85 |
| Reads of theme files | 63 |
| Runs of its own check scripts | 63 |
| Writes of check scripts (43 scripts) | 51 |
| Reads of state files | 44 |
| Reads of other files | 44 |
| Reads of React files | 39 |
| Reads of scripts (`push.mjs`, its own) | 31 |
| Searches | 18 |
| Screenshot views | 16 |
| Writes and edits of theme files | 21 |
| Push 5, pull 4, fetch 7 | 16 |
| Done file | 1 |

**AI calls by phase** (a call is "self-check" when it runs or writes a check script, views a screenshot, pulls or fetches):

| Phase | Calls | Cost | Share |
|---|---|---|---|
| Self-check | 165 | $0.373 | 48% |
| Reading | 99 | $0.220 | 28% |
| Shell | 29 | $0.071 | 9% |
| Build (write, edit, push) | 24 | $0.112 | 14% |
| Text only | 2 | $0.009 | 1% |

- Much of the reading is also waste: each new try read the same files again.
- Why it checks itself: the shared header says "per-page verification so nothing ships visibly broken" and gives the store password "enter it if a storefront page shows Shopify's password form" (`cloud/recipe/common/header.md`). The conventions file in the workspace says "Pull first … MANDATORY" (`seed/CONVENTIONS.md`; DeepSeek read it and then ran `pull.mjs` 4 times). Sonnet does not act on these lines. DeepSeek does.

**Estimate with fewer turns:**

- Home, built and pushed: 28 calls, $0.102 (measured part of try 1). Without the extra reads: about 24 calls, $0.09 (estimate).
- The results report guessed "30 calls, about $0.075". The build calls are dearer than the mean call, because they hold the output. $0.09–0.10 is the better number.
- Sonnet built Home for $0.246 (T6). Ratio: about 0.4.
- Six page steps of Hearth and Wick: about $0.30–0.35 against $0.82 on Sonnet (estimate).
- A 10-page site like T7: about $2.0 against $5.04 (estimate; one page gives the ratio).

**Answer: yes, it is worth one test, but not as the first test.**

- Haiku 5.5 costs less than DeepSeek per token: $0.10 and $0.50 against $0.30 and $1.20 at the meter price. Haiku needs no second AI host, and the meter matches the Console. If Haiku passes on quality, DeepSeek cannot win on price.
- So: test Haiku first (M1). Run the DeepSeek test (M2) only if Haiku fails its quality rule. Caps and pass rules are in section 4.

### 2.5 QA upgrade: does it lower fix cost or raise the pass rate? (question 6)

- **It raises the pass rate. It does not lower the cost of a round by much.** A round costs $0.12–0.67 now. Exact findings can cut a few turns: perhaps $0.1–0.2 per round (estimate).
- **The pass rate is where the money is.** In T7 the wrong score cost $2.02 and the pass. False findings also cost score: `/journal` cost 2.8 points, the pair "What owners say." cost 0.5.
- **Better findings fix more per round.** In T6 and T7, Sonnet skipped or missed findings for lack of facts (2.3). Three cheap facts help now, before layer 2:
  - For a "missing control": name the closest control on Shopify and how alike it is ("closest: 'Cedar & Smoke Candles From $24', 78% alike"). The check has this value already (`fuzzyFind` in `interaction-verify.mjs`).
  - For a click that "behaves differently": say what changed on each site (which element became visible).
  - For text: the React text is in the finding already. Tell the fixer that it may differ from `react_files/`, because the live site can be newer.
- **Layer 2 (exact property deltas) adds findings that the score cannot see today:** font size, colour, spacing. It will add fix work, perhaps $0.2–0.5 per build (estimate), and buy real visual quality. DeepSeek shows what a model does without these numbers: it spent 165 calls on its own measuring and checking (band heights, line heights, links).
- **A cheaper page model needs a visual gate.** The score today is sections 50%, text 30%, clicks 20%. A page with the right text and a wrong layout passes. Before a cheaper model builds customer pages, the pixel check (layer 3) must run and a person must look at the pages.

**Order by value for money:**

| # | Work | Cost | Value |
|---|---|---|---|
| 1 | Check repairs (section 3, A1–A6) | 1 day, $0 | A true score; $1.4–2.0 on a build like T7 |
| 2 | Page model test | $1.00 | Up to $4.3–4.7 per build |
| 3 | QA layer 1 (finder v2): free re-checks | 0.5 day | Fewer false findings, fewer "not checked" pages |
| 4 | Accept/reject rule | 1–1.5 days | Every round is kept or rolled back on proof |
| 5 | QA layer 3 (pixel look): free re-checks | 0.5 day | The gate for a cheaper page model |
| 6 | Page types, C7 (only if pages stay on Sonnet) | 3–4 days | $1.5–2.0 per build |
| 7 | QA layer 2 (element matching, deltas) | about 1 week | More real fixes per round; visual quality |

Layers 1 and 3 are in the working tree behind flags. They need tests, not more build work (free test F4).

### 2.6 Meter: what can still make a charge wrong? (question 7)

1. **Old charges with compaction.** Before the fix of 2026-12-01 the meter priced compaction cache writes in full. In this data set that is $2.23 of AI over-count on 5 lines: Eco Eli $0.32, cinamtic flight $0.71, 3d furniture $1.20 (`usage-calls.jsonl`). Eco Eli is a customer site. If its account paid in credits, the over-charge is 2 times that. The price error of 11-28 (+$0.90) is the same kind. Owner decision: card 8.
2. **The compaction rule rests on one Console compare.** It is right within 1% for Opus and Sonnet on two days. It is not checked for Haiku. The follow-up in `TODO.md` (compare again after the next build that compacts) is correct.
3. **OpenRouter price.** The meter uses the dearest zero-retention host: $0.30 and $1.20 for DeepSeek. Fireworks costs $0.15 and $0.60 (`engine/src/models.ts`, comment at line 100). A customer can pay up to 2 times the real cost. Fix: use the cost that OpenRouter reports with each answer, or pin one host. This matters only if a routed model runs customer builds.
4. **OpenRouter calls that are cut off are not logged.** We pay, the customer does not. In the DeepSeek test, two sessions were killed (`steps-build.json`: `page:shop` try 2, `page:product-slug` try 1). Their running calls are not in the log.
5. **Charges for work that the factory throws away.** The meter is right here, but the charge is not fair. T7: keep-best removed the work of rounds 2 and 3 ($2.02 of AI, $4.04 of credits for a customer). DeepSeek Home: two tries ended on our own turn limit ($0.18). Owner decision: card 8.
6. **Haiku above 100,000 tokens costs 5 times.** The meter prices each call by its prompt length (`pricePart` in `cost.ts`), so the charge is right. But a page step on Haiku must stay under the line, or the saving shrinks. Test M1 counts these calls.
7. **Two page sessions at once can pass the build cap by one request each.** Known, small (`TODO.md`).

I found no other case. Fix-step calls and build-step calls carry their step ID now, and the T7 sum in the usage log ($7.80) equals the sum of its steps.

---

## 3. Ranked next steps

Reference: a 10-page build like T7 ($7.80 today: build $5.66, fix $2.14). All savings are estimates.

| # | Step | Saving per 10-page build | Effort | Risk |
|---|---|---|---|---|
| 1 | Repair the check (A1–A6) | $1.4–2.0, and a true score | 1 day | Low |
| 2 | Fix-round rules (B1–B3) | $1.36 per wrong Opus try | 1 day | Low |
| 3 | Page model test: Haiku, then DeepSeek | $4.3–4.7 or $2.5–3.0 if one passes | 3–6 h, $1–6 of AI | Quality |
| 4 | Accept/reject with factory push (B4) | Protects each round | 1–1.5 days | Medium |
| 5 | QA flags: free re-checks (F4) | Fewer false findings | 0.5–1 day | Low |
| 6 | Cheap build cuts (cuts 5 and 6 of 2.1) | $0.3–0.4 | 3 h | Low |
| 7 | Page types | $1.0–1.4 on Sonnet | 12–18 h | Medium |
| 8 | C7 slice and outline | $0.5–0.65 on Sonnet | 6–10 h | Low |
| 9 | QA layer 2 | None; more real fixes | About 1 week | Medium |
| 10 | C11 budget estimate, new formula | $4–5 per build that stops empty | 5–8 h | None |
| 11 | C12 prompt order | $0.07–0.10 | 2–3 h | None |

**Step 1, the check repairs:**

- **A1.** Click check: open each route in a new browser page. Try a failed load one more time. If the page still fails, keep its last good result and mark it "not verified".
- **A2.** If more than 20% of the pages have no click result, the check has no valid score. No fix round starts, no keep-best restore runs.
- **A3.** `settle()`: switch animations and smooth scroll off **before** the scroll-through.
- **A4.** A React route that shows the same text as the home page is "not checked".
- **A5.** Save the React side at check 1 and use it again in later checks. This removes React-side noise and cuts the check time (about half, estimate).
- **A6.** Finding ID without the percent. "Closest control" in each "missing control" finding.

**Step 2, the fix-round rules:**

- **B1.** Second try by finding ID, on Sonnet, with notes. No Opus in the automatic loop (2.3).
- **B2.** Wrap-up notice before the turn limit and the context limit. Three more turns per page type.
- **B3.** The "all" step must try every finding.

**Step 4:**

- **B4.** The rule of 2.2, with an exact roll-back on the theme and in the workspace.

**Order and targets:**

1. Steps 1 and 2 first. Then free tests F1–F6.
2. Test M1 can run at once: Hearth and Wick uses path routes, and its check was clean in T6.
3. Steps 7 and 8 wait for M1. If a cheaper page model passes, they save cents. Page types may still be right for theme quality (one section, many pages).
4. Targets (estimates): the 10-page site costs about $6 on Sonnet after steps 1 and 2 (replay: $5.78–6.44). It costs about $2–3 if Haiku pages pass (build about $1.0–1.7, fix rounds about $1). The 7-page site costs about $1.75 on Sonnet (T6 without the verify steps) and about $1.0 with Haiku pages.

---

## 4. Test plan

Rule: free tests first. A paid test runs only when it answers a question that a free test cannot. Every paid test is on our own site, on a build store, on the owner account. Every AI call shows on the Usage page.

### Free tests

- **F1. Click check repair.** Run the click check 3 times on the T7 draft theme. Pass: 0 pages with an error in all 3 runs.
- **F2. Same theme, same score.** Run the full check 2 times on the T7 draft and 2 times on the T6 draft, with no change between. Pass: the two scores of a theme differ by 0.5 points or less, and 95% of the findings are the same. T7 today: 4.0 points apart.
- **F3. The reject branch.** In a copy of our own draft theme on a build store, remove one section from one template by hand. Run the changed-pages check. Pass: verdict "reject", and the theme and the workspace are back to the files before, byte for byte.
- **F4. QA flags.** Check the T6 and T7 drafts again with `QA_FINDER=v2`, and again with `QA_PIXELS=1`. Pass: no real finding of the old report is lost (20 samples by hand); "What owners say." is paired; `/contact` is read or is "not checked" with a reason; the pixel look is a report line only, not part of the score.
- **F5. The true T7 score.** If the snapshot `iter-3` still exists (the theme after round 2), put it back on the T7 draft and run the repaired check. If not, check the draft as it is. Result: the first valid score of T7. Replay estimate: 92.4–93.1%. It can be lower (1.3 e).
- **F6. Planner replay.** Run the new second-try rule on the saved T7 records. Pass: round 3 gets no Opus step, and the retry step lists 6 findings or fewer.

### Paid tests

**M1. Haiku pages, Hearth and Wick.**
- Question: can Haiku 5.5 build the pages of a simple site as well as Sonnet?
- Setup: a new owner build. Core steps on Sonnet (about $0.58). The 6 page steps on Haiku. One check, no fix round. Needs a per-build switch "page steps on Haiku" (2–3 h; the switch for OpenRouter models exists: `testPageRoute` in `runner.ts`).
- Expected cost: page steps $0.05–0.15 (estimate; the T6 page tokens cost $0.044 at Haiku rates). Total about $0.70.
- **Cap: $1.00.**
- Pass rule, all four:
  1. All 6 page steps write their done file at the first try, inside 36 turns.
  2. The page steps cost $0.25 or less (30% of Sonnet's $0.82).
  3. First check: section presence 100% of the checked pages; text score 93.9% or more (T6: 94.9%); findings in the page body not more than 20% above T6.
  4. No call above 100,000 tokens.
- Also: the owner looks at the 6 pages next to the T6 pages. A layout error that the score cannot see is a fail.
- If it fails on rule 3 only: read the findings. Do not run it again.

**M1b. Haiku pages, 3d furniture.** Only if M1 passes and F1, F2 pass.
- Question: does Haiku hold on pages with 7–14 bands, modals and tabs?
- Setup: a new owner build of the T7 source. Page steps on Haiku, fix rounds on Sonnet with the new rules, 2 rounds at most.
- **Cap: $3.00.**
- Pass rule: total $3.00 or less, and the final score is 92% or more with the repaired check, and the owner accepts 3 pages by eye. T7 on Sonnet: $5.78–7.80.

**M2. DeepSeek pages without self-check, Hearth and Wick.** Only if M1 fails rule 3 or the eye test.
- Question: does DeepSeek build a page for half of Sonnet's cost when it does not check itself?
- Change: a page prompt for routed models. Remove "per-page verification" and the password line. Add: "Do not open the store. Do not write check scripts. Do not take screenshots. Do not run `pull.mjs`. When the push says 0 failed, write the done file and stop." Turn limit 45, not 90.
- **Cap: $1.20** (core on Sonnet about $0.58, pages about $0.30–0.35, margin).
- Pass rule: all 6 page steps done at the first try inside 45 turns; page steps $0.41 or less; rule 3 of M1.
- **M2b** (3d furniture, cap $3.00, pass rule of M1b) only if M2 passes.

**P1. One retry round on T7.** Only if F5 gives less than 92%.
- Question: does a Sonnet retry with notes move the stuck findings?
- **Cap: $0.80.** Pass rule: the score goes up by 1 point or more, or the round stops before it spends because no finding is stuck.

**Paid total.** M1 alone: $1.00. Path "Haiku passes": $1.00 + $3.00 + $0.80 = $4.80 at most. Path "Haiku fails, DeepSeek passes": $1.00 + $1.20 + $3.00 + $0.80 = $6.00 at most.

**A way to pay the core steps only once.** An owner-only action "reset the page steps of this build" (about 2 h) lets M1 and M2 run on one build. Then each costs only its page steps (cap $0.40 each), and both use the same header, footer and state files, so the compare is cleaner.

---

## 5. Decision cards

**Card 1. Repair the check before any new paid build of a hash-routed site.**
- Fact: the click check lost 5 to 10 of 11 pages in every saved T7 check. The same theme scored 90.5% and 86.5%.
- Option A: repair first (step 1), then free tests F1, F2, F5.
- Option B: go on and read the scores with care.
- **Default: A.** Cost: 1 day, $0 of AI.

**Card 2. The T7 result.**
- Fact: "91.4% best, 92% not reached" comes from a broken click check. Keep-best removed the round-2 fixes.
- Option A: measure it again for free (F5) and correct the results report.
- Option B: leave it.
- **Default: A.**

**Card 3. The Opus second try.**
- Fact: $1.36, no file pushed, started by a wrong count.
- Option A: one Sonnet retry with notes on stuck findings (20 turns, $0.40). Opus only as a button for the customer or owner.
- Option B: keep Opus, with the fixed signal and the wrap-up notice.
- Option C: no second try.
- **Default: A.** Saves $1.36 on each build that would start it.

**Card 4. Who pushes, and when a step is rolled back.**
- Fact: today the AI pushes at the end of its step. A step that ends early loses its edits on the theme but keeps them in the workspace.
- Option A: the factory pushes, checks the changed pages, and keeps or rolls back on proof (2.2).
- Option B: roll back each step that ends on its cap.
- Option C: as today.
- **Default: A.** B would have removed good work in T7 round 2.

**Card 5. Which page model to test.**
- Fact: Haiku 5.5 is cheaper per token than DeepSeek and needs no second host. It was never tested on pages.
- Option A: Haiku first (M1, $1.00). DeepSeek without self-check only if Haiku fails (M2, $1.20).
- Option B: DeepSeek first.
- Option C: no test; pages stay on Sonnet.
- **Default: A.**

**Card 6. When a cheaper page model may build customer pages.**
- Fact: the score cannot see layout or colour.
- Option A: only after M1 and M1b pass, the pixel check runs on each build, and you have looked at the pages of two sites.
- Option B: after M1 alone.
- **Default: A.** Your decision of 2026-10-22 ("Sonnet builds every page") stays until then.

**Card 7. Build-stage work on Sonnet (page types, C7).**
- Fact: together about $1.5–2.0 per 10-page build on Sonnet, and cents on Haiku. About 3–4 days of work.
- Option A: wait for M1. Do the two cheap cuts now ($0.3–0.4, 3 h).
- Option B: build page types now.
- **Default: A.** If pages stay on Sonnet after M1, build page types first.

**Card 8. Credits for discarded work and old meter errors.**
- Fact: a customer in T7's place would have paid $4.04 of credits for two rounds that keep-best removed. Old builds hold a compaction over-count (Eco Eli: $0.32 of AI).
- Option A: do not charge a fix round whose result the factory removes, and do not charge a step try that ends on our own limit. Give back the old over-count on customer accounts.
- Option B: charge what the meter says.
- **Default: A.** This is a money rule, so it needs your OK before any code.

**Card 9. The QA flags.**
- Fact: finder v2 and the pixel look are in the working tree behind flags, not tested on the saved builds.
- Option A: run F4. Turn on finder v2 if it passes. Show the pixel look as a report line, outside the score. Layer 2 later.
- Option B: turn both on now.
- **Default: A.**

**Card 10. Cloud copy of the scorer** (card 9 of the morning plan, still open).
- Fact: desktop builds use the scorer in the Cloud. It needs the check repairs too.
- **Default: deploy after F1–F4 pass, with your OK at that time.**

---

## 6. What I am not sure about

- **The true T7 score.** The replay uses the click results that exist. Three pages have none. F5 answers it.
- **The cause of the click error.** The error text names `about:blank`, and the code loads it. I did not run an A/B.
- **Check 1 of T7** is not in the data. I cannot say how many pages its click check lost.
- **Haiku page quality.** I have only its price. The 2026-11-29 research rates it weak at web design. M1 answers it for $1.00.
- **The DeepSeek ratio (0.4 of Sonnet)** comes from one page, Home. Pages with more bands can differ.
- **The split of file reads** in 2.1 has an error of about ±$0.05 per row.
- **The page-type saving** assumes $0.12–0.15 for a "page data" step. Not measured.
- **Snapshot `iter-3` of T7** may be deleted already (keep window).
- **The new QA code** (`qa-visual.mjs`): I read its header only.
- **The `?cat=candles` cause** of the 4 "not checked" pages in T6: seen in the two check reports, not verified in the React source.
- **Who paid for Eco Eli** and the other old builds: not in this data.

---

## Appendix: how the numbers were made

- Cost per step and per token type: `usage-calls.jsonl`, grouped by `jobName`, `step` and `session`. Rates: Sonnet $2 / $10, cache read $0.10, cache write $2.50; Opus $4 / $20; Haiku $0.10 / $0.50, cache read $0.01, cache write $0.125, 5 times above 100,000 tokens (`engine/src/models.ts`).
- Tool result of a call = its cache write minus the output of the call before. Tool uses joined to calls by time (±0.15 s) and by the page label in `logs/clone-0.events.jsonl`.
- Click check coverage: `checks/interactions-N.json`, `pages[].status`, `tested`, `same`.
- Replay, row 2: for a page with a click error, the `tested` and `same` of the last check that read it. Score = 0.5 × presence + 0.3 × text + 0.2 × clicks.
- Replay, row 3: the 7 sections of `/journal` left out of the presence score. The text score at check 3 is my estimate (95.5–96%).
- "No push in round 3": no `push.mjs` line in `logs/fix-3.events.jsonl`; no push in `runFixSteps` (`server/factory/convergence.ts`).
- Haiku estimate: each T7 page call priced again at Haiku rates, same tokens.
- DeepSeek phases: each AI call gets the phase of its tool uses (self-check before build before read).
- Findings fixed and added: `kind|page|title` of `issues` in `sections-N.json` and `interactions-N.json`.

**Lines for `TODO.md`** (I did not edit it; this review is read only):

- Claude: check repairs A1–A6 (click check on hash routes, coverage guard, settle order, React route = home, saved React side, finding ID).
- Claude: fix-round rules B1–B3 (second try by finding ID on Sonnet, wrap-up notice, "all" step tries every finding); B4 accept/reject with factory push and exact roll-back.
- Claude: free tests F1–F6; correct the T7 lines in the results report after F5.
- You: cards 1–10 of `Manasites-Next-Plan-After-Tests-2026-12-01.md`; OK for paid test M1 ($1.00 cap).
- Claude: snapshot restore must also write the workspace and delete files that a round added.
- Claude: new build estimate $0.60 + $0.048 × bands for C11.

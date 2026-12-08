# Manasites — overnight test report (2026-12-01)

Owner's ask: make fix rounds cheaper, run a fresh test, log every detail, find what causes each problem, and plan (with a Fable agent) how to cut cost without waste.

Times are server time (UTC). Local time is UTC + 6.

## 1. Short answer

- **Fix rounds in short steps are live**, but **no paid fix round ran tonight, on purpose.** The fresh test exposed check bugs and planner flaws that would have wasted money. Running the round anyway would have measured the bugs, not the idea.
- **Fresh test build:** "Hearth and Wick (fix steps test)", 7-page site, owner account. Build stage **$1.71** for 6 pages and 17 sections in 13 minutes. First real check: **86.0%** (goal 92%).
- **Tonight's total AI spend: $1.71** (124 calls). Client credits charged: **$0**.
- **10 problems found**, each with its cause (section 4). One was fixed and deployed tonight: the check scored 0% on themes that use `display: contents`.
- **Cost plan:** a Fable agent read all the data and wrote `Manasites-Cost-Cut-Plan-2026-12-01.md`. Target: about $4–10 of AI for a 10-page site at 92% or more (today about $9–24). Its first tests are free.
- **Biggest finding:** the score can never reach 100%. One part of the text score matched in 0 of 466 section pairs, so a perfect theme scores about 94%. The 92% goal leaves 2 points of room, so fix rounds chase points that can't be won.

## 2. What ran tonight

| Build | Account | What happened | AI cost |
|---|---|---|---|
| Hearth and Wick (fix steps test) | Owner | Fresh build, checked 86.0% | $1.71 |
| 3d furniture | Test client | Resumed, then paused (not fresh) | $0 |
| 3d furniture (fresh test) | Owner | Cancelled in the wizard, never created | $0 |

### Timeline

1. **19:44** Database backup. Web app `20261130-194423` deployed (fix rounds in short steps, data logging).
2. **19:47** 3d furniture (the half-done client build) resumed with budget $65. Check 3 started (free).
3. **20:07** Owner asked for a fresh build. "Hearth and Wick (fix steps test)" created in the owner's Chrome (link only, theme zip).
4. **20:08** It stopped at step 1: "BLOCKED: React source missing" (problem 1). Cost $0.04.
5. **20:10** The same source a customer uploads was copied in on the server. Resume pressed.
6. **20:12** Owner wanted fresh results only. 3d furniture paused on the server (service restart); its free check was cut off; **$0 charged**.
7. **20:14** A fresh 3d furniture build was set up in the wizard, then **cancelled** after the owner said "don't burn credits". Budgets put back (client $45, owner $30).
8. **20:20** Hearth build stage done: 6 of 6 pages, 17 sections, $1.71. Check 1 started.
9. **20:21** Check showed "0 of N sections matched" on every page (problem 3). **Build paused** before a fix round could start.
10. **20:24** Cause found (`display: contents`), fixed, tested free on the server, deployed as web app `20261130-202622`.
11. **20:27** "Upload & check" (2 files to the draft theme), check 1 again.
12. **20:37** Check done: **86.0%**: sections present 100%, text 83%, clicks 56%; 67 differences.
13. **20:40** Free replay of the fix-step planner on these 67 findings showed flaws (problem 6). Paid fix round **held**.

![Build stopped: React source missing](screenshots/01-hearth-blocked-react-source-missing.jpg)

![Build stage done, check running](screenshots/02-hearth-build-done-check-1-running.jpg)

![Checked: 86%](screenshots/03-hearth-checked-86pct.jpg)

## 3. Did fix rounds get cheaper?

**Not measured yet.** Old single-session rounds (one Opus session) are the baseline:

| Round | Calls | Context per call | Cost | Result |
|---|---|---|---|---|
| cinamtic flight 1 | 72 | 79k | $4.35 | 25 fixed, 88.1% → 93.9% |
| 3d furniture 1 | 36 | 82k | $1.61 | no push (see plan 1.3) |
| 3d furniture 2 | 157 | 81k | $10.05 | stopped at budget |

**Why I held the paid round:** a free replay of the new planner on tonight's 67 findings (`planner-replay-hearth-check-1.txt`) gives 7 Sonnet steps:

- 3 of the 7 steps edit the same product template at the same time (the 10 product pages share `templates/product.json`).
- 6 "extra section" findings would be sent to the AI, but they are not things to fix.
- Prompts are 3.5–4.5k tokens each (fine).

The Fable plan found the same on the saved checks: for cinamtic flight, 6 of 9 steps would hold only false findings. So the planner needs version 2 (group by template, one "pattern" step, no fix work for extra sections) before a paid test. The plan's test T6 then re-runs one Hearth fix round from its snapshot, with a $2.50 limit.

## 4. Problems found, with causes

### 1. Link-only builds always stop at step 1 (open)

- **What:** a build with only a site link stops at "Getting ready": "BLOCKED: React source missing".
- **Cause:** the recipe's preflight step (`cloud/recipe/steps/preflight.md`, row "react_files/src/ … STOP") requires the React source. The wizard says "Your website's files (optional)". Every earlier build (3d furniture 349 files, cinamtic flight 108, Hearth and Wick 27, Eco Eli 141) had an uploaded zip, so nobody saw it.
- **Evidence:** screenshot 01; `data-final/Hearth_and_Wick_fix_steps_test_/logs/clone-0.log` (20:07:48–20:08:02).
- **Next:** owner decision (plan card "link-only builds"; default: the wizard asks for the files).

### 2. Customers see the AI's developer text (open)

- **What:** the stopped build shows "`react_files/` exists but is completely empty (no `src/`, no `pages/*.tsx`) … (step 0.3)".
- **Cause:** the build page shows the first lines of `BLOCKED.md` as written by the AI. `server/factory/customer-text.ts` has no plain line for this case.
- **Evidence:** screenshot 01.

### 3. The check scored 0 sections on every page (fixed and deployed)

- **What:** "/: 0/4 matched, 4 missing" … on all 19 routes, although the Shopify page rendered correctly.
- **Cause:** the theme's `assets/critical.css` has `.shopify-section{display:contents}` (a valid way to put sections on the page grid). An element with `display: contents` has no box, so the check measured each section as 0 px tall and dropped it. The earlier theme of the same site didn't use that CSS, which is why it scored 88.1%.
- **Cost risk:** the next fix round would have paid the AI to rebuild sections that exist.
- **Fix:** `segmentSections` (`templates/factory/qa/qa-shared.mjs`) and `dumpLayout` (`templates/factory/qa-capture/capture-lib.mjs`) now use the children of a `display: contents` wrapper. Server test with Playwright: old 0 sections, new 4 of 4; normal page 3 and 3. Deployed in web app `20261130-202622`.
- **Still needed:** a check-health guard: a page with plenty of text but 0 sections means "check failed", never a 0% score and never a fix round (plan C2).

### 4. Paid per-page check steps can't see the pages (open)

- **What:** the AI "verify" step after each page fetched pages with `curl` and got Shopify's password form. Log: "[Our Story] Source-level checks pass; rendered checks are blocked by the password gate." The final step said "Five of the six pages need manual review".
- **Cause:** build stores have a storefront password; `cloud/recipe/steps/verify.md` gives the step no way past it. The free Playwright check (which enters the password) runs right after the build anyway.
- **Cost:** $0.36 of tonight's $1.71 (21%). Earlier builds: $0.59 and $2.36. The plan found 27 of 30 verify steps changed no file.
- **Next:** plan C5 (drop verify in web builds).

### 5. The score can never pass about 94% (open, owner decision)

- **What:** per section pair, score = 0.8 × text + 0.2 × "structure match". Structure match compares HTML shape fingerprints, which a React page and a Liquid page never share: **0 of 466 pairs** in 7 saved checks matched (I checked the plan's claim myself).
- **Cause:** `comparePageSections` in `templates/factory/qa/qa-shared.mjs` (pair score line). Its code comment says a perfect text match "scores 0.96"; it scores 0.80.
- **Effect:** text tops out near 80%, so composite tops out near 94%. 92% means "98% of what a theme can reach". Fix rounds keep running for points that don't exist.
- **Next:** plan C1 and its first decision card (what "92%" means).

### 6. Fix-step planner version 1 wastes steps (open)

- See section 3. Pages that share a template are split across steps; "extra section" findings are sent to the AI; no "pattern" step for one cause that repeats on many pages (42% of 3d furniture findings repeat on 3+ pages).
- **Next:** plan C3 (planner version 2), then test T6.

### 7. "Add 2 newer files to the theme" never clears (open, message only)

- **What:** after "Upload & check" uploaded `templates/index.json` and `templates/page.haw_about.json` (`sync.log`, 20:27:52), the page still says "Add 2 newer files".
- **Cause:** Shopify rewrites template JSON files when it saves them, so their checksum never equals the local file. Same kind of bug as `config/settings_data.json` (fixed 2026-11-29 with `SHOPIFY_REWRITES` in `server/factory/theme-sync.ts`).
- **Fix idea:** after an upload, keep the checksum Shopify returns per file, and count a file as newer only if the local file changed since then.

### 8. Credit numbers on the build page don't agree (open)

- During the build: "Spent $2.98 of $30.00 credits" with "AI engine cost $1.71" ($1.71 × 2 = $3.42). After the check: "Spent $0.00 of $30.00 credits" (owner builds use no credits). Screenshots 02 and 03.

### 9. Wrong label during the free check (open)

- "Working now: light model" shows while the Playwright check runs; no AI runs then (screenshot 02).

### 10. Theme zip size shows "0.0 MB · 33 files" (to check)

- Screenshot 03. Probably rounding of a small file; worth a look.

### Process notes (not product bugs)

- The client's browser window was closed, so the 3d furniture resume and pause were done on the server (status in the database plus a service restart), the same as the Resume/Pause buttons do.
- Claude Code stopped one of my local background waiters because the PC was low on memory. The watcher now runs on the server instead.

## 5. What I changed

### Code (all tested; full suite 912 pass, only the 13 known browser tests fail; Cloud 288 pass)

- **Fix rounds in short steps:** `server/factory/fix-steps.ts` (new), `runFixSteps` + records in `server/factory/convergence.ts`, `spawnFixStep` in `server/factory/runner.ts`, `checkIssues`/`ISSUE_PRIORITY` in `server/factory/qa.ts`, recipe `cloud/recipe/fix/fix-step.md` + `manifest.json` (`2026.12.01-steps.7`) + `cloud/src/steps/recipe.ts`. Switch off: `MANASITES_HOSTED_FIX_STEPS=off`. Tests: `tests/fix-steps.test.ts` (7).
- **Data logging:** every fix round, step and round result goes to `factory/fix-rounds.jsonl` (per build) and `/var/lib/vibeport-app/builds/.factory/fix-rounds.jsonl` (server). Export: `scripts/hosted/fix-data-export.mjs` + `scripts/hosted/fix-data-README.md`.
- **Check fix:** `display: contents` (problem 3).

### Deploys (web app, each after a database backup, no build running)

- `20261130-194423`: fix rounds in short steps + logging. Backup `vibeport-20261130-194414-pre-fixsteps.dump`.
- `20261130-202622`: check fix. Backup `vibeport-20261130-202622-before-display-contents.dump`.

### Settings and server actions

- Client "Budget per build": $45 → $65 → **back to $45**. Owner: $30 → $60 → **back to $30**.
- 3d furniture: queued (= Resume), then paused for the fresh test. Its run's hold settled with $0 charged; client balance still **$45.00**.
- Hearth and Wick: the site's source (27 files, from the earlier build of the same site) copied into `react_files/`.
- Service restarted twice (19:47, 20:12), both times with no AI session running except Hearth's first steps, which carried on from their saved state.

## 6. Data and logs (every detail)

All in `_deliverables/2026-12-01_fix-round-data/`:

| Path | What |
|---|---|
| `data-final/` | Final export: 6 builds, 1,620 AI calls |
| `data-final/README.md` | Every file and column |
| `data-final/stages.csv` | Cost per build stage and model |
| `data-final/rounds.csv` | Old fix rounds, before and after |
| `data-final/usage-calls.jsonl` | Every AI call |
| `data-final/<build>/logs/` | Activity of build and fix rounds |
| `data-final/<build>/checks/` | Every check report (JSON + summary) |
| `data-snapshot-before-plan/` | What the Fable agent read |
| `planner-replay-hearth-check-1.txt` | Free fix-step planner replay |
| `Manasites-Cost-Cut-Plan-2026-12-01.md` | Fable cost plan |
| `screenshots/` | 3 screenshots |

Tonight's build stage by step (Hearth and Wick, fix steps test): pages $0.82, verify $0.36, bootstrap $0.22, store setup $0.12, inventory $0.11, preflight $0.08 (includes the blocked first try), final $0.01.

## 7. The cost plan (Fable), in short

Full plan: `Manasites-Cost-Cut-Plan-2026-12-01.md`.

1. **C1 Make the score true** (saves $3–12 per build): drop or fix the structure part (problem 5). Owner decides what 92% means.
2. **C2 Check-health guard** (saves $1–10): a check that reads a page wrong gives "check failed", no score, no fix round. No fix work for "extra section".
3. **C3 Planner version 2** (saves 35–75% of fix cost, to be measured): group by template, one pattern step, limits per step.
4. **C4 Stop rules** (saves $2–8 on builds that can't reach the goal): no round after a failed check, a cost cap per round, stop after a flat round.
5. **C5 Drop verify steps** in web builds (about $0.05 per page + $0.20 per build).
6. **Tests:** T1–T4 are free (planner replay, health-guard unit tests, re-check old drafts, compare our meter with the Anthropic Console). Paid tests after that: $14.50 maximum in total (T6 Hearth fix round from its snapshot $2.50; T7 full 3d furniture build with all cuts $12).
7. **Not worth doing now:** cutting the rules/lessons text (only 4–11% of a step).

## 8. Decisions for you

The plan has 9 decision cards with defaults (section 5 of the plan). The ones that block the next step:

1. **What "92%" means** (C1). Default in the plan: score without the structure part.
2. **Link-only builds.** Default: the wizard asks for the source zip until link-only is built.
3. **Drop verify steps in web builds.** Default: yes.
4. **Paid test budget:** up to $14.50 for T6 + T7, only after the free tests pass.

## 9. Next steps

1. You: read the plan and answer the 4 decisions above.
2. Claude: the free tests T1–T4 and the cuts C1–C3 locally, with tests; no AI spend.
3. Then the paid test T6 ($2.50 cap) on Hearth and Wick from its snapshot. Only then a full build.
4. Commit: 30+ files are uncommitted (tonight's fix steps, check fix, export script, records, and the 2026-11-29 work).

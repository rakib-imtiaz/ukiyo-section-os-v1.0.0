# Manasites — cost cuts: what was done and what the tests showed (2026-12-01)

Owner's ask: "do all [of the Fable cost plan] and make sure the cost you put in means something, not wasted".
Plan: `Manasites-Cost-Cut-Plan-2026-12-01.md`. Data: `data-after-cuts/` (7 builds, every AI call, every fix step).

## 1. Short answer

- **Fix rounds cost 80–95% less.** A round is now short Sonnet steps: $0.12–0.67 a round, against $1.61–10.05 for the old single Opus session.
- **A whole 10-page build now costs $7.80 instead of $19.49** (3d furniture) and reached 91.4% instead of 74.1%.
- **A 7-page build costs $2.11** and reached 98.4% (Hearth and Wick). The plan's target was $3 or less.
- **The check is truer:** the same unchanged theme scored 86.0% before the scoring fix and 90.7% after. A theme that looks right is no longer pushed into paid rounds by a score that could never pass about 94%.
- **Money spent on tests today: $9.91 of AI** (paid test cap was $14.50). No client credits were used.
- **Two things still miss the plan:** the build stage ($5.66 for 10 pages; the cuts for it are not built yet) and an Opus round that made a theme worse (section 5).

## 2. What changed (all live in web app `20261130-235945`)

| Cut | What it does |
|---|---|
| C1 true score | "Structure" = same number of images, links, headings (old rule matched 0 of 466 pairs) |
| C2 check guard | Unreadable pages are "not checked"; more than 20% → no score, no fix round |
| C2 small fixes | Click names compared without spaces; fresh page between `#/` routes; hidden-text lesson |
| C3 planner v2 | Notes not work; ≤25 findings = one session; pattern step; page types by template |
| C3 limits | Per step: turns min(45, 12 + 1.5 × findings), $1.00 Sonnet / $1.50 Opus, 100k context |
| C3 escalation | Opus when Sonnet left 80%; "cannot fix here" when Opus did too |
| C4 stop rules | Reach test; stop after a flat Opus round; stop at $3 per point far from goal |
| C5 | No AI verify step after each page in web builds |
| C7.3 | Turn limits on build steps (page 36, core 30, final 20) |
| C8 | Engine accepts `path`, caps Grep context, reads `(?i)`, overwrites build notes |
| C10 | Deploy guard; daily AI limit lets a build carry on; form needs the source zip |
| Logging | Step id on every AI call; scoring version in reports; fix records per step |

Also fixed on the way: the check read `display: contents` sections as 0 px (0% scores), a saved draft could skip the source-zip rule, a name starting with a digit gave an invalid section prefix.

## 3. Free tests

- **T1 (planner replay on 8 saved checks):** passed. Hearth and Wick 7 → 3 steps with all product pages in one; cinamtic flight 9 → 1 step on check 1 and 0 on check 2 (its 58 false "extra section" findings are notes now); no two steps share a template. `T1-planner-v2-replay.txt`.
- **T3 (free re-check of an unchanged theme):** 86.0% → 90.7%; findings 67 → 48; structure matches 2/29 → 18/29; 5 pages "not checked" that never counted before (their React pages show almost no text; see section 6).

## 4. Paid tests

### T6 — one fix round, new planner (Hearth and Wick, 7 pages; cap $2.50)

| Step | Model | Cost | Result |
|---|---|---|---|
| Product pages (11, one template) | Sonnet | $0.21 | 20 of 22 fixed (its own count) |
| Collection pages (5) | Sonnet | $0.08 | 6 fixed, 5 skipped with a reason |
| Shared parts + repeated | Sonnet | $0.11 | 4 fixed |
| **Round** | | **$0.40** | **90.7% → 98.4%**, 48 → 15 findings |

- Cost per fixed finding: **$0.011** against $0.174 for the old Opus round of cinamtic flight (−94%). Pass rule (−30%, no score drop): **passed**.
- Build total: $1.71 + $0.40 = **$2.11** for 98.4%.

### T7 — full fresh build with all cuts (3d furniture, 10 pages; cap $12)

| Part | Cost | Score after |
|---|---|---|
| Build stage (16 steps, 16 min) | $5.66 | 83.4% |
| Fix round 1 (one session, Sonnet) | $0.12 | 91.4% (best) |
| Fix round 2 (3 steps, Sonnet) | $0.66 | 90.5% |
| Fix round 3 (one session, Opus) | $1.36 | 86.5% → stopped, best kept |
| **Total** | **$7.80** | **91.4%** |

Old build of the same site (2026-11-29): $19.49, stopped at its budget at 74.1%.

Pass rules: fix rounds $2.14 ≤ $6 ✅ · no step over its cap ✅ · build stage $5.66 ≤ $4.60 ❌ · 92% reached ❌ (91.4%).

## 5. What the tests teach

1. **Short Sonnet steps are the win.** Steps cost $0.08–0.29 and finish in about a minute. Fixing by page type (one step for 11 product pages) is what makes them cheap.
2. **The Opus second try wasted $1.36.** *Corrected 2026-12-02 (Fable review, `Manasites-Next-Plan-After-Tests-2026-12-01.md` 1.3):* the Opus step ended on its 100,000-token context limit, not on its $1.50 cap, and it pushed no file (`fix-3.events.jsonl` has 0 push commands). The 4-point drop was not its doing: the click check failed (see 3). Proposal: one Sonnet retry with notes on stuck findings instead of Opus.
3. **The T7 scores after round 1 are not valid.** *Corrected 2026-12-02:* round 2 raised section presence 92.5% → 94.3% and text 94.9% → 95.4%. Only the click score fell, because the click check could not open 5 of 11 React pages at check 2 and 10 of 11 at checks 3 and 4 ("navigation interrupted by another navigation to about:blank", from cut C2.4). Check 3 scored 19 controls instead of 183. Fixed in `qa-shared.mjs gotoRoute` on 2026-12-02 (wait for the blank page, one retry).
4. **The build stage is now 73% of a 10-page build** ($5.66 of $7.80); page steps are 89% of that. The next cuts are C6 (scripts for preflight, store setup, final) and C7 (a per-page input slice instead of reading inventory, handles, images and bootstrap files).
5. **The check still cannot read some React pages.** 5 Hearth and Wick pages (contact and the shop category views) render almost no text for the check; they are now left out openly instead of making false findings. The research report's layout-tree section finder addresses this.

## 6. Costs today (AI, list prices)

| Build | AI cost | Credits |
|---|---|---|
| Hearth and Wick (fix steps test) | $2.11 | owner build, none |
| 3d furniture (fresh test) | $7.80 | owner build, none |
| **Total** | **$9.91** | client credits untouched |

## 7. Still open

- **Owner:** Cloud deploy of the scorer and recipe changes for desktop builds (card 9; Cloud deploys always ask).
- **T4 done (Console read 2026-12-01):** 11-28 to 30 UTC, Console $48.25 against our meter $50.65 (+5%). Opus on 11-30 matches to the token. The meter is high because it prices the compaction pass's cache writes in full (Console bills almost none: +$1.88 on 11-29) and 11-28 still had the old price error (+$0.90). It is low by $0.60 because some cut-off calls never reached the log. Meter fixes wait for the owner's OK (they change customer charges).
- **Claude, next cuts:** C6 scripts, C7 page slices, C9 compaction check (after T4), C10.2 same-blocker rule, C11 budget estimate, C12 prompt order for the cache; the "Add N newer files" message for template JSON; the Opus-escalation proposal above.
- **QA upgrade** from `_deliverables/2026-12-01_qa-research/reports/Website clone QA methods.md`: layout-tree section finder, element matching with computed styles, odiff on section crops, a judge only on flagged sections.

## 8. Files

- Data for analysis: `data-after-cuts/` (`README.md`, `rounds.csv`, `steps.csv`, `stages.csv`, `usage-calls.jsonl`, `fix-rounds.jsonl`, per build: checks, logs, fix prompts).
- Plan replay: `T1-planner-v2-replay.txt`. Screenshots: `screenshots/` (01–04).
- Deploys: `docs/launch-setup/06-deploy.md` updates 19–22.

## 9. DeepSeek pages test (afternoon, owner: "go all in parallel")

Same site as T6 (Hearth and Wick, 7 pages). Page steps on DeepSeek V4.1 Flash through OpenRouter (zero-retention hosts); preflight, inventory, theme and store setup on Claude Sonnet.

| | Sonnet pages (T6) | DeepSeek pages |
|---|---|---|
| Home: calls, cost | T6 Home $0.25 | 152 calls, $0.355 (3 tries) |
| Home: building only | — | 28 calls, $0.10 |
| All 7 pages | $0.82 | stopped early |
| Home quality | built, checked | 4/4 sections, 100% text |
| Shop views | built, checked | 94–98% text |

- **Answer (corrected 2026-12-02 by the Fable review):** a DeepSeek call costs about one eighth of a Sonnet call. DeepSeek built and pushed Home in 28 calls for $0.10, against $0.25 for Sonnet's Home in T6. The other $0.25 of its Home cost was self-checking (screenshots, measuring, re-reading) and two tries cut off by the 36-turn limit. So DeepSeek pages cost more only because of the self-checking; with a prompt that forbids it, they would likely cost less (estimate, untested). My first summary ("about 87 calls and $0.20 per page") was wrong.
- **Turn limit:** its first two Home tries hit the 36-turn page limit while still checking (2 × $0.08 lost). Routed page steps now get 90 turns.
- **Spend:** $1.36 of the $3 cap (Claude $0.58, DeepSeek $0.79, 349 calls). Stopped once the cost answer was clear; About, FAQ and the product pages were not built, so the free check's 67.0% is not a quality score.
- **Next (Fable's plan, test M1/M2):** test Haiku 5.5 pages first (cap $1.00); test DeepSeek with a no-self-check page prompt only if Haiku fails (cap $1.20). Pages stay on Sonnet until a test passes.
- **Meter (T4) fixes are live:** compaction cache writes at the cache-read rate; cut-off calls logged; stop signals write running calls first. OpenRouter calls cut off mid-stream are not logged yet.

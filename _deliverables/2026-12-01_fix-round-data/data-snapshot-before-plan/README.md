# Fix-round data (Manasites web builds)

This folder holds the raw and summed data of the QA fix rounds of Manasites web builds, so a person or
an AI agent can study what a fix round costs, what it fixes, and how to make it cheaper.
`scripts/hosted/fix-data-export.mjs` makes it on the server. It reads files only.

## What a build does

1. **Build stage:** short AI steps (preflight, inventory, bootstrap, store setup, one "page" step and one "verify" step per page, final). Each step is its own AI session.
2. **Check** (no AI): Playwright compares every page of the Shopify draft theme with the React site. It writes findings: missing sections, text that drifts, missing or different clicks. Score = section presence 50% + text 30% + clicks 20% (`DEFAULT_SCORE_WEIGHTS` in `server/factory/types.ts`; `qa-summary-N.md` shows the subscores). The goal is 92%.
3. **Fix round N** (AI): fixes the findings of check N, then check N+1 runs. This repeats until 92%, or until the build's round limit (max 5 checks) or its budget is reached.

There are two kinds of fix round:

| Mode | Since | How |
|---|---|---|
| `single` | first builds | ONE session (Opus) reads the whole check summary and fixes everything. |
| `steps` | 2026-12-01 | Short sessions: one per page with many findings, small pages together, then one "shared parts" step last. Sonnet by default; a page moves up to Opus only if Sonnet did not improve it in the round before. Turn limit per step (Sonnet 60, Opus 45, shared +15). Findings listed per step: max 40. |

## Files

| File | One row / line per |
|---|---|
| `rounds.csv` | fix round (both modes) |
| `steps.csv` | fix step (`steps` mode) or single fix session |
| `stages.csv` | build stage or fix purpose, per model |
| `usage-calls.jsonl` | AI call (the server's usage log lines for these builds) |
| `fix-rounds.jsonl` | the factory's own records: `round`, `step`, `round-result` |
| `<build>/checks/` | each check: `sections-N.json`, `interactions-N.json` (findings as data), `qa-summary-N.md` (what the fixer saw), detail `.md` files |
| `<build>/fix-prompts/` | the exact prompt of each fix step (`steps` mode) |
| `<build>/fix-prompts-single-session/` | the prompt file of each single-session round |
| `<build>/logs/` | readable activity of each round (`fix-N.events.jsonl`: one line per tool use or message) and of the build (`clone-0.*`) |
| `<build>/fix-results/` | `fix-complete-N.md` (what each step says it fixed and skipped), `fix-N-shared-requests.md` (page steps asking the shared step for a change) |
| `<build>/steps-build.json` | the build's step history (pages, attempts, outcomes) |

### rounds.csv columns

- `mode`: `single` or `steps`. `models`: models used. `steps`: AI sessions in the round.
- `calls`: AI requests. `input`, `output`, `cache_read`, `cache_write`: tokens. `cost_usd`: AI cost at list prices.
- `context_per_call`: (input + cache read + cache write) / calls, the average context re-read per request. Long sessions grow this; short steps keep it low.
- `minutes`: first to last AI call of the round.
- `findings_before` / `findings_after`: findings of check N and check N+1. `fixed`: findings of check N that are gone in check N+1. `added`: new findings in check N+1.
- `score_*`, `clicks_*`, `text_*`: composite score and subscores (0–1) before and after.
- `usd_per_fixed`: cost_usd / fixed. `usd_per_score_point`: cost_usd per percentage point gained.
- `checked_after`: "no" when the round ended (budget, stop) before a check ran after it.

### steps.csv columns

- `step`, `kind` (`pages`, `shared`, `single`), `label`, `pages`, `model`, `escalated` (moved up to Opus), `max_turns`.
- `findings_listed`, `findings_omitted` (over the 40 limit), `finding_kinds`, `prompt_chars`.
- `outcome`: `sentinel` = the step wrote its signal file (finished); `exit` = it ended without one (often the turn limit); `budget`, `timeout`, `inactivity`, `killed`, `usage_limit`.
- `calls` … `context_per_call`: as in rounds.csv, for this step's session only (joined on the usage log's `step` tag).
- `page_findings_before` / `page_findings_after`: findings of the step's pages in check N and N+1.
- `summary`: the start of the step's own signal file (what it says it fixed and skipped).

### fix-rounds.jsonl record types

- `round`: a fix round started (`mode`, findings, and in `steps` mode the plan: each step's pages, model, findings).
- `step`: a step ended (outcome, duration, session usage, findings per page, findings per kind, prompt size, summary).
- `round-result`: written after the next check: findings before/after per page and per kind, fixed, added, cost, cost per fixed finding.

## Known caveats

- **Scoring changed during these builds (2026-11-29).** Hash routes (`/#/page`), button↔link pairing and "React click failed" (not scored since `20261129-110443`) changed between checks 1, 2 and 3 of "3d furniture". So `fixed` and `added` across those checks mix real fixes with scoring changes. Compare rounds that ran under the same scoring (check 3 onwards for "3d furniture").
- **"3d furniture" round 2** (single, $10.05) stopped at the build budget before it finished. Check 3 is the check after it.
- `cost_usd` is at list prices from the engine's price table (`engine/src/models.ts`), not the invoice.
- A finding's identity is `kind|page|title`. A reworded title counts as one fixed and one added.

## Questions worth asking

1. Cost per fixed finding and per score point: `single` (Opus) vs `steps` (Sonnet). Same build, same scoring where possible.
2. Which steps cost most per fixed finding? Which pages / finding kinds stay unfixed after a round?
3. Do steps that end on `exit` (turn limit) fix less? Is the turn limit too low or too high?
4. `context_per_call` and `cache_write` share per step: is the prompt (header + rules + findings) too big? Which prompt parts could go?
5. Which finding kinds does Sonnet fix well, and which need Opus (escalated steps)?
6. Read `logs/fix-N.events.jsonl`: where do turns go (reading, searching, scripts, pushes)? Which tool uses repeat or waste turns?
7. Are findings "fixed" by one step and "added" on another page (shared files)? Check `fix-results/` and the requests file.
8. What should change: findings per step, how pages are grouped, model rules, turn limits, prompt content, or the check itself?

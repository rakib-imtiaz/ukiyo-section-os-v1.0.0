# How to cut the AI cost of a Manasites build

Date: 2026-11-29. Research only. No code changed, no builds run, no money spent.

Prices come from Anthropic's official pricing page, read on 2026-11-29. Measured savings come from Anthropic's official cost guide and from published papers. Links are at the end of each section.

---

## 1. The short answer

- **Today one build runs as one long AI session.** Every new AI call re-sends the whole conversation so far. The longer the session, the more each call costs.
- **The fix is mostly structure, not a cheaper model.** Run each page as its own short session. Do the mechanical work with plain scripts. Keep what goes into the AI's memory small.
- **Cheaper models help in some steps.** Haiku 5.5 costs 1/20 of Sonnet 5.5 per token. It is good for reading reports and simple data work. It is a risk for writing page code.
- **Target:** about **$12–18 for a 17-page build** (first pass plus one fix round). Today's cost for a full 17-page build is not measured. Estimate: **$30–50**, from the Eco Eli run.
- **Test before you switch.** A fair test on 5 sites costs about **$550** (a lean version about **$230**).

Three problems in our code make costs look higher or run higher than they should (details in section 3.4):

1. Our cost meter charges Sonnet 5.5 cache reads at $0.20 per million tokens. The real price is $0.10. The Eco Eli build used about **$4.08** of real money, not the $4.72 the meter showed. The $5 budget stopped the build early because of this.
2. Haiku 5.5 sessions compact at 150,000 tokens. Haiku costs 5 times more per token above 100,000 tokens.
3. Online builds do not use the step-by-step plan that already exists in the Cloud code. They run the old single-session recipe.

---

## 2. Which Claude models exist now, and what they cost

### 2.1 The models

- **There is no "Sonnet 4.8".** There is Opus 4.8 (an older Opus) and Sonnet 4.6. The current Sonnet is **Sonnet 5.5**.
- **The current Haiku is Haiku 5.5.** The older Haiku 4.5 costs 10 times more and is weaker.
- **The current Opus is Opus 5.5.** It costs only 2 times Sonnet 5.5.
- **Fable 5.2 is the strongest model.** It costs 4 times Sonnet 5.5. It is not needed for this work.

### 2.2 Price table (US dollars per million tokens)

"Cache write" is the price to store new text in the short-term memory (5 minutes). "Cache read" is the price to re-read text that is already stored.

| Model | Input | Output | Cache write | Cache read | Batch in/out |
|---|---|---|---|---|---|
| Haiku 5.5 (prompt ≤100k) | 0.10 | 0.50 | 0.125 | 0.01 | 0.05 / 0.25 |
| Haiku 5.5 (prompt >100k) | 0.50 | 2.50 | 0.625 | 0.05 | 0.25 / 1.25 |
| Sonnet 5.5 | 2 | 10 | 2.50 | 0.10 | 1 / 5 |
| Opus 5.5 | 4 | 20 | 5 | 0.20 | 2 / 10 |
| Fable 5.2 | 8 | 40 | 10 | 0.20 | 4 / 20 |
| Sonnet 5 (older) | 2 | 10 | 2.50 | 0.20 | 1 / 5 |
| Opus 4.8 (older) | 5 | 25 | 6.25 | 0.50 | 2.50 / 12.50 |
| Haiku 4.5 (older) | 1 | 5 | 1.25 | 0.10 | 0.50 / 2.50 |

Other price facts:

- **1-hour cache write** costs 2 times the input price (Sonnet 5.5: $4; Opus 5.5: $8; Haiku 5.5: $0.20).
- **Batch API:** 50% off every token, cache included. Results can take up to 24 hours. A batch request cannot run a tool loop.
- **Haiku 5.5 long prompts:** a request whose prompt is over 100,000 tokens pays 5 times more, for the whole request.
- **Fast mode** (Opus 5.5: $8 / $40) makes output faster but costs 2 times more. It does not help us.
- **Tokens:** the newer models count about 30% more tokens for the same text than models before 4.7.

Source: [Anthropic pricing page](https://platform.claude.com/docs/en/about-claude/pricing).

### 2.3 What "effort" and "thinking" do

All current models think before they answer. On Sonnet 5.5, Opus 5.5 and Haiku 5.5 thinking cannot be turned fully off. **Effort** controls how much the model thinks, how many tool calls it makes, and how long its replies are. Thinking is billed as output, the most expensive token type.

| Level | What it does |
|---|---|
| low | Least thinking, fewest tool calls. Cheapest. |
| medium | Balance. Default on Opus 5.5 and Haiku 5.5. |
| high | Thinks as much as needed. Default on Sonnet 5.5. |
| xhigh | For long, hard coding tasks. Costs much more. |
| max | No limit. Rarely worth it. |

Measured results from Anthropic (coding benchmark, cost per solved task):

- **Opus 5.5:** low 87.4% for $0.11; medium 92.8% for $0.21; high 95.3% for $0.29; xhigh 96.7% for $0.74.
- **Sonnet 5.5:** high 87.6% for $0.11. Medium scored about 7 points lower for about 59% of the cost.
- **Opus 5.5 at low effort costs about the same as Sonnet 5.5 at high effort, for the same score.** So "a stronger model at lower effort" is a real option.
- **Haiku 5.5:** on a hard science test it scored 85% against 91% for Sonnet 5.5 and Opus 5.5, at 1/10 of Sonnet's cost per right answer.
- **Haiku 5.5 as a helper on coding work:** helpers on Haiku cut cost by 32% and the pass rate by about 4 points.
- **"Run cheap first, re-run only the failures at higher effort":** about 97% solved at $0.17 per task, against 95.3% at $0.29 with everything at high. About 40% cheaper for the same quality. It needs a reliable pass/fail check. We have one: the QA score.

What our engine sends today (`engine/src/models.ts`, `MODELS`): Sonnet 5.5 at **medium**, Haiku 5.5 at **medium**, Opus 5.5 at **high**. Each can be changed with `THEMEBOT_ENGINE_EFFORT_<TIER>` (`resolveModel()`).

Sources: [Effort](https://platform.claude.com/docs/en/build-with-claude/effort), [Optimizing for cost and intelligence](https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence).

---

## 3. Where our money goes

### 3.1 The Eco Eli numbers at real prices

The build ran one session on Sonnet 5.5: 106 AI calls in 19 minutes. It stopped at the $5 budget before any page was finished.

| Part | Tokens | Real cost | Share |
|---|---|---|---|
| Output (writing + thinking) | 151k | $1.51 | 37% |
| Cache write (new text) | 584k | $1.46 | 36% |
| Cache read (re-read history) | 6.4M | $0.64 | 16% |
| Compaction (1 summary) | ~133k in | ~$0.47 | 11% |
| **Total** | | **~$4.08** | |

The meter showed $4.72 because it priced the 6.4M cache reads at $0.20 instead of $0.10.

- **Each call re-read about 60,000 tokens of history** (6.4M ÷ 106).
- **Each call added about 5,500 new tokens** (584k ÷ 106). Only about 1,400 of those were the AI's own writing. **About 4,000 per call were tool results**: file contents, command output, screenshots, web pages. That is about 430,000 tokens, or about $1.08, just to store tool results once. After that, every later call re-reads them.
- **Output costs more than it looks.** Each output token is written to the cache on the next call. So on Sonnet 5.5, output really costs about $12.50 per million, not $10.
- **Most of the money went on setup work**, not on pages. The build was still in "Planning the pages first" at 14 minutes. Setup is preflight, inventory, theme setup and store setup. Scripts can do most of that work.

### 3.2 Why one long session is expensive

- **The bill grows faster than the work.** Call 1 sends 20k tokens. Call 100 sends 120k tokens. The total re-read cost grows with the square of the number of calls.
- **Compaction is a large extra call.** When the history passes 150k tokens, the engine asks the AI to summarize it. Eco Eli paid $0.47 for one summary. A full 17-page build in one session would need many.
- **Quality drops in long sessions** ("context rot"). A summary also loses detail. That causes more fix rounds.
- **Old content stays forever.** The engine never removes anything from the history (`engine/src/agent.ts`, `agentLoop()`; by design, to keep the cache valid).

Rough estimate for a full 17-page build as one session at the Eco Eli pace: about 500–600 calls, about $25–35 at real prices, plus Opus fix rounds.

### 3.3 How our build is set up today (code read)

- **Online (hosted) builds run one long session.** `server/cloud-client.ts` line 31: `cloudRequired = Boolean(cloudUrl) && !hosted`. So in hosted mode `driveJob()` in `server/factory/convergence.ts` calls `runLocalClone()`, one `/clone-theme` session.
- **A step-by-step plan already exists.** The desktop app with Manasites Cloud runs `runCloudBuild()`. The Cloud plan (`cloud/src/steps/plan.ts`, `planSteps()`) splits a build into preflight → inventory → bootstrap → store-setup → (page + verify) per page → final. Each step is a fresh session (`cloud/recipe/manifest.json`). Hosted builds do not use it.
- **Model choice:** hosted builds are capped at Sonnet; fix rounds use Opus (`server/factory/settings.ts`, `envModels()`). Helpers never run above the session's model (`subAgent()` with `capTier()`).
- **Caching is already set up well.** Cache reads in Eco Eli were 92% of all input (Anthropic's median is 84%).
- **The recipe text is out of date.** `templates/factory/commands/clone-theme.md` still names Opus 4.8, Sonnet 5 and Haiku 4.5, and tells the main session to run on Opus.

### 3.4 Three bugs that cost money

1. **Sonnet 5.5 cache-read price is wrong.** `engine/src/models.ts` sets `cacheRead: 0.2`; official is $0.10. The meter overcounts by about 14% on a build like Eco Eli; budgets stop builds too early; the Usage page shows too much spend.
2. **Haiku 5.5 compacts too late.** `compactionTrigger: 150_000`; above 100,000 tokens every Haiku token costs 5 times more. Compact Haiku at 90,000.
3. **Opus 5.5 runs at high effort.** Its default is medium; high costs 38% more per task for 2.5 more points. Test medium for fix rounds.

---

## 4. What others do to cut agent costs, and how it maps onto our engine

### 4.1 Shorter sessions: one session per page, with a small hand-off file
- **What:** a fresh session for each page and each check, passing only a short hand-off file.
- **Saving:** large. Each page starts at about 20k tokens instead of 100k+.
- **Risk:** shared things (header, footer, fonts, colors) must be in hand-off files. The recipe already writes `qa/state/handles.json`, `images.json`, `theme.json`, `bootstrap.json`.
- **Our code:** exists as the Cloud step plan (`cloud/src/steps/plan.ts`, `decideNext()`; `runCloudBuild()`). Run it in hosted mode too.

### 4.2 Helpers (subagents) with fresh context
- **Saving:** Anthropic measured 30–32% lower cost with Haiku helpers under an Opus lead, 4 points lower pass rate.
- **Risk:** helpers start with an empty cache; multi-agent systems can use about 15 times the tokens of a chat.
- **Our code:** the engine's `Agent` tool and `Session.subAgent()` exist, but the main session still did all setup itself. Separate step sessions (4.1) are simpler and more predictable.

### 4.3 Clearing old tool results (context editing)
- **Saving:** mixed; Anthropic measured it 73% more expensive on a short run and 4% more on a long one (each clear forces a cache write).
- **Recommendation:** do not add it. Short sessions solve the same problem without breaking the cache.

### 4.4 Keeping tool outputs small
- **Saving:** 15–30% of cache write and read cost (estimate). Tool results were about 430k of the 584k new tokens.
- **Our code:**
  - `engine/src/tools/fs.ts`: Read returns up to 2,000 lines / 200,000 characters. Lower to about 400 lines / 40,000 characters.
  - `engine/src/tools/browser.ts`: screenshots up to 3,840 px wide, 6 parts, PNG. Default to viewport, JPEG, 1,280 px; let a script compare shots and return a short text diff.
  - `engine/src/tools/bash.ts`: up to 30,000 characters. Lower to about 10,000; make QA scripts print short summaries.
  - `engine/src/tools/web.ts`: fine as it is.

### 4.5 Cache-friendly order and cache lifetime
- Put shared recipe knowledge first in every step prompt with a cache point; step-specific text after. Saving about $0.30–0.50 per build.
- Keep the 5-minute cache (19% cheaper than 1 hour when there are no pauses).

### 4.6 Routing by step
- Haiku 5.5 costs 1/20 of Sonnet 5.5. Routing research (RouteLLM, FrugalGPT) reports 35–85% savings on chat tasks; little evidence for coding agents.
- Judge by **cost per finished page**. Do not switch models inside one session (separate caches).
- **Our code:** `cloud/recipe/manifest.json`, `pageModel()` in `plan.ts`, `resolveModel()`.

### 4.7 Effort per step
- Sonnet 5.5 medium vs high: about 41% cheaper for about 7 points lower. Opus 5.5 medium vs high: 28% cheaper for 2.5 points lower.
- Add an effort field to each recipe step and pass it to the engine once per session.

### 4.8 Replace AI steps with plain scripts
- Candidates: preflight (`preflight.mjs` exists), store setup from `inventory.json`, the theme skeleton, 5 of the 7 page checks (links, text match, section count, editability, overflow), the final report.
- Keep a small AI step as the fallback.

### 4.9 Batch API
- Poor fit for live builds (no tool loop, up to 24 hours). Possible for offline work.

### 4.10 A library of known-good sections
- Output is 37% of the bill; adapting proven sections could cut a page by 10–20% and cut fix rounds. Take the look (CSS) from the React source. Do it after the cheap wins.

### 4.11 Early-stop rules
- Today: fix rounds stop at 5, at 0.92, or when the score gains less than 0.01; a page step gets 2 tries; main sessions may run 1,500 turns, helpers 400.
- Add: a dollar cap per step (page $1.50, check $0.30, fix $2.00), about 80 turns per page session, `noProgressEpsilon` 0.02 for paid builds, Anthropic's "task budget" (beta).

### 4.12 Techniques that do not help us
- Advisor tool (2.1 times the cost for 1.7 points), message threads, fast mode.

Sources: [Optimizing for cost and intelligence](https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence), [Context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing), [Claude Code: manage costs](https://code.claude.com/docs/en/costs), [Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents), [How we built our multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system), [The Complexity Trap (arXiv 2508.21433)](https://arxiv.org/abs/2508.21433), [RouteLLM (arXiv 2406.18665)](https://arxiv.org/abs/2406.18665), [FrugalGPT (arXiv 2305.05176)](https://arxiv.org/abs/2305.05176), [Vision: image token cost](https://platform.claude.com/docs/en/build-with-claude/vision).

---

## 5. Proposed model plan per build step

| Step | Today | Proposed | Saving | Quality risk |
|---|---|---|---|---|
| 0 Preflight | Sonnet | Script; Haiku low only on failure | ~95% | None |
| 1 Inventory | Sonnet | Script draft + Sonnet medium | 30–50% | Medium (keep Sonnet) |
| 2 Bootstrap | Sonnet | Script skeleton + Sonnet medium styling | ~50% | Low |
| 3 Store setup | Sonnet | Script GraphQL; Haiku medium for odd cases | 80–95% | Low |
| 4 Pages | Sonnet (hosted) | Sonnet medium per page; 2nd try Opus medium; test Haiku high on simple pages | Main saving from short sessions | Highest |
| 5 Page checks | Sonnet | Scripts + Haiku summary; Sonnet visual check only under the bar | 70–90% | Low |
| Fix rounds | Opus high, whole site | Round 1 Sonnet high on failing pages; then Opus medium | 30–50% | Low–medium |
| 6 Final report | Haiku | Script template + Haiku low | ~90% | None |

Rough cost after the change: about $0.55–0.90 per page, about $0.02–0.15 per check, about $1–1.50 setup per build.

---

## 6. How to test it fairly

### 6.1 Sites (frozen for the whole test)

| Site | Pages | Why |
|---|---|---|
| site-1-store (Hearth & Wick) | 7 | Products, cart drawer |
| site-2-clinic (Northgate) | 9 | Modal, multi-step form |
| site-3-studio (Verso) | 7 | Carousel, lightbox, tabs |
| site-4-app | ~6 | App-style layout |
| Eco Eli | 17 | Size, real-world mess |

### 6.2 Configurations

| Name | What changes |
|---|---|
| A: today | One session, Sonnet, Opus fixes |
| B: short sessions | Step sessions + smaller tool output + price bug fixes |
| C: B + routing | Scripts and Haiku for mechanical steps, effort per step, staged fixes |
| D: C + Haiku pages | Haiku 5.5 high on simple pages |

### 6.3 Measure
Match score (first pass and final), pages finished, cost by step and model (corrected prices), time, fix rounds, stuck steps, a blind human score of 3 random pages per site. Main number: **cost per finished page**.

### 6.4 Runs and rules
- 2 runs per configuration per site; a third if the top two differ by less than 15% in cost.
- Same site on the same day for all configurations; reset the dev store before each run; record recipe version and engine commit.
- Keep a change only if: cost per finished page goes down; average final score within 2 points of A; no site drops more than 5 points; human score no more than 0.5 lower.

### 6.5 Budget (estimate)

| Config | $/page | One round (46 pages) | 2 runs |
|---|---|---|---|
| A | ~2.50 | ~$115 | ~$230 |
| B | ~1.25 | ~$58 | ~$115 |
| C | ~1.00 | ~$46 | ~$92 |
| D | ~0.60 | ~$28 | ~$55 |

- **Full plan:** about **$550** (range $400–700).
- **Lean plan:** A and C on site-1, site-2 and Eco Eli, 2 runs each: about **$230**.
- Needs the owner's go-ahead and dev stores; every call must show on the Usage page.

---

## 7. Top 5 recommendations (by saving per unit of work)

1. **Run online builds as short step sessions** (existing Cloud step plan in hosted mode). Work: medium-small. Saving: 40–60%.
2. **Make tool outputs small** (viewport JPEG 1,280 px, Read ~400 lines, Bash ~10,000 characters, short QA summaries). Work: small. Saving: 15–30% of what is left.
3. **Fix prices and settings; pick model and effort per step** (cache-read price, Haiku compaction at 90k, Opus fixes at medium, Haiku for mechanical steps, Sonnet medium for pages, staged fixes). Work: small. Saving: 15–30%.
4. **Replace mechanical steps with scripts** (preflight, store setup, skeleton, 5 of 7 checks, final report). Work: medium. Saving: $2–4 per build plus 70–90% of check costs.
5. **Early-stop rules per step** (dollar cap per step, ~80 turns per page, stop fix rounds gaining under 2 points). Work: small. Saving: 10–20%, more on bad builds.

Later: a section library; test Haiku 5.5 on simple pages.

**Target:** about **$12–18 per 17-page build**, against an estimated **$30–50** today. Both are estimates; the test in section 6 measures them.

---

## Sources

- [Pricing](https://platform.claude.com/docs/en/about-claude/pricing), Anthropic, read 2026-11-29.
- [Optimizing for cost and intelligence](https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence), Anthropic.
- [Effort](https://platform.claude.com/docs/en/build-with-claude/effort), Anthropic.
- [Context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing), Anthropic.
- [Vision (image token cost)](https://platform.claude.com/docs/en/build-with-claude/vision), Anthropic.
- [Claude Code: manage costs effectively](https://code.claude.com/docs/en/costs), Anthropic.
- [Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents), Anthropic Engineering.
- [How we built our multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system), Anthropic Engineering.
- [The Complexity Trap](https://arxiv.org/abs/2508.21433), JetBrains Research, 2025.
- [RouteLLM](https://arxiv.org/abs/2406.18665), 2024.
- [FrugalGPT](https://arxiv.org/abs/2305.05176), 2023.

Code read (no changes): `engine/src/agent.ts`, `models.ts`, `cost.ts`, `prompt.ts`, `tools/fs.ts`, `browser.ts`, `bash.ts`, `web.ts`; `server/factory/settings.ts`, `runner.ts`, `convergence.ts`; `server/cloud-client.ts`; `cloud/src/steps/plan.ts`; `cloud/recipe/manifest.json`; `templates/factory/commands/clone-theme.md`; `templates/factory/prompts/fix-session.md`.

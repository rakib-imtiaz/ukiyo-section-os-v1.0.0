# Non-Claude AI models for Manasites builds: can a mix of models cut the cost?

Date: 2026-11-29. Research only: no code changed, no builds run, no paid API calls. Builds on `REPORT.md` (Claude-only savings) and does not repeat it. All page costs are estimates unless they say "measured".

## Summary

1. **"Neon" is Google's Gemini 4 Neon** (released Nov 18, 2026). It is not cheap: $3 in / $15 out per million tokens, 1.5× Sonnet 5.5 per token.
2. **Neon stands in for Opus, not Sonnet.** Terminal-Bench 4.1 61.2% (Opus 5.5: 65.8%). WebDev Arena $2.58 per task (Opus max: $8.97). It writes long answers, so it saves nothing against Sonnet 5.5.
3. **Our Haiku 5.5 is already as cheap as any good non-Claude model:** $0.10 / $0.50, cache read $0.01; Terminal-Bench 40.0%, the best of the cheap models.
4. **Haiku is weak at web design** (WebDev Arena 1,595). That leaves room for one cheap non-Claude model.
5. **Best cheap pick: DeepSeek V4.1 Flash** — $0.30 / $1.20 (half off-peak at DeepSeek; same price on US hosts). WebDev 1,659, Terminal-Bench 38.5%. Blind coding duel: 999 vs Opus 1,058, at $0.07 vs $1.68 per task. 64% of all OpenCode tokens.
6. **Best mid-price pick: GPT-6.1 Terra** ($1 / $5). Terminal-Bench 53.3%, WebDev 1,686 at $0.70 per task (Sonnet 5.5 high: $1.29). Few tokens, good with screenshots.
7. **Gemini 4 Hydrogen** ($1.50 / $7.50) scores well but writes long answers: about the same per task as Sonnet. Not a saver.
8. **Kimi K3.1 Pro, GLM-5.3, Qwen4 Max and Neon** cost about as much per task as Sonnet, or more. MiniMax M3.1 Flash and Muse Ember are very cheap but weaker or slow.
9. **No published Shopify Liquid test exists for any model.** Our own checks (schema check, theme check, push errors, match score) must be the gate.

**Cost per 17-page build (estimate):** Claude-only with REPORT.md fixes ~$16.50; Haiku first then Sonnet ~$10.30; DeepSeek Flash first then Sonnet ~$9.80; Terra for pages ~$12.40; no Claude at all ~$7 (high quality risk); today with no structure fixes $30–50. **Most of the saving comes from the structure fixes in REPORT.md.** A non-Claude model saves a further $4–7 per build, and only if it passes pages more often than Haiku.

**Main risks:** customer code at China-based providers (DeepSeek stores data in China and its policy lists training) — use US hosts with zero data retention or paid Google/OpenAI/Anthropic tiers, never a free tier. Also price changes (Google doubles several prices Dec 1, 2026 – Jan 1, 2027), models swapped behind old names, long answers eating per-token savings, and 2.5–4 weeks of engine work.

**Test:** full ~$250–300 (4 non-Claude candidates + Haiku control, 3 sites, 2 runs); lean ~$70. **Test Haiku-first before anything else** — it needs no engine change. Build the multi-provider engine only if DeepSeek Flash beats Haiku's page pass rate by about 7 points or more.

---

## 1. The landscape in November 2026

### 1.1 What "Neon" is
Google's Gemini 4 family (Oct–Nov 2026): **Hydrogen** (Nov 12, fast, $1.50 / $7.50, the only Gemini 4 on the free tier — free-tier data is used for training), **Neon** (Nov 18, $3 / $15, replaces Gemini 3.1 Pro in the app), **Carbon** (GA Nov 10) and **Argon** (Oct 13): $2 / $10 until Nov 30, then $4 / $20 from Dec 1, 2026.

### 1.2 Prices and features ($ per million tokens, read 2026-11-29; "Cache" = cached input read)

| Model | Maker | In | Out | Cache | Vision |
|---|---|---|---|---|---|
| Haiku 5.5 | Anthropic | 0.10 | 0.50 | 0.01 | Yes |
| Sonnet 5.5 | Anthropic | 2.00 | 10.00 | 0.10 | Yes |
| Opus 5.5 | Anthropic | 4.00 | 20.00 | 0.20 | Yes |
| DeepSeek V4.1 Flash (peak) | DeepSeek | 0.30 | 1.20 | 0.006 | Yes |
| DeepSeek V4.1 Flash (off-peak) | DeepSeek | 0.15 | 0.60 | 0.003 | Yes |
| DeepSeek V4.1 Flash (US hosts) | Together/Fireworks/Vertex | 0.30 | 1.20 | 0.006 | Yes |
| DeepSeek V4 Pro (peak) | DeepSeek | 1.32 | 3.96 | 0.044 | No |
| GLM-5.3 | Z.ai | 1.40 | 4.40 | 0.26 | No |
| GLM-5.3 Flash | Z.ai | 0.15 | 0.50 | 0.03 | Yes |
| Kimi K3.1 Pro | Moonshot | 2.00 | 10.00 | 0.20 | Yes |
| MiniMax M3.1 Flash | MiniMax | 0.15 | 0.60 | 0.015 | Yes |
| Qwen4 Max | Alibaba | 1.43 | 4.28 | 0.07 | Yes |
| Muse Ember | Meta | 0.10 | 0.50 | 0.004 | Yes |
| GPT-6 Luna | OpenAI | 0.10 | 0.50 | 0.01 | Yes |
| GPT-6.1 Terra | OpenAI | 1.00 | 5.00 | 0.05 | Yes |
| Gemini 3.8 Flash | Google | 0.75 | 3.75 | 0.075 | Yes |
| Gemini 4 Hydrogen | Google | 1.50 | 7.50 | 0.075 | Yes |
| Gemini 4 Neon | Google | 3.00 | 15.00 | 0.15 | Yes |
| Mistral Large 4 | Mistral | 0.70 | 2.10 | 0.07 | Yes |
| Grok 4.7 | xAI | 2.00 | 6.00 | 0.50 | Yes |

Notes:
- All take 1M+ tokens of context except Grok 4.7 (500k).
- Open weights: DeepSeek, GLM, Kimi, MiniMax (any host can run them, including US zero-retention hosts). Qwen4 Max is closed.
- DeepSeek peak hours: 01:00–04:00 and 06:00–10:00 UTC, Mon–Fri; other hours half price. Concurrency caps: 2,500 (Flash), 500 (Pro).
- The cheapest OpenRouter DeepSeek hosts run compressed (fp4/fp8) versions. Pin a named host.
- Cache-write prices differ: Anthropic and Qwen 1.25× input; DeepSeek = input price; Google (implicit), Moonshot, xAI: nothing extra.
- DeepSeek, Moonshot, Z.ai and MiniMax also offer an **Anthropic-format** endpoint. OpenAI needs the Responses API for Terra tool calls. Gemini has its own API plus an OpenAI-compatible endpoint.
- Announced price changes: Gemini 4 Carbon/Argon double Dec 1, 2026; Gemini 3.8/3.6 Flash double Jan 1, 2027.
- Older coding models (Devstral 2, Codestral 25.08, Qwen3-Coder-Next, GPT-5.1-Codex-Mini) are behind the current ones; not recommended.

### 1.3 Speed (Artificial Analysis, minutes per index task, Nov 2026)
Muse Ember 3.9, DeepSeek V4.1 Flash 13.1, Gemini 4 Hydrogen 14.3, Haiku 5.5 15.4, GPT-6.1 Terra 16.2, MiniMax M3.1 Flash 17.3, Opus 5.5 max 24.6, GLM-5.3 25.1, Neon 26.4, Sonnet 5.5 max 31.1, Kimi K3.1 Pro 33.1. Agent Duel: DeepSeek Flash 2.3 min/task, Opus 5.5 3.1.

### 1.4 Data and retention (customer source code goes through these models)

| Provider | Trains on API data? | Where data goes |
|---|---|---|
| Google (paid tier) | No | Any Google facility |
| Google (free tier) | Yes | Do not use |
| OpenAI | No (opt-in only) | Up to 30 days of abuse logs |
| DeepSeek (direct) | Policy lists training | Stored in China |
| Moonshot (direct) | Documents disagree | Singapore company |
| Z.ai (direct) | Says no (data agreement) | Singapore, plus affiliates |
| Open weights on US hosts | Per host; ZDR available | US |

OpenRouter can exclude providers that train on data and require zero data retention, per request or for the whole account. Anthropic's terms were not re-checked for this report.

---

## 2. Benchmarks that matter for our job

TB 4.1 = Terminal-Bench 4.1 (agentic tool use). WebDev = Arena WebDev Elo (Nov 23). $/task = Arena median cost per WebDev task. AA = Artificial Analysis Intelligence Index. Duel = Agent Duel Elo (blind developer votes in OpenCode, Nov 28).

| Model | TB 4.1 | WebDev | $/task | AA | Duel |
|---|---|---|---|---|---|
| Opus 5.5 (max) | 65.8% | 1,820 | 8.97 | 59 | 1,058 |
| Sonnet 5.5 (xhigh) | 63.9%* | 1,773 | 3.04 | 55* | – |
| Sonnet 5.5 (high) | – | 1,715 | 1.29 | – | – |
| Gemini 4 Neon | 61.2% | 1,765 | 2.58 | 62 | 1,026 |
| Kimi K3.1 Pro | 59.7% | 1,698† | 0.81† | 47 | 993 |
| Gemini 4 Hydrogen | 56.4% | 1,701 | 1.35 | 54 | – |
| GPT-6.1 Terra | 53.3% | 1,686 | 0.70 | 51 | – |
| Qwen4 Max | – | 1,752 | 4.19 | 43 | 1,018 |
| GLM-5.3 | 41.2% | – | – | 32 | – |
| Haiku 5.5 (high) | 40.0% | 1,595 | – | 37 | – |
| Grok 4.7 | 38.8% | – | – | 35 | 936 |
| DeepSeek V4.1 Flash | 38.5% | 1,659 | 0.11 | 32 | 999 |
| Muse Ember | 30.6% | 1,607 | 0.03 | 36 | – |
| Mistral Large 4 | 27.6% | – | – | 26 | – |
| GPT-6 Luna | 15.2% | – | – | 28 | – |
| MiniMax M3.1 Flash | – | – | – | 29 | – |

\* measured at max effort. † React sub-board.

Agent Duel cost per task: Opus 5.5 $1.68, Neon $1.24, Qwen4 Max $0.36, Kimi K3.1 Pro $0.53, DeepSeek Flash $0.07. Artificial Analysis cost per index task: Sonnet 5.5 max $10.02, Opus 5.5 max $10.04, Neon $6.44, Hydrogen $3.16, Terra $0.96, DeepSeek Flash $0.60, Haiku 5.5 $0.41, Muse Ember $0.14 — **DeepSeek Flash cost more than Haiku here because it wrote more tokens.**

**Closest board to our job — screenshot to code** (Arena Reference-Based Design, Nov 23): Opus 5.5 1,851; Gemini 4 Carbon 1,835; Sonnet 5.5 xhigh 1,828; Neon 1,798; Sonnet 5.5 high 1,749; Hydrogen 1,738; Terra 1,706; DeepSeek V4.1 Flash 1,668; Muse Ember 1,629. A 100-point gap ≈ people pick the higher model 64% of the time (Sonnet high vs DeepSeek Flash ≈ 61%; vs Terra ≈ 56%; vs Hydrogen ≈ 52%).

**Design Arena** (Nov 28, win rate vs Opus 5.5 = 50): Sonnet 5.5 42, Kimi K3.1 Pro 39, MiniMax M3.1 Flash 34. GLM-5.2 topped a single-page HTML board but GLM-5.3 scores only 41.2% on Terminal-Bench: good-looking pages ≠ a good agent.

**Caveats:** the agent harness changes scores; several boards are stale (SWE-bench Pro, BFCL Apr 2026, tau-bench, Aider Nov 2025); Arena votes measure one-shot web builds, not multi-step Liquid conversion; possible training on test tasks; vendor claims are not measurements.

---

## 3. What developers report

No checkable YouTube or Reddit comparisons were found for these exact versions; evidence comes from Hacker News, OpenCode usage data, Agent Duel and review blogs.

- **OpenCode usage (Nov 28):** DeepSeek V4.1 Flash had 64% of all tokens, 8.3M users, 84.9% weekly retention — the strongest sign a cheap model is "good enough" for many agent jobs.
- **HN (Nov 2026):** Hydrogen "fine for implementing, debugging and code review", Opus trusted more for planning; DeepSeek "doesn't hold a candle to Opus 5.5 in complex tasks"; Neon + Hydrogen beat DeepSeek Flash for plan/implement/review; Kimi K3.1 and GLM 5.3 follow style instructions "not perfect"; Terra over-engineers; GLM 5.3 Flash "easily handles simple site building".

**Failure modes and guards:**
- **Long thinking eats savings** (Neon 5,495 reasoning tokens vs Opus 694 on a short task; Hydrogen 85k output per AA task vs Sonnet 58k vs Terra 11k). Guard: judge by cost per finished page.
- **Capacity errors** at Neon's launch. Guard: retries + fallback provider.
- **Loops after a broken tool call.** Guard: cap retries, block duplicate calls, never feed a broken turn back.
- **Lost reasoning between tool calls** (Roo Code PR #9905: keep reasoning + tool calls in history for Kimi/MiniMax/Qwen).
- **Gaps in "compatible" APIs:** DeepSeek's Anthropic endpoint ignores `is_error`, `cache_control` and beta headers, refuses some `tool_choice` settings in thinking mode, images only on Flash.
- **Weak Shopify Liquid:** no model has a Liquid test; Shopify enforces stricter Liquid parsing since Jan 13, 2026. Cheap models invent filters/settings more often. Guard: schema check, theme check, push errors, plus a short Liquid reference file in the prompt.

---

## 4. Ways to mix models

- **Cascade (cheap first, stronger on failure):** AMD/NTU paper (arXiv 2611.24324, Nov 18, 2026) on SWE-bench Verified: 16.4% less compute overall, 33.5% less on easy tasks, no accuracy loss (73.4% vs 71.2%), but 58–103% longer. REPORT.md: re-running only failures at higher effort ≈ 40% cheaper at the same quality. **Fits us well: the match score against the 0.92 bar is a reliable pass/fail check.**
- **Expensive planner + cheap worker:** Google recommends Carbon to plan, Hydrogen to do (vendor claim). One article: ~25% saving, but after six hand-offs cost per attempt rose ~4× and solve rate fell to 50%. Keep hand-offs few and hand-off files complete.
- **Aider architect mode:** published numbers are from 2025 (stale).
- **Routers** (OpenRouter Auto Code, Pareto Code): no measured savings published. **Never switch models inside one session** (each model has its own cache); route per step.
- **Small checker model** (SWE-Verifier, Oct 2026): +1.7 points at 1.09–1.13× cost.
- **Cheap yes/no judges:** Gemini Decision 1 ($0.10 per million input, output free) and OpenAI's Decisions API — could judge "is this page close enough?".
- **Best of N:** three DeepSeek Flash attempts ≈ 0.4× one Sonnet attempt; our match score picks the best.

---

## 5. Model mix per step, and cost per 17-page build

### 5.1 Page cost by model (estimate; Sonnet 5.5 medium = $0.60 per page session after REPORT.md fixes)

| Model | $/page | Times Sonnet |
|---|---|---|
| Muse Ember | 0.02–0.04 | ~0.05x |
| Haiku 5.5 | 0.04–0.06 | ~0.08x |
| DeepSeek V4.1 Flash | 0.06–0.11 | ~0.15x |
| GPT-6.1 Terra | 0.30–0.33 | ~0.5x |
| Kimi K3.1 Pro | 0.38–0.63 | ~0.6–1x |
| Gemini 4 Hydrogen | 0.42–0.63 | ~0.7–1x |
| Sonnet 5.5 | 0.60 | 1x |
| Gemini 4 Neon | 0.84–1.20 | ~1.4–2x |
| Opus 5.5 | 1.20 | 2x |

### 5.2 Recommended mix per step

| Step | First model | Escalate to | Quality risk |
|---|---|---|---|
| Preflight | Script | Haiku 5.5 low | None |
| Inventory | DeepSeek Flash or Haiku | Sonnet medium | Low–medium |
| Store setup | Script | Haiku 5.5 | Low |
| Header and footer | Sonnet medium | Opus medium | Keep on Claude |
| Page rewrite | Haiku or DeepSeek Flash | Sonnet medium | Highest |
| Page checks | Script + Haiku | Sonnet under the bar | Low |
| Fix rounds | Sonnet high | Opus medium (or test Neon) | Medium |
| Final report | Script + Haiku low | – | None |

### 5.3 Cost per 17-page build (estimate)

A = Claude only with REPORT.md fixes; B′ = Haiku first, 40% of pages redone by Sonnet; B = DeepSeek Flash first, 30% redone; C = GPT-6.1 Terra for pages, 15% redone; D = no Claude (DeepSeek Flash pages, Terra backup, Neon fixes).

| Step | A | B′ | B | C | D |
|---|---|---|---|---|---|
| Setup | 1.25 | 0.40 | 0.40 | 0.60 | 0.40 |
| Header/footer | 0.80 | 0.80 | 0.80 | 0.80 | 0.32 |
| 17 pages | 10.20 | 0.85 | 1.53 | 5.44 | 1.53 |
| Redo pages | – | 4.20 | 3.00 | 1.50 | 1.60 |
| Checks | 1.20 | 1.00 | 1.00 | 1.00 | 0.50 |
| Fix rounds | 3.00 | 3.00 | 3.00 | 3.00 | 2.50 |
| Report | 0.05 | 0.05 | 0.05 | 0.05 | 0.05 |
| **Total** | **~16.50** | **~10.30** | **~9.80** | **~12.40** | **~6.90** |
| Saving vs A | – | ~38% | ~41% | ~25% | ~58% |

- **The redo rate decides it.** Plan B: 15% redo ≈ $8.30, 50% ≈ $11.80. Plan B′: 20% ≈ $8.20, 60% ≈ $12.10.
- **DeepSeek beats Haiku only if it passes ~7 points more pages** (it costs ~$0.68 more per build for first passes; each avoided redo saves $0.60).
- **Plan D has high quality risk:** no strong model on the header or hard pages.
- Against today ($30–50), every plan saves 60–80%, mostly from the REPORT.md structure fixes.

### 5.4 Liquid
No benchmark covers Shopify Liquid or theme schema JSON, and Shopify changed Liquid parsing in Jan 2026. **Keep header/footer and fix rounds on Claude until our own test shows otherwise.** Let a cheap model write ordinary sections; scripts and the match score judge them.

---

## 6. What it takes to support other providers in our engine

### 6.1 What is tied to Anthropic today (code read)
- `engine/src/client.ts`: `ModelClient.send()` takes Anthropic `BetaMessageStreamParams`, returns `BetaMessage`; only `AnthropicModelClient` exists.
- `engine/src/agent.ts`: `params()` sends `cache_control`, adaptive thinking, `output_config.effort`, `fallbacks`, `betas`, server-side compaction; the loop handles Anthropic stop reasons and `Anthropic.APIError`; `echoable()` handles thinking blocks.
- `engine/src/models.ts`: fixed tiers (`opus | sonnet | haiku`), `capTier`, `RANK`, `tierFromName`; no off-peak or long-prompt price steps for other providers.
- `engine/src/cost.ts`: `billableParts()` reads Anthropic `usage` fields.
- `engine/src/tools/index.ts`, `tools/types.ts`: Anthropic `BetaTool` and image blocks.
- Server: `server/factory/settings.ts`, the Usage page and `ai-usage.jsonl` must show the provider and model for every call (hard rule).

### 6.2 Option 1: providers with an Anthropic-format endpoint (small, ~3–5 days)
DeepSeek, Moonshot, Z.ai, MiniMax. Keep the Anthropic SDK; add base URL + key per provider, a model list with prices and feature flags, drop betas/compaction/fallbacks/`cache_control`, write "ERROR:" into tool result text, cache-write price = input price. **Limit:** for DeepSeek this is its own servers in China — test sites only, never customer code.

### 6.3 Option 2: OpenAI-compatible adapter (medium, ~2.5–4 weeks total)
Covers OpenRouter, Together, Fireworks, DeepInfra, Vertex, OpenAI (and Gemini's compatible endpoint, with limits). Translate both ways: tool schemas (`input_schema` → `parameters`, strict mode, Gemini's JSON-schema subset), `tool_use` ↔ `tool_calls`, images in tool results moved to a following user message, reasoning kept between tool calls, streamed tool-call pieces joined, stop reasons and usage mapped, retries on 429/5xx, no server-side compaction (use short step sessions). Adapter 6–10 days, model list/prices/Usage 2–3 days, cascade logic in `cloud/src/steps/plan.ts` + `manifest.json` 3–5 days. Native Gemini adapter +4–6 days if needed.

### 6.4 Shortcuts
Vercel AI SDK (adapter work ~3–5 days, Anthropic betas need provider options) or a LiteLLM proxy (Anthropic-format endpoint in front of other providers; one more service to run).

### 6.5 Direct or OpenRouter?
OpenRouter: one key and adapter, host fallback, sticky hosts for warm cache, zero-retention/no-training filters, no token markup; but a 5.5% credit fee (BYOK free to $25k/month, then 5%), one more company in the data path, host compression differences (pin hosts), varying cache rules. **Recommendation:** OpenRouter for the test (pinned hosts, ZDR required, training excluded); in production, OpenRouter with our own keys or direct for the one or two winners.

---

## 7. Risks
- **Privacy:** customer code only to providers that don't train and keep little or nothing (paid Google, OpenAI, Anthropic, US ZDR hosts). Never Gemini free tier. No DeepSeek/Moonshot/Alibaba direct for customer code. List every AI provider in the privacy policy and data-processor list. Offer a "US/EU models only" setting. Scan zips for secret keys before any model sees them.
- **Reliability:** launch capacity errors, concurrency caps; automatic fallback with Claude last.
- **Price/model changes:** Google price doubling Dec 2026 – Jan 2027; DeepSeek served V4.1 under the old `deepseek-v4-flash` name. Pin dated model names; re-test on change.
- **Hidden cost from long answers:** watch cost per finished page.
- **Legal:** provider terms forbid training competing models on outputs; fine as long as we never do that.
- **Maintenance:** a second code path, per-model prompt tuning, more tests.

---

## 8. Test plan

### 8.1 Order of work
1. Ship REPORT.md fixes (short step sessions, smaller tool outputs, price bugs).
2. Test a **Haiku-first cascade** — recipe change only, no engine work.
3. Add Anthropic-format provider support (3–5 days); test **DeepSeek V4.1 Flash** on our own test sites only.
4. Only if DeepSeek Flash passes ~7 points more pages than Haiku: build the OpenRouter adapter; test **GPT-6.1 Terra**, **Gemini 4 Hydrogen**, and **Gemini 4 Neon** (fix rounds only, vs Opus 5.5 medium). Move DeepSeek Flash to US ZDR hosts for production.

### 8.2 Candidates
Haiku 5.5 high (control), DeepSeek V4.1 Flash, GPT-6.1 Terra, Gemini 4 Hydrogen, Gemini 4 Neon (fix rounds only); Muse Ember in reserve.

### 8.3 Sites and method
site-1-store (7 pages), site-2-clinic (9), site-3-studio (7) = 23 pages; Eco Eli (17) for the winner only. Save each site's state after header/footer so only the page step changes. 2 runs per setup.

### 8.4 Measure
Match score (first pass and final), finished pages, redo rate, **cost per finished page (redos included)**, time per page, fix rounds per page, broken tool calls per 100, loops (same call 3+ times), Liquid/schema errors, blind human score of 3 random pages per site. **Keep a model only if** cost per finished page goes down, the final score is within 2 points of Sonnet, and the human score is no more than 0.5 lower.

### 8.5 Budget (estimate)

| Item | Cost |
|---|---|
| Sonnet control, 2 runs | ~$28 |
| Haiku-first, 2 runs | ~$13 |
| DeepSeek Flash first, 2 runs | ~$13 |
| Terra, 2 runs | ~$19 |
| Hydrogen, 2 runs | ~$28 |
| Page checks, all setups | ~$16 |
| Fix rounds: Neon vs Opus, 12 pages | ~$53 |
| Judge test, 46 page pairs | ~$3 |
| One-time setup | ~$8 |
| Contingency (40%) + OpenRouter fee | ~$75 |
| **Total** | **~$250–300** |

Eco Eli confirmation for the winner: +~$30. **Lean version:** Sonnet, Haiku-first, DeepSeek-first on site-1 and site-2, 2 runs each: **~$70**. All runs need the owner's go-ahead and a development store; every call must show on the Usage page.

---

## Sources

**Prices and models:** [Gemini API pricing](https://aistudio.google.com/docs/pricing) (read 2026-11-29); [Gemini API terms](https://aistudio.google.com/docs/terms) (eff. 2026-03-23); [New Google AI models, Oct–Nov 2026](https://dev.to/yardphantom/new-google-ai-models-oct-nov-2026-guide-2ie2); [DeepSeek pricing](https://api-docs.deepseek.com/quick_start/pricing); [DeepSeek Anthropic API](https://api-docs.deepseek.com/guides/anthropic_api); [DeepSeek privacy policy](https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html) (2026-02-10); [OpenRouter models API](https://openrouter.ai/api/v1/models); OpenRouter [FAQ](https://openrouter.ai/docs/faq), [prompt caching](https://openrouter.ai/docs/features/prompt-caching), [privacy and logging](https://openrouter.ai/docs/features/privacy-and-logging), [Claude Code integration](https://openrouter.ai/docs/guides/coding-agents/claude-code-integration); [OpenAI: your data](https://developers.openai.com/api/docs/guides/your-data); [Z.ai privacy policy](https://docs.z.ai/legal-agreement/privacy-policy) and [ZCode incident](https://cybermagazine.com/news/how-z-ais-coding-agent-uploaded-user-data-without-consent); [Kimi API data security](https://www.kimi.com/en/help/kimi-api/api-data-security); [MiniMax Anthropic-compatible API](https://platform.minimax.io/docs/api-reference/text-anthropic-api).

**Benchmarks:** [Terminal-Bench](https://www.tbench.ai/leaderboard) (v4.1, to 2026-11-18); Arena (2026-11-23): [WebDev](https://arena.ai/leaderboard/webdev), [Reference-based design](https://arena.ai/leaderboard/code/webdev/reference-based-design), [React](https://arena.ai/leaderboard/code/webdev/react), [Haiku 5.5](https://arena.ai/leaderboard/code/webdev/models/claude-haiku-5.5-high-ffz5); [Artificial Analysis](https://artificialanalysis.ai/leaderboards/models); [Design Arena](https://www.designarena.ai/leaderboard) (2026-11-28); [TechRadar on GLM-5.2](https://techradar.com/pro/chinas-answer-to-claudes-fable-5-comes-top-of-the-html-web-design-contest-as-the-ceo-tells-elon-musk-glm-will-reach-mythos-class-before-q1-2027); [Agent Duel](https://agentduel.com/leaderboard) (2026-11-28); [OpenCode Sonnet 5.5 vs DeepSeek V4.1 Flash](https://opencode.ai/data/compare/anthropic/claude-sonnet-5-5/deepseek/deepseek-v4-1-flash); [SWE-bench Pro](https://labs.scale.com/leaderboard/swe_bench_pro_public) (stale); [BFCL](https://gorilla.cs.berkeley.edu/leaderboard.html) (2026-04-12); [tau-bench](https://taubench.com/); [Aider](https://aider.chat/docs/leaderboards) (stale).

**Reviews and reports:** [Neon reviews roundup](https://enjoy.dev/blog/gemini-4-neon-reviews/); [Flavio Copes: Neon vs Opus 5.5](https://flaviocopes.com/gemini-4-neon/); [MindStudio Neon hands-on](https://www.mindstudio.ai/blog/gemini-4-neon-release); [Ofox: Hydrogen vs Sonnet 5.5 vs Terra](https://ofox.ai/blog/gemini-4-hydrogen-vs-claude-sonnet-5-5-vs-gpt-6-1-terra/); Hacker News, Nov 2026: [50569551](https://news.ycombinator.com/item?id=50569551), [50628526](https://news.ycombinator.com/item?id=50628526), [50675363](https://news.ycombinator.com/item?id=50675363), [50635034](https://news.ycombinator.com/item?id=50635034), [50526246](https://news.ycombinator.com/item?id=50526246), [50660288](https://news.ycombinator.com/item?id=50660288), [50435007](https://news.ycombinator.com/item?id=50435007), [50340082](https://news.ycombinator.com/item?id=50340082), [50613055](https://news.ycombinator.com/item?id=50613055), [50552657](https://news.ycombinator.com/item?id=50552657); [Roo Code PR #9905](https://github.com/RooCodeInc/Roo-Code/pull/9905); [Shopify stricter Liquid parsing](https://community.shopify.dev/t/stricter-liquid-parsing-for-themes-and-theme-app-extensions/28294).

**Mixing models:** [Timeout Cascades (arXiv 2611.24324)](https://arxiv.org/html/2611.24324v1); [SWE-Verifier (arXiv 2610.30284)](https://arxiv.org/abs/2610.30284); [Towards AI on Hydrogen and routers](https://pub.towardsai.net/gemini-4-hydrogen-fixed-the-model-router-your-bill-is-another-fight-2c09a2a04c24) (quoted from search, not opened).

**Code read (no changes):** `engine/src/agent.ts`, `client.ts`, `models.ts`, `cost.ts`, `tools/types.ts`, `tools/index.ts`.

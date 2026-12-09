<!-- Plan for the owner's note of 2026-12-09 (image #148): "user should be given multiple choice for the build cost, like awesome builds will cost with that we are using our best models, and moderate builds will be used by lower models cost less". Plan only: nothing is built. The owner decides. -->

# Build quality tiers: plan

**Goal:** the customer picks how good and how costly a build is, before it starts.

**Status:** plan only. Nothing is built. It needs the owner's OK and a database change (a migration, so it needs the owner's "go" too).

## 1. What exists today

- Every build already has a model tier. The cost meter shows it (`job.ai.tier`: `light`, `standard`, `strongest`).
- The tier is set by the server, not by the customer. Page work uses the build model (`cloneModel`, default Opus). Fix rounds go up to a cap (`fixModel`; Opus on the web). Fix steps pick a model per difference and can step up when one fails (`fix-steps.ts`).
- The chat always uses Sonnet (plan and apply).
- A budget pop-up exists. The customer sets the most a build may spend.
- Credits charged = AI engine cost × markup.

## 2. Real costs so far (one site type, small sample)

| Build | Tier | AI cost | Match | Run time |
|---|---|---|---|---|
| Hearth and Wick, Haiku pages | light | $0.63 | 91% | 17 min |
| Hearth and Wick, DeepSeek pages | light | $1.36 | 67%* | 41 min |
| Hearth and Wick, fix steps test | standard | $2.11 | 98% | 45 min |
| 3d furniture (bigger site) | strongest | $7.80 | 87% | 81 min |

\* Stopped early on purpose, once the cost answer was clear.

- These are all the same small candle shop, except the 3d furniture site. Real prices need the validation tests V1–V11 in `TODO.md` (some are paid; each needs the owner's go-ahead).
- Early sign: the light tier reaches about 90% on a simple site for under $1. The standard tier reached 98% for about $2.

## 3. Proposed tiers

| | Quick | Standard | Best |
|---|---|---|---|
| Page building | Haiku | Sonnet | Opus |
| Planning the site | Sonnet | Sonnet | Opus |
| Fix rounds (cap) | Sonnet | Opus | Opus |
| Fix rounds (max) | 1 | 3 | 5 |
| Chat changes | Sonnet | Sonnet | Sonnet |
| Free check | yes | yes | yes |
| Rough AI cost, small site | ~$1 | ~$2–3 | ~$5–8 |

- **Names:** the owner said "awesome" and "moderate". Plain names read better on a price list: **Quick**, **Standard**, **Best**. The owner picks.
- **Default:** Standard (best match for the money in the tests).
- **The page check is the same in every tier.** It is free and it is what tells the truth about the match.
- **Planning stays on a strong model** even in Quick. A bad plan wastes every later step.

## 4. Price shown to the customer

- Show a range per tier, from real past builds of a similar size ("usually $3–5 in credits for a site this size"). Never a fixed promise: the AI cost depends on the site.
- The budget pop-up keeps working as the hard limit. A tier only picks the models and the default budget.
- Until there is enough data, show the tier's budget ("up to $X") and the real cost after the build.

## 5. Where the choice sits

1. **New build wizard:** one row of three cards before "Start", with the price range and one line each ("Fast and cheap, good for simple sites", "Best value", "Our strongest models, for complex sites").
2. **Rebuild:** the same three cards, with the last choice picked.
3. **Fix differences ▾ menu:** "Fix with the Best models" as an upgrade for one round.
4. **Budget pop-up:** shows the tier and its range.
5. **Desktop app:** the same choice, but no price (the owner's own AI plan pays). It only picks the models.

## 6. Work, file by file (after the OK)

- Database: a `quality` column on factory jobs (`quick` | `standard` | `best`, default `standard`). This is a migration: ask first.
- `server/factory/settings.ts` / `convergence.ts`: pick `cloneModel`, `fixModel` and the number of fix rounds from the job's `quality`.
- `server/factory/fix-steps.ts`: the step-up cap follows the tier.
- Intake route: accept `quality`; refuse unknown values.
- `src/factory/` wizard step, Rebuild dialog, budget pop-up, cost meter label (it already shows the tier).
- Tests: tier → models mapping, default, refusal of unknown values, the wizard shows three cards with real ranges, no "Claude" in the UI.
- Docs: `docs/UI_CONTEXT.md`, `docs/HOSTED.md` settings table, `TODO.md`, `docs/PROJECT-LOG.md`.

## 7. Questions for the owner

1. **Names:** Quick / Standard / Best? (Recommended.) Or the owner's own words?
2. **Models per tier:** the table in section 3? (Recommended.)
3. **Price:** show a range from past builds and keep the budget as the hard limit? (Recommended.) Or a fixed price per tier (Manasites then carries the risk of an expensive site)?
4. **Validation first:** run a few paid test builds (one per tier, same site, about $10 in total) before the price list goes public? (Recommended.)

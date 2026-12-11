# Real web-app build costs (read 2026-12-10, server, read-only)

Source: `factory_jobs` (status, workspace), each build's `factory/steps/progress.json` (page steps),
the build folder (source files), and `/var/lib/vibeport-app/builds/.factory/ai-usage.jsonl`
(AI cost per call, fields: at, job, jobName, kind, model, purpose, step, session, input, output,
cacheRead, cacheWrite, usd). Amounts are **AI cost in USD**. The customer pays credits =
AI cost × markup (`CLOUD_CREDIT_MARKUP`, default 2). Checks use no AI.

Notes:
- "pages" = page steps in the build plan (planned, done). "None" = an old one-session build
  (before step builds, early Dec), so no per-step split.
- Source files / KB = .tsx .jsx .ts .js .vue .html .css in the build folder (not node_modules, not
  the theme). "libs" = imports seen of three, framer-motion, gsap, lottie.
- Several builds are the owner's test builds of the same site (Hearth and Wick × 6, 3D furniture × 2,
  Omari × 3, Warriors Council × 3). "Hearth and Wick (Haiku…)" and "(DeepS…)" used other AI models.

## 1. Per build

| Build | Status | Pages (done) | Src files | Src KB | Libs | AI total $ | AI $ per page |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Eco Eli | blocked (budget $5) | old | 115 | 605 | | 4.72 | - |
| Hearth and Wick (before) | canceled | old | 24 | 53 | | 1.68 | - |
| Hearth and Wick (after) | failed | 6 (6) | 24 | 50 | | 1.85 | 0.31 |
| 3d furniture | paused | 10 (10) | 124 | 687 | framer-motion, gsap, three | 19.49 | 1.95 |
| cinamtic flight | converged | 14 (14) | 85 | 326 | | 13.02 | 0.93 |
| Hearth and Wick (fix s…) | converged | 6 (6) | 24 | 49 | | 2.11 | 0.35 |
| 3d furniture (fresh test) | exhausted | 10 (10) | 124 | 687 | framer-motion, gsap, three | 7.80 | 0.78 |
| Hearth and Wick (DeepSeek) | checked | 6 (1) | 24 | 50 | | 1.36 | 0.23 |
| Hearth and Wick (Haiku) | canceled | 6 (6) | 24 | 49 | | 0.76 | 0.13 |
| Omari Rose | converged | 7 (7) | 96 | 529 | | 4.09 | 0.58 |
| omari | exhausted | 7 (7) | 96 | 529 | | 5.01 | 0.72 |
| WC | converged | 46 (46) | 100 | 441 | framer-motion | 12.13 | 0.26 |
| Omari` | canceled | 7 (7) | 97 | 537 | | 3.52 | 0.50 |
| Warriors Council | canceled | 16 (16) | 337 | 10232 | framer-motion, gsap | 8.35 | 0.52 |
| WC1 | blocked (store password) | 16 (16) | 337 | 10233 | framer-motion, gsap | 4.84 | 0.30 |

## 2. AI cost by step type ($)

Step types: preflight (getting ready), inventory (planning the pages), bootstrap (setting up the
theme), store-setup, page (one per page), final, fix (fix rounds after a check), build (old
one-session builds), chat.

| Build | page | fix | bootstrap | inventory | store-setup | preflight | final | old build |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Eco Eli | | | | | | | | 4.72 |
| Hearth and Wick (before) | | | | | | | | 1.68 |
| Hearth and Wick (after) | | | | | | | | 1.85 |
| 3d furniture | | 11.65 | | | | | | 7.83 |
| cinamtic flight | | 4.35 | | | | | | 8.67 |
| Hearth and Wick (fix s…) | | 0.40 | | | | | | 1.71 |
| 3d furniture (fresh test) | 5.04 | 2.14 | 0.25 | 0.18 | 0.11 | 0.07 | 0.01 | |
| Hearth and Wick (DeepSeek) | 0.78 | | 0.31 | 0.11 | 0.11 | 0.05 | | |
| Hearth and Wick (Haiku) | 0.14 | | 0.21 | 0.11 | 0.11 | 0.07 | 0.00 | |
| Omari Rose | 2.93 | | 0.38 | 0.34 | 0.29 | 0.14 | 0.01 | |
| omari | 2.96 | 1.15 | 0.39 | 0.28 | 0.16 | 0.07 | 0.01 | |
| WC | 10.76 | | 0.59 | 0.35 | 0.23 | 0.18 | 0.02 | |
| Omari` | 2.49 | | 0.42 | 0.29 | 0.24 | 0.07 | 0.01 | |
| Warriors Council | 5.66 | 1.63 | 0.35 | 0.24 | 0.22 | 0.24 | 0.01 | |
| WC1 | 3.94 | | 0.31 | 0.32 | 0.16 | 0.09 | 0.02 | |

## 3. What the data says (first read, by Claude Opus)

- Fixed part per step build (preflight + inventory + bootstrap + store-setup + final): about
  $0.6–$1.4 AI, mean about $1.0.
- Page steps: about $0.23–$0.50 AI per page. The 46-page site (WC) was cheapest per page (pages
  share designs); the 3D site was the most expensive (three.js, GSAP).
- Fix rounds are the wild card: $0 to $11.65 AI per build. On the old 3D build they cost more than
  the build itself.
- The same site run again: Omari pages $2.49 / $2.93 / $2.96 (steady); Warriors Council pages $5.66
  vs WC1 $3.94.
- Today's estimate (`server/hosted/quote.ts`): pages × $0.30–$0.78 AI × markup, no fixed part, no
  shared-design or heavy-tech factor. For WC (46 pages) it says $28–$72 credits; real ≈ $24.

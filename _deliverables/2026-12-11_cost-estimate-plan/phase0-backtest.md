# Cost estimate — Phase 0 results (2026-12-11)

Read-only check of the plan (`PLAN.md`, D1) on the real web builds on the server. No AI calls, no
builds started. The scan ran on the server's copies of each build's source and was removed after.

## What was measured

- **Builds:** 16 web builds on the server. 9 finished builds on 5 different sites have a complete
  cost record (used for the backtest).
- **Scan speed:** 13 to 81 ms per site.
- **Page steps:** 86 page steps on the Sonnet model, with their real AI cost.

## Page counts: the scan vs the plan

- After the "pages from data" fix, the scan and the plan agree on 6 of 7 sites (one is 47 vs 46).
- **Warriors Council / WC1:** the scan finds 8 pages, the plan 16. The plan uses Shopify-style pages
  (`/pages/about`). Only the estimate after planning can catch this case.

## What predicts the cost of one page step

| Signal | Correlation (r) |
| --- | --- |
| Plan bands | 0.56 |
| Code size (KB) | 0.20 |
| Sections found by the scan | −0.22 |

- One page step costs about $0.092 + $0.032 × bands (AI).
- Mean per page step: 3D site $0.50, Omari $0.52, WC $0.23, Warriors $0.27.
- Conclusion: the plan's band count is the best single signal. At upload, only page count and page
  size are known, so the upload estimate is wider.

## Backtest: the build part of the cost (9 builds, 5 sites)

Each formula was tested on sites it was not fitted on ("unseen sites").

| Formula | Mean error | Notes |
| --- | --- | --- |
| Today: pages × $0.54 | 38% | |
| Plan's fixed formula | 27% | |
| Fitted code-size formula | 57% | unseen sites |
| A1 | 62% | unseen sites |
| A2, capped sections | 41% | unseen sites |
| **A3, chosen** (per-page size rate, data pages small) | **22%** | median 14%; worst −60% (Warriors) |
| **After planning** | **16%** | unseen sites; worst 26%; no bias |

- After-planning fit on all 9 builds: fixed $1.25 + $0.042 per band (AI).
- **"At most" at upload (× 1.6):** covers 7 of 9 builds. The two Warriors builds are above it (2.49×
  and 1.79×), because the scan found half of the pages.
- **After planning:** real ÷ estimate is at most 1.65, fix rounds included.

## What this means

- The upload estimate is a fair guide ("about", 22% mean error), but its "at most" misses sites whose
  pages the scan can't see. That is why the build asks once after planning when the site is bigger
  than counted (only with "Budget from the estimate" on).
- After planning, the estimate is close (16%). The live "to go" line uses that estimate and corrects
  itself with the build's own page costs.
- With few sites, the numbers are rough. From 5 finished sites the estimate corrects "about" by
  itself; from 9 sites it sets "at most" at the 90% level (Admin → Settings → Cost estimate).

## Formula version

`e1-2026-12-11` (`server/hosted/estimate.ts`). Each log line carries this version, so later changes
can be compared.

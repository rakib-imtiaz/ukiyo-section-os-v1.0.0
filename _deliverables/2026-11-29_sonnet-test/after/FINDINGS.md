# Hearth and Wick (after): findings log

Same 7-page test store as "before", on the new code (web app `20261128-215602-f3f4e13`: short step sessions, check fix, price fix, smaller tool output). Claude Sonnet 5.5, theme-zip delivery. Times are UTC, newest first.

## Findings

- **22:48 — First valid match score: 88.1%, 59 differences left** (free Run check, no AI cost). Goal is 92%. Status "checked". Part of the 59 is noise: related-product order and BDT prices.

- **22:41 — Check fix verified on the real store.** After the second deploy, "Run check" (check only, no AI; "Upload & check" first sent 3 newer files to the build store's draft theme) compared the right pages for the first time: `/: 4/4 matched, 0 missing, 0 extra`, `/about: 3/3 matched` (the old check had About at 0/3 against the home page). The panel shows the live stage ("Round 1: Comparing sections") from `qa/state/check-progress.json`. The full score is in the build panel when the round ends.
- **22:35 — Stopped by Claude** (same reason as "before": the deployed check fix did not reach the two check scripts, so round 1 compared every page with the home page again and a fix round would pay for invalid fixes). Copy totals: 17 sessions, 135 AI calls, 8.6 min, **$1.85**: preflight $0.10, inventory $0.13, bootstrap $0.32, store setup $0.11, 6 page steps $0.82, 6 verify steps $0.37, final (Haiku) $0.01.
- **22:35 — The verify steps could not open the store** ("Password-gated; need the password", "the preview URL redirected (302)…"). So they marked pages passed or `needs_manual_review` from the source only. That's $0.37 of 6 sessions with no real check. The step prompts need the storefront password, or a capture helper that handles it.
- **22:35 — Theme preview failed early: "missing one of these required files: layout/theme.liquid, config/…"** The bootstrap step did not push a complete theme skeleton before the page steps, and `config/settings_schema.json` was refused (422 "theme_info must con…"). The page steps had to repair shared files, so two sessions worked on the same files.
- **22:35 — The product page step wrote product-specific sections** (`haw-product-cedar-and-smoke-main.liquid`) for the shared `templates/product.json`. The product template must be generic, for all 10 products.
- **22:35 — Same push-order 422s and `env ONLY=…` refusals as "before"** (fixed by agent B locally, not deployed yet).
- **22:35 — The step plan reports 6 pages** (Not Found left out), and the panel shows "17 steps (17 done)". The counters worked.
- **22:08 — The refused start left a "Draft · Not started" card** ("This build needs $37.21 of credits…") next to the real build. A failed start should not leave a second card, or it should say "Couldn't start — Retry".
- **22:08 — The new step plan is live:** the card reads "Getting ready (0 of 5 steps done)".
- **22:05 — Start refused: "This build needs $37.21 of credits and $37.21 is free".** When the free credit is exactly the budget (Budget per build $40 is clamped to the $37.21 free), the start check still refuses: an off-by-a-cent or "greater than" check. Workaround for this test: Budget per build lowered to $30. Fix in billing (`server/hosted/billing.ts` / the start check): allow equal, and compare in whole cents.

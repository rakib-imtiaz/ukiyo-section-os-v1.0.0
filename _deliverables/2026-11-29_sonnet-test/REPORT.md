# Sonnet test: one long session vs short step sessions

Date: 2026-11-29. Site: the 7-page test store Hearth & Wick (Home, Shop, Product with 10 products, About, FAQ, Contact, Not Found), served at `site1.179-197-243-215.sslip.io`. Model: Claude Sonnet 5.5 (the final step on Haiku 5.5). Delivery: theme zip, build stores `manasites-build-2` / `-3`. Evidence: `before/` and `after/` (FINDINGS.md, frames.jsonl, raw AI logs, usage lines, screenshots).

## Result in one line

On a small site, short sessions cost **31% more** ($1.85 vs $1.41) for the same time. One long session is cheaper on small sites. It ran out of money on the 17-page Eco Eli ($4.72, 0 pages), so the best rule is a **hybrid**: one session for small sites, step sessions for big ones.

## The copy step, side by side

| | Before | After |
| --- | --- | --- |
| Setup | 1 long session | 17 step sessions |
| AI calls | 32 | 135 |
| Time | 8.7 min | 8.6 min |
| Output tokens | 81k | 92k |
| Cache reads | 2.65M | 2.14M |
| Cache writes | 134k | 321k |
| Cost (correct prices) | **$1.41** | **$1.85** |
| Pages written | 7 | 6 (+ Not Found skipped) |

"Before" was metered at $1.68 with the old, wrong Sonnet cache price ($0.20). $1.41 is the same tokens at the correct $0.10.

## Where the "after" money went

| Step | Sessions | Cost |
| --- | --- | --- |
| Preflight | 1 | $0.10 |
| Inventory | 1 | $0.13 |
| Bootstrap | 1 | $0.32 |
| Store setup | 1 | $0.11 |
| Pages | 6 | $0.82 |
| Verify | 6 | $0.37 |
| Final (Haiku) | 1 | $0.01 |

## Why the short sessions cost more here

- **Every session starts cold.** It writes its prompt and the files it reads to the cache again, so cache writes went from 134k to 321k. On a small site, the long session's history never grew big enough to hurt: about 83k tokens re-read per call.
- **The verify sessions bought nothing.** They could not get past the store password, so they reviewed the source code only. That's $0.37 for nothing.
- **Shared files were repaired twice.** The bootstrap step left the theme incomplete (no layout/config the preview accepts), so page steps fixed shared files too.

## Why the long session still loses on big sites

Eco Eli (17 pages, real customer site): one long session made 106 calls in 19 min and spent $4.72 with no page finished, then hit its cap. The history re-read on every call grows with the site.

## What to do (in order)

1. **Hybrid plan:** one session for sites of up to about 8 pages; step sessions above that. Measure the break-even on a medium site (9–17 pages).
2. **Merge verify into the page step,** or drop it until the check can open password-protected stores. The match check (no AI) already compares every page.
3. **Bootstrap must push a complete skeleton** (layout, config, settings schema) before any page step; product pages use one generic template.
4. **The deployed fixes** (push order, `env` prefix, password in both check scripts) cut repeat turns in both setups.
5. **Then run the check on the "after" build** (no AI cost) to get the first valid match score, and run a medium-size site to set the hybrid threshold.

## The match check

**First valid score (after the fix, free re-check, 22:48 UTC): 88.1% match, 59 differences left.** The goal is 92%. This is the "after" build, with no fix round. Many of the 59 differences are noise (related-product order, BDT "Tk" prices), so the real gap is smaller.

Before the fix: neither build had a valid match score. Both checks compared every page with Shopify's home page: after the store password, Shopify lands on home, and the check scripts never re-opened the page. Agent B fixed both scripts and added tests (local). Once deployed, "Run check" on the stopped "after" build gives the first real score at no AI cost.

# Interaction verification — iteration 2

React (truth): https://egypteclipse.kimi.page
Shopify (clone): https://manasites-build-2.myshopify.com

> Scoring note: parity = tested-equivalent / tested-total. Commerce/destructive controls
> (add-to-cart, buy, checkout, subscribe, form submits) are never clicked — they are verified
> statically ("Static" column) and count as tested. Header/footer controls are clicked once and
> the result is reused on every page ("Reused"); pages that share a template reuse the first
> page's results and click at most 3 controls of their own. Controls not clicked are
> untested and EXCLUDED from the score (reported as coverage_gap).

**Interaction parity: 100.0%** (260/260 tested elements behave the same; 2 untested, excluded)

| Route | Elements (R) | Tested | Same | Static | Missing | Different | Clicked | Reused | Untested | Seconds |
|---|---|---|---|---|---|---|---|---|---|---|
| / | 53 | 51 | 51 | 0 | 0 | 0 | 15 | 0 | 2 | 478 |
| /contact | 32 | 32 | 32 | 0 | 0 | 0 | 4 | 1 | 0 | 36 |
| /faq | 32 | 32 | 32 | 0 | 0 | 0 | 7 | 1 | 0 | 57 |
| /giveaway-rules | 29 | 29 | 29 | 0 | 0 | 0 | 4 | 1 | 0 | 33 |
| /pathways | 29 | 29 | 29 | 0 | 0 | 0 | 4 | 1 | 0 | 31 |
| /pathways/gathering | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 7 |
| /pathways/giza | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 7 |
| /pathways/lions-gate | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 5 |
| /pathways/marsam | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 5 |
| /pathways/nile-cruise | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6 |
| /pathways/omda | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 7 |
| /terms-and-conditions | 29 | 29 | 29 | 0 | 0 | 0 | 4 | 1 | 0 | 35 |
| /totality | 29 | 29 | 29 | 0 | 0 | 0 | 4 | 1 | 0 | 34 |
| /trilogy | 29 | 29 | 29 | 0 | 0 | 0 | 4 | 1 | 0 | 33 |

## Behavioral differences (0)


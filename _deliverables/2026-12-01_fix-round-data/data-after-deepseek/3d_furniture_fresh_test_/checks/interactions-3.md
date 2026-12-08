# Interaction verification — iteration 3

React (truth): https://zapjjhodwyqyk.kimi.page
Shopify (clone): https://manasites-build-1.myshopify.com

> Scoring note: parity = tested-equivalent / tested-total. Commerce/destructive controls
> (add-to-cart, buy, checkout, subscribe, form submits) are never clicked — they are verified
> statically ("Static" column) and count as tested. Header/footer controls are clicked once and
> the result is reused on every page ("Reused"); pages that share a template reuse the first
> page's results and click at most 3 controls of their own. Controls not clicked are
> untested and EXCLUDED from the score (reported as coverage_gap).

**Interaction parity: 73.7%** (14/19 tested elements behave the same; 61 untested, excluded)

| Route | Elements (R) | Tested | Same | Static | Missing | Different | Clicked | Reused | Untested | Seconds |
|---|---|---|---|---|---|---|---|---|---|---|
| / | 54 | 6 | 2 | 2 | 4 | 0 | 15 | 0 | 48 | 344 |
| /about | 32 | 13 | 12 | 2 | 0 | 1 | 12 | 13 | 13 | - |
| /collection | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /custom-furniture | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /dog-kennels | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /journal | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /kitchen | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /seating | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /storage | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /tables | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /woodsmiths | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |

## Behavioral differences (5)

- **[missing_interaction]** `/` Missing on Shopify: button "Explore the collection" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Watch the room take shape" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "S01 Slab Bench · $1,450" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Explore Bedroom, 3 pieces" (main)
  Interactive element absent from the clone.
- **[interaction_target]** `/about` "About" behaves differently — on every page
  React: no visible effect · Shopify: opens overlay/modal

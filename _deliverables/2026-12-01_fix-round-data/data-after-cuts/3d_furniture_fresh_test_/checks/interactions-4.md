# Interaction verification — iteration 4

React (truth): https://zapjjhodwyqyk.kimi.page
Shopify (clone): https://manasites-build-1.myshopify.com

> Scoring note: parity = tested-equivalent / tested-total. Commerce/destructive controls
> (add-to-cart, buy, checkout, subscribe, form submits) are never clicked — they are verified
> statically ("Static" column) and count as tested. Header/footer controls are clicked once and
> the result is reused on every page ("Reused"); pages that share a template reuse the first
> page's results and click at most 3 controls of their own. Controls not clicked are
> untested and EXCLUDED from the score (reported as coverage_gap).

**Interaction parity: 53.8%** (14/26 tested elements behave the same; 56 untested, excluded)

| Route | Elements (R) | Tested | Same | Static | Missing | Different | Clicked | Reused | Untested | Seconds |
|---|---|---|---|---|---|---|---|---|---|---|
| / | 56 | 13 | 2 | 2 | 11 | 0 | 13 | 0 | 43 | 289 |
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

## Behavioral differences (12)

- **[missing_interaction]** `/` Missing on Shopify: button "View T01 Dining Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "View S01 Slab Bench" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "View ST02 Sideboard" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "View ST01 Wall Shelving" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "View T06 Coffee Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "View T05 Sofa Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Explore the collection" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Watch the room take shape" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "T06 Coffee Table · $3,100" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "T05 Sofa Table · $1,400" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Explore Bedroom, 3 pieces" (main)
  Interactive element absent from the clone.
- **[interaction_target]** `/about` "About" behaves differently — on every page
  React: no visible effect · Shopify: opens overlay/modal

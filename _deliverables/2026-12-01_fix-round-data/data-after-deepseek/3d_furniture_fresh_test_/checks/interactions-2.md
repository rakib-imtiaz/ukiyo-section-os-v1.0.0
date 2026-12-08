# Interaction verification — iteration 2

React (truth): https://zapjjhodwyqyk.kimi.page
Shopify (clone): https://manasites-build-1.myshopify.com

> Scoring note: parity = tested-equivalent / tested-total. Commerce/destructive controls
> (add-to-cart, buy, checkout, subscribe, form submits) are never clicked — they are verified
> statically ("Static" column) and count as tested. Header/footer controls are clicked once and
> the result is reused on every page ("Reused"); pages that share a template reuse the first
> page's results and click at most 3 controls of their own. Controls not clicked are
> untested and EXCLUDED from the score (reported as coverage_gap).

**Interaction parity: 83.6%** (153/183 tested elements behave the same; 134 untested, excluded)

| Route | Elements (R) | Tested | Same | Static | Missing | Different | Clicked | Reused | Untested | Seconds |
|---|---|---|---|---|---|---|---|---|---|---|
| / | 55 | 12 | 2 | 2 | 10 | 0 | 13 | 0 | 43 | 292 |
| /about | 32 | 13 | 12 | 2 | 0 | 1 | 12 | 13 | 13 | - |
| /collection | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /custom-furniture | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /dog-kennels | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /journal | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /kitchen | 47 | 28 | 27 | 2 | 0 | 1 | 15 | 22 | 19 | 104 |
| /seating | 41 | 29 | 26 | 3 | 2 | 1 | 13 | 21 | 12 | 91 |
| /storage | 51 | 35 | 28 | 2 | 6 | 1 | 9 | 28 | 16 | 70 |
| /tables | 59 | 40 | 33 | 2 | 6 | 1 | 15 | 27 | 19 | 110 |
| /woodsmiths | 38 | 26 | 25 | 3 | 0 | 1 | 8 | 27 | 12 | 57 |

## Behavioral differences (25)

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
- **[missing_interaction]** `/` Missing on Shopify: button "S01 Slab Bench · $1,450" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Explore Seating, 2 pieces" (main)
  Interactive element absent from the clone.
- **[interaction_target]** `/about` "About" behaves differently — on every page
  React: no visible effect · Shopify: opens overlay/modal
- **[missing_interaction]** `/seating` Missing on Shopify: button "Favorite S01 Slab Bench" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Quick add S01 Slab Bench to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: div "Quick view ST03 Bookshelf" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Favorite ST03 Bookshelf" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Quick add ST03 Bookshelf to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Quick add ST04 Golf Bag Storage to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Favorite ST05 Coat Rack" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Quick add ST05 Coat Rack to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: div "Quick view T08 Trestle Dining Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Favorite T08 Trestle Dining Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Quick add T08 Trestle Dining Table to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: div "Quick view T09 Low Coffee Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Favorite T09 Low Coffee Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Quick add T09 Low Coffee Table to bag" (main)
  Interactive element absent from the clone.

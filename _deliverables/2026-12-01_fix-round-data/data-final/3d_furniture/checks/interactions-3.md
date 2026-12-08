# Interaction verification — iteration 3

React (truth): https://zapjjhodwyqyk.kimi.page
Shopify (clone): https://manasites-build-1.myshopify.com

> Scoring note: parity = tested-equivalent / tested-total. Commerce/destructive controls
> (add-to-cart, buy, checkout, subscribe, form submits) are never clicked — they are verified
> statically ("Static" column) and count as tested. Header/footer controls are clicked once and
> the result is reused on every page ("Reused"); pages that share a template reuse the first
> page's results and click at most 3 controls of their own. Controls not clicked are
> untested and EXCLUDED from the score (reported as coverage_gap).

**Interaction parity: 50.9%** (54/106 tested elements behave the same; 244 untested, excluded)

| Route | Elements (R) | Tested | Same | Static | Missing | Different | Clicked | Reused | Untested | Seconds |
|---|---|---|---|---|---|---|---|---|---|---|
| / | 50 | 3 | 2 | 2 | 1 | 0 | 15 | 0 | 47 | 327 |
| /about | 32 | 17 | 14 | 2 | 0 | 3 | 15 | 13 | 15 | 187 |
| /collection | 75 | 22 | 13 | 2 | 6 | 3 | 9 | 22 | 53 | 67 |
| /custom-furniture | 99 | 30 | 11 | 3 | 16 | 3 | 13 | 24 | 69 | 198 |
| /dog-kennels | 70 | 33 | 14 | 2 | 16 | 3 | 15 | 26 | 37 | 149 |
| /journal | 65 | 1 | 0 | 0 | 1 | 0 | 11 | 13 | 23 | - |
| /kitchen | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /seating | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /storage | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /tables | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /woodsmiths | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |

## Behavioral differences (43)

- **[missing_interaction]** `/` Missing on Shopify: button "S01 Slab Bench · $1,450" (main)
  Interactive element absent from the clone.
- **[interaction_target]** `/about` "About" behaves differently — on every page
  React: no visible effect · Shopify: opens overlay/modal
- **[interaction_target]** `/about` "Journal" behaves differently — on every page
  React: navigates to /#/ · Shopify: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi
- **[interaction_target]** `/about` "Showroom, Grass Valley" behaves differently — on every page
  React: no visible effect · Shopify: opens overlay/modal
- **[missing_interaction]** `/collection` Missing on Shopify: button "01Tables9 pieces" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "02Seating2 pieces" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "03Storage5 pieces" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "04Kitchen4 pieces" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "05Bedroom3 pieces" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "07Custom FurnitureConfigured to you" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Mirrors" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Farmhouse Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Upright table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Low slab table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Legacy S-curved base" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Waterfall" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Close quick view" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Spray Finish (Standard)" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Rubio Monocoat with Ceramic Coating" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Decrease quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Increase quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Add to bag, $8,000" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Construction" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Care" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Close quick view" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "White Oak" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Black Walnut" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Smoked Oak" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Hard Maple" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "American Cherry" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Pale Ash" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Spray Finish (Standard)" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Rubio Monocoat with Ceramic Coating" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Decrease quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Increase quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Add to bag, $8,000" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Construction" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Care" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/journal` Missing on Shopify: button "T01 Dining Table · $8,000" (main)
  Interactive element absent from the clone.

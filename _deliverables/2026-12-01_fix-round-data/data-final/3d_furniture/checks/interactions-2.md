# Interaction verification — iteration 2

React (truth): https://zapjjhodwyqyk.kimi.page
Shopify (clone): https://manasites-build-1.myshopify.com

> Scoring note: parity = tested-equivalent / tested-total. Commerce/destructive controls
> (add-to-cart, buy, checkout, subscribe, form submits) are never clicked — they are verified
> statically ("Static" column) and count as tested. Header/footer controls are clicked once and
> the result is reused on every page ("Reused"); pages that share a template reuse the first
> page's results and click at most 3 controls of their own. Controls not clicked are
> untested and EXCLUDED from the score (reported as coverage_gap).

**Interaction parity: 23.0%** (124/539 tested elements behave the same; 108 untested, excluded)

| Route | Elements (R) | Tested | Same | Static | Missing | Different | Clicked | Reused | Untested | Seconds |
|---|---|---|---|---|---|---|---|---|---|---|
| / | 55 | 23 | 2 | 2 | 8 | 13 | 13 | 0 | 32 | 428 |
| /about | 32 | 30 | 14 | 2 | 0 | 16 | 15 | 13 | 2 | 299 |
| /collection | 75 | 59 | 13 | 2 | 30 | 16 | 3 | 22 | 16 | 22 |
| /custom-furniture | 99 | 56 | 11 | 3 | 16 | 29 | 13 | 24 | 43 | 213 |
| /dog-kennels | 70 | 61 | 14 | 2 | 28 | 19 | 3 | 26 | 9 | 39 |
| /journal | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /kitchen | 63 | 61 | 14 | 2 | 23 | 24 | 8 | 26 | 2 | 69 |
| /seating | 57 | 57 | 15 | 3 | 21 | 21 | 5 | 26 | 0 | 43 |
| /storage | 67 | 63 | 14 | 2 | 31 | 18 | 0 | 28 | 4 | 5 |
| /tables | 75 | 75 | 14 | 2 | 43 | 18 | 0 | 28 | 0 | 6 |
| /woodsmiths | 54 | 54 | 13 | 3 | 16 | 25 | 7 | 28 | 0 | 59 |

## Behavioral differences (268)

- **[interaction_target]** `/` "Vior Woodworks" behaves differently — on every page
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: opens overlay/modal
- **[interaction_target]** `/` "Tables" behaves differently — on every page
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: navigates to /pages/tables
- **[interaction_target]** `/` "Seating" behaves differently — on every page
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: navigates to /pages/seating
- **[interaction_target]** `/` "Storage" behaves differently — on every page
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: navigates to /pages/storage
- **[interaction_target]** `/` "Kitchen" behaves differently — on every page
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: navigates to /pages/kitchen
- **[interaction_target]** `/` "Collection" behaves differently — on every page
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: navigates to /pages/collection
- **[interaction_target]** `/` "Kennels" behaves differently — on every page
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: navigates to /pages/dog-kennels
- **[interaction_target]** `/` "Custom Furniture" behaves differently — on every page
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: navigates to /pages/custom-furniture
- **[interaction_target]** `/` "Woodsmiths" behaves differently — on every page
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: navigates to /pages/woodsmiths
- **[interaction_target]** `/` "About" behaves differently — on every page
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: navigates to /pages/about
- **[interaction_target]** `/` "Search the collection" behaves differently — on every page
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: navigates to /search
- **[interaction_target]** `/` "Collection" behaves differently — on every page
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: navigates to /pages/collection
- **[interaction_target]** `/` "Shopping bag, 0 items" behaves differently — on every page
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: navigates to /cart
  Shopify console errors: Failed to load resource: the server responded with a status of 404 ()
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
- **[missing_interaction]** `/` Missing on Shopify: button "S01 Slab Bench · $1,450" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Explore Seating, 2 pieces" (main)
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
- **[missing_interaction]** `/collection` Missing on Shopify: button "Favorite T01 Dining Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Quick add T01 Dining Table to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: div "Quick view T08 Trestle Dining Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Favorite T08 Trestle Dining Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Quick add T08 Trestle Dining Table to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: div "Quick view T09 Low Coffee Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Favorite T09 Low Coffee Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Quick add T09 Low Coffee Table to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Favorite S01 Slab Bench" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Quick add S01 Slab Bench to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Favorite K01 Slab Cutting Board Set" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Quick add K01 Slab Cutting Board Set to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Favorite K02 Magnetic Knife Holder" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Quick add K02 Magnetic Knife Holder to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Favorite K03 Coffee Pour-Over Stand" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Quick add K03 Coffee Pour-Over Stand to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Favorite K04 Kitchen Island Top" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Favorite BD01 Floating Bed Frame" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: div "Quick view BD02 Nightstand" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Favorite BD02 Nightstand" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Quick add BD02 Nightstand to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: div "Quick view BD03 Live Edge Mirror" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Favorite BD03 Live Edge Mirror" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Quick add BD03 Live Edge Mirror to bag" (main)
  Interactive element absent from the clone.
- **[interaction_noop]** `/custom-furniture` "Tables" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: no visible effect
- **[interaction_target]** `/custom-furniture` "Shelves" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: mutates DOM (-4 nodes)
- **[interaction_target]** `/custom-furniture` "Cabinet / Storage" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: mutates DOM (-8 nodes)
- **[interaction_target]** `/custom-furniture` "Bed Frames" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: mutates DOM (-16 nodes)
- **[interaction_target]** `/custom-furniture` "Nightstands" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: mutates DOM (-18 nodes)
- **[interaction_target]** `/custom-furniture` "Kitchen" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: mutates DOM (-23 nodes)
- **[interaction_target]** `/custom-furniture` "Golf Stand" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: mutates DOM (-14 nodes)
- **[interaction_target]** `/custom-furniture` "Bookshelves" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: mutates DOM (-13 nodes)
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Mirrors" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Farmhouse Table" (main)
  Interactive element absent from the clone.
- **[interaction_noop]** `/custom-furniture` "Zoom in" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: no visible effect
- **[interaction_noop]** `/custom-furniture` "Zoom out" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: no visible effect
- **[interaction_noop]** `/custom-furniture` "Reset view" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: no visible effect
- **[interaction_noop]** `/custom-furniture` "Show dimensions" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: no visible effect
- **[interaction_target]** `/custom-furniture` "Full screen" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: opens overlay/modal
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
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: div "Quick view K01 Dog Kennel — Small" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Favorite K01 Dog Kennel — Small" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Quick add K01 Dog Kennel — Small to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: div "Quick view K01 Dog Kennel — Medium" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Favorite K01 Dog Kennel — Medium" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Quick add K01 Dog Kennel — Medium to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: div "Quick view K01 Dog Kennel — Large" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Favorite K01 Dog Kennel — Large" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Quick add K01 Dog Kennel — Large to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: div "Quick view K01 Dog Kennel — Extra Large" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Favorite K01 Dog Kennel — Extra Large" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/dog-kennels` Missing on Shopify: button "Quick add K01 Dog Kennel — Extra Large to bag" (main)
  Interactive element absent from the clone.
- **[interaction_noop]** `/dog-kennels` "Chapter 01: Frame" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: no visible effect
- **[interaction_noop]** `/dog-kennels` "Chapter 02: Cabinet" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: no visible effect
- **[interaction_noop]** `/dog-kennels` "Chapter 03: Top" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: no visible effect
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
- **[interaction_target]** `/kitchen` "Quick view K01 Slab Cutting Board Set" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: opens overlay/modal
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Favorite K01 Slab Cutting Board Set" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Quick add K01 Slab Cutting Board Set to bag" (main)
  Interactive element absent from the clone.
- **[interaction_target]** `/kitchen` "Quick view K02 Magnetic Knife Holder" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: opens overlay/modal
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Favorite K02 Magnetic Knife Holder" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Quick add K02 Magnetic Knife Holder to bag" (main)
  Interactive element absent from the clone.
- **[interaction_target]** `/kitchen` "Quick view K03 Coffee Pour-Over Stand" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: opens overlay/modal
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Favorite K03 Coffee Pour-Over Stand" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Quick add K03 Coffee Pour-Over Stand to bag" (main)
  Interactive element absent from the clone.
- **[interaction_target]** `/kitchen` "Quick view K04 Kitchen Island Top" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: opens overlay/modal
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Favorite K04 Kitchen Island Top" (main)
  Interactive element absent from the clone.
- **[interaction_target]** `/kitchen` "Are the cutting boards dishwasher safe?" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: toggles expanded state
- **[interaction_target]** `/kitchen` "How strong is the magnetic knife holder?" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: toggles expanded state
- **[interaction_target]** `/kitchen` "Can I order kitchen cabinets or a backsplash?" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: toggles expanded state
- **[interaction_target]** `/kitchen` "How fast do kitchen pieces ship?" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: toggles expanded state
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Close quick view" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "White Oak" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Black Walnut" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Smoked Oak" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Hard Maple" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "American Cherry" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Pale Ash" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Spray Finish (Standard)" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Rubio Monocoat with Ceramic Coating" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Decrease quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Increase quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Add to bag, $8,000" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Construction" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Care" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: div "Quick view S01 Slab Bench" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Favorite S01 Slab Bench" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Quick add S01 Slab Bench to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: div "Quick view S02 Mudroom Bench Cabinet" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Favorite S02 Mudroom Bench Cabinet" (main)
  Interactive element absent from the clone.
- **[interaction_target]** `/seating` "Why benches only?" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: toggles expanded state
- **[interaction_target]** `/seating` "Can a bench be sized to my table or entry?" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: toggles expanded state
- **[interaction_target]** `/seating` "How does a slab bench stay level?" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: toggles expanded state
- **[interaction_target]** `/seating` "Care & repair" behaves differently — on every page
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: navigates to /pages/collection#faq
- **[interaction_target]** `/seating` "Contact the workshop" behaves differently — on every page
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: navigates to /pages/woodsmiths#apply
- **[missing_interaction]** `/seating` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Close quick view" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "White Oak" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Black Walnut" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Smoked Oak" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Hard Maple" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "American Cherry" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Pale Ash" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Spray Finish (Standard)" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Rubio Monocoat with Ceramic Coating" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Decrease quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Increase quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Add to bag, $8,000" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Construction" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Care" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: div "Quick view ST01 Wall Shelving" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Favorite ST01 Wall Shelving" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Quick add ST01 Wall Shelving to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: div "Quick view ST02 Sideboard" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Favorite ST02 Sideboard" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Quick add ST02 Sideboard to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: div "Quick view ST03 Bookshelf" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Favorite ST03 Bookshelf" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Quick add ST03 Bookshelf to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: div "Quick view ST04 Golf Bag Storage" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Favorite ST04 Golf Bag Storage" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Quick add ST04 Golf Bag Storage to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: div "Quick view ST05 Coat Rack" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Favorite ST05 Coat Rack" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Quick add ST05 Coat Rack to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Close quick view" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "White Oak" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Black Walnut" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Smoked Oak" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Hard Maple" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "American Cherry" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Pale Ash" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Spray Finish (Standard)" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Rubio Monocoat with Ceramic Coating" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Decrease quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Increase quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Add to bag, $8,000" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Construction" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Care" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: div "Quick view T01 Dining Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Favorite T01 Dining Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Quick add T01 Dining Table to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: div "Quick view T02 Dining Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Favorite T02 Dining Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Quick add T02 Dining Table to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: div "Quick view T03 Coffee Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Favorite T03 Coffee Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Quick add T03 Coffee Table to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: div "Quick view T04 End Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Favorite T04 End Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Quick add T04 End Table to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: div "Quick view T05 Sofa Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Favorite T05 Sofa Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Quick add T05 Sofa Table to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: div "Quick view T06 Coffee Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Favorite T06 Coffee Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Quick add T06 Coffee Table to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: div "Quick view T07 Farmhouse Dining Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Favorite T07 Farmhouse Dining Table" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Quick add T07 Farmhouse Dining Table to bag" (main)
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
- **[missing_interaction]** `/tables` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Close quick view" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "White Oak" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Black Walnut" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Smoked Oak" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Hard Maple" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "American Cherry" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Pale Ash" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Spray Finish (Standard)" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Rubio Monocoat with Ceramic Coating" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Decrease quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Increase quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Add to bag, $8,000" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Construction" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Care" (main)
  Interactive element absent from the clone.
- **[interaction_target]** `/woodsmiths` "What does the consignment split look like?" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: toggles expanded state
- **[interaction_target]** `/woodsmiths` "Who pays for photography and delivery?" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: toggles expanded state
- **[interaction_target]** `/woodsmiths` "Do I have to use your timber sources?" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: toggles expanded state
- **[interaction_target]** `/woodsmiths` "What kinds of pieces are you looking for?" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: toggles expanded state
- **[interaction_target]** `/woodsmiths` "What happens if a piece doesn't sell?" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: toggles expanded state
- **[interaction_noop]** `/woodsmiths` "Your email" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: no visible effect
- **[interaction_target]** `/woodsmiths` "Back to the shop" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: navigates to /
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Close quick view" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "White Oak" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Black Walnut" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Smoked Oak" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Hard Maple" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "American Cherry" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Pale Ash" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Spray Finish (Standard)" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Rubio Monocoat with Ceramic Coating" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Decrease quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Increase quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Add to bag, $8,000" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Construction" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Care" (main)
  Interactive element absent from the clone.

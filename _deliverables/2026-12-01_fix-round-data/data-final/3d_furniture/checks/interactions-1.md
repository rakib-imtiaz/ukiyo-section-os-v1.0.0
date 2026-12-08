# Interaction verification — iteration 1

React (truth): https://zapjjhodwyqyk.kimi.page
Shopify (clone): https://manasites-build-1.myshopify.com

> Scoring note: parity = tested-equivalent / tested-total. Commerce/destructive controls
> (add-to-cart, buy, checkout, subscribe, form submits) are never clicked — they are verified
> statically ("Static" column) and count as tested. Header/footer controls are clicked once and
> the result is reused on every page ("Reused"); pages that share a template reuse the first
> page's results and click at most 3 controls of their own. Controls not clicked are
> untested and EXCLUDED from the score (reported as coverage_gap).

**Interaction parity: 4.7%** (23/485 tested elements behave the same; 87 untested, excluded)

| Route | Elements (R) | Tested | Same | Static | Missing | Different | Clicked | Reused | Untested | Seconds |
|---|---|---|---|---|---|---|---|---|---|---|
| / | 48 | 42 | 2 | 2 | 39 | 1 | 1 | 0 | 6 | 79 |
| /about | 32 | 32 | 2 | 2 | 30 | 0 | 0 | 0 | 0 | 7 |
| /collection | 75 | 64 | 2 | 2 | 60 | 2 | 0 | 0 | 11 | 5 |
| /custom-furniture | 83 | 38 | 2 | 2 | 32 | 4 | 4 | 0 | 45 | 90 |
| /dog-kennels | 54 | 44 | 2 | 2 | 40 | 2 | 0 | 0 | 10 | 28 |
| /journal | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /kitchen | 47 | 41 | 3 | 2 | 35 | 3 | 2 | 0 | 6 | 32 |
| /seating | 52 | 49 | 3 | 3 | 44 | 2 | 0 | 0 | 3 | 4 |
| /storage | 62 | 58 | 2 | 2 | 54 | 2 | 0 | 0 | 4 | 5 |
| /tables | 70 | 70 | 2 | 2 | 66 | 2 | 0 | 0 | 0 | 6 |
| /woodsmiths | 49 | 47 | 3 | 3 | 40 | 4 | 4 | 0 | 2 | 35 |

## Behavioral differences (218)

- **[missing_interaction]** `/` Missing on Shopify: button "Vior Woodworks" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Tables" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Seating" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Storage" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Kitchen" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Collection" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Kennels" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Custom Furniture" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Woodsmiths" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "About" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Search the collection" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Collection" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Shopping bag, 0 items" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Explore the collection" (main)
  Interactive element absent from the clone.
- **[interaction_noop]** `/` "Watch the room take shape" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: no visible effect
- **[missing_interaction]** `/` Missing on Shopify: button "Explore Tables, 9 pieces" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Explore Seating, 2 pieces" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Explore Storage, 5 pieces" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Explore Kitchen, 4 pieces" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Explore Bedroom, 3 pieces" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Browse the collection" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Configure a custom piece" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Start consigning" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "How consignment works" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "All articles" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Tables" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Seating" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Storage" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Kitchen" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Kennels" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Custom Furniture" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "About" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "For Woodsmiths" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Journal" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Showroom, Grass Valley" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Consignment" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Provenance on every piece" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Delivery & returns" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Care & repair" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Contact the workshop" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/about` Missing on Shopify: button "Shop tables, seating, storage & kitchen" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/about` Missing on Shopify: button "Become a founding woodsmith" (main)
  Interactive element absent from the clone.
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
- **[missing_interaction]** `/collection` Missing on Shopify: button "06Dog Kennels4 sizes · fit check" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "07Custom FurnitureConfigured to you" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Explore Tables" (main)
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
- **[interaction_target]** `/collection` Link "Request a consultation" points to the wrong place
  React -> #/custom-furniture · Shopify -> /pages/custom-furniture (expected /pages/)
- **[interaction_target]** `/collection` Link "Visit the showroom" points to the wrong place
  React -> #/about · Shopify -> /pages/about (expected /pages/)
- **[missing_interaction]** `/collection` Missing on Shopify: button "Tables" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Seating" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Storage" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/collection` Missing on Shopify: button "Kitchen" (header) — on every page
  Interactive element absent from the clone.
- **[interaction_noop]** `/custom-furniture` "Tables" behaves differently — on every page
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: no visible effect
- **[interaction_target]** `/custom-furniture` "Kitchen" behaves differently — on every page
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      - waiting for element to be visi · Shopify: mutates DOM (-23 nodes)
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
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Add to bag — $1,450" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/custom-furniture` Missing on Shopify: button "Request consultation" (main)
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
- **[interaction_target]** `/dog-kennels` Link "Start the fit check" points to the wrong place
  React -> #/custom-furniture · Shopify -> /pages/custom-furniture (expected /pages/)
- **[interaction_target]** `/dog-kennels` Link "Configure a kennel" points to the wrong place
  React -> #/custom-furniture · Shopify -> /pages/custom-furniture (expected /pages/)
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
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Favorite K03 Coffee Pour-Over Stand" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Quick add K03 Coffee Pour-Over Stand to bag" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/kitchen` Missing on Shopify: button "Favorite K04 Kitchen Island Top" (main)
  Interactive element absent from the clone.
- **[interaction_target]** `/kitchen` Link "Browse the collection" points to the wrong place
  React -> #/collection · Shopify -> /pages/collection (expected /pages/)
- **[interaction_target]** `/kitchen` Link "Configure custom" points to the wrong place
  React -> #/custom-furniture · Shopify -> /pages/custom-furniture (expected /pages/)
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
- **[interaction_target]** `/seating` Link "Visit the showroom" points to the wrong place
  React -> #/about · Shopify -> /pages/about (expected /pages/)
- **[interaction_target]** `/seating` Link "Browse the collection" points to the wrong place
  React -> #/collection · Shopify -> /pages/collection (expected /pages/)
- **[missing_interaction]** `/seating` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Close quick view" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Black Walnut" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Hard Maple" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Odie's Oil" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Decrease quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Increase quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/seating` Missing on Shopify: button "Add to bag, $450" (main)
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
- **[interaction_target]** `/storage` Link "Browse the collection" points to the wrong place
  React -> #/collection · Shopify -> /pages/collection (expected /pages/)
- **[interaction_target]** `/storage` Link "Configure custom" points to the wrong place
  React -> #/custom-furniture · Shopify -> /pages/custom-furniture (expected /pages/)
- **[missing_interaction]** `/storage` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Close quick view" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Black Walnut" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Hard Maple" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Odie's Oil" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Decrease quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Increase quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/storage` Missing on Shopify: button "Add to bag, $450" (main)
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
- **[interaction_target]** `/tables` Link "Browse the collection" points to the wrong place
  React -> #/collection · Shopify -> /pages/collection (expected /pages/)
- **[interaction_target]** `/tables` Link "Configure custom" points to the wrong place
  React -> #/custom-furniture · Shopify -> /pages/custom-furniture (expected /pages/)
- **[missing_interaction]** `/tables` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Close quick view" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Black Walnut" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Hard Maple" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Odie's Oil" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Decrease quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Increase quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/tables` Missing on Shopify: button "Add to bag, $450" (main)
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
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Back to the shop" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Close quick view" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Black Walnut" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Hard Maple" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Odie's Oil" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Decrease quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Increase quantity" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Add to bag, $450" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Dimensions" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Construction" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/woodsmiths` Missing on Shopify: button "Care" (main)
  Interactive element absent from the clone.

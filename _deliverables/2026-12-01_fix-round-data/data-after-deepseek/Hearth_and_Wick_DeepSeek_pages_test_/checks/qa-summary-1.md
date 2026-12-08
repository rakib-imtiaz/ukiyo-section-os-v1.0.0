# QA summary — iteration 1 for Hearth and Wick (DeepSeek pages test)

**Composite score: 67.0%** (threshold 92%)
Subscores — section presence: 56% · text match: 91% · interactions: 59%

## Not checked (left out of the score; do not fix these pages from this report)

- /contact: React page not readable (the React page shows no content bands)

## FIX THESE (27, in priority order)

1. **[missing_page]** `/about` — Shopify page /pages/about does not exist (HTTP 404)
   React route /about (3 sections) has no working Shopify counterpart at /pages/about.
2. **[missing_page]** `/faq` — Shopify page /pages/faq does not exist (HTTP 404)
   React route /faq (1 sections) has no working Shopify counterpart at /pages/faq.
3. **[missing_interaction]** `/` — Missing on Shopify: button "Close cart" (main)
   Interactive element absent from the clone.
4. **[missing_interaction]** `/` — Missing on Shopify: a "Browse the shop" (main)
   React link -> /shop
5. **[missing_interaction]** `/shop` — Missing on Shopify: button "Close cart" (main) — on 5 collection pages
   Interactive element absent from the clone.
6. **[missing_interaction]** `/shop` — Missing on Shopify: a "Browse the shop" (main) — on 5 collection pages
   React link -> /shop
7. **[interaction_target]** `/` — "Open cart" behaves differently — on every page
   React: no visible effect · Shopify: navigates to /cart
   Shopify console errors: Failed to load resource: the server responded with a status of 404 ()
8. **[interaction_target]** `/` — "Join the list for first access to new scents" behaves differently — on every page
   React: no visible effect · Shopify: mutates DOM (+21 nodes)
9. **[interaction_target]** `/` — Link "Candles" points to the wrong place — on every page
   React -> /shop?cat=Candles · Shopify -> /collections/candles (expected /collections/all)
10. **[interaction_target]** `/` — Link "Diffusers" points to the wrong place — on every page
   React -> /shop?cat=Diffusers · Shopify -> /collections/diffusers (expected /collections/all)
11. **[interaction_target]** `/` — Link "Gift sets" points to the wrong place — on every page
   React -> /shop?cat=Gift%20Sets · Shopify -> /collections/gift-sets (expected /collections/all)
12. **[interaction_target]** `/shop` — "All" behaves differently — on 5 collection pages
   React: no visible effect · Shopify: opens overlay/modal
13. **[interaction_target]** `/shop` — "Candles" behaves differently — on 5 collection pages
   React: navigates to /shop · Shopify: navigates to /collections/candles
14. **[interaction_target]** `/shop` — "Diffusers" behaves differently — on 5 collection pages
   React: navigates to /shop · Shopify: navigates to /collections/diffusers
15. **[interaction_target]** `/shop` — "Room Sprays" behaves differently — on 5 collection pages
   React: navigates to /shop · Shopify: navigates to /collections/room-sprays
16. **[interaction_target]** `/shop` — "Gift Sets" behaves differently — on 5 collection pages
   React: navigates to /shop · Shopify: navigates to /collections/gift-sets
17. **[extra_section]** `/shop` — Extra Shopify section not in React: "Shop" — on 5 collection pages
   Excerpt: THE COLLECTION Shop Every product is poured to order in Portland, Maine. Orders ship within two working days. All Candles Diffusers Room Sprays Gift Sets Sort b
18. **[catalog_unseeded]** `/product/amber-hour` — Catalog route /products/amber-hour does not exist on the store (HTTP 404)
   The product/collection behind React route /product/amber-hour does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
19. **[catalog_unseeded]** `/product/cedar-and-smoke` — Catalog route /products/cedar-and-smoke does not exist on the store (HTTP 404)
   The product/collection behind React route /product/cedar-and-smoke does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
20. **[catalog_unseeded]** `/product/citrus-grove-spray` — Catalog route /products/citrus-grove-spray does not exist on the store (HTTP 404)
   The product/collection behind React route /product/citrus-grove-spray does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
21. **[catalog_unseeded]** `/product/fig-leaf` — Catalog route /products/fig-leaf does not exist on the store (HTTP 404)
   The product/collection behind React route /product/fig-leaf does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
22. **[catalog_unseeded]** `/product/linen-room-spray` — Catalog route /products/linen-room-spray does not exist on the store (HTTP 404)
   The product/collection behind React route /product/linen-room-spray does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
23. **[catalog_unseeded]** `/product/meadow-reed-diffuser` — Catalog route /products/meadow-reed-diffuser does not exist on the store (HTTP 404)
   The product/collection behind React route /product/meadow-reed-diffuser does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
24. **[catalog_unseeded]** `/product/salt-and-sage` — Catalog route /products/salt-and-sage does not exist on the store (HTTP 404)
   The product/collection behind React route /product/salt-and-sage does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
25. **[catalog_unseeded]** `/product/the-cabin-trio` — Catalog route /products/the-cabin-trio does not exist on the store (HTTP 404)
   The product/collection behind React route /product/the-cabin-trio does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
26. **[catalog_unseeded]** `/product/the-slow-sunday-set` — Catalog route /products/the-slow-sunday-set does not exist on the store (HTTP 404)
   The product/collection behind React route /product/the-slow-sunday-set does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
27. **[catalog_unseeded]** `/product/winter-orchard-diffuser` — Catalog route /products/winter-orchard-diffuser does not exist on the store (HTTP 404)
   The product/collection behind React route /product/winter-orchard-diffuser does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.

## Detail reports

- Sections: `qa/reports/factory/sections-1.md`
- Interactions: `qa/reports/factory/interactions-1.md`
- Screenshots: `qa/screenshots/factory/1/`

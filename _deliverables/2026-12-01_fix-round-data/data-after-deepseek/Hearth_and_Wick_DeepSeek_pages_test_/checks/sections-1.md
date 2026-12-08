# Section comparison — iteration 1

React (truth): https://site1.179-197-243-215.sslip.io
Shopify (clone): https://manasites-build-2.myshopify.com

> Scoring note (version 2): the text subscore blends per-section text similarity with structure:
> pairScore = 0.8 x textScore + 0.2 x (structureMatch ? 1 : 0), where structureMatch = about the same number
> of images, links and headings. The per-section `textScore` column below stays pure text similarity.
> Not checked (left out of the score): /contact (the React page shows no content bands).

> Prices are compared without their currency; "You may also like" bands match on their heading.

> Shared templates: product (10 pages), collection (5 pages). Each counts as one page in the score; the same finding on its pages is one issue.

> **WARNING — CATALOG NOT SEEDED:** 10 catalog route(s) 404 on Shopify and are
> EXCLUDED from the presence score: /product/amber-hour, /product/cedar-and-smoke, /product/citrus-grove-spray, /product/fig-leaf, /product/linen-room-spray, /product/meadow-reed-diffuser, /product/salt-and-sage, /product/the-cabin-trio, /product/the-slow-sunday-set, /product/winter-orchard-diffuser.
> Seed the products/collections (productCreate/collectionCreate + publish) and re-run QA.

**Section presence: 55.6%** (5/9) · **Text match: 91.3%**

| Route | Status | Sections (R) | Matched | Missing | Extra | Text |
|---|---|---|---|---|---|---|
| / | ok | 4 | 4 | 0 | 0 | 100% |
| /about | missing_page | 3 | 0 | 3 | 0 | - |
| /contact | not_checked | 0 | 0 | 0 | 0 | - |
| /faq | missing_page | 1 | 0 | 1 | 0 | - |
| /product/amber-hour | catalog_unseeded | 2 | 0 | 0 | 0 | - |
| /product/cedar-and-smoke | catalog_unseeded | 2 | 0 | 0 | 0 | - |
| /product/citrus-grove-spray | catalog_unseeded | 2 | 0 | 0 | 0 | - |
| /product/fig-leaf | catalog_unseeded | 2 | 0 | 0 | 0 | - |
| /product/linen-room-spray | catalog_unseeded | 2 | 0 | 0 | 0 | - |
| /product/meadow-reed-diffuser | catalog_unseeded | 2 | 0 | 0 | 0 | - |
| /product/salt-and-sage | catalog_unseeded | 2 | 0 | 0 | 0 | - |
| /product/the-cabin-trio | catalog_unseeded | 2 | 0 | 0 | 0 | - |
| /product/the-slow-sunday-set | catalog_unseeded | 2 | 0 | 0 | 0 | - |
| /product/winter-orchard-diffuser | catalog_unseeded | 2 | 0 | 0 | 0 | - |
| /shop | ok | 1 | 1 | 0 | 1 | 98% |
| /shop?cat=Candles | ok | 1 | 1 | 0 | 1 | 97% |
| /shop?cat=Diffusers | ok | 1 | 1 | 0 | 1 | 95% |
| /shop?cat=Gift%20Sets | ok | 1 | 1 | 0 | 1 | 96% |
| /shop?cat=Room%20Sprays | ok | 1 | 1 | 0 | 1 | 94% |

## Issues (13)

- **[missing_page]** `/about` Shopify page /pages/about does not exist (HTTP 404)
  React route /about (3 sections) has no working Shopify counterpart at /pages/about.
- **[missing_page]** `/faq` Shopify page /pages/faq does not exist (HTTP 404)
  React route /faq (1 sections) has no working Shopify counterpart at /pages/faq.
- **[catalog_unseeded]** `/product/amber-hour` Catalog route /products/amber-hour does not exist on the store (HTTP 404)
  The product/collection behind React route /product/amber-hour does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
- **[catalog_unseeded]** `/product/cedar-and-smoke` Catalog route /products/cedar-and-smoke does not exist on the store (HTTP 404)
  The product/collection behind React route /product/cedar-and-smoke does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
- **[catalog_unseeded]** `/product/citrus-grove-spray` Catalog route /products/citrus-grove-spray does not exist on the store (HTTP 404)
  The product/collection behind React route /product/citrus-grove-spray does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
- **[catalog_unseeded]** `/product/fig-leaf` Catalog route /products/fig-leaf does not exist on the store (HTTP 404)
  The product/collection behind React route /product/fig-leaf does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
- **[catalog_unseeded]** `/product/linen-room-spray` Catalog route /products/linen-room-spray does not exist on the store (HTTP 404)
  The product/collection behind React route /product/linen-room-spray does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
- **[catalog_unseeded]** `/product/meadow-reed-diffuser` Catalog route /products/meadow-reed-diffuser does not exist on the store (HTTP 404)
  The product/collection behind React route /product/meadow-reed-diffuser does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
- **[catalog_unseeded]** `/product/salt-and-sage` Catalog route /products/salt-and-sage does not exist on the store (HTTP 404)
  The product/collection behind React route /product/salt-and-sage does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
- **[catalog_unseeded]** `/product/the-cabin-trio` Catalog route /products/the-cabin-trio does not exist on the store (HTTP 404)
  The product/collection behind React route /product/the-cabin-trio does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
- **[catalog_unseeded]** `/product/the-slow-sunday-set` Catalog route /products/the-slow-sunday-set does not exist on the store (HTTP 404)
  The product/collection behind React route /product/the-slow-sunday-set does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
- **[catalog_unseeded]** `/product/winter-orchard-diffuser` Catalog route /products/winter-orchard-diffuser does not exist on the store (HTTP 404)
  The product/collection behind React route /product/winter-orchard-diffuser does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.
- **[extra_section]** `/shop` Extra Shopify section not in React: "Shop" — on 5 collection pages
  Excerpt: THE COLLECTION Shop Every product is poured to order in Portland, Maine. Orders ship within two working days. All Candles Diffusers Room Sprays Gift Sets Sort b

Screenshots: `qa/screenshots/factory/1/<route>/{react,shopify}-{desktop,mobile}.png`

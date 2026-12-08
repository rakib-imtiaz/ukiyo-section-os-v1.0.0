# QA summary — iteration 4 for Hearth and Wick (fix steps test)

**Composite score: 98.4%** (threshold 92%)
Subscores — section presence: 100% · text match: 97% · interactions: 96%

## Fixed since last iteration (36)

- ~~/product/amber-hour — "Amber Hour" text drifts from React (84% match)~~
- ~~/product/citrus-grove-spray — "Citrus Grove Spray" text drifts from React (80% match)~~
- ~~/product/fig-leaf — "Fig Leaf" text drifts from React (86% match)~~
- ~~/product/linen-room-spray — "Linen Room Spray" text drifts from React (81% match)~~
- ~~/product/meadow-reed-diffuser — "Meadow Reed Diffuser" text drifts from React (82% match)~~
- ~~/product/salt-and-sage — "Salt & Sage" text drifts from React (86% match)~~
- ~~/product/the-cabin-trio — "The Cabin Trio" text drifts from React (88% match)~~
- ~~/product/the-slow-sunday-set — "The Slow Sunday Set" text drifts from React (87% match)~~
- ~~/product/winter-orchard-diffuser — "Winter Orchard Diffuser" text drifts from React (82% match)~~
- ~~/ — Missing on Shopify: button "Open cart" (header) — on every page~~
- ~~/ — Missing on Shopify: label "Join the list for first access to new scents" (footer) — on every page~~
- ~~/ — Missing on Shopify: button "Join" (footer) — on every page~~
- ~~/ — Link "Candles" points to the wrong place — on every page~~
- ~~/ — Link "Diffusers" points to the wrong place — on every page~~
- ~~/ — Link "Gift sets" points to the wrong place — on every page~~
- ~~/ — Missing on Shopify: button "Close cart" (main)~~
- ~~/ — Missing on Shopify: a "Browse the shop" (main)~~
- ~~/about — Missing on Shopify: button "Close cart" (main)~~
- ~~/about — Missing on Shopify: a "Browse the shop" (main)~~
- ~~/faq — Missing on Shopify: button "Close cart" (main)~~
- ~~/faq — Missing on Shopify: a "Browse the shop" (main)~~
- ~~/product/amber-hour — Missing on Shopify: button "Add to cart · $36" (main) — on 8 product pages~~
- ~~/product/amber-hour — Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main) — on 3 product pages~~
- ~~/product/amber-hour — Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main) — on 3 product pages~~
- ~~/product/amber-hour — Missing on Shopify: a "NewSalt & SageCandlesFrom $22" (main) — on 3 product pages~~
- ~~/product/amber-hour — Missing on Shopify: button "Close cart" (main) — on 10 product pages~~
- ~~/product/amber-hour — Missing on Shopify: a "Browse the shop" (main) — on 10 product pages~~
- ~~/product/amber-hour — Missing on Shopify: a "Amber HourCandlesFrom $26" (main) — on 3 product pages~~
- ~~/product/citrus-grove-spray — Missing on Shopify: a "Linen Room SprayRoom SpraysFrom $16" (main)~~
- ~~/product/linen-room-spray — Missing on Shopify: a "Citrus Grove SprayRoom SpraysFrom $16" (main)~~
- ~~/product/meadow-reed-diffuser — Missing on Shopify: a "NewWinter Orchard DiffuserDiffusersFrom $38" (main)~~
- ~~/product/the-cabin-trio — Missing on Shopify: a "BestsellerThe Slow Sunday SetGift SetsFrom $72" (main)~~
- ~~/product/the-slow-sunday-set — Missing on Shopify: a "The Cabin TrioGift SetsFrom $84" (main)~~
- ~~/product/winter-orchard-diffuser — Missing on Shopify: a "BestsellerMeadow Reed DiffuserDiffusersFrom $38" (main)~~
- ~~/shop — Missing on Shopify: button "Close cart" (main)~~
- ~~/shop — Missing on Shopify: a "Browse the shop" (main)~~

## Not checked (left out of the score; do not fix these pages from this report)

- /contact: React page not readable (the React page shows no content bands)
- /shop?cat=candles: React page not readable (the React page shows no content bands)
- /shop?cat=diffusers: React page not readable (the React page shows no content bands)
- /shop?cat=gift-sets: React page not readable (the React page shows no content bands)
- /shop?cat=room-sprays: React page not readable (the React page shows no content bands)

## FIX THESE (15, in priority order)

1. **[missing_interaction]** `/shop` — Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main)
   React link -> /product/cedar-and-smoke
2. **[missing_interaction]** `/shop` — Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main)
   React link -> /product/fig-leaf
3. **[missing_interaction]** `/shop` — Missing on Shopify: a "NewSalt & SageCandlesFrom $22" (main)
   React link -> /product/salt-and-sage
4. **[missing_interaction]** `/shop` — Missing on Shopify: a "BestsellerMeadow Reed DiffuserDiffusersFrom $38" (main)
   React link -> /product/meadow-reed-diffuser
5. **[missing_interaction]** `/shop` — Missing on Shopify: a "NewWinter Orchard DiffuserDiffusersFrom $38" (main)
   React link -> /product/winter-orchard-diffuser
6. **[missing_interaction]** `/shop` — Missing on Shopify: a "BestsellerThe Slow Sunday SetGift SetsFrom $72" (main)
   React link -> /product/the-slow-sunday-set
7. **[interaction_target]** `/shop` — "All" behaves differently
   React: no visible effect · Shopify: opens overlay/modal
8. **[interaction_target]** `/shop` — "Candles" behaves differently
   React: navigates to /shop · Shopify: navigates to /collections/candles
9. **[interaction_target]** `/shop` — "Diffusers" behaves differently
   React: navigates to /shop · Shopify: navigates to /collections/diffusers
10. **[interaction_target]** `/shop` — "Room Sprays" behaves differently
   React: navigates to /shop · Shopify: navigates to /collections/room-sprays
11. **[interaction_target]** `/shop` — "Gift Sets" behaves differently
   React: navigates to /shop · Shopify: navigates to /collections/gift-sets
12. **[interaction_target]** `/shop` — Link "Candles" points to the wrong place — on every page
   React -> /shop?cat=Candles · Shopify -> /collections/candles (expected /collections/all)
13. **[interaction_target]** `/shop` — Link "Diffusers" points to the wrong place — on every page
   React -> /shop?cat=Diffusers · Shopify -> /collections/diffusers (expected /collections/all)
14. **[interaction_target]** `/shop` — Link "Gift sets" points to the wrong place — on every page
   React -> /shop?cat=Gift%20Sets · Shopify -> /collections/gift-sets (expected /collections/all)
15. **[extra_section]** `/shop` — Extra Shopify section not in React: "all candles diffusers room sprays gift sets sort"
   Excerpt: All Candles Diffusers Room Sprays Gift Sets Sort by Featured Price: low to high Price: high to low Name A to Z 10 products

## Detail reports

- Sections: `qa/reports/factory/sections-4.md`
- Interactions: `qa/reports/factory/interactions-4.md`
- Screenshots: `qa/screenshots/factory/4/`

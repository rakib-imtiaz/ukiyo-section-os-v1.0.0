# QA summary — iteration 2 for Hearth and Wick (fix steps test)

**Composite score: 90.7%** (threshold 92%)
Subscores — section presence: 100% · text match: 95% · interactions: 61%

## Fixed since last iteration (27)

- ~~/contact — Extra Shopify section not in React: "Say hello"~~
- ~~/shop — Extra Shopify section not in React: "all candles diffusers room sprays gift sets sort" — on 5 collection pages~~
- ~~/shop?cat=candles — Extra Shopify section not in React: "Amber Hour"~~
- ~~/shop?cat=diffusers — Extra Shopify section not in React: "Winter Orchard Diffuser"~~
- ~~/shop?cat=gift-sets — Extra Shopify section not in React: "The Cabin Trio"~~
- ~~/shop?cat=room-sprays — Extra Shopify section not in React: "Citrus Grove Spray"~~
- ~~/ — Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main)~~
- ~~/ — Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main)~~
- ~~/ — Missing on Shopify: a "BestsellerMeadow Reed DiffuserDiffusersFrom $38" (main)~~
- ~~/ — Missing on Shopify: a "BestsellerThe Slow Sunday SetGift SetsFrom $72" (main)~~
- ~~/contact — "Name" behaves differently~~
- ~~/contact — "Email" behaves differently~~
- ~~/contact — "Topic" behaves differently~~
- ~~/contact — "Message" behaves differently~~
- ~~/contact — Missing on Shopify: button "Close cart" (main)~~
- ~~/contact — Missing on Shopify: a "Browse the shop" (main)~~
- ~~/shop — "All" behaves differently — on 5 collection pages~~
- ~~/shop — "Candles" behaves differently — on 5 collection pages~~
- ~~/shop — "Diffusers" behaves differently — on 5 collection pages~~
- ~~/shop — "Room Sprays" behaves differently — on 5 collection pages~~
- ~~/shop — "Gift Sets" behaves differently — on 5 collection pages~~
- ~~/shop — Missing on Shopify: a "Amber HourCandlesFrom $26" (main)~~
- ~~/shop — Missing on Shopify: a "Linen Room SprayRoom SpraysFrom $16" (main)~~
- ~~/shop — Missing on Shopify: a "Citrus Grove SprayRoom SpraysFrom $16" (main)~~
- ~~/shop — Missing on Shopify: a "The Cabin TrioGift SetsFrom $84" (main)~~
- ~~/shop — Missing on Shopify: button "Close cart" (main) — on 5 collection pages~~
- ~~/shop — Missing on Shopify: a "Browse the shop" (main) — on 5 collection pages~~

## Not checked (left out of the score; do not fix these pages from this report)

- /contact: React page not readable (the React page shows no content bands)
- /shop?cat=candles: React page not readable (the React page shows no content bands)
- /shop?cat=diffusers: React page not readable (the React page shows no content bands)
- /shop?cat=gift-sets: React page not readable (the React page shows no content bands)
- /shop?cat=room-sprays: React page not readable (the React page shows no content bands)

## FIX THESE (48, in priority order)

1. **[text_drift]** `/product/amber-hour` — "Amber Hour" text drifts from React (84% match)
   React strings missing/different on Shopify:
   > CANDLES Amber Hour Golden light, slow evenings $36 Resinous amber, tonka bean and a spoon of honey.
   > AMBER RESIN TONKA BEAN HONEY SIZE 4 oz travel tin 8 oz glass jar 14 oz three-wick 1 ADD TO CART · $36 Burn time 55 hours Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
2. **[text_drift]** `/product/citrus-grove-spray` — "Citrus Grove Spray" text drifts from React (80% match)
   React strings missing/different on Shopify:
   > ROOM SPRAYS Citrus Grove Spray A bowl of oranges on the table $22 Blood orange, mandarin peel and a little neroli.
   > BLOOD ORANGE MANDARIN NEROLI SIZE 50 ml 100 ml 1 ADD TO CART · $22 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
3. **[text_drift]** `/product/fig-leaf` — "Fig Leaf" text drifts from React (86% match)
   React strings missing/different on Shopify:
   > CANDLES Fig Leaf Green, milky and a little bit sunny $32 Crushed fig leaf, coconut milk and a hint of green tea.
   > FIG LEAF COCONUT MILK GREEN TEA SIZE 4 oz travel tin 8 oz glass jar 14 oz three-wick 1 ADD TO CART · $32 Burn time 50 hours Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
4. **[text_drift]** `/product/linen-room-spray` — "Linen Room Spray" text drifts from React (81% match)
   React strings missing/different on Shopify:
   > ROOM SPRAYS Linen Room Spray Fresh sheets, any day of the week $22 Cotton blossom, lavender and a touch of bergamot.
   > COTTON BLOSSOM LAVENDER BERGAMOT SIZE 50 ml 100 ml 1 ADD TO CART · $22 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
5. **[text_drift]** `/product/meadow-reed-diffuser` — "Meadow Reed Diffuser" text drifts from React (82% match)
   React strings missing/different on Shopify:
   > DIFFUSERS Meadow Reed Diffuser Quiet fragrance, no flame $54 Wild chamomile, cut grass and white clover in a fluted glass bottle with natural rattan reeds.
   > CHAMOMILE CUT GRASS WHITE CLOVER SIZE 100 ml 200 ml 1 ADD TO CART · $54 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
6. **[text_drift]** `/product/salt-and-sage` — "Salt & Sage" text drifts from React (86% match)
   React strings missing/different on Shopify:
   > CANDLES Salt & Sage A walk along the harbour wall $32 Sea salt, wild sage and driftwood.
   > SEA SALT WILD SAGE DRIFTWOOD SIZE 4 oz travel tin 8 oz glass jar 14 oz three-wick 1 ADD TO CART · $32 Burn time 50 hours Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
7. **[text_drift]** `/product/the-cabin-trio` — "The Cabin Trio" text drifts from React (88% match)
   React strings missing/different on Shopify:
   > GIFT SETS The Cabin Trio Three 4 oz tins for cold weather $84 Cedar & Smoke, Amber Hour and Salt & Sage in travel tins.
   > CEDAR AMBER SEA SALT SIZE Gift boxed 1 ADD TO CART · $84 Burn time 3 x 20 hours Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
8. **[text_drift]** `/product/the-slow-sunday-set` — "The Slow Sunday Set" text drifts from React (87% match)
   React strings missing/different on Shopify:
   > GIFT SETS The Slow Sunday Set Candle, spray and matches $72 Our 8 oz Fig Leaf candle, a 50 ml Linen Room Spray and a box of long matches, wrapped in recycled paper with a handwritten card.
   > FIG LEAF COTTON BLOSSOM MATCHES INCLUDED SIZE Gift boxed 1 ADD TO CART · $72 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
9. **[text_drift]** `/product/winter-orchard-diffuser` — "Winter Orchard Diffuser" text drifts from React (82% match)
   React strings missing/different on Shopify:
   > DIFFUSERS Winter Orchard Diffuser Baked apple and clove $54 Spiced apple, clove bud and a little cinnamon bark.
   > BAKED APPLE CLOVE CINNAMON BARK SIZE 100 ml 200 ml 1 ADD TO CART · $54 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
10. **[missing_interaction]** `/` — Missing on Shopify: button "Open cart" (header) — on every page
   Interactive element absent from the clone.
11. **[missing_interaction]** `/` — Missing on Shopify: label "Join the list for first access to new scents" (footer) — on every page
   Interactive element absent from the clone.
12. **[missing_interaction]** `/` — Missing on Shopify: button "Join" (footer) — on every page
   Interactive element absent from the clone.
13. **[missing_interaction]** `/` — Missing on Shopify: button "Close cart" (main)
   Interactive element absent from the clone.
14. **[missing_interaction]** `/` — Missing on Shopify: a "Browse the shop" (main)
   React link -> /shop
15. **[missing_interaction]** `/about` — Missing on Shopify: button "Close cart" (main)
   Interactive element absent from the clone.
16. **[missing_interaction]** `/about` — Missing on Shopify: a "Browse the shop" (main)
   React link -> /shop
17. **[missing_interaction]** `/faq` — Missing on Shopify: button "Close cart" (main)
   Interactive element absent from the clone.
18. **[missing_interaction]** `/faq` — Missing on Shopify: a "Browse the shop" (main)
   React link -> /shop
19. **[missing_interaction]** `/product/amber-hour` — Missing on Shopify: button "Add to cart · $36" (main) — on 8 product pages
   Interactive element absent from the clone.
20. **[missing_interaction]** `/product/amber-hour` — Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main) — on 3 product pages
   React link -> /product/cedar-and-smoke
21. **[missing_interaction]** `/product/amber-hour` — Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main) — on 3 product pages
   React link -> /product/fig-leaf
22. **[missing_interaction]** `/product/amber-hour` — Missing on Shopify: a "NewSalt & SageCandlesFrom $22" (main) — on 3 product pages
   React link -> /product/salt-and-sage
23. **[missing_interaction]** `/product/amber-hour` — Missing on Shopify: button "Close cart" (main) — on 10 product pages
   Interactive element absent from the clone.
24. **[missing_interaction]** `/product/amber-hour` — Missing on Shopify: a "Browse the shop" (main) — on 10 product pages
   React link -> /shop
25. **[missing_interaction]** `/product/amber-hour` — Missing on Shopify: a "Amber HourCandlesFrom $26" (main) — on 3 product pages
   React link -> /product/amber-hour
26. **[missing_interaction]** `/product/citrus-grove-spray` — Missing on Shopify: a "Linen Room SprayRoom SpraysFrom $16" (main)
   React link -> /product/linen-room-spray
27. **[missing_interaction]** `/product/linen-room-spray` — Missing on Shopify: a "Citrus Grove SprayRoom SpraysFrom $16" (main)
   React link -> /product/citrus-grove-spray
28. **[missing_interaction]** `/product/meadow-reed-diffuser` — Missing on Shopify: a "NewWinter Orchard DiffuserDiffusersFrom $38" (main)
   React link -> /product/winter-orchard-diffuser
29. **[missing_interaction]** `/product/the-cabin-trio` — Missing on Shopify: a "BestsellerThe Slow Sunday SetGift SetsFrom $72" (main)
   React link -> /product/the-slow-sunday-set
30. **[missing_interaction]** `/product/the-slow-sunday-set` — Missing on Shopify: a "The Cabin TrioGift SetsFrom $84" (main)
   React link -> /product/the-cabin-trio
31. **[missing_interaction]** `/product/winter-orchard-diffuser` — Missing on Shopify: a "BestsellerMeadow Reed DiffuserDiffusersFrom $38" (main)
   React link -> /product/meadow-reed-diffuser
32. **[missing_interaction]** `/shop` — Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main)
   React link -> /product/cedar-and-smoke
33. **[missing_interaction]** `/shop` — Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main)
   React link -> /product/fig-leaf
34. **[missing_interaction]** `/shop` — Missing on Shopify: a "NewSalt & SageCandlesFrom $22" (main)
   React link -> /product/salt-and-sage
35. **[missing_interaction]** `/shop` — Missing on Shopify: a "BestsellerMeadow Reed DiffuserDiffusersFrom $38" (main)
   React link -> /product/meadow-reed-diffuser
36. **[missing_interaction]** `/shop` — Missing on Shopify: a "NewWinter Orchard DiffuserDiffusersFrom $38" (main)
   React link -> /product/winter-orchard-diffuser
37. **[missing_interaction]** `/shop` — Missing on Shopify: a "BestsellerThe Slow Sunday SetGift SetsFrom $72" (main)
   React link -> /product/the-slow-sunday-set
38. **[missing_interaction]** `/shop` — Missing on Shopify: button "Close cart" (main)
   Interactive element absent from the clone.
39. **[missing_interaction]** `/shop` — Missing on Shopify: a "Browse the shop" (main)
   React link -> /shop
40. **[interaction_target]** `/` — Link "Candles" points to the wrong place — on every page
   React -> /shop?cat=Candles · Shopify -> /collections/candles (expected /collections/all)
41. **[interaction_target]** `/` — Link "Diffusers" points to the wrong place — on every page
   React -> /shop?cat=Diffusers · Shopify -> /collections/diffusers (expected /collections/all)
42. **[interaction_target]** `/` — Link "Gift sets" points to the wrong place — on every page
   React -> /shop?cat=Gift%20Sets · Shopify -> /collections/gift-sets (expected /collections/all)
43. **[interaction_target]** `/shop` — "All" behaves differently
   React: no visible effect · Shopify: opens overlay/modal
   Shopify console errors: TypeError: Failed to fetch
       at T (https://manasites-build-3.myshopify.com/cdn/shopifycloud/storefront/assets/storefront/event_observer_reporter-ed358274.js:3
44. **[interaction_target]** `/shop` — "Candles" behaves differently
   React: navigates to /shop · Shopify: navigates to /collections/candles
   Shopify console errors: TypeError: Failed to fetch
       at T (https://manasites-build-3.myshopify.com/cdn/shopifycloud/storefront/assets/storefront/event_observer_reporter-ed358274.js:3
45. **[interaction_target]** `/shop` — "Diffusers" behaves differently
   React: navigates to /shop · Shopify: navigates to /collections/diffusers
   Shopify console errors: TypeError: Failed to fetch
       at T (https://manasites-build-3.myshopify.com/cdn/shopifycloud/storefront/assets/storefront/event_observer_reporter-ed358274.js:3
46. **[interaction_target]** `/shop` — "Room Sprays" behaves differently
   React: navigates to /shop · Shopify: navigates to /collections/room-sprays
   Shopify console errors: TypeError: Failed to fetch
       at T (https://manasites-build-3.myshopify.com/cdn/shopifycloud/storefront/assets/storefront/event_observer_reporter-ed358274.js:3
47. **[interaction_target]** `/shop` — "Gift Sets" behaves differently
   React: navigates to /shop · Shopify: navigates to /collections/gift-sets
   Shopify console errors: TypeError: Failed to fetch
       at T (https://manasites-build-3.myshopify.com/cdn/shopifycloud/storefront/assets/storefront/event_observer_reporter-ed358274.js:3
48. **[extra_section]** `/shop` — Extra Shopify section not in React: "all candles diffusers room sprays gift sets sort"
   Excerpt: All Candles Diffusers Room Sprays Gift Sets Sort by Featured Price: low to high Price: high to low Name A to Z 10 products

## Detail reports

- Sections: `qa/reports/factory/sections-2.md`
- Interactions: `qa/reports/factory/interactions-2.md`
- Screenshots: `qa/screenshots/factory/2/`

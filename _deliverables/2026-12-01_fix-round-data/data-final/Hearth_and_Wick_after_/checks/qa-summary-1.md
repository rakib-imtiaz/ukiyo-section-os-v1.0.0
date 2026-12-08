# QA summary — iteration 1 for Hearth and Wick (after)

**Composite score: 88.1%** (threshold 92%)
Subscores — section presence: 100% · text match: 78% · interactions: 74%

## FIX THESE (59, in priority order)

1. **[text_drift]** `/product/amber-hour` — "Amber Hour" text drifts from React (82% match)
   React strings missing/different on Shopify:
   > CANDLES Amber Hour Golden light, slow evenings $36 Resinous amber, tonka bean and a spoon of honey.
   > AMBER RESIN TONKA BEAN HONEY SIZE 4 oz travel tin 8 oz glass jar 14 oz three-wick 1 ADD TO CART · $36 Burn time 55 hours Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
2. **[text_drift]** `/product/citrus-grove-spray` — "Citrus Grove Spray" text drifts from React (79% match)
   React strings missing/different on Shopify:
   > ROOM SPRAYS Citrus Grove Spray A bowl of oranges on the table $22 Blood orange, mandarin peel and a little neroli.
   > BLOOD ORANGE MANDARIN NEROLI SIZE 50 ml 100 ml 1 ADD TO CART · $22 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
3. **[text_drift]** `/product/fig-leaf` — "Fig Leaf" text drifts from React (84% match)
   React strings missing/different on Shopify:
   > CANDLES Fig Leaf Green, milky and a little bit sunny $32 Crushed fig leaf, coconut milk and a hint of green tea.
   > FIG LEAF COCONUT MILK GREEN TEA SIZE 4 oz travel tin 8 oz glass jar 14 oz three-wick 1 ADD TO CART · $32 Burn time 50 hours Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
4. **[text_drift]** `/product/linen-room-spray` — "Linen Room Spray" text drifts from React (79% match)
   React strings missing/different on Shopify:
   > ROOM SPRAYS Linen Room Spray Fresh sheets, any day of the week $22 Cotton blossom, lavender and a touch of bergamot.
   > COTTON BLOSSOM LAVENDER BERGAMOT SIZE 50 ml 100 ml 1 ADD TO CART · $22 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
5. **[text_drift]** `/product/meadow-reed-diffuser` — "Meadow Reed Diffuser" text drifts from React (80% match)
   React strings missing/different on Shopify:
   > DIFFUSERS Meadow Reed Diffuser Quiet fragrance, no flame $54 Wild chamomile, cut grass and white clover in a fluted glass bottle with natural rattan reeds.
   > CHAMOMILE CUT GRASS WHITE CLOVER SIZE 100 ml 200 ml 1 ADD TO CART · $54 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
6. **[text_drift]** `/product/salt-and-sage` — "Salt & Sage" text drifts from React (84% match)
   React strings missing/different on Shopify:
   > CANDLES Salt & Sage A walk along the harbour wall $32 Sea salt, wild sage and driftwood.
   > SEA SALT WILD SAGE DRIFTWOOD SIZE 4 oz travel tin 8 oz glass jar 14 oz three-wick 1 ADD TO CART · $32 Burn time 50 hours Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
7. **[text_drift]** `/product/the-cabin-trio` — "The Cabin Trio" text drifts from React (86% match)
   React strings missing/different on Shopify:
   > GIFT SETS The Cabin Trio Three 4 oz tins for cold weather $84 Cedar & Smoke, Amber Hour and Salt & Sage in travel tins.
   > CEDAR AMBER SEA SALT SIZE Gift boxed 1 ADD TO CART · $84 Burn time 3 x 20 hours Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
8. **[text_drift]** `/product/the-slow-sunday-set` — "The Slow Sunday Set" text drifts from React (85% match)
   React strings missing/different on Shopify:
   > GIFT SETS The Slow Sunday Set Candle, spray and matches $72 Our 8 oz Fig Leaf candle, a 50 ml Linen Room Spray and a box of long matches, wrapped in recycled paper with a handwritten card.
   > FIG LEAF COTTON BLOSSOM MATCHES INCLUDED SIZE Gift boxed 1 ADD TO CART · $72 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
9. **[text_drift]** `/product/winter-orchard-diffuser` — "Winter Orchard Diffuser" text drifts from React (81% match)
   React strings missing/different on Shopify:
   > DIFFUSERS Winter Orchard Diffuser Baked apple and clove $54 Spiced apple, clove bud and a little cinnamon bark.
   > BAKED APPLE CLOVE CINNAMON BARK SIZE 100 ml 200 ml 1 ADD TO CART · $54 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
10. **[text_drift]** `/shop` — "Cedar & Smoke" text drifts from React (88% match)
   React strings missing/different on Shopify:
   > BESTSELLER Cedar & Smoke Candles From $24 BESTSELLER Fig Leaf Candles From $22 NEW Salt & Sage Candles From $22 Amber Hour Candles From $26 BESTSELLER Meadow Reed Diffuser Diffusers From $38 NEW Winter Orchard Diffuser Diffusers From $38 Linen Room Spray Room Sprays From $16 Citrus Grove Spray Room Sprays From $16 BESTSELLER The Slow Sunday Set Gift Sets From $72 The Cabin Trio Gift Sets From $84
11. **[missing_interaction]** `/` — Missing on Shopify: button "Open cart" (header) — on every page
   Interactive element absent from the clone.
12. **[missing_interaction]** `/` — Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main)
   React link -> /product/cedar-and-smoke
13. **[missing_interaction]** `/` — Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main)
   React link -> /product/fig-leaf
14. **[missing_interaction]** `/` — Missing on Shopify: a "BestsellerMeadow Reed DiffuserDiffusersFrom $38" (main)
   React link -> /product/meadow-reed-diffuser
15. **[missing_interaction]** `/` — Missing on Shopify: a "BestsellerThe Slow Sunday SetGift SetsFrom $72" (main)
   React link -> /product/the-slow-sunday-set
16. **[missing_interaction]** `/` — Missing on Shopify: button "Close cart" (main)
   Interactive element absent from the clone.
17. **[missing_interaction]** `/` — Missing on Shopify: a "Browse the shop" (main)
   React link -> /shop
18. **[missing_interaction]** `/about` — Missing on Shopify: button "Close cart" (main)
   Interactive element absent from the clone.
19. **[missing_interaction]** `/about` — Missing on Shopify: a "Browse the shop" (main)
   React link -> /shop
20. **[missing_interaction]** `/contact` — Missing on Shopify: button "Close cart" (main)
   Interactive element absent from the clone.
21. **[missing_interaction]** `/contact` — Missing on Shopify: a "Browse the shop" (main)
   React link -> /shop
22. **[missing_interaction]** `/faq` — Missing on Shopify: button "Close cart" (main)
   Interactive element absent from the clone.
23. **[missing_interaction]** `/faq` — Missing on Shopify: a "Browse the shop" (main)
   React link -> /shop
24. **[missing_interaction]** `/product/amber-hour` — Missing on Shopify: button "Add to cart · $36" (main) — on 8 product pages
   Interactive element absent from the clone.
25. **[missing_interaction]** `/product/amber-hour` — Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main) — on 3 product pages
   React link -> /product/cedar-and-smoke
26. **[missing_interaction]** `/product/amber-hour` — Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main) — on 3 product pages
   React link -> /product/fig-leaf
27. **[missing_interaction]** `/product/amber-hour` — Missing on Shopify: a "NewSalt & SageCandlesFrom $22" (main) — on 3 product pages
   React link -> /product/salt-and-sage
28. **[missing_interaction]** `/product/amber-hour` — Missing on Shopify: button "Close cart" (main) — on 10 product pages
   Interactive element absent from the clone.
29. **[missing_interaction]** `/product/amber-hour` — Missing on Shopify: a "Browse the shop" (main) — on 10 product pages
   React link -> /shop
30. **[missing_interaction]** `/product/amber-hour` — Missing on Shopify: a "Amber HourCandlesFrom $26" (main) — on 3 product pages
   React link -> /product/amber-hour
31. **[missing_interaction]** `/product/citrus-grove-spray` — Missing on Shopify: a "Linen Room SprayRoom SpraysFrom $16" (main)
   React link -> /product/linen-room-spray
32. **[missing_interaction]** `/product/linen-room-spray` — Missing on Shopify: a "Citrus Grove SprayRoom SpraysFrom $16" (main)
   React link -> /product/citrus-grove-spray
33. **[missing_interaction]** `/product/meadow-reed-diffuser` — Missing on Shopify: a "NewWinter Orchard DiffuserDiffusersFrom $38" (main)
   React link -> /product/winter-orchard-diffuser
34. **[missing_interaction]** `/product/the-cabin-trio` — Missing on Shopify: a "BestsellerThe Slow Sunday SetGift SetsFrom $72" (main)
   React link -> /product/the-slow-sunday-set
35. **[missing_interaction]** `/product/the-slow-sunday-set` — Missing on Shopify: a "The Cabin TrioGift SetsFrom $84" (main)
   React link -> /product/the-cabin-trio
36. **[missing_interaction]** `/product/winter-orchard-diffuser` — Missing on Shopify: a "BestsellerMeadow Reed DiffuserDiffusersFrom $38" (main)
   React link -> /product/meadow-reed-diffuser
37. **[missing_interaction]** `/shop` — Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main)
   React link -> /product/cedar-and-smoke
38. **[missing_interaction]** `/shop` — Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main)
   React link -> /product/fig-leaf
39. **[missing_interaction]** `/shop` — Missing on Shopify: a "NewSalt & SageCandlesFrom $22" (main)
   React link -> /product/salt-and-sage
40. **[missing_interaction]** `/shop` — Missing on Shopify: a "Amber HourCandlesFrom $26" (main)
   React link -> /product/amber-hour
41. **[missing_interaction]** `/shop` — Missing on Shopify: a "BestsellerMeadow Reed DiffuserDiffusersFrom $38" (main)
   React link -> /product/meadow-reed-diffuser
42. **[missing_interaction]** `/shop` — Missing on Shopify: a "NewWinter Orchard DiffuserDiffusersFrom $38" (main)
   React link -> /product/winter-orchard-diffuser
43. **[missing_interaction]** `/shop` — Missing on Shopify: a "Linen Room SprayRoom SpraysFrom $16" (main)
   React link -> /product/linen-room-spray
44. **[missing_interaction]** `/shop` — Missing on Shopify: a "Citrus Grove SprayRoom SpraysFrom $16" (main)
   React link -> /product/citrus-grove-spray
45. **[missing_interaction]** `/shop` — Missing on Shopify: a "BestsellerThe Slow Sunday SetGift SetsFrom $72" (main)
   React link -> /product/the-slow-sunday-set
46. **[missing_interaction]** `/shop` — Missing on Shopify: a "The Cabin TrioGift SetsFrom $84" (main)
   React link -> /product/the-cabin-trio
47. **[missing_interaction]** `/shop` — Missing on Shopify: button "Close cart" (main)
   Interactive element absent from the clone.
48. **[missing_interaction]** `/shop` — Missing on Shopify: a "Browse the shop" (main)
   React link -> /shop
49. **[interaction_noop]** `/shop` — "Candles" behaves differently
   React: navigates to /shop · Shopify: no visible effect
50. **[interaction_noop]** `/shop` — "Diffusers" behaves differently
   React: navigates to /shop · Shopify: no visible effect
51. **[interaction_noop]** `/shop` — "Room Sprays" behaves differently
   React: navigates to /shop · Shopify: no visible effect
52. **[interaction_noop]** `/shop` — "Gift Sets" behaves differently
   React: navigates to /shop · Shopify: no visible effect
53. **[interaction_target]** `/` — "Join the list for first access to new scents" behaves differently — on every page
   React: no visible effect · Shopify: mutates DOM (+21 nodes)
54. **[interaction_target]** `/contact` — "Name" behaves differently
   React: no visible effect · Shopify: mutates DOM (+21 nodes)
55. **[interaction_target]** `/contact` — "Email" behaves differently
   React: no visible effect · Shopify: mutates DOM (+21 nodes)
56. **[interaction_target]** `/contact` — "Topic" behaves differently
   React: no visible effect · Shopify: mutates DOM (+21 nodes)
57. **[interaction_target]** `/contact` — "Message" behaves differently
   React: no visible effect · Shopify: mutates DOM (+21 nodes)
58. **[extra_section]** `/contact` — Extra Shopify section not in React: "Say hello"
   Excerpt: CONTACT Say hello We read every message and reply within one working day. hello@hearthandwick.example (207) 555-0148 14 Fore Street, Portland, ME 04101
59. **[extra_section]** `/contact` — Extra Shopify section not in React: "name email topic order question wholesale press and"
   Excerpt: NAME EMAIL TOPIC Order question Wholesale Press and collaborations Something else MESSAGE SEND MESSAGE

## Detail reports

- Sections: `qa/reports/factory/sections-1.md`
- Interactions: `qa/reports/factory/interactions-1.md`
- Screenshots: `qa/screenshots/factory/1/`

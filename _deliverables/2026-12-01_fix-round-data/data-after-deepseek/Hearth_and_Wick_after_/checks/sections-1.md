# Section comparison — iteration 1

React (truth): https://site1.179-197-243-215.sslip.io
Shopify (clone): https://manasites-build-3.myshopify.com

> Scoring note: the text subscore blends per-section text similarity with DOM structure:
> pairScore = 0.8 x textScore + 0.2 x (structureMatch ? 1 : 0). The per-section `textScore`
> column below stays pure text similarity; `structureMatch` shows the structure signal.
> Prices are compared without their currency; "You may also like" bands match on their heading.

> Shared templates: product (10 pages). Each counts as one page in the score; the same finding on its pages is one issue.

**Section presence: 100.0%** (11/11) · **Text match: 77.9%**

| Route | Status | Sections (R) | Matched | Missing | Extra | Text |
|---|---|---|---|---|---|---|
| / | ok | 4 | 4 | 0 | 0 | 100% |
| /about | ok | 3 | 3 | 0 | 0 | 100% |
| /contact | ok | 0 | 0 | 0 | 2 | - |
| /faq | ok | 1 | 1 | 0 | 0 | 100% |
| /product/amber-hour | ok | 2 | 2 | 0 | 0 | 91% |
| /product/cedar-and-smoke | ok | 2 | 2 | 0 | 0 | 98% |
| /product/citrus-grove-spray | ok | 2 | 2 | 0 | 0 | 89% |
| /product/fig-leaf | ok | 2 | 2 | 0 | 0 | 92% |
| /product/linen-room-spray | ok | 2 | 2 | 0 | 0 | 90% |
| /product/meadow-reed-diffuser | ok | 2 | 2 | 0 | 0 | 90% |
| /product/salt-and-sage | ok | 2 | 2 | 0 | 0 | 92% |
| /product/the-cabin-trio | ok | 2 | 2 | 0 | 0 | 93% |
| /product/the-slow-sunday-set | ok | 2 | 2 | 0 | 0 | 93% |
| /product/winter-orchard-diffuser | ok | 2 | 2 | 0 | 0 | 90% |
| /shop | ok | 1 | 1 | 0 | 0 | 88% |

## Issues (12)

- **[extra_section]** `/contact` Extra Shopify section not in React: "Say hello"
  Excerpt: CONTACT Say hello We read every message and reply within one working day. hello@hearthandwick.example (207) 555-0148 14 Fore Street, Portland, ME 04101
- **[extra_section]** `/contact` Extra Shopify section not in React: "name email topic order question wholesale press and"
  Excerpt: NAME EMAIL TOPIC Order question Wholesale Press and collaborations Something else MESSAGE SEND MESSAGE
- **[text_drift]** `/product/amber-hour` "Amber Hour" text drifts from React (82% match)
  React strings missing/different on Shopify:
  > CANDLES Amber Hour Golden light, slow evenings $36 Resinous amber, tonka bean and a spoon of honey.
  > AMBER RESIN TONKA BEAN HONEY SIZE 4 oz travel tin 8 oz glass jar 14 oz three-wick 1 ADD TO CART · $36 Burn time 55 hours Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[text_drift]** `/product/citrus-grove-spray` "Citrus Grove Spray" text drifts from React (79% match)
  React strings missing/different on Shopify:
  > ROOM SPRAYS Citrus Grove Spray A bowl of oranges on the table $22 Blood orange, mandarin peel and a little neroli.
  > BLOOD ORANGE MANDARIN NEROLI SIZE 50 ml 100 ml 1 ADD TO CART · $22 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[text_drift]** `/product/fig-leaf` "Fig Leaf" text drifts from React (84% match)
  React strings missing/different on Shopify:
  > CANDLES Fig Leaf Green, milky and a little bit sunny $32 Crushed fig leaf, coconut milk and a hint of green tea.
  > FIG LEAF COCONUT MILK GREEN TEA SIZE 4 oz travel tin 8 oz glass jar 14 oz three-wick 1 ADD TO CART · $32 Burn time 50 hours Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[text_drift]** `/product/linen-room-spray` "Linen Room Spray" text drifts from React (79% match)
  React strings missing/different on Shopify:
  > ROOM SPRAYS Linen Room Spray Fresh sheets, any day of the week $22 Cotton blossom, lavender and a touch of bergamot.
  > COTTON BLOSSOM LAVENDER BERGAMOT SIZE 50 ml 100 ml 1 ADD TO CART · $22 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[text_drift]** `/product/meadow-reed-diffuser` "Meadow Reed Diffuser" text drifts from React (80% match)
  React strings missing/different on Shopify:
  > DIFFUSERS Meadow Reed Diffuser Quiet fragrance, no flame $54 Wild chamomile, cut grass and white clover in a fluted glass bottle with natural rattan reeds.
  > CHAMOMILE CUT GRASS WHITE CLOVER SIZE 100 ml 200 ml 1 ADD TO CART · $54 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[text_drift]** `/product/salt-and-sage` "Salt & Sage" text drifts from React (84% match)
  React strings missing/different on Shopify:
  > CANDLES Salt & Sage A walk along the harbour wall $32 Sea salt, wild sage and driftwood.
  > SEA SALT WILD SAGE DRIFTWOOD SIZE 4 oz travel tin 8 oz glass jar 14 oz three-wick 1 ADD TO CART · $32 Burn time 50 hours Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[text_drift]** `/product/the-cabin-trio` "The Cabin Trio" text drifts from React (86% match)
  React strings missing/different on Shopify:
  > GIFT SETS The Cabin Trio Three 4 oz tins for cold weather $84 Cedar & Smoke, Amber Hour and Salt & Sage in travel tins.
  > CEDAR AMBER SEA SALT SIZE Gift boxed 1 ADD TO CART · $84 Burn time 3 x 20 hours Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[text_drift]** `/product/the-slow-sunday-set` "The Slow Sunday Set" text drifts from React (85% match)
  React strings missing/different on Shopify:
  > GIFT SETS The Slow Sunday Set Candle, spray and matches $72 Our 8 oz Fig Leaf candle, a 50 ml Linen Room Spray and a box of long matches, wrapped in recycled paper with a handwritten card.
  > FIG LEAF COTTON BLOSSOM MATCHES INCLUDED SIZE Gift boxed 1 ADD TO CART · $72 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[text_drift]** `/product/winter-orchard-diffuser` "Winter Orchard Diffuser" text drifts from React (81% match)
  React strings missing/different on Shopify:
  > DIFFUSERS Winter Orchard Diffuser Baked apple and clove $54 Spiced apple, clove bud and a little cinnamon bark.
  > BAKED APPLE CLOVE CINNAMON BARK SIZE 100 ml 200 ml 1 ADD TO CART · $54 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[text_drift]** `/shop` "Cedar & Smoke" text drifts from React (88% match)
  React strings missing/different on Shopify:
  > BESTSELLER Cedar & Smoke Candles From $24 BESTSELLER Fig Leaf Candles From $22 NEW Salt & Sage Candles From $22 Amber Hour Candles From $26 BESTSELLER Meadow Reed Diffuser Diffusers From $38 NEW Winter Orchard Diffuser Diffusers From $38 Linen Room Spray Room Sprays From $16 Citrus Grove Spray Room Sprays From $16 BESTSELLER The Slow Sunday Set Gift Sets From $72 The Cabin Trio Gift Sets From $84

Screenshots: `qa/screenshots/factory/1/<route>/{react,shopify}-{desktop,mobile}.png`

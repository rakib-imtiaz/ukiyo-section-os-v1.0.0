# Section comparison — iteration 1

React (truth): https://site1.179-197-243-215.sslip.io
Shopify (clone): https://manasites-build-3.myshopify.com

> Scoring note: the text subscore blends per-section text similarity with DOM structure:
> pairScore = 0.8 x textScore + 0.2 x (structureMatch ? 1 : 0). The per-section `textScore`
> column below stays pure text similarity; `structureMatch` shows the structure signal.
> Prices are compared without their currency; "You may also like" bands match on their heading.

> Shared templates: product (10 pages), collection (5 pages). Each counts as one page in the score; the same finding on its pages is one issue.

**Section presence: 100.0%** (10.2/10.2) · **Text match: 82.7%**

| Route | Status | Sections (R) | Matched | Missing | Extra | Text |
|---|---|---|---|---|---|---|
| / | ok | 4 | 4 | 0 | 0 | 100% |
| /about | ok | 3 | 3 | 0 | 0 | 100% |
| /contact | ok | 0 | 0 | 0 | 1 | - |
| /faq | ok | 1 | 1 | 0 | 0 | 100% |
| /product/amber-hour | ok | 2 | 2 | 0 | 0 | 92% |
| /product/cedar-and-smoke | ok | 2 | 2 | 0 | 0 | 99% |
| /product/citrus-grove-spray | ok | 2 | 2 | 0 | 0 | 90% |
| /product/fig-leaf | ok | 2 | 2 | 0 | 0 | 93% |
| /product/linen-room-spray | ok | 2 | 2 | 0 | 0 | 90% |
| /product/meadow-reed-diffuser | ok | 2 | 2 | 0 | 0 | 91% |
| /product/salt-and-sage | ok | 2 | 2 | 0 | 0 | 93% |
| /product/the-cabin-trio | ok | 2 | 2 | 0 | 0 | 94% |
| /product/the-slow-sunday-set | ok | 2 | 2 | 0 | 0 | 93% |
| /product/winter-orchard-diffuser | ok | 2 | 2 | 0 | 0 | 91% |
| /shop | ok | 1 | 1 | 0 | 1 | 97% |
| /shop?cat=candles | ok | 0 | 0 | 0 | 2 | - |
| /shop?cat=diffusers | ok | 0 | 0 | 0 | 2 | - |
| /shop?cat=gift-sets | ok | 0 | 0 | 0 | 2 | - |
| /shop?cat=room-sprays | ok | 0 | 0 | 0 | 2 | - |

## Issues (15)

- **[extra_section]** `/contact` Extra Shopify section not in React: "Say hello"
  Excerpt: CONTACT Say hello We read every message and reply within one working day. hello@hearthandwick.example (207) 555-0148 14 Fore Street, Portland, ME 04101 NAME EMA
- **[text_drift]** `/product/amber-hour` "Amber Hour" text drifts from React (84% match)
  React strings missing/different on Shopify:
  > CANDLES Amber Hour Golden light, slow evenings $36 Resinous amber, tonka bean and a spoon of honey.
  > AMBER RESIN TONKA BEAN HONEY SIZE 4 oz travel tin 8 oz glass jar 14 oz three-wick 1 ADD TO CART · $36 Burn time 55 hours Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[text_drift]** `/product/citrus-grove-spray` "Citrus Grove Spray" text drifts from React (80% match)
  React strings missing/different on Shopify:
  > ROOM SPRAYS Citrus Grove Spray A bowl of oranges on the table $22 Blood orange, mandarin peel and a little neroli.
  > BLOOD ORANGE MANDARIN NEROLI SIZE 50 ml 100 ml 1 ADD TO CART · $22 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[text_drift]** `/product/fig-leaf` "Fig Leaf" text drifts from React (86% match)
  React strings missing/different on Shopify:
  > CANDLES Fig Leaf Green, milky and a little bit sunny $32 Crushed fig leaf, coconut milk and a hint of green tea.
  > FIG LEAF COCONUT MILK GREEN TEA SIZE 4 oz travel tin 8 oz glass jar 14 oz three-wick 1 ADD TO CART · $32 Burn time 50 hours Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[text_drift]** `/product/linen-room-spray` "Linen Room Spray" text drifts from React (81% match)
  React strings missing/different on Shopify:
  > ROOM SPRAYS Linen Room Spray Fresh sheets, any day of the week $22 Cotton blossom, lavender and a touch of bergamot.
  > COTTON BLOSSOM LAVENDER BERGAMOT SIZE 50 ml 100 ml 1 ADD TO CART · $22 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[text_drift]** `/product/meadow-reed-diffuser` "Meadow Reed Diffuser" text drifts from React (82% match)
  React strings missing/different on Shopify:
  > DIFFUSERS Meadow Reed Diffuser Quiet fragrance, no flame $54 Wild chamomile, cut grass and white clover in a fluted glass bottle with natural rattan reeds.
  > CHAMOMILE CUT GRASS WHITE CLOVER SIZE 100 ml 200 ml 1 ADD TO CART · $54 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[text_drift]** `/product/salt-and-sage` "Salt & Sage" text drifts from React (86% match)
  React strings missing/different on Shopify:
  > CANDLES Salt & Sage A walk along the harbour wall $32 Sea salt, wild sage and driftwood.
  > SEA SALT WILD SAGE DRIFTWOOD SIZE 4 oz travel tin 8 oz glass jar 14 oz three-wick 1 ADD TO CART · $32 Burn time 50 hours Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[text_drift]** `/product/the-cabin-trio` "The Cabin Trio" text drifts from React (88% match)
  React strings missing/different on Shopify:
  > GIFT SETS The Cabin Trio Three 4 oz tins for cold weather $84 Cedar & Smoke, Amber Hour and Salt & Sage in travel tins.
  > CEDAR AMBER SEA SALT SIZE Gift boxed 1 ADD TO CART · $84 Burn time 3 x 20 hours Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[text_drift]** `/product/the-slow-sunday-set` "The Slow Sunday Set" text drifts from React (87% match)
  React strings missing/different on Shopify:
  > GIFT SETS The Slow Sunday Set Candle, spray and matches $72 Our 8 oz Fig Leaf candle, a 50 ml Linen Room Spray and a box of long matches, wrapped in recycled paper with a handwritten card.
  > FIG LEAF COTTON BLOSSOM MATCHES INCLUDED SIZE Gift boxed 1 ADD TO CART · $72 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[text_drift]** `/product/winter-orchard-diffuser` "Winter Orchard Diffuser" text drifts from React (82% match)
  React strings missing/different on Shopify:
  > DIFFUSERS Winter Orchard Diffuser Baked apple and clove $54 Spiced apple, clove bud and a little cinnamon bark.
  > BAKED APPLE CLOVE CINNAMON BARK SIZE 100 ml 200 ml 1 ADD TO CART · $54 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[extra_section]** `/shop` Extra Shopify section not in React: "all candles diffusers room sprays gift sets sort" — on 5 collection pages
  Excerpt: All Candles Diffusers Room Sprays Gift Sets Sort by Featured Price: low to high Price: high to low Name A to Z 10 products
- **[extra_section]** `/shop?cat=candles` Extra Shopify section not in React: "Amber Hour"
  Excerpt: Amber Hour Candles From $26 Salt & Sage Candles From $22 Fig Leaf Candles From $22 Cedar & Smoke Candles From $24
- **[extra_section]** `/shop?cat=diffusers` Extra Shopify section not in React: "Winter Orchard Diffuser"
  Excerpt: Winter Orchard Diffuser Diffusers From $38 Meadow Reed Diffuser Diffusers From $38
- **[extra_section]** `/shop?cat=gift-sets` Extra Shopify section not in React: "The Cabin Trio"
  Excerpt: The Cabin Trio Gift Sets From $84 The Slow Sunday Set Gift Sets From $72
- **[extra_section]** `/shop?cat=room-sprays` Extra Shopify section not in React: "Citrus Grove Spray"
  Excerpt: Citrus Grove Spray Room Sprays From $16 Linen Room Spray Room Sprays From $16

Screenshots: `qa/screenshots/factory/1/<route>/{react,shopify}-{desktop,mobile}.png`

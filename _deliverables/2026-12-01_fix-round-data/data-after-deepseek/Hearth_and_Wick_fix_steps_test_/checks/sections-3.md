# Section comparison — iteration 3

React (truth): https://site1.179-197-243-215.sslip.io
Shopify (clone): https://manasites-build-3.myshopify.com

> Scoring note (version 2): the text subscore blends per-section text similarity with structure:
> pairScore = 0.8 x textScore + 0.2 x (structureMatch ? 1 : 0), where structureMatch = about the same number
> of images, links and headings. The per-section `textScore` column below stays pure text similarity.
> Not checked (left out of the score): /contact (the React page shows no content bands); /shop?cat=candles (the React page shows no content bands); /shop?cat=diffusers (the React page shows no content bands); /shop?cat=gift-sets (the React page shows no content bands); /shop?cat=room-sprays (the React page shows no content bands).

> Prices are compared without their currency; "You may also like" bands match on their heading.

> Shared templates: product (10 pages), collection (5 pages). Each counts as one page in the score; the same finding on its pages is one issue.

**Section presence: 100.0%** (10.2/10.2) · **Text match: 94.9%**

| Route | Status | Sections (R) | Matched | Missing | Extra | Text |
|---|---|---|---|---|---|---|
| / | ok | 4 | 4 | 0 | 0 | 100% |
| /about | ok | 3 | 3 | 0 | 0 | 100% |
| /contact | not_checked | 0 | 0 | 0 | 0 | - |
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
| /shop?cat=candles | not_checked | 0 | 0 | 0 | 0 | - |
| /shop?cat=diffusers | not_checked | 0 | 0 | 0 | 0 | - |
| /shop?cat=gift-sets | not_checked | 0 | 0 | 0 | 0 | - |
| /shop?cat=room-sprays | not_checked | 0 | 0 | 0 | 0 | - |

## Issues (10)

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
- **[extra_section]** `/shop` Extra Shopify section not in React: "all candles diffusers room sprays gift sets sort"
  Excerpt: All Candles Diffusers Room Sprays Gift Sets Sort by Featured Price: low to high Price: high to low Name A to Z 10 products

Screenshots: `qa/screenshots/factory/3/<route>/{react,shopify}-{desktop,mobile}.png`

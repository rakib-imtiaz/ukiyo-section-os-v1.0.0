# Section comparison — iteration 1

React (truth): https://site1.179-197-243-215.sslip.io
Shopify (clone): https://manasites-build-2.myshopify.com

> Scoring note: the text subscore blends per-section text similarity with DOM structure:
> pairScore = 0.8 x textScore + 0.2 x (structureMatch ? 1 : 0). The per-section `textScore`
> column below stays pure text similarity; `structureMatch` shows the structure signal.

**Section presence: 41.4%** (12/29) · **Text match: 41.3%**

| Route | Status | Sections (R) | Matched | Missing | Extra | Text |
|---|---|---|---|---|---|---|
| / | ok | 4 | 3 | 1 | 1 | 99% |
| /about | ok | 3 | 0 | 3 | 4 | - |
| /collections/bestsellers | ok | 0 | 0 | 0 | 4 | - |
| /contact | ok | 0 | 0 | 0 | 4 | - |
| /faq | ok | 1 | 0 | 1 | 4 | - |
| /product/amber-hour | ok | 2 | 1 | 1 | 3 | 42% |
| /product/cedar-and-smoke | ok | 2 | 1 | 1 | 3 | 28% |
| /product/citrus-grove-spray | ok | 2 | 0 | 2 | 4 | - |
| /product/fig-leaf | ok | 2 | 1 | 1 | 3 | 32% |
| /product/linen-room-spray | ok | 2 | 0 | 2 | 4 | - |
| /product/meadow-reed-diffuser | ok | 2 | 1 | 1 | 3 | 10% |
| /product/salt-and-sage | ok | 2 | 1 | 1 | 3 | 42% |
| /product/the-cabin-trio | ok | 2 | 1 | 1 | 3 | 45% |
| /product/the-slow-sunday-set | ok | 2 | 1 | 1 | 3 | 23% |
| /product/winter-orchard-diffuser | ok | 2 | 1 | 1 | 3 | 37% |
| /shop | ok | 1 | 1 | 0 | 3 | 64% |

## Issues (78)

- **[missing_section]** `/` Missing section: "cedar smoke fills the whole flat without being" (band 4 of 4)
  React band at y=2209 (340px, 5 media, 0 links). Excerpt: “Cedar & Smoke fills the whole flat without being heavy. I am on my third jar.” MARTA L.
- **[extra_section]** `/` Extra Shopify section not in React: "fig leaf is the one my guests ask"
  Excerpt: “Fig Leaf is the one my guests ask about. The throw is better than candles twice the price.” DEVON R.
- **[missing_section]** `/about` Missing section: "A camping stove, a borrowed pot and a lot of cedar." (band 1 of 3)
  React band at y=97 (749px, 1 media, 0 links). Excerpt: OUR STORY A camping stove, a borrowed pot and a lot of cedar. Hearth & Wick began in 2019, when Nora Ellison could not find a candle that smelled like the cabin her grandparents kept on Casco Bay. She
- **[missing_section]** `/about` Missing section: "What we care about" (band 2 of 3)
  React band at y=846 (401px, 0 media, 0 links). Excerpt: What we care about 01 Small batches We never pour more than ten candles at a time. Each batch is logged, cured for two weeks and tested before it ships. 02 Honest ingredients Soy wax from a family far
- **[missing_section]** `/about` Missing section: "Visit the workshop" (band 3 of 3)
  React band at y=1247 (553px, 1 media, 2 links). Excerpt: Visit the workshop We open the doors every first Saturday of the month. Come and pour your own candle, or pick up an order without paying for shipping. 14 Fore Street, Portland, ME 04101 · 10am to 3pm
- **[extra_section]** `/about` Extra Shopify section not in React: "Light something slow."
  Excerpt: AUTUMN COLLECTION Light something slow. Hand-poured soy candles, diffusers and room sprays made in small batches with phthalate-free fragrance and cotton wicks.
- **[extra_section]** `/about` Extra Shopify section not in React: "Bestsellers"
  Excerpt: MOST LOVED Bestsellers VIEW ALL BESTSELLER The Slow Sunday Set Gift Sets From Tk 72 BESTSELLER Meadow Reed Diffuser Diffusers From Tk 38 BESTSELLER Fig Leaf Can
- **[extra_section]** `/about` Extra Shopify section not in React: "Poured in a boatyard, ten candles at a time."
  Excerpt: MADE IN MAINE Poured in a boatyard, ten candles at a time. We started in 2019 with a camping stove and a borrowed pot. Today there are four of us, one workshop 
- **[extra_section]** `/about` Extra Shopify section not in React: "fig leaf is the one my guests ask"
  Excerpt: “Fig Leaf is the one my guests ask about. The throw is better than candles twice the price.” DEVON R.
- **[extra_section]** `/collections/bestsellers` Extra Shopify section not in React: "Light something slow."
  Excerpt: AUTUMN COLLECTION Light something slow. Hand-poured soy candles, diffusers and room sprays made in small batches with phthalate-free fragrance and cotton wicks.
- **[extra_section]** `/collections/bestsellers` Extra Shopify section not in React: "Bestsellers"
  Excerpt: MOST LOVED Bestsellers VIEW ALL BESTSELLER The Slow Sunday Set Gift Sets From Tk 72 BESTSELLER Meadow Reed Diffuser Diffusers From Tk 38 BESTSELLER Fig Leaf Can
- **[extra_section]** `/collections/bestsellers` Extra Shopify section not in React: "Poured in a boatyard, ten candles at a time."
  Excerpt: MADE IN MAINE Poured in a boatyard, ten candles at a time. We started in 2019 with a camping stove and a borrowed pot. Today there are four of us, one workshop 
- **[extra_section]** `/collections/bestsellers` Extra Shopify section not in React: "fig leaf is the one my guests ask"
  Excerpt: “Fig Leaf is the one my guests ask about. The throw is better than candles twice the price.” DEVON R.
- **[extra_section]** `/contact` Extra Shopify section not in React: "Light something slow."
  Excerpt: AUTUMN COLLECTION Light something slow. Hand-poured soy candles, diffusers and room sprays made in small batches with phthalate-free fragrance and cotton wicks.
- **[extra_section]** `/contact` Extra Shopify section not in React: "Bestsellers"
  Excerpt: MOST LOVED Bestsellers VIEW ALL BESTSELLER The Slow Sunday Set Gift Sets From Tk 72 BESTSELLER Meadow Reed Diffuser Diffusers From Tk 38 BESTSELLER Fig Leaf Can
- **[extra_section]** `/contact` Extra Shopify section not in React: "Poured in a boatyard, ten candles at a time."
  Excerpt: MADE IN MAINE Poured in a boatyard, ten candles at a time. We started in 2019 with a camping stove and a borrowed pot. Today there are four of us, one workshop 
- **[extra_section]** `/contact` Extra Shopify section not in React: "fig leaf is the one my guests ask"
  Excerpt: “Fig Leaf is the one my guests ask about. The throw is better than candles twice the price.” DEVON R.
- **[missing_section]** `/faq` Missing section: "Questions, answered" (band 1 of 1)
  React band at y=97 (874px, 7 media, 1 links). Excerpt: HELP Questions, answered Can not find what you need? Send us a message. How long does a candle burn? The 8 oz jar burns for about 50 hours, the 4 oz tin for about 20 hours and the 14 oz three-wick for
- **[extra_section]** `/faq` Extra Shopify section not in React: "Light something slow."
  Excerpt: AUTUMN COLLECTION Light something slow. Hand-poured soy candles, diffusers and room sprays made in small batches with phthalate-free fragrance and cotton wicks.
- **[extra_section]** `/faq` Extra Shopify section not in React: "Bestsellers"
  Excerpt: MOST LOVED Bestsellers VIEW ALL BESTSELLER The Slow Sunday Set Gift Sets From Tk 72 BESTSELLER Meadow Reed Diffuser Diffusers From Tk 38 BESTSELLER Fig Leaf Can
- **[extra_section]** `/faq` Extra Shopify section not in React: "Poured in a boatyard, ten candles at a time."
  Excerpt: MADE IN MAINE Poured in a boatyard, ten candles at a time. We started in 2019 with a camping stove and a borrowed pot. Today there are four of us, one workshop 
- **[extra_section]** `/faq` Extra Shopify section not in React: "fig leaf is the one my guests ask"
  Excerpt: “Fig Leaf is the one my guests ask about. The throw is better than candles twice the price.” DEVON R.
- **[text_drift]** `/product/amber-hour` "You may also like" text drifts from React (42% match)
  React strings missing/different on Shopify:
  > You may also like BESTSELLER Cedar & Smoke Candles From $24 BESTSELLER Fig Leaf Candles From $22 NEW Salt & Sage Candles From $22
- **[missing_section]** `/product/amber-hour` Missing section: "Amber Hour" (band 1 of 2)
  React band at y=201 (690px, 7 media, 0 links). Excerpt: CANDLES Amber Hour Golden light, slow evenings $36 Resinous amber, tonka bean and a spoon of honey. Rich, round and made for dark months. Poured in a ribbed terracotta vessel. AMBER RESIN TONKA BEAN H
- **[extra_section]** `/product/amber-hour` Extra Shopify section not in React: "Light something slow."
  Excerpt: AUTUMN COLLECTION Light something slow. Hand-poured soy candles, diffusers and room sprays made in small batches with phthalate-free fragrance and cotton wicks.
- **[extra_section]** `/product/amber-hour` Extra Shopify section not in React: "Poured in a boatyard, ten candles at a time."
  Excerpt: MADE IN MAINE Poured in a boatyard, ten candles at a time. We started in 2019 with a camping stove and a borrowed pot. Today there are four of us, one workshop 
- **[extra_section]** `/product/amber-hour` Extra Shopify section not in React: "fig leaf is the one my guests ask"
  Excerpt: “Fig Leaf is the one my guests ask about. The throw is better than candles twice the price.” DEVON R.
- **[text_drift]** `/product/cedar-and-smoke` "You may also like" text drifts from React (28% match)
  React strings missing/different on Shopify:
  > You may also like BESTSELLER Fig Leaf Candles From $22 NEW Salt & Sage Candles From $22 Amber Hour Candles From $26
- **[missing_section]** `/product/cedar-and-smoke` Missing section: "Cedar & Smoke" (band 1 of 2)
  React band at y=201 (716px, 7 media, 0 links). Excerpt: CANDLES Cedar & Smoke A cold evening by the woodstove $34 Warm Atlas cedar and a thread of birch tar, softened with a little vanilla bean. Poured by hand in small batches into a reusable amber glass j
- **[extra_section]** `/product/cedar-and-smoke` Extra Shopify section not in React: "Light something slow."
  Excerpt: AUTUMN COLLECTION Light something slow. Hand-poured soy candles, diffusers and room sprays made in small batches with phthalate-free fragrance and cotton wicks.
- **[extra_section]** `/product/cedar-and-smoke` Extra Shopify section not in React: "Poured in a boatyard, ten candles at a time."
  Excerpt: MADE IN MAINE Poured in a boatyard, ten candles at a time. We started in 2019 with a camping stove and a borrowed pot. Today there are four of us, one workshop 
- **[extra_section]** `/product/cedar-and-smoke` Extra Shopify section not in React: "fig leaf is the one my guests ask"
  Excerpt: “Fig Leaf is the one my guests ask about. The throw is better than candles twice the price.” DEVON R.
- **[missing_section]** `/product/citrus-grove-spray` Missing section: "Citrus Grove Spray" (band 1 of 2)
  React band at y=201 (687px, 7 media, 0 links). Excerpt: ROOM SPRAYS Citrus Grove Spray A bowl of oranges on the table $22 Blood orange, mandarin peel and a little neroli. Bright, clean and good for entryways and bathrooms. BLOOD ORANGE MANDARIN NEROLI SIZE
- **[missing_section]** `/product/citrus-grove-spray` Missing section: "You may also like" (band 2 of 2)
  React band at y=984 (458px, 2 media, 1 links). Excerpt: You may also like Linen Room Spray Room Sprays From $16
- **[extra_section]** `/product/citrus-grove-spray` Extra Shopify section not in React: "Light something slow."
  Excerpt: AUTUMN COLLECTION Light something slow. Hand-poured soy candles, diffusers and room sprays made in small batches with phthalate-free fragrance and cotton wicks.
- **[extra_section]** `/product/citrus-grove-spray` Extra Shopify section not in React: "Bestsellers"
  Excerpt: MOST LOVED Bestsellers VIEW ALL BESTSELLER The Slow Sunday Set Gift Sets From Tk 72 BESTSELLER Meadow Reed Diffuser Diffusers From Tk 38 BESTSELLER Fig Leaf Can
- **[extra_section]** `/product/citrus-grove-spray` Extra Shopify section not in React: "Poured in a boatyard, ten candles at a time."
  Excerpt: MADE IN MAINE Poured in a boatyard, ten candles at a time. We started in 2019 with a camping stove and a borrowed pot. Today there are four of us, one workshop 
- **[extra_section]** `/product/citrus-grove-spray` Extra Shopify section not in React: "fig leaf is the one my guests ask"
  Excerpt: “Fig Leaf is the one my guests ask about. The throw is better than candles twice the price.” DEVON R.
- **[text_drift]** `/product/fig-leaf` "You may also like" text drifts from React (32% match)
  React strings missing/different on Shopify:
  > You may also like BESTSELLER Cedar & Smoke Candles From $24 NEW Salt & Sage Candles From $22 Amber Hour Candles From $26
- **[missing_section]** `/product/fig-leaf` Missing section: "Fig Leaf" (band 1 of 2)
  React band at y=201 (690px, 7 media, 0 links). Excerpt: CANDLES Fig Leaf Green, milky and a little bit sunny $32 Crushed fig leaf, coconut milk and a hint of green tea. Our lightest candle, designed for kitchens and bright living rooms. FIG LEAF COCONUT MI
- **[extra_section]** `/product/fig-leaf` Extra Shopify section not in React: "Light something slow."
  Excerpt: AUTUMN COLLECTION Light something slow. Hand-poured soy candles, diffusers and room sprays made in small batches with phthalate-free fragrance and cotton wicks.
- **[extra_section]** `/product/fig-leaf` Extra Shopify section not in React: "Poured in a boatyard, ten candles at a time."
  Excerpt: MADE IN MAINE Poured in a boatyard, ten candles at a time. We started in 2019 with a camping stove and a borrowed pot. Today there are four of us, one workshop 
- **[extra_section]** `/product/fig-leaf` Extra Shopify section not in React: "fig leaf is the one my guests ask"
  Excerpt: “Fig Leaf is the one my guests ask about. The throw is better than candles twice the price.” DEVON R.
- **[missing_section]** `/product/linen-room-spray` Missing section: "Linen Room Spray" (band 1 of 2)
  React band at y=201 (687px, 7 media, 0 links). Excerpt: ROOM SPRAYS Linen Room Spray Fresh sheets, any day of the week $22 Cotton blossom, lavender and a touch of bergamot. Mist over bedding, curtains or sofas. Alcohol-free base and a fine mist atomiser. C
- **[missing_section]** `/product/linen-room-spray` Missing section: "You may also like" (band 2 of 2)
  React band at y=984 (458px, 2 media, 1 links). Excerpt: You may also like Citrus Grove Spray Room Sprays From $16
- **[extra_section]** `/product/linen-room-spray` Extra Shopify section not in React: "Light something slow."
  Excerpt: AUTUMN COLLECTION Light something slow. Hand-poured soy candles, diffusers and room sprays made in small batches with phthalate-free fragrance and cotton wicks.
- **[extra_section]** `/product/linen-room-spray` Extra Shopify section not in React: "Bestsellers"
  Excerpt: MOST LOVED Bestsellers VIEW ALL BESTSELLER The Slow Sunday Set Gift Sets From Tk 72 BESTSELLER Meadow Reed Diffuser Diffusers From Tk 38 BESTSELLER Fig Leaf Can
- **[extra_section]** `/product/linen-room-spray` Extra Shopify section not in React: "Poured in a boatyard, ten candles at a time."
  Excerpt: MADE IN MAINE Poured in a boatyard, ten candles at a time. We started in 2019 with a camping stove and a borrowed pot. Today there are four of us, one workshop 
- **[extra_section]** `/product/linen-room-spray` Extra Shopify section not in React: "fig leaf is the one my guests ask"
  Excerpt: “Fig Leaf is the one my guests ask about. The throw is better than candles twice the price.” DEVON R.
- **[text_drift]** `/product/meadow-reed-diffuser` "Meadow Reed Diffuser" text drifts from React (10% match)
  React strings missing/different on Shopify:
  > DIFFUSERS Meadow Reed Diffuser Quiet fragrance, no flame $54 Wild chamomile, cut grass and white clover in a fluted glass bottle with natural rattan reeds.
  > Lasts about three months in an average room.
  > CHAMOMILE CUT GRASS WHITE CLOVER SIZE 100 ml 200 ml 1 ADD TO CART · $54 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
- **[missing_section]** `/product/meadow-reed-diffuser` Missing section: "You may also like" (band 2 of 2)
  React band at y=984 (483px, 2 media, 1 links). Excerpt: You may also like NEW Winter Orchard Diffuser Diffusers From $38
- **[extra_section]** `/product/meadow-reed-diffuser` Extra Shopify section not in React: "Light something slow."
  Excerpt: AUTUMN COLLECTION Light something slow. Hand-poured soy candles, diffusers and room sprays made in small batches with phthalate-free fragrance and cotton wicks.
- **[extra_section]** `/product/meadow-reed-diffuser` Extra Shopify section not in React: "Poured in a boatyard, ten candles at a time."
  Excerpt: MADE IN MAINE Poured in a boatyard, ten candles at a time. We started in 2019 with a camping stove and a borrowed pot. Today there are four of us, one workshop 
- **[extra_section]** `/product/meadow-reed-diffuser` Extra Shopify section not in React: "fig leaf is the one my guests ask"
  Excerpt: “Fig Leaf is the one my guests ask about. The throw is better than candles twice the price.” DEVON R.
- **[text_drift]** `/product/salt-and-sage` "You may also like" text drifts from React (42% match)
  React strings missing/different on Shopify:
  > You may also like BESTSELLER Cedar & Smoke Candles From $24 BESTSELLER Fig Leaf Candles From $22 Amber Hour Candles From $26
- **[missing_section]** `/product/salt-and-sage` Missing section: "Salt & Sage" (band 1 of 2)
  React band at y=201 (690px, 7 media, 0 links). Excerpt: CANDLES Salt & Sage A walk along the harbour wall $32 Sea salt, wild sage and driftwood. Clean and a little herbal, with a mineral edge that never feels heavy. SEA SALT WILD SAGE DRIFTWOOD SIZE 4 oz t
- **[extra_section]** `/product/salt-and-sage` Extra Shopify section not in React: "Light something slow."
  Excerpt: AUTUMN COLLECTION Light something slow. Hand-poured soy candles, diffusers and room sprays made in small batches with phthalate-free fragrance and cotton wicks.
- **[extra_section]** `/product/salt-and-sage` Extra Shopify section not in React: "Poured in a boatyard, ten candles at a time."
  Excerpt: MADE IN MAINE Poured in a boatyard, ten candles at a time. We started in 2019 with a camping stove and a borrowed pot. Today there are four of us, one workshop 
- **[extra_section]** `/product/salt-and-sage` Extra Shopify section not in React: "fig leaf is the one my guests ask"
  Excerpt: “Fig Leaf is the one my guests ask about. The throw is better than candles twice the price.” DEVON R.
- **[text_drift]** `/product/the-cabin-trio` "You may also like" text drifts from React (45% match)
  React strings missing/different on Shopify:
  > You may also like BESTSELLER The Slow Sunday Set Gift Sets From $72
- **[missing_section]** `/product/the-cabin-trio` Missing section: "The Cabin Trio" (band 1 of 2)
  React band at y=201 (690px, 7 media, 0 links). Excerpt: GIFT SETS The Cabin Trio Three 4 oz tins for cold weather $84 Cedar & Smoke, Amber Hour and Salt & Sage in travel tins. A good way to find your favourite, or to pack for a weekend away. CEDAR AMBER SE
- **[extra_section]** `/product/the-cabin-trio` Extra Shopify section not in React: "Light something slow."
  Excerpt: AUTUMN COLLECTION Light something slow. Hand-poured soy candles, diffusers and room sprays made in small batches with phthalate-free fragrance and cotton wicks.
- **[extra_section]** `/product/the-cabin-trio` Extra Shopify section not in React: "Poured in a boatyard, ten candles at a time."
  Excerpt: MADE IN MAINE Poured in a boatyard, ten candles at a time. We started in 2019 with a camping stove and a borrowed pot. Today there are four of us, one workshop 
- **[extra_section]** `/product/the-cabin-trio` Extra Shopify section not in React: "fig leaf is the one my guests ask"
  Excerpt: “Fig Leaf is the one my guests ask about. The throw is better than candles twice the price.” DEVON R.
- **[text_drift]** `/product/the-slow-sunday-set` "The Slow Sunday Set" text drifts from React (23% match)
  React strings missing/different on Shopify:
  > GIFT SETS The Slow Sunday Set Candle, spray and matches $72 Our 8 oz Fig Leaf candle, a 50 ml Linen Room Spray and a box of long matches, wrapped in recycled paper with a handwritten card.
  > FIG LEAF COTTON BLOSSOM MATCHES INCLUDED SIZE Gift boxed 1 ADD TO CART · $72 Wax 100% soy, cotton wick Poured Portland, Maine Free shipping over $60.
  > Ships in 2 working days.
- **[missing_section]** `/product/the-slow-sunday-set` Missing section: "You may also like" (band 2 of 2)
  React band at y=984 (458px, 2 media, 1 links). Excerpt: You may also like The Cabin Trio Gift Sets From $84
- **[extra_section]** `/product/the-slow-sunday-set` Extra Shopify section not in React: "Light something slow."
  Excerpt: AUTUMN COLLECTION Light something slow. Hand-poured soy candles, diffusers and room sprays made in small batches with phthalate-free fragrance and cotton wicks.
- **[extra_section]** `/product/the-slow-sunday-set` Extra Shopify section not in React: "Poured in a boatyard, ten candles at a time."
  Excerpt: MADE IN MAINE Poured in a boatyard, ten candles at a time. We started in 2019 with a camping stove and a borrowed pot. Today there are four of us, one workshop 
- **[extra_section]** `/product/the-slow-sunday-set` Extra Shopify section not in React: "fig leaf is the one my guests ask"
  Excerpt: “Fig Leaf is the one my guests ask about. The throw is better than candles twice the price.” DEVON R.
- **[text_drift]** `/product/winter-orchard-diffuser` "You may also like" text drifts from React (37% match)
  React strings missing/different on Shopify:
  > You may also like BESTSELLER Meadow Reed Diffuser Diffusers From $38
- **[missing_section]** `/product/winter-orchard-diffuser` Missing section: "Winter Orchard Diffuser" (band 1 of 2)
  React band at y=201 (687px, 7 media, 0 links). Excerpt: DIFFUSERS Winter Orchard Diffuser Baked apple and clove $54 Spiced apple, clove bud and a little cinnamon bark. A seasonal favourite that we bring back every October. BAKED APPLE CLOVE CINNAMON BARK S
- **[extra_section]** `/product/winter-orchard-diffuser` Extra Shopify section not in React: "Light something slow."
  Excerpt: AUTUMN COLLECTION Light something slow. Hand-poured soy candles, diffusers and room sprays made in small batches with phthalate-free fragrance and cotton wicks.
- **[extra_section]** `/product/winter-orchard-diffuser` Extra Shopify section not in React: "Poured in a boatyard, ten candles at a time."
  Excerpt: MADE IN MAINE Poured in a boatyard, ten candles at a time. We started in 2019 with a camping stove and a borrowed pot. Today there are four of us, one workshop 
- **[extra_section]** `/product/winter-orchard-diffuser` Extra Shopify section not in React: "fig leaf is the one my guests ask"
  Excerpt: “Fig Leaf is the one my guests ask about. The throw is better than candles twice the price.” DEVON R.
- **[text_drift]** `/shop` "Cedar & Smoke" text drifts from React (64% match)
  React strings missing/different on Shopify:
  > BESTSELLER Cedar & Smoke Candles From $24 BESTSELLER Fig Leaf Candles From $22 NEW Salt & Sage Candles From $22 Amber Hour Candles From $26 BESTSELLER Meadow Reed Diffuser Diffusers From $38 NEW Winter Orchard Diffuser Diffusers From $38 Linen Room Spray Room Sprays From $16 Citrus Grove Spray Room Sprays From $16 BESTSELLER The Slow Sunday Set Gift Sets From $72 The Cabin Trio Gift Sets From $84
- **[extra_section]** `/shop` Extra Shopify section not in React: "Light something slow."
  Excerpt: AUTUMN COLLECTION Light something slow. Hand-poured soy candles, diffusers and room sprays made in small batches with phthalate-free fragrance and cotton wicks.
- **[extra_section]** `/shop` Extra Shopify section not in React: "Poured in a boatyard, ten candles at a time."
  Excerpt: MADE IN MAINE Poured in a boatyard, ten candles at a time. We started in 2019 with a camping stove and a borrowed pot. Today there are four of us, one workshop 
- **[extra_section]** `/shop` Extra Shopify section not in React: "fig leaf is the one my guests ask"
  Excerpt: “Fig Leaf is the one my guests ask about. The throw is better than candles twice the price.” DEVON R.

Screenshots: `qa/screenshots/factory/1/<route>/{react,shopify}-{desktop,mobile}.png`

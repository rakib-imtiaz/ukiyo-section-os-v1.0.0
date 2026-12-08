# Interaction verification — iteration 1

React (truth): https://site1.179-197-243-215.sslip.io
Shopify (clone): https://manasites-build-3.myshopify.com

> Scoring note: parity = tested-equivalent / tested-total. Commerce/destructive controls
> (add-to-cart, buy, checkout, subscribe, form submits) are never clicked — they are verified
> statically ("Static" column) and count as tested. Header/footer controls are clicked once and
> the result is reused on every page ("Reused"); pages that share a template reuse the first
> page's results and click at most 3 controls of their own. Controls not clicked are
> untested and EXCLUDED from the score (reported as coverage_gap).

**Interaction parity: 55.9%** (280/501 tested elements behave the same)

| Route | Elements (R) | Tested | Same | Static | Missing | Different | Clicked | Reused | Untested | Seconds |
|---|---|---|---|---|---|---|---|---|---|---|
| / | 29 | 29 | 17 | 0 | 9 | 3 | 3 | 0 | 0 | 24 |
| /about | 20 | 20 | 12 | 0 | 5 | 3 | 0 | 0 | 0 | 3 |
| /contact | 23 | 23 | 11 | 1 | 5 | 7 | 4 | 0 | 0 | 23 |
| /faq | 26 | 26 | 18 | 0 | 5 | 3 | 7 | 0 | 0 | 40 |
| /product/amber-hour | 29 | 29 | 17 | 0 | 9 | 3 | 5 | 0 | 0 | 28 |
| /product/cedar-and-smoke (light) | 29 | 29 | 17 | 0 | 9 | 3 | 0 | 5 | 0 | 6 |
| /product/citrus-grove-spray (light) | 27 | 27 | 17 | 0 | 7 | 3 | 0 | 5 | 0 | 4 |
| /product/fig-leaf (light) | 29 | 29 | 17 | 0 | 9 | 3 | 0 | 5 | 0 | 4 |
| /product/linen-room-spray (light) | 27 | 27 | 17 | 0 | 7 | 3 | 0 | 5 | 0 | 4 |
| /product/meadow-reed-diffuser (light) | 27 | 27 | 17 | 0 | 7 | 3 | 0 | 5 | 0 | 4 |
| /product/salt-and-sage (light) | 29 | 29 | 17 | 0 | 9 | 3 | 0 | 5 | 0 | 6 |
| /product/the-cabin-trio (light) | 27 | 27 | 18 | 1 | 6 | 3 | 0 | 5 | 0 | 4 |
| /product/the-slow-sunday-set (light) | 27 | 27 | 18 | 1 | 6 | 3 | 0 | 5 | 0 | 5 |
| /product/winter-orchard-diffuser (light) | 27 | 27 | 17 | 0 | 7 | 3 | 0 | 5 | 0 | 4 |
| /shop | 33 | 33 | 10 | 0 | 15 | 8 | 5 | 0 | 0 | 37 |
| /shop?cat=candles (light) | 23 | 23 | 10 | 0 | 5 | 8 | 0 | 5 | 0 | 4 |
| /shop?cat=diffusers (light) | 23 | 23 | 10 | 0 | 5 | 8 | 0 | 5 | 0 | 4 |
| /shop?cat=gift-sets (light) | 23 | 23 | 10 | 0 | 5 | 8 | 0 | 5 | 0 | 5 |
| /shop?cat=room-sprays (light) | 23 | 23 | 10 | 0 | 5 | 8 | 0 | 5 | 0 | 5 |

## Behavioral differences (52)

- **[missing_interaction]** `/` Missing on Shopify: button "Open cart" (header) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main)
  React link -> /product/cedar-and-smoke
- **[missing_interaction]** `/` Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main)
  React link -> /product/fig-leaf
- **[missing_interaction]** `/` Missing on Shopify: a "BestsellerMeadow Reed DiffuserDiffusersFrom $38" (main)
  React link -> /product/meadow-reed-diffuser
- **[missing_interaction]** `/` Missing on Shopify: a "BestsellerThe Slow Sunday SetGift SetsFrom $72" (main)
  React link -> /product/the-slow-sunday-set
- **[missing_interaction]** `/` Missing on Shopify: label "Join the list for first access to new scents" (footer) — on every page
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Join" (footer) — on every page
  Interactive element absent from the clone.
- **[interaction_target]** `/` Link "Candles" points to the wrong place — on every page
  React -> /shop?cat=Candles · Shopify -> /collections/candles (expected /collections/all)
- **[interaction_target]** `/` Link "Diffusers" points to the wrong place — on every page
  React -> /shop?cat=Diffusers · Shopify -> /collections/diffusers (expected /collections/all)
- **[interaction_target]** `/` Link "Gift sets" points to the wrong place — on every page
  React -> /shop?cat=Gift%20Sets · Shopify -> /collections/gift-sets (expected /collections/all)
- **[missing_interaction]** `/` Missing on Shopify: button "Close cart" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: a "Browse the shop" (main)
  React link -> /shop
- **[missing_interaction]** `/about` Missing on Shopify: button "Close cart" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/about` Missing on Shopify: a "Browse the shop" (main)
  React link -> /shop
- **[interaction_target]** `/contact` "Name" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[interaction_target]** `/contact` "Email" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[interaction_target]** `/contact` "Topic" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[interaction_target]** `/contact` "Message" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[missing_interaction]** `/contact` Missing on Shopify: button "Close cart" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/contact` Missing on Shopify: a "Browse the shop" (main)
  React link -> /shop
- **[missing_interaction]** `/faq` Missing on Shopify: button "Close cart" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/faq` Missing on Shopify: a "Browse the shop" (main)
  React link -> /shop
- **[missing_interaction]** `/product/amber-hour` Missing on Shopify: button "Add to cart · $36" (main) — on 8 product pages
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/amber-hour` Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main) — on 3 product pages
  React link -> /product/cedar-and-smoke
- **[missing_interaction]** `/product/amber-hour` Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main) — on 3 product pages
  React link -> /product/fig-leaf
- **[missing_interaction]** `/product/amber-hour` Missing on Shopify: a "NewSalt & SageCandlesFrom $22" (main) — on 3 product pages
  React link -> /product/salt-and-sage
- **[missing_interaction]** `/product/amber-hour` Missing on Shopify: button "Close cart" (main) — on 10 product pages
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/amber-hour` Missing on Shopify: a "Browse the shop" (main) — on 10 product pages
  React link -> /shop
- **[missing_interaction]** `/product/amber-hour` Missing on Shopify: a "Amber HourCandlesFrom $26" (main) — on 3 product pages
  React link -> /product/amber-hour
- **[missing_interaction]** `/product/citrus-grove-spray` Missing on Shopify: a "Linen Room SprayRoom SpraysFrom $16" (main)
  React link -> /product/linen-room-spray
- **[missing_interaction]** `/product/linen-room-spray` Missing on Shopify: a "Citrus Grove SprayRoom SpraysFrom $16" (main)
  React link -> /product/citrus-grove-spray
- **[missing_interaction]** `/product/meadow-reed-diffuser` Missing on Shopify: a "NewWinter Orchard DiffuserDiffusersFrom $38" (main)
  React link -> /product/winter-orchard-diffuser
- **[missing_interaction]** `/product/the-cabin-trio` Missing on Shopify: a "BestsellerThe Slow Sunday SetGift SetsFrom $72" (main)
  React link -> /product/the-slow-sunday-set
- **[missing_interaction]** `/product/the-slow-sunday-set` Missing on Shopify: a "The Cabin TrioGift SetsFrom $84" (main)
  React link -> /product/the-cabin-trio
- **[missing_interaction]** `/product/winter-orchard-diffuser` Missing on Shopify: a "BestsellerMeadow Reed DiffuserDiffusersFrom $38" (main)
  React link -> /product/meadow-reed-diffuser
- **[interaction_target]** `/shop` "All" behaves differently — on 5 collection pages
  React: no visible effect · Shopify: opens overlay/modal
- **[interaction_target]** `/shop` "Candles" behaves differently — on 5 collection pages
  React: navigates to /shop · Shopify: navigates to /collections/candles
- **[interaction_target]** `/shop` "Diffusers" behaves differently — on 5 collection pages
  React: navigates to /shop · Shopify: navigates to /collections/diffusers
- **[interaction_target]** `/shop` "Room Sprays" behaves differently — on 5 collection pages
  React: navigates to /shop · Shopify: navigates to /collections/room-sprays
- **[interaction_target]** `/shop` "Gift Sets" behaves differently — on 5 collection pages
  React: navigates to /shop · Shopify: navigates to /collections/gift-sets
- **[missing_interaction]** `/shop` Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main)
  React link -> /product/cedar-and-smoke
- **[missing_interaction]** `/shop` Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main)
  React link -> /product/fig-leaf
- **[missing_interaction]** `/shop` Missing on Shopify: a "NewSalt & SageCandlesFrom $22" (main)
  React link -> /product/salt-and-sage
- **[missing_interaction]** `/shop` Missing on Shopify: a "Amber HourCandlesFrom $26" (main)
  React link -> /product/amber-hour
- **[missing_interaction]** `/shop` Missing on Shopify: a "BestsellerMeadow Reed DiffuserDiffusersFrom $38" (main)
  React link -> /product/meadow-reed-diffuser
- **[missing_interaction]** `/shop` Missing on Shopify: a "NewWinter Orchard DiffuserDiffusersFrom $38" (main)
  React link -> /product/winter-orchard-diffuser
- **[missing_interaction]** `/shop` Missing on Shopify: a "Linen Room SprayRoom SpraysFrom $16" (main)
  React link -> /product/linen-room-spray
- **[missing_interaction]** `/shop` Missing on Shopify: a "Citrus Grove SprayRoom SpraysFrom $16" (main)
  React link -> /product/citrus-grove-spray
- **[missing_interaction]** `/shop` Missing on Shopify: a "BestsellerThe Slow Sunday SetGift SetsFrom $72" (main)
  React link -> /product/the-slow-sunday-set
- **[missing_interaction]** `/shop` Missing on Shopify: a "The Cabin TrioGift SetsFrom $84" (main)
  React link -> /product/the-cabin-trio
- **[missing_interaction]** `/shop` Missing on Shopify: button "Close cart" (main) — on 5 collection pages
  Interactive element absent from the clone.
- **[missing_interaction]** `/shop` Missing on Shopify: a "Browse the shop" (main) — on 5 collection pages
  React link -> /shop

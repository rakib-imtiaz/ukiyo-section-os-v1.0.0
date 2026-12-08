# Interaction verification — iteration 1

React (truth): https://site1.179-197-243-215.sslip.io
Shopify (clone): https://manasites-build-3.myshopify.com

> Scoring note: parity = tested-equivalent / tested-total. Commerce/destructive controls
> (add-to-cart, buy, checkout, subscribe, form submits) are never clicked — they are verified
> statically ("Static" column) and count as tested. Header/footer controls are clicked once and
> the result is reused on every page ("Reused"); pages that share a template reuse the first
> page's results and click at most 3 controls of their own. Controls not clicked are
> untested and EXCLUDED from the score (reported as coverage_gap).

**Interaction parity: 73.6%** (301/409 tested elements behave the same)

| Route | Elements (R) | Tested | Same | Static | Missing | Different | Clicked | Reused | Untested | Seconds |
|---|---|---|---|---|---|---|---|---|---|---|
| / | 29 | 29 | 21 | 1 | 7 | 1 | 4 | 0 | 0 | 29 |
| /about | 20 | 20 | 16 | 1 | 3 | 1 | 0 | 1 | 0 | 4 |
| /contact | 23 | 23 | 15 | 2 | 3 | 5 | 4 | 1 | 0 | 24 |
| /faq | 26 | 26 | 22 | 1 | 3 | 1 | 7 | 1 | 0 | 36 |
| /product/amber-hour | 29 | 29 | 21 | 1 | 7 | 1 | 5 | 1 | 0 | 27 |
| /product/cedar-and-smoke (light) | 29 | 29 | 21 | 1 | 7 | 1 | 0 | 6 | 0 | 4 |
| /product/citrus-grove-spray (light) | 27 | 27 | 21 | 1 | 5 | 1 | 0 | 6 | 0 | 5 |
| /product/fig-leaf (light) | 29 | 29 | 21 | 1 | 7 | 1 | 0 | 6 | 0 | 6 |
| /product/linen-room-spray (light) | 27 | 27 | 21 | 1 | 5 | 1 | 0 | 6 | 0 | 4 |
| /product/meadow-reed-diffuser (light) | 27 | 27 | 21 | 1 | 5 | 1 | 0 | 6 | 0 | 4 |
| /product/salt-and-sage (light) | 29 | 29 | 21 | 1 | 7 | 1 | 0 | 6 | 0 | 4 |
| /product/the-cabin-trio (light) | 27 | 27 | 22 | 2 | 4 | 1 | 0 | 6 | 0 | 4 |
| /product/the-slow-sunday-set (light) | 27 | 27 | 22 | 2 | 4 | 1 | 0 | 6 | 0 | 4 |
| /product/winter-orchard-diffuser (light) | 27 | 27 | 21 | 1 | 5 | 1 | 0 | 6 | 0 | 5 |
| /shop | 33 | 33 | 15 | 1 | 13 | 5 | 5 | 1 | 0 | 35 |

## Behavioral differences (47)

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
- **[interaction_target]** `/` "Join the list for first access to new scents" behaves differently — on every page
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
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
- **[interaction_noop]** `/shop` "Candles" behaves differently
  React: navigates to /shop · Shopify: no visible effect
- **[interaction_noop]** `/shop` "Diffusers" behaves differently
  React: navigates to /shop · Shopify: no visible effect
- **[interaction_noop]** `/shop` "Room Sprays" behaves differently
  React: navigates to /shop · Shopify: no visible effect
- **[interaction_noop]** `/shop` "Gift Sets" behaves differently
  React: navigates to /shop · Shopify: no visible effect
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
- **[missing_interaction]** `/shop` Missing on Shopify: button "Close cart" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/shop` Missing on Shopify: a "Browse the shop" (main)
  React link -> /shop

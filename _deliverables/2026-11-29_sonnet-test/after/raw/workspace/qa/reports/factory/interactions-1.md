# Interaction verification — iteration 1

React (truth): https://site1.179-197-243-215.sslip.io
Shopify (clone): https://manasites-build-3.myshopify.com

> Scoring note: parity = tested-equivalent / tested-total. Commerce/destructive controls
> (add-to-cart, buy, checkout, subscribe, form submits) are never clicked — they are verified
> statically ("Static" column) and count as tested. Elements beyond the click budget are
> untested and EXCLUDED from the score (reported as coverage_gap).

**Interaction parity: 76.0%** (273/359 tested elements behave the same)

| Route | Elements (R) | Tested | Same | Static | Missing | Different | Clicked | Untested |
|---|---|---|---|---|---|---|---|---|
| / | 29 | 29 | 21 | 1 | 7 | 1 | 4 | 0 |
| /about | 20 | 20 | 16 | 1 | 3 | 1 | 1 | 0 |
| /contact | 23 | 23 | 15 | 2 | 3 | 5 | 5 | 0 |
| /faq | 26 | 26 | 22 | 1 | 3 | 1 | 8 | 0 |
| /product/amber-hour | 29 | 29 | 21 | 1 | 7 | 1 | 6 | 0 |
| /product/cedar-and-smoke | 29 | 29 | 21 | 1 | 7 | 1 | 6 | 0 |
| /product/citrus-grove-spray | 27 | 27 | 21 | 1 | 5 | 1 | 6 | 0 |
| /product/fig-leaf | 29 | 29 | 21 | 1 | 7 | 1 | 6 | 0 |
| /product/linen-room-spray | 27 | 27 | 21 | 1 | 5 | 1 | 6 | 0 |
| /product/meadow-reed-diffuser | 27 | 27 | 21 | 1 | 5 | 1 | 6 | 0 |
| /product/salt-and-sage | 29 | 29 | 21 | 1 | 7 | 1 | 6 | 0 |
| /product/the-cabin-trio | 27 | 27 | 22 | 2 | 4 | 1 | 6 | 0 |
| /product/the-slow-sunday-set | 27 | 27 | 22 | 2 | 4 | 1 | 6 | 0 |
| /product/winter-orchard-diffuser | 27 | 10 | 8 | 0 | 1 | 0 | 2 | 0 |
| /shop | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

## Behavioral differences (85)

- **[missing_interaction]** `/` Missing on Shopify: button "Open cart" (header)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main)
  React link -> /product/cedar-and-smoke
- **[missing_interaction]** `/` Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main)
  React link -> /product/fig-leaf
- **[missing_interaction]** `/` Missing on Shopify: a "BestsellerMeadow Reed DiffuserDiffusersFrom $38" (main)
  React link -> /product/meadow-reed-diffuser
- **[missing_interaction]** `/` Missing on Shopify: a "BestsellerThe Slow Sunday SetGift SetsFrom $72" (main)
  React link -> /product/the-slow-sunday-set
- **[interaction_target]** `/` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[missing_interaction]** `/` Missing on Shopify: button "Close cart" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: a "Browse the shop" (main)
  React link -> /shop
- **[missing_interaction]** `/about` Missing on Shopify: button "Open cart" (header)
  Interactive element absent from the clone.
- **[interaction_target]** `/about` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[missing_interaction]** `/about` Missing on Shopify: button "Close cart" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/about` Missing on Shopify: a "Browse the shop" (main)
  React link -> /shop
- **[missing_interaction]** `/contact` Missing on Shopify: button "Open cart" (header)
  Interactive element absent from the clone.
- **[interaction_target]** `/contact` "Name" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[interaction_target]** `/contact` "Email" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[interaction_target]** `/contact` "Topic" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[interaction_target]** `/contact` "Message" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[interaction_target]** `/contact` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[missing_interaction]** `/contact` Missing on Shopify: button "Close cart" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/contact` Missing on Shopify: a "Browse the shop" (main)
  React link -> /shop
- **[missing_interaction]** `/faq` Missing on Shopify: button "Open cart" (header)
  Interactive element absent from the clone.
- **[interaction_target]** `/faq` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[missing_interaction]** `/faq` Missing on Shopify: button "Close cart" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/faq` Missing on Shopify: a "Browse the shop" (main)
  React link -> /shop
- **[missing_interaction]** `/product/amber-hour` Missing on Shopify: button "Open cart" (header)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/amber-hour` Missing on Shopify: button "Add to cart · $36" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/amber-hour` Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main)
  React link -> /product/cedar-and-smoke
- **[missing_interaction]** `/product/amber-hour` Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main)
  React link -> /product/fig-leaf
- **[missing_interaction]** `/product/amber-hour` Missing on Shopify: a "NewSalt & SageCandlesFrom $22" (main)
  React link -> /product/salt-and-sage
- **[interaction_target]** `/product/amber-hour` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[missing_interaction]** `/product/amber-hour` Missing on Shopify: button "Close cart" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/amber-hour` Missing on Shopify: a "Browse the shop" (main)
  React link -> /shop
- **[missing_interaction]** `/product/cedar-and-smoke` Missing on Shopify: button "Open cart" (header)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/cedar-and-smoke` Missing on Shopify: button "Add to cart · $34" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/cedar-and-smoke` Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main)
  React link -> /product/fig-leaf
- **[missing_interaction]** `/product/cedar-and-smoke` Missing on Shopify: a "NewSalt & SageCandlesFrom $22" (main)
  React link -> /product/salt-and-sage
- **[missing_interaction]** `/product/cedar-and-smoke` Missing on Shopify: a "Amber HourCandlesFrom $26" (main)
  React link -> /product/amber-hour
- **[interaction_target]** `/product/cedar-and-smoke` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[missing_interaction]** `/product/cedar-and-smoke` Missing on Shopify: button "Close cart" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/cedar-and-smoke` Missing on Shopify: a "Browse the shop" (main)
  React link -> /shop
- **[missing_interaction]** `/product/citrus-grove-spray` Missing on Shopify: button "Open cart" (header)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/citrus-grove-spray` Missing on Shopify: button "Add to cart · $22" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/citrus-grove-spray` Missing on Shopify: a "Linen Room SprayRoom SpraysFrom $16" (main)
  React link -> /product/linen-room-spray
- **[interaction_target]** `/product/citrus-grove-spray` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[missing_interaction]** `/product/citrus-grove-spray` Missing on Shopify: button "Close cart" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/citrus-grove-spray` Missing on Shopify: a "Browse the shop" (main)
  React link -> /shop
- **[missing_interaction]** `/product/fig-leaf` Missing on Shopify: button "Open cart" (header)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/fig-leaf` Missing on Shopify: button "Add to cart · $32" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/fig-leaf` Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main)
  React link -> /product/cedar-and-smoke
- **[missing_interaction]** `/product/fig-leaf` Missing on Shopify: a "NewSalt & SageCandlesFrom $22" (main)
  React link -> /product/salt-and-sage
- **[missing_interaction]** `/product/fig-leaf` Missing on Shopify: a "Amber HourCandlesFrom $26" (main)
  React link -> /product/amber-hour
- **[interaction_target]** `/product/fig-leaf` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[missing_interaction]** `/product/fig-leaf` Missing on Shopify: button "Close cart" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/fig-leaf` Missing on Shopify: a "Browse the shop" (main)
  React link -> /shop
- **[missing_interaction]** `/product/linen-room-spray` Missing on Shopify: button "Open cart" (header)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/linen-room-spray` Missing on Shopify: button "Add to cart · $22" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/linen-room-spray` Missing on Shopify: a "Citrus Grove SprayRoom SpraysFrom $16" (main)
  React link -> /product/citrus-grove-spray
- **[interaction_target]** `/product/linen-room-spray` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[missing_interaction]** `/product/linen-room-spray` Missing on Shopify: button "Close cart" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/linen-room-spray` Missing on Shopify: a "Browse the shop" (main)
  React link -> /shop
- **[missing_interaction]** `/product/meadow-reed-diffuser` Missing on Shopify: button "Open cart" (header)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/meadow-reed-diffuser` Missing on Shopify: button "Add to cart · $54" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/meadow-reed-diffuser` Missing on Shopify: a "NewWinter Orchard DiffuserDiffusersFrom $38" (main)
  React link -> /product/winter-orchard-diffuser
- **[interaction_target]** `/product/meadow-reed-diffuser` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[missing_interaction]** `/product/meadow-reed-diffuser` Missing on Shopify: button "Close cart" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/meadow-reed-diffuser` Missing on Shopify: a "Browse the shop" (main)
  React link -> /shop
- **[missing_interaction]** `/product/salt-and-sage` Missing on Shopify: button "Open cart" (header)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/salt-and-sage` Missing on Shopify: button "Add to cart · $32" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/salt-and-sage` Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main)
  React link -> /product/cedar-and-smoke
- **[missing_interaction]** `/product/salt-and-sage` Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main)
  React link -> /product/fig-leaf
- **[missing_interaction]** `/product/salt-and-sage` Missing on Shopify: a "Amber HourCandlesFrom $26" (main)
  React link -> /product/amber-hour
- **[interaction_target]** `/product/salt-and-sage` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[missing_interaction]** `/product/salt-and-sage` Missing on Shopify: button "Close cart" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/salt-and-sage` Missing on Shopify: a "Browse the shop" (main)
  React link -> /shop
- **[missing_interaction]** `/product/the-cabin-trio` Missing on Shopify: button "Open cart" (header)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/the-cabin-trio` Missing on Shopify: a "BestsellerThe Slow Sunday SetGift SetsFrom $72" (main)
  React link -> /product/the-slow-sunday-set
- **[interaction_target]** `/product/the-cabin-trio` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[missing_interaction]** `/product/the-cabin-trio` Missing on Shopify: button "Close cart" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/the-cabin-trio` Missing on Shopify: a "Browse the shop" (main)
  React link -> /shop
- **[missing_interaction]** `/product/the-slow-sunday-set` Missing on Shopify: button "Open cart" (header)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/the-slow-sunday-set` Missing on Shopify: a "The Cabin TrioGift SetsFrom $84" (main)
  React link -> /product/the-cabin-trio
- **[interaction_target]** `/product/the-slow-sunday-set` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[missing_interaction]** `/product/the-slow-sunday-set` Missing on Shopify: button "Close cart" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/product/the-slow-sunday-set` Missing on Shopify: a "Browse the shop" (main)
  React link -> /shop
- **[missing_interaction]** `/product/winter-orchard-diffuser` Missing on Shopify: button "Open cart" (header)
  Interactive element absent from the clone.

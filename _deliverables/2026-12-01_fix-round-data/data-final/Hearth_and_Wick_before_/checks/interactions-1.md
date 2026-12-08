# Interaction verification — iteration 1

React (truth): https://site1.179-197-243-215.sslip.io
Shopify (clone): https://manasites-build-2.myshopify.com

> Scoring note: parity = tested-equivalent / tested-total. Commerce/destructive controls
> (add-to-cart, buy, checkout, subscribe, form submits) are never clicked — they are verified
> statically ("Static" column) and count as tested. Elements beyond the click budget are
> untested and EXCLUDED from the score (reported as coverage_gap).

**Interaction parity: 84.2%** (202/240 tested elements behave the same)

| Route | Elements (R) | Tested | Same | Static | Missing | Different | Clicked | Untested |
|---|---|---|---|---|---|---|---|---|
| / | 29 | 29 | 23 | 1 | 4 | 2 | 6 | 0 |
| /about | 20 | 20 | 18 | 1 | 0 | 2 | 3 | 0 |
| /collections/bestsellers | 19 | 19 | 16 | 1 | 1 | 2 | 3 | 0 |
| /contact | 23 | 23 | 17 | 2 | 0 | 6 | 7 | 0 |
| /faq | 26 | 26 | 24 | 1 | 0 | 2 | 10 | 0 |
| /product/amber-hour | 29 | 29 | 24 | 2 | 3 | 2 | 8 | 0 |
| /product/cedar-and-smoke | 29 | 29 | 24 | 2 | 3 | 2 | 8 | 0 |
| /product/citrus-grove-spray | 27 | 27 | 24 | 2 | 1 | 2 | 8 | 0 |
| /product/fig-leaf | 29 | 29 | 24 | 2 | 3 | 2 | 8 | 0 |
| /product/linen-room-spray | 27 | 9 | 8 | 0 | 0 | 0 | 2 | 0 |
| /product/meadow-reed-diffuser | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| /product/salt-and-sage | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| /product/the-cabin-trio | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| /product/the-slow-sunday-set | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| /product/winter-orchard-diffuser | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| /shop | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

## Behavioral differences (37)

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
- **[interaction_target]** `/` "Close cart" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi
- **[interaction_target]** `/about` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[interaction_target]** `/about` "Close cart" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi
- **[missing_interaction]** `/collections/bestsellers` Missing on Shopify: a "Back to the shop" (main)
  React link -> /shop
- **[interaction_target]** `/collections/bestsellers` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[interaction_target]** `/collections/bestsellers` "Close cart" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi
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
- **[interaction_target]** `/contact` "Close cart" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi
- **[interaction_target]** `/faq` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[interaction_target]** `/faq` "Close cart" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi
- **[missing_interaction]** `/product/amber-hour` Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main)
  React link -> /product/cedar-and-smoke
- **[missing_interaction]** `/product/amber-hour` Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main)
  React link -> /product/fig-leaf
- **[missing_interaction]** `/product/amber-hour` Missing on Shopify: a "NewSalt & SageCandlesFrom $22" (main)
  React link -> /product/salt-and-sage
- **[interaction_target]** `/product/amber-hour` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[interaction_target]** `/product/amber-hour` "Close cart" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi
- **[missing_interaction]** `/product/cedar-and-smoke` Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main)
  React link -> /product/fig-leaf
- **[missing_interaction]** `/product/cedar-and-smoke` Missing on Shopify: a "NewSalt & SageCandlesFrom $22" (main)
  React link -> /product/salt-and-sage
- **[missing_interaction]** `/product/cedar-and-smoke` Missing on Shopify: a "Amber HourCandlesFrom $26" (main)
  React link -> /product/amber-hour
- **[interaction_target]** `/product/cedar-and-smoke` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[interaction_target]** `/product/cedar-and-smoke` "Close cart" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi
- **[missing_interaction]** `/product/citrus-grove-spray` Missing on Shopify: a "Linen Room SprayRoom SpraysFrom $16" (main)
  React link -> /product/linen-room-spray
- **[interaction_target]** `/product/citrus-grove-spray` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[interaction_target]** `/product/citrus-grove-spray` "Close cart" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi
- **[missing_interaction]** `/product/fig-leaf` Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main)
  React link -> /product/cedar-and-smoke
- **[missing_interaction]** `/product/fig-leaf` Missing on Shopify: a "NewSalt & SageCandlesFrom $22" (main)
  React link -> /product/salt-and-sage
- **[missing_interaction]** `/product/fig-leaf` Missing on Shopify: a "Amber HourCandlesFrom $26" (main)
  React link -> /product/amber-hour
- **[interaction_target]** `/product/fig-leaf` "Join the list for first access to new scents" behaves differently
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
- **[interaction_target]** `/product/fig-leaf` "Close cart" behaves differently
  React: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi · Shopify: error: elementHandle.click: Timeout 4000ms exceeded.
  Call log:
    - attempting click action
      2 × waiting for element to be vi

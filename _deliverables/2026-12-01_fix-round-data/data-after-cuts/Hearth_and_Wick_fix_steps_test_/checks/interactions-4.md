# Interaction verification — iteration 4

React (truth): https://site1.179-197-243-215.sslip.io
Shopify (clone): https://manasites-build-3.myshopify.com

> Scoring note: parity = tested-equivalent / tested-total. Commerce/destructive controls
> (add-to-cart, buy, checkout, subscribe, form submits) are never clicked — they are verified
> statically ("Static" column) and count as tested. Header/footer controls are clicked once and
> the result is reused on every page ("Reused"); pages that share a template reuse the first
> page's results and click at most 3 controls of their own. Controls not clicked are
> untested and EXCLUDED from the score (reported as coverage_gap).

**Interaction parity: 96.2%** (358/372 tested elements behave the same; 14 untested, excluded)

| Route | Elements (R) | Tested | Same | Static | Missing | Different | Clicked | Reused | Untested | Seconds |
|---|---|---|---|---|---|---|---|---|---|---|
| / | 29 | 28 | 28 | 1 | 0 | 0 | 6 | 0 | 1 | 49 |
| /about | 20 | 19 | 19 | 1 | 0 | 0 | 1 | 2 | 1 | 15 |
| /contact | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /faq | 26 | 25 | 25 | 1 | 0 | 0 | 8 | 2 | 1 | 51 |
| /product/amber-hour | 29 | 28 | 28 | 2 | 0 | 0 | 6 | 2 | 1 | 38 |
| /product/cedar-and-smoke (light) | 29 | 28 | 28 | 2 | 0 | 0 | 0 | 8 | 1 | 5 |
| /product/citrus-grove-spray (light) | 27 | 26 | 26 | 2 | 0 | 0 | 0 | 8 | 1 | 5 |
| /product/fig-leaf (light) | 29 | 28 | 28 | 2 | 0 | 0 | 0 | 8 | 1 | 4 |
| /product/linen-room-spray (light) | 27 | 26 | 26 | 2 | 0 | 0 | 0 | 8 | 1 | 4 |
| /product/meadow-reed-diffuser (light) | 27 | 26 | 26 | 2 | 0 | 0 | 0 | 8 | 1 | 4 |
| /product/salt-and-sage (light) | 29 | 28 | 28 | 2 | 0 | 0 | 0 | 8 | 1 | 5 |
| /product/the-cabin-trio (light) | 27 | 26 | 26 | 2 | 0 | 0 | 0 | 8 | 1 | 4 |
| /product/the-slow-sunday-set (light) | 27 | 26 | 26 | 2 | 0 | 0 | 0 | 8 | 1 | 4 |
| /product/winter-orchard-diffuser (light) | 27 | 26 | 26 | 2 | 0 | 0 | 0 | 8 | 1 | 3 |
| /shop | 33 | 32 | 18 | 1 | 6 | 8 | 6 | 2 | 1 | 47 |
| /shop?cat=candles (light) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /shop?cat=diffusers (light) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /shop?cat=gift-sets (light) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /shop?cat=room-sprays (light) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |

## Behavioral differences (14)

- **[interaction_target]** `/shop` "All" behaves differently
  React: no visible effect · Shopify: opens overlay/modal
- **[interaction_target]** `/shop` "Candles" behaves differently
  React: navigates to /shop · Shopify: navigates to /collections/candles
- **[interaction_target]** `/shop` "Diffusers" behaves differently
  React: navigates to /shop · Shopify: navigates to /collections/diffusers
- **[interaction_target]** `/shop` "Room Sprays" behaves differently
  React: navigates to /shop · Shopify: navigates to /collections/room-sprays
- **[interaction_target]** `/shop` "Gift Sets" behaves differently
  React: navigates to /shop · Shopify: navigates to /collections/gift-sets
- **[missing_interaction]** `/shop` Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main)
  React link -> /product/cedar-and-smoke
- **[missing_interaction]** `/shop` Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main)
  React link -> /product/fig-leaf
- **[missing_interaction]** `/shop` Missing on Shopify: a "NewSalt & SageCandlesFrom $22" (main)
  React link -> /product/salt-and-sage
- **[missing_interaction]** `/shop` Missing on Shopify: a "BestsellerMeadow Reed DiffuserDiffusersFrom $38" (main)
  React link -> /product/meadow-reed-diffuser
- **[missing_interaction]** `/shop` Missing on Shopify: a "NewWinter Orchard DiffuserDiffusersFrom $38" (main)
  React link -> /product/winter-orchard-diffuser
- **[missing_interaction]** `/shop` Missing on Shopify: a "BestsellerThe Slow Sunday SetGift SetsFrom $72" (main)
  React link -> /product/the-slow-sunday-set
- **[interaction_target]** `/shop` Link "Candles" points to the wrong place — on every page
  React -> /shop?cat=Candles · Shopify -> /collections/candles (expected /collections/all)
- **[interaction_target]** `/shop` Link "Diffusers" points to the wrong place — on every page
  React -> /shop?cat=Diffusers · Shopify -> /collections/diffusers (expected /collections/all)
- **[interaction_target]** `/shop` Link "Gift sets" points to the wrong place — on every page
  React -> /shop?cat=Gift%20Sets · Shopify -> /collections/gift-sets (expected /collections/all)

# Interaction verification — iteration 1

React (truth): https://site1.179-197-243-215.sslip.io
Shopify (clone): https://manasites-build-2.myshopify.com

> Scoring note: parity = tested-equivalent / tested-total. Commerce/destructive controls
> (add-to-cart, buy, checkout, subscribe, form submits) are never clicked — they are verified
> statically ("Static" column) and count as tested. Header/footer controls are clicked once and
> the result is reused on every page ("Reused"); pages that share a template reuse the first
> page's results and click at most 3 controls of their own. Controls not clicked are
> untested and EXCLUDED from the score (reported as coverage_gap).

**Interaction parity: 59.1%** (97/164 tested elements behave the same)

| Route | Elements (R) | Tested | Same | Static | Missing | Different | Clicked | Reused | Untested | Seconds |
|---|---|---|---|---|---|---|---|---|---|---|
| / | 29 | 29 | 22 | 1 | 2 | 5 | 5 | 0 | 0 | 40 |
| /about | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /contact | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /faq | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /product/amber-hour | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /product/cedar-and-smoke (light) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /product/citrus-grove-spray (light) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /product/fig-leaf (light) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /product/linen-room-spray (light) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /product/meadow-reed-diffuser (light) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /product/salt-and-sage (light) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /product/the-cabin-trio (light) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /product/the-slow-sunday-set (light) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /product/winter-orchard-diffuser (light) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | - |
| /shop | 33 | 33 | 21 | 1 | 2 | 10 | 5 | 2 | 0 | 38 |
| /shop?cat=Candles (light) | 27 | 27 | 15 | 1 | 2 | 10 | 0 | 7 | 0 | 6 |
| /shop?cat=Diffusers (light) | 25 | 25 | 13 | 1 | 2 | 10 | 0 | 7 | 0 | 6 |
| /shop?cat=Gift%20Sets (light) | 25 | 25 | 13 | 1 | 2 | 10 | 0 | 7 | 0 | 4 |
| /shop?cat=Room%20Sprays (light) | 25 | 25 | 13 | 1 | 2 | 10 | 0 | 7 | 0 | 7 |

## Behavioral differences (14)

- **[interaction_target]** `/` "Open cart" behaves differently — on every page
  React: no visible effect · Shopify: navigates to /cart
  Shopify console errors: Failed to load resource: the server responded with a status of 404 ()
- **[interaction_target]** `/` "Join the list for first access to new scents" behaves differently — on every page
  React: no visible effect · Shopify: mutates DOM (+21 nodes)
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
- **[missing_interaction]** `/shop` Missing on Shopify: button "Close cart" (main) — on 5 collection pages
  Interactive element absent from the clone.
- **[missing_interaction]** `/shop` Missing on Shopify: a "Browse the shop" (main) — on 5 collection pages
  React link -> /shop

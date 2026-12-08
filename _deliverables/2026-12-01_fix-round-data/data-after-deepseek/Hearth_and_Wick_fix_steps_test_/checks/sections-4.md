# Section comparison — iteration 4

React (truth): https://site1.179-197-243-215.sslip.io
Shopify (clone): https://manasites-build-3.myshopify.com

> Scoring note (version 2): the text subscore blends per-section text similarity with structure:
> pairScore = 0.8 x textScore + 0.2 x (structureMatch ? 1 : 0), where structureMatch = about the same number
> of images, links and headings. The per-section `textScore` column below stays pure text similarity.
> Not checked (left out of the score): /contact (the React page shows no content bands); /shop?cat=candles (the React page shows no content bands); /shop?cat=diffusers (the React page shows no content bands); /shop?cat=gift-sets (the React page shows no content bands); /shop?cat=room-sprays (the React page shows no content bands).

> Prices are compared without their currency; "You may also like" bands match on their heading.

> Shared templates: product (10 pages), collection (5 pages). Each counts as one page in the score; the same finding on its pages is one issue.

**Section presence: 100.0%** (10.2/10.2) · **Text match: 97.2%**

| Route | Status | Sections (R) | Matched | Missing | Extra | Text |
|---|---|---|---|---|---|---|
| / | ok | 4 | 4 | 0 | 0 | 100% |
| /about | ok | 3 | 3 | 0 | 0 | 100% |
| /contact | not_checked | 0 | 0 | 0 | 0 | - |
| /faq | ok | 1 | 1 | 0 | 0 | 100% |
| /product/amber-hour | ok | 2 | 2 | 0 | 0 | 100% |
| /product/cedar-and-smoke | ok | 2 | 2 | 0 | 0 | 100% |
| /product/citrus-grove-spray | ok | 2 | 2 | 0 | 0 | 100% |
| /product/fig-leaf | ok | 2 | 2 | 0 | 0 | 100% |
| /product/linen-room-spray | ok | 2 | 2 | 0 | 0 | 100% |
| /product/meadow-reed-diffuser | ok | 2 | 2 | 0 | 0 | 100% |
| /product/salt-and-sage | ok | 2 | 2 | 0 | 0 | 100% |
| /product/the-cabin-trio | ok | 2 | 2 | 0 | 0 | 100% |
| /product/the-slow-sunday-set | ok | 2 | 2 | 0 | 0 | 100% |
| /product/winter-orchard-diffuser | ok | 2 | 2 | 0 | 0 | 100% |
| /shop | ok | 1 | 1 | 0 | 1 | 97% |
| /shop?cat=candles | not_checked | 0 | 0 | 0 | 0 | - |
| /shop?cat=diffusers | not_checked | 0 | 0 | 0 | 0 | - |
| /shop?cat=gift-sets | not_checked | 0 | 0 | 0 | 0 | - |
| /shop?cat=room-sprays | not_checked | 0 | 0 | 0 | 0 | - |

## Issues (1)

- **[extra_section]** `/shop` Extra Shopify section not in React: "all candles diffusers room sprays gift sets sort"
  Excerpt: All Candles Diffusers Room Sprays Gift Sets Sort by Featured Price: low to high Price: high to low Name A to Z 10 products

Screenshots: `qa/screenshots/factory/4/<route>/{react,shopify}-{desktop,mobile}.png`

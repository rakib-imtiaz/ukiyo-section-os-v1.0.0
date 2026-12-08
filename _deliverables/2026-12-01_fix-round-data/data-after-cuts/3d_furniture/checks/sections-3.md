# Section comparison — iteration 3

React (truth): https://zapjjhodwyqyk.kimi.page
Shopify (clone): https://manasites-build-1.myshopify.com

> Scoring note: the text subscore blends per-section text similarity with DOM structure:
> pairScore = 0.8 x textScore + 0.2 x (structureMatch ? 1 : 0). The per-section `textScore`
> column below stays pure text similarity; `structureMatch` shows the structure signal.
> Prices are compared without their currency; "You may also like" bands match on their heading.

**Section presence: 100.0%** (106/106) · **Text match: 79.5%**

| Route | Status | Sections (R) | Matched | Missing | Extra | Text |
|---|---|---|---|---|---|---|
| / | ok | 7 | 7 | 0 | 0 | 98% |
| /about | ok | 9 | 9 | 0 | 0 | 100% |
| /collection | ok | 12 | 12 | 0 | 0 | 100% |
| /custom-furniture | ok | 7 | 7 | 0 | 0 | 99% |
| /dog-kennels | ok | 12 | 12 | 0 | 0 | 100% |
| /journal | ok | 7 | 7 | 0 | 0 | 98% |
| /kitchen | ok | 11 | 11 | 0 | 0 | 100% |
| /seating | ok | 11 | 11 | 0 | 0 | 99% |
| /storage | ok | 11 | 11 | 0 | 0 | 99% |
| /tables | ok | 10 | 10 | 0 | 0 | 100% |
| /woodsmiths | ok | 9 | 9 | 0 | 0 | 100% |

## Issues (3)

- **[text_drift]** `/` "Furniture with a past worth preserving." text drifts from React (83% match)
  React strings missing/different on Shopify:
  > T01 Dining Table · View piece S01 Slab Bench · View piece VIOR WOODWORKS — MADE TO ORDER Furniture with a past worth preserving.
  > Explore the collection Watch the room take shape 03 A place to gather.
  > A solid-timber bench pulls up beside the table, grain running with it.
- **[text_drift]** `/custom-furniture` "perspective front side top tables coffee table white" text drifts from React (89% match)
  React strings missing/different on Shopify:
  > PERSPECTIVE FRONT SIDE TOP TABLES · COFFEE TABLE · WHITE OAK · SPRAY FINISH (STANDARD) ESTIMATED TOTAL $1,450 WOOD SPECIES VIEW GRAIN White Oak Black Walnut Smoked Oak Hard Maple American Cherry Pale Ash Mahogany White Oak No surcharge Cedar is available as a choice for outdoor custom orders only.
  > Mahogany carries no surcharge on custom orders..
  > SIZE Coffee table End table Sofa table Dining · 6' Dining · 8' 48 × 24 in COFFEE-TABLE DESIGN Upright table Low slab table Legacy S-curved base The Upright table follows the supplied 360-degree design: a contoured slab, two open trestle frames, and a low curved stretcher.
- **[text_drift]** `/journal` "Furniture with a past worth preserving." text drifts from React (83% match)
  React strings missing/different on Shopify:
  > T01 Dining Table · View piece S01 Slab Bench · View piece VIOR WOODWORKS — MADE TO ORDER Furniture with a past worth preserving.
  > Explore the collection Watch the room take shape 03 A place to gather.
  > A solid-timber bench pulls up beside the table, grain running with it.

Screenshots: `qa/screenshots/factory/3/<route>/{react,shopify}-{desktop,mobile}.png`

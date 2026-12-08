# Section comparison — iteration 2

React (truth): https://zapjjhodwyqyk.kimi.page
Shopify (clone): https://manasites-build-1.myshopify.com

> Scoring note: the text subscore blends per-section text similarity with DOM structure:
> pairScore = 0.8 x textScore + 0.2 x (structureMatch ? 1 : 0). The per-section `textScore`
> column below stays pure text similarity; `structureMatch` shows the structure signal.
> Prices are compared without their currency; "You may also like" bands match on their heading.

**Section presence: 93.4%** (99/106) · **Text match: 75.9%**

| Route | Status | Sections (R) | Matched | Missing | Extra | Text |
|---|---|---|---|---|---|---|
| / | ok | 7 | 7 | 0 | 0 | 95% |
| /about | ok | 9 | 9 | 0 | 0 | 100% |
| /collection | ok | 12 | 12 | 0 | 0 | 92% |
| /custom-furniture | ok | 7 | 7 | 0 | 0 | 93% |
| /dog-kennels | ok | 12 | 12 | 0 | 0 | 96% |
| /journal | missing_page | 7 | 0 | 7 | 0 | - |
| /kitchen | ok | 11 | 11 | 0 | 0 | 95% |
| /seating | ok | 11 | 11 | 0 | 0 | 95% |
| /storage | ok | 11 | 11 | 0 | 0 | 91% |
| /tables | ok | 10 | 10 | 0 | 0 | 99% |
| /woodsmiths | ok | 9 | 9 | 0 | 0 | 94% |

## Issues (17)

- **[text_drift]** `/` "Furniture with a past worth preserving." text drifts from React (70% match)
  React strings missing/different on Shopify:
  > T01 Dining Table · View piece S01 Slab Bench · View piece VIOR WOODWORKS — MADE TO ORDER Furniture with a past worth preserving.
  > Explore the collection Watch the room take shape 03 A place to gather.
  > A solid-timber bench pulls up beside the table, grain running with it.
- **[text_drift]** `/collection` "New in the shop." text drifts from React (73% match)
  React strings missing/different on Shopify:
  > NEW QUICK VIEW WHITE BLACK SMOKED HARD T01 Dining Table TABLES $8,000 NEW QUICK VIEW WHITE BLACK SMOKED HARD T08 Trestle Dining Table TABLES $6,200 NEW QUICK VIEW WHITE BLACK SMOKED HARD T09 Low Coffee Table TABLES $2,300 NEW QUICK VIEW WHITE BLACK SMOKED HARD S01 Slab Bench SEATING $1,450
- **[text_drift]** `/collection` "For the bedroom." text drifts from React (80% match)
  React strings missing/different on Shopify:
  > COMING SOON QUICK VIEW WHITE BLACK SMOKED HARD BD01 Floating Bed Frame BEDROOM $5,000 QUICK VIEW WHITE BLACK SMOKED HARD BD02 Nightstand BEDROOM $680 QUICK VIEW WHITE BLACK SMOKED HARD BD03 Live Edge Mirror BEDROOM $640
- **[text_drift]** `/collection` "Fair questions." text drifts from React (62% match)
  Wording differs — compare the screenshots.
- **[text_drift]** `/custom-furniture` "perspective front side top tables coffee table white" text drifts from React (89% match)
  React strings missing/different on Shopify:
  > PERSPECTIVE FRONT SIDE TOP TABLES · COFFEE TABLE · WHITE OAK · SPRAY FINISH (STANDARD) ESTIMATED TOTAL $1,450 WOOD SPECIES VIEW GRAIN White Oak Black Walnut Smoked Oak Hard Maple American Cherry Pale Ash Mahogany White Oak No surcharge Cedar is available as a choice for outdoor custom orders only.
  > Mahogany carries no surcharge on custom orders..
  > SIZE Coffee table End table Sofa table Dining · 6' Dining · 8' 48 × 24 in COFFEE-TABLE DESIGN Upright table Low slab table Legacy S-curved base The Upright table follows the supplied 360-degree design: a contoured slab, two open trestle frames, and a low curved stretcher.
- **[text_drift]** `/custom-furniture` "Fair questions." text drifts from React (62% match)
  Wording differs — compare the screenshots.
- **[text_drift]** `/dog-kennels` "Fair questions." text drifts from React (59% match)
  Wording differs — compare the screenshots.
- **[missing_page]** `/journal` Shopify page /blogs/field-notes does not exist (HTTP 404)
  React route /journal (7 sections) has no working Shopify counterpart at /blogs/field-notes.
- **[text_drift]** `/kitchen` "What each piece is for." text drifts from React (85% match)
  React strings missing/different on Shopify:
  > PIECE WHAT IT DOES WOOD PRICE SHIPS K01 Slab Cutting Board Set Three boards (16, 12, 8 in) cut from one flitch, finished in Odie's Oil Black walnut or maple $450 2 to 3 weeks K02 Magnetic Knife Holder A wall-mounted rail with rare-earth magnets for a full chef's set Black walnut $140 2 to 3 weeks K03 Coffee Pour-Over Stand Includes 100 filters and your choice of ceramic filter housing Black walnut $150 2 to 3 weeks K04 Kitchen Island Top Butcher-block or slab top, built to your kitchen plan All six standard species $2,400 8 to 12 weeks
- **[text_drift]** `/kitchen` "Fair questions." text drifts from React (62% match)
  Wording differs — compare the screenshots.
- **[text_drift]** `/seating` "The collection." text drifts from React (88% match)
  React strings missing/different on Shopify:
  > NEW QUICK VIEW WHITE BLACK SMOKED HARD S01 Slab Bench SEATING $1,450 COMING SOON QUICK VIEW WHITE BLACK SMOKED HARD S02 Mudroom Bench Cabinet SEATING $1,950
- **[text_drift]** `/seating` "Fair questions." text drifts from React (63% match)
  Wording differs — compare the screenshots.
- **[text_drift]** `/storage` "The collection." text drifts from React (86% match)
  React strings missing/different on Shopify:
  > QUICK VIEW WHITE BLACK SMOKED HARD ST01 Wall Shelving STORAGE $3,200 QUICK VIEW WHITE BLACK SMOKED HARD ST02 Sideboard STORAGE $3,800 QUICK VIEW WHITE BLACK SMOKED HARD ST03 Bookshelf STORAGE $2,200 NEW QUICK VIEW WHITE BLACK SMOKED HARD ST04 Golf Bag Storage STORAGE $1,850 QUICK VIEW BLACK WHITE ST05 Coat Rack STORAGE $420
- **[text_drift]** `/storage` "What each piece is for." text drifts from React (60% match)
  React strings missing/different on Shopify:
  > PIECE WHAT IT DOES SIZING ST01 Wall Shelving Wall-mounted rails with floating shelves and a closed cabinet, 6 ft tall Widths fully adjustable ST02 Sideboard Four-door case with dovetailed casework Sized with you ST03 Bookshelf Architectural open shelves in an interlocking solid-timber frame 36 in wide, 78 in tall ST04 Golf Bag Storage Shelves, accessory drawer, and full-height open bag bay One, two, or four bags ST05 Coat Rack Five pegs on a solid hardwood wall-mounted rail 80 cm wide
- **[text_drift]** `/storage` "Fair questions." text drifts from React (61% match)
  Wording differs — compare the screenshots.
- **[text_drift]** `/tables` "The collection." text drifts from React (89% match)
  React strings missing/different on Shopify:
  > NEW QUICK VIEW WHITE BLACK SMOKED HARD T01 Dining Table TABLES $8,000 QUICK VIEW WHITE BLACK SMOKED HARD T02 Dining Table TABLES $5,000 QUICK VIEW WHITE BLACK SMOKED HARD T03 Coffee Table TABLES $2,300 QUICK VIEW WHITE BLACK SMOKED HARD T04 End Table TABLES $800 QUICK VIEW WHITE BLACK SMOKED HARD T05 Sofa Table TABLES SINGLE OR DOUBLE WATERFALL $1,400 QUICK VIEW WHITE BLACK SMOKED HARD T06 Coffee Table TABLES SINGLE OR DOUBLE WATERFALL $3,100 QUICK VIEW WHITE BLACK SMOKED HARD T07 Farmhouse Dining Table TABLES $3,600 NEW QUICK VIEW WHITE BLACK SMOKED HARD T08 Trestle Dining Table TABLES $6,200 NEW QUICK VIEW WHITE BLACK SMOKED HARD T09 Low Coffee Table TABLES $2,300
- **[text_drift]** `/woodsmiths` "Fair questions." text drifts from React (43% match)
  Wording differs — compare the screenshots.

Screenshots: `qa/screenshots/factory/2/<route>/{react,shopify}-{desktop,mobile}.png`

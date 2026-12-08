# Section comparison — iteration 2

React (truth): https://zapjjhodwyqyk.kimi.page
Shopify (clone): https://manasites-build-1.myshopify.com

> Scoring note (version 2): the text subscore blends per-section text similarity with structure:
> pairScore = 0.8 x textScore + 0.2 x (structureMatch ? 1 : 0), where structureMatch = about the same number
> of images, links and headings. The per-section `textScore` column below stays pure text similarity.
> Prices are compared without their currency; "You may also like" bands match on their heading.

**Section presence: 92.5%** (98/106) · **Text match: 94.9%**

| Route | Status | Sections (R) | Matched | Missing | Extra | Text |
|---|---|---|---|---|---|---|
| / | ok | 7 | 7 | 0 | 0 | 92% |
| /about | ok | 9 | 9 | 0 | 0 | 100% |
| /collection | ok | 12 | 11 | 1 | 1 | 95% |
| /custom-furniture | ok | 7 | 7 | 0 | 0 | 98% |
| /dog-kennels | ok | 12 | 12 | 0 | 0 | 100% |
| /journal | missing_page | 7 | 0 | 7 | 0 | - |
| /kitchen | ok | 11 | 11 | 0 | 0 | 98% |
| /seating | ok | 11 | 11 | 0 | 0 | 99% |
| /storage | ok | 11 | 11 | 0 | 0 | 95% |
| /tables | ok | 10 | 10 | 0 | 0 | 99% |
| /woodsmiths | ok | 9 | 9 | 0 | 0 | 100% |

## Issues (9)

- **[text_drift]** `/` "Furniture with a past worth preserving." text drifts from React (48% match)
  React strings missing/different on Shopify:
  > VIOR WOODWORKS — MADE TO ORDER Furniture with a past worth preserving.
  > Handcrafted from downed trees and locally sourced timber.
  > Pieces made to become part of your home.
- **[text_drift]** `/collection` "New in the shop." text drifts from React (73% match)
  React strings missing/different on Shopify:
  > NEW QUICK VIEW WHITE BLACK SMOKED HARD T01 Dining Table TABLES $8,000 NEW QUICK VIEW WHITE BLACK SMOKED HARD T08 Trestle Dining Table TABLES $6,200 NEW QUICK VIEW WHITE BLACK SMOKED HARD T09 Low Coffee Table TABLES $2,300 NEW QUICK VIEW WHITE BLACK SMOKED HARD S01 Slab Bench SEATING $1,450
- **[text_drift]** `/collection` "For the bedroom." text drifts from React (80% match)
  React strings missing/different on Shopify:
  > COMING SOON QUICK VIEW WHITE BLACK SMOKED HARD BD01 Floating Bed Frame BEDROOM $5,000 QUICK VIEW WHITE BLACK SMOKED HARD BD02 Nightstand BEDROOM $680 QUICK VIEW WHITE BLACK SMOKED HARD BD03 Live Edge Mirror BEDROOM $640
- **[missing_section]** `/collection` Missing section: "What owners say." (band 10 of 12)
  React band at y=7016 (677px, 4 media, 0 links). Excerpt: What owners say. The live-edge table is the first thing guests ask about. You can read the whole tree in it, and the founder walked us through exactly where it grew. RACHEL & TOM BRENNER · T01 DINING 
- **[extra_section]** `/collection` Extra Shopify section not in React: "What ownerssay."
  Excerpt: What ownerssay. The live-edge table is the first thing guests ask about. You can read the whole tree in it, and the founder walked us through exactly where it g
- **[text_drift]** `/custom-furniture` "perspective front side top tables coffee table white" text drifts from React (87% match)
  React strings missing/different on Shopify:
  > PERSPECTIVE FRONT SIDE TOP TABLES · COFFEE TABLE · WHITE OAK · SPRAY FINISH (STANDARD) ESTIMATED TOTAL $1,450 WOOD SPECIES VIEW GRAIN White Oak Black Walnut Smoked Oak Hard Maple American Cherry Pale Ash Mahogany White Oak No surcharge Cedar is available as a choice for outdoor custom orders only.
  > Mahogany carries no surcharge on custom orders..
  > SIZE Coffee table End table Sofa table Dining · 6' Dining · 8' 48 × 24 in COFFEE-TABLE DESIGN Upright table Low slab table Legacy S-curved base The Upright table follows the supplied 360-degree design: a contoured slab, two open trestle frames, and a low curved stretcher.
- **[missing_page]** `/journal` Shopify page /blogs/field-notes does not exist (HTTP 404)
  React route /journal (7 sections) has no working Shopify counterpart at /blogs/field-notes.
- **[text_drift]** `/kitchen` "What each piece is for." text drifts from React (85% match)
  React strings missing/different on Shopify:
  > PIECE WHAT IT DOES WOOD PRICE SHIPS K01 Slab Cutting Board Set Three boards (16, 12, 8 in) cut from one flitch, finished in Odie's Oil Black walnut or maple $450 2 to 3 weeks K02 Magnetic Knife Holder A wall-mounted rail with rare-earth magnets for a full chef's set Black walnut $140 2 to 3 weeks K03 Coffee Pour-Over Stand Includes 100 filters and your choice of ceramic filter housing Black walnut $150 2 to 3 weeks K04 Kitchen Island Top Butcher-block or slab top, built to your kitchen plan All six standard species $2,400 8 to 12 weeks
- **[text_drift]** `/storage` "What each piece is for." text drifts from React (60% match)
  React strings missing/different on Shopify:
  > PIECE WHAT IT DOES SIZING ST01 Wall Shelving Wall-mounted rails with floating shelves and a closed cabinet, 6 ft tall Widths fully adjustable ST02 Sideboard Four-door case with dovetailed casework Sized with you ST03 Bookshelf Architectural open shelves in an interlocking solid-timber frame 36 in wide, 78 in tall ST04 Golf Bag Storage Shelves, accessory drawer, and full-height open bag bay One, two, or four bags ST05 Coat Rack Five pegs on a solid hardwood wall-mounted rail 80 cm wide

Screenshots: `qa/screenshots/factory/2/<route>/{react,shopify}-{desktop,mobile}.png`

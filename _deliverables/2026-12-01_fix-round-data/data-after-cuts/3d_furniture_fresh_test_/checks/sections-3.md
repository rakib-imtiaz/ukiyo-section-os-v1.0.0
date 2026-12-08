# Section comparison — iteration 3

React (truth): https://zapjjhodwyqyk.kimi.page
Shopify (clone): https://manasites-build-1.myshopify.com

> Scoring note (version 2): the text subscore blends per-section text similarity with structure:
> pairScore = 0.8 x textScore + 0.2 x (structureMatch ? 1 : 0), where structureMatch = about the same number
> of images, links and headings. The per-section `textScore` column below stays pure text similarity.
> Prices are compared without their currency; "You may also like" bands match on their heading.

**Section presence: 94.3%** (100/106) · **Text match: 95.4%**

| Route | Status | Sections (R) | Matched | Missing | Extra | Text |
|---|---|---|---|---|---|---|
| / | ok | 7 | 7 | 0 | 0 | 93% |
| /about | ok | 9 | 9 | 0 | 0 | 100% |
| /collection | ok | 12 | 12 | 0 | 0 | 97% |
| /custom-furniture | ok | 7 | 7 | 0 | 0 | 98% |
| /dog-kennels | ok | 12 | 12 | 0 | 0 | 100% |
| /journal | ok | 7 | 1 | 6 | 0 | 90% |
| /kitchen | ok | 11 | 11 | 0 | 0 | 98% |
| /seating | ok | 11 | 11 | 0 | 0 | 99% |
| /storage | ok | 11 | 11 | 0 | 0 | 98% |
| /tables | ok | 10 | 10 | 0 | 0 | 100% |
| /woodsmiths | ok | 9 | 9 | 0 | 0 | 100% |

## Issues (13)

- **[text_drift]** `/` "Furniture with a past worth preserving." text drifts from React (54% match)
  React strings missing/different on Shopify:
  > T01 Dining Table · View piece S01 Slab Bench · View piece VIOR WOODWORKS — MADE TO ORDER Furniture with a past worth preserving.
  > Handcrafted from downed trees and locally sourced timber.
  > Pieces made to become part of your home.
- **[text_drift]** `/collection` "New in the shop." text drifts from React (83% match)
  React strings missing/different on Shopify:
  > NEW QUICK VIEW WHITE BLACK SMOKED HARD T01 Dining Table TABLES $8,000 NEW QUICK VIEW WHITE BLACK SMOKED HARD T08 Trestle Dining Table TABLES $6,200 NEW QUICK VIEW WHITE BLACK SMOKED HARD T09 Low Coffee Table TABLES $2,300 NEW QUICK VIEW WHITE BLACK SMOKED HARD S01 Slab Bench SEATING $1,450
- **[text_drift]** `/collection` "For the bedroom." text drifts from React (88% match)
  React strings missing/different on Shopify:
  > COMING SOON QUICK VIEW WHITE BLACK SMOKED HARD BD01 Floating Bed Frame BEDROOM $5,000 QUICK VIEW WHITE BLACK SMOKED HARD BD02 Nightstand BEDROOM $680 QUICK VIEW WHITE BLACK SMOKED HARD BD03 Live Edge Mirror BEDROOM $640
- **[text_drift]** `/custom-furniture` "perspective front side top tables coffee table white" text drifts from React (87% match)
  React strings missing/different on Shopify:
  > PERSPECTIVE FRONT SIDE TOP TABLES · COFFEE TABLE · WHITE OAK · SPRAY FINISH (STANDARD) ESTIMATED TOTAL $1,450 WOOD SPECIES VIEW GRAIN White Oak Black Walnut Smoked Oak Hard Maple American Cherry Pale Ash Mahogany White Oak No surcharge Cedar is available as a choice for outdoor custom orders only.
  > Mahogany carries no surcharge on custom orders..
  > SIZE Coffee table End table Sofa table Dining · 6' Dining · 8' 48 × 24 in COFFEE-TABLE DESIGN Upright table Low slab table Legacy S-curved base The Upright table follows the supplied 360-degree design: a contoured slab, two open trestle frames, and a low curved stretcher.
- **[text_drift]** `/journal` "The journal" text drifts from React (90% match)
  React strings missing/different on Shopify:
  > The journal All articles SOURCING · MARCH 2026 · 6 MIN READ What “downed tree” actually means Storm-felled, disease-felled, naturally downed, and why the difference matters more than any certification label.
  > MATERIALS · FEBRUARY 2026 · 4 MIN READ Choosing timber by tone, not trend Oak, walnut, cherry, and maple age in different directions.
  > CRAFT · JANUARY 2026 · 5 MIN READ Why we build with mechanical joinery Mortise and tenon, dovetails, wedged joints.
- **[missing_section]** `/journal` Missing section: "Furniture with a past worth preserving." (band 1 of 7)
  React band at y=0 (5040px, 3 media, 0 links). Excerpt: T01 Dining Table · View piece S01 Slab Bench · View piece VIOR WOODWORKS — MADE TO ORDER Furniture with a past worth preserving. Handcrafted from downed trees and locally sourced timber. Pieces made t
- **[missing_section]** `/journal` Missing section: "from fallen trees to heirloom furniture every piece" (band 2 of 7)
  React band at y=5040 (826px, 0 media, 0 links). Excerpt: From fallen trees to heirloom furniture, every piece we sell carries the story of the tree it came from and the hands that shaped it. From fallen trees to heirloom furniture, every piece we sell carri
- **[missing_section]** `/journal` Missing section: "Solid wood, nothing else." (band 3 of 7)
  React band at y=5866 (2342px, 10 media, 0 links). Excerpt: Solid wood, nothing else. Four collections, one rule: if it isn't wood, we don't sell it. Every piece is made by an independent woodsmith we can name. Tables 9 PIECES EXPLORE Seating 2 PIECES EXPLORE 
- **[missing_section]** `/journal` Missing section: "Every piece carriesthe tree it came fromand the hands that shaped it." (band 4 of 7)
  React band at y=8208 (2213px, 7 media, 0 links). Excerpt: Every piece carries the tree it came from and the hands that shaped it. From a fallen tree in the Sierra Nevada foothills to a finished piece in your home, this is the path every Vior Woodworks piece 
- **[missing_section]** `/journal` Missing section: "Local hardwoods, from Northern California to Oregon." (band 5 of 7)
  React band at y=10421 (795px, 2 media, 0 links). Excerpt: OUR TIMBER Local hardwoods, from Northern California to Oregon. Most of what we build starts as a downed tree within a day's drive of the shop: white oak, black walnut, maple, cherry, and ash from the
- **[missing_section]** `/journal` Missing section: "Showcase your craft.We handle the rest." (band 6 of 7)
  React band at y=11217 (877px, 2 media, 0 links). Excerpt: FOR WOODSMITHS Showcase your craft. We handle the rest. Are you an independent woodsmith looking to reach more customers? We provide the showroom, the marketing, and the sales infrastructure. You focu
- **[text_drift]** `/kitchen` "What each piece is for." text drifts from React (85% match)
  React strings missing/different on Shopify:
  > PIECE WHAT IT DOES WOOD PRICE SHIPS K01 Slab Cutting Board Set Three boards (16, 12, 8 in) cut from one flitch, finished in Odie's Oil Black walnut or maple $450 2 to 3 weeks K02 Magnetic Knife Holder A wall-mounted rail with rare-earth magnets for a full chef's set Black walnut $140 2 to 3 weeks K03 Coffee Pour-Over Stand Includes 100 filters and your choice of ceramic filter housing Black walnut $150 2 to 3 weeks K04 Kitchen Island Top Butcher-block or slab top, built to your kitchen plan All six standard species $2,400 8 to 12 weeks
- **[text_drift]** `/storage` "What each piece is for." text drifts from React (83% match)
  React strings missing/different on Shopify:
  > PIECE WHAT IT DOES SIZING ST01 Wall Shelving Wall-mounted rails with floating shelves and a closed cabinet, 6 ft tall Widths fully adjustable ST02 Sideboard Four-door case with dovetailed casework Sized with you ST03 Bookshelf Architectural open shelves in an interlocking solid-timber frame 36 in wide, 78 in tall ST04 Golf Bag Storage Shelves, accessory drawer, and full-height open bag bay One, two, or four bags ST05 Coat Rack Five pegs on a solid hardwood wall-mounted rail 80 cm wide

Screenshots: `qa/screenshots/factory/3/<route>/{react,shopify}-{desktop,mobile}.png`

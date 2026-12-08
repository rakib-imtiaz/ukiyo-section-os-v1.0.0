# QA summary — iteration 3 for 3d furniture (fresh test)

**Composite score: 90.5%** (threshold 92%)
Subscores — section presence: 94% · text match: 95% · interactions: 74%

## Fixed since last iteration (28)

- ~~/ — "Furniture with a past worth preserving." text drifts from React (48% match)~~
- ~~/collection — "New in the shop." text drifts from React (73% match)~~
- ~~/collection — "For the bedroom." text drifts from React (80% match)~~
- ~~/collection — Missing section: "What owners say." (band 10 of 12)~~
- ~~/collection — Extra Shopify section not in React: "What ownerssay."~~
- ~~/journal — Shopify page /blogs/field-notes does not exist (HTTP 404)~~
- ~~/storage — "What each piece is for." text drifts from React (60% match)~~
- ~~/ — Missing on Shopify: button "View T01 Dining Table" (main)~~
- ~~/ — Missing on Shopify: button "View S01 Slab Bench" (main)~~
- ~~/ — Missing on Shopify: button "View ST02 Sideboard" (main)~~
- ~~/ — Missing on Shopify: button "View ST01 Wall Shelving" (main)~~
- ~~/ — Missing on Shopify: button "View T06 Coffee Table" (main)~~
- ~~/ — Missing on Shopify: button "View T05 Sofa Table" (main)~~
- ~~/ — Missing on Shopify: button "Explore Seating, 2 pieces" (main)~~
- ~~/seating — Missing on Shopify: button "Favorite S01 Slab Bench" (main)~~
- ~~/seating — Missing on Shopify: button "Quick add S01 Slab Bench to bag" (main)~~
- ~~/storage — Missing on Shopify: div "Quick view ST03 Bookshelf" (main)~~
- ~~/storage — Missing on Shopify: button "Favorite ST03 Bookshelf" (main)~~
- ~~/storage — Missing on Shopify: button "Quick add ST03 Bookshelf to bag" (main)~~
- ~~/storage — Missing on Shopify: button "Quick add ST04 Golf Bag Storage to bag" (main)~~
- ~~/storage — Missing on Shopify: button "Favorite ST05 Coat Rack" (main)~~
- ~~/storage — Missing on Shopify: button "Quick add ST05 Coat Rack to bag" (main)~~
- ~~/tables — Missing on Shopify: div "Quick view T08 Trestle Dining Table" (main)~~
- ~~/tables — Missing on Shopify: button "Favorite T08 Trestle Dining Table" (main)~~
- ~~/tables — Missing on Shopify: button "Quick add T08 Trestle Dining Table to bag" (main)~~
- ~~/tables — Missing on Shopify: div "Quick view T09 Low Coffee Table" (main)~~
- ~~/tables — Missing on Shopify: button "Favorite T09 Low Coffee Table" (main)~~
- ~~/tables — Missing on Shopify: button "Quick add T09 Low Coffee Table to bag" (main)~~

## FIX THESE (18, in priority order)

1. **[missing_section]** `/journal` — Missing section: "Furniture with a past worth preserving." (band 1 of 7)
   React band at y=0 (5040px, 3 media, 0 links). Excerpt: T01 Dining Table · View piece S01 Slab Bench · View piece VIOR WOODWORKS — MADE TO ORDER Furniture with a past worth preserving. Handcrafted from downed trees and locally sourced timber. Pieces made t
2. **[missing_section]** `/journal` — Missing section: "from fallen trees to heirloom furniture every piece" (band 2 of 7)
   React band at y=5040 (826px, 0 media, 0 links). Excerpt: From fallen trees to heirloom furniture, every piece we sell carries the story of the tree it came from and the hands that shaped it. From fallen trees to heirloom furniture, every piece we sell carri
3. **[missing_section]** `/journal` — Missing section: "Solid wood, nothing else." (band 3 of 7)
   React band at y=5866 (2342px, 10 media, 0 links). Excerpt: Solid wood, nothing else. Four collections, one rule: if it isn't wood, we don't sell it. Every piece is made by an independent woodsmith we can name. Tables 9 PIECES EXPLORE Seating 2 PIECES EXPLORE 
4. **[missing_section]** `/journal` — Missing section: "Every piece carriesthe tree it came fromand the hands that shaped it." (band 4 of 7)
   React band at y=8208 (2213px, 7 media, 0 links). Excerpt: Every piece carries the tree it came from and the hands that shaped it. From a fallen tree in the Sierra Nevada foothills to a finished piece in your home, this is the path every Vior Woodworks piece 
5. **[missing_section]** `/journal` — Missing section: "Local hardwoods, from Northern California to Oregon." (band 5 of 7)
   React band at y=10421 (795px, 2 media, 0 links). Excerpt: OUR TIMBER Local hardwoods, from Northern California to Oregon. Most of what we build starts as a downed tree within a day's drive of the shop: white oak, black walnut, maple, cherry, and ash from the
6. **[missing_section]** `/journal` — Missing section: "Showcase your craft.We handle the rest." (band 6 of 7)
   React band at y=11217 (877px, 2 media, 0 links). Excerpt: FOR WOODSMITHS Showcase your craft. We handle the rest. Are you an independent woodsmith looking to reach more customers? We provide the showroom, the marketing, and the sales infrastructure. You focu
7. **[text_drift]** `/` — "Furniture with a past worth preserving." text drifts from React (54% match)
   React strings missing/different on Shopify:
   > T01 Dining Table · View piece S01 Slab Bench · View piece VIOR WOODWORKS — MADE TO ORDER Furniture with a past worth preserving.
   > Handcrafted from downed trees and locally sourced timber.
   > Pieces made to become part of your home.
8. **[text_drift]** `/collection` — "New in the shop." text drifts from React (83% match)
   React strings missing/different on Shopify:
   > NEW QUICK VIEW WHITE BLACK SMOKED HARD T01 Dining Table TABLES $8,000 NEW QUICK VIEW WHITE BLACK SMOKED HARD T08 Trestle Dining Table TABLES $6,200 NEW QUICK VIEW WHITE BLACK SMOKED HARD T09 Low Coffee Table TABLES $2,300 NEW QUICK VIEW WHITE BLACK SMOKED HARD S01 Slab Bench SEATING $1,450
9. **[text_drift]** `/collection` — "For the bedroom." text drifts from React (88% match)
   React strings missing/different on Shopify:
   > COMING SOON QUICK VIEW WHITE BLACK SMOKED HARD BD01 Floating Bed Frame BEDROOM $5,000 QUICK VIEW WHITE BLACK SMOKED HARD BD02 Nightstand BEDROOM $680 QUICK VIEW WHITE BLACK SMOKED HARD BD03 Live Edge Mirror BEDROOM $640
10. **[text_drift]** `/custom-furniture` — "perspective front side top tables coffee table white" text drifts from React (87% match)
   React strings missing/different on Shopify:
   > PERSPECTIVE FRONT SIDE TOP TABLES · COFFEE TABLE · WHITE OAK · SPRAY FINISH (STANDARD) ESTIMATED TOTAL $1,450 WOOD SPECIES VIEW GRAIN White Oak Black Walnut Smoked Oak Hard Maple American Cherry Pale Ash Mahogany White Oak No surcharge Cedar is available as a choice for outdoor custom orders only.
   > Mahogany carries no surcharge on custom orders..
   > SIZE Coffee table End table Sofa table Dining · 6' Dining · 8' 48 × 24 in COFFEE-TABLE DESIGN Upright table Low slab table Legacy S-curved base The Upright table follows the supplied 360-degree design: a contoured slab, two open trestle frames, and a low curved stretcher.
11. **[text_drift]** `/journal` — "The journal" text drifts from React (90% match)
   React strings missing/different on Shopify:
   > The journal All articles SOURCING · MARCH 2026 · 6 MIN READ What “downed tree” actually means Storm-felled, disease-felled, naturally downed, and why the difference matters more than any certification label.
   > MATERIALS · FEBRUARY 2026 · 4 MIN READ Choosing timber by tone, not trend Oak, walnut, cherry, and maple age in different directions.
   > CRAFT · JANUARY 2026 · 5 MIN READ Why we build with mechanical joinery Mortise and tenon, dovetails, wedged joints.
12. **[text_drift]** `/kitchen` — "What each piece is for." text drifts from React (85% match)
   React strings missing/different on Shopify:
   > PIECE WHAT IT DOES WOOD PRICE SHIPS K01 Slab Cutting Board Set Three boards (16, 12, 8 in) cut from one flitch, finished in Odie's Oil Black walnut or maple $450 2 to 3 weeks K02 Magnetic Knife Holder A wall-mounted rail with rare-earth magnets for a full chef's set Black walnut $140 2 to 3 weeks K03 Coffee Pour-Over Stand Includes 100 filters and your choice of ceramic filter housing Black walnut $150 2 to 3 weeks K04 Kitchen Island Top Butcher-block or slab top, built to your kitchen plan All six standard species $2,400 8 to 12 weeks
13. **[text_drift]** `/storage` — "What each piece is for." text drifts from React (83% match)
   React strings missing/different on Shopify:
   > PIECE WHAT IT DOES SIZING ST01 Wall Shelving Wall-mounted rails with floating shelves and a closed cabinet, 6 ft tall Widths fully adjustable ST02 Sideboard Four-door case with dovetailed casework Sized with you ST03 Bookshelf Architectural open shelves in an interlocking solid-timber frame 36 in wide, 78 in tall ST04 Golf Bag Storage Shelves, accessory drawer, and full-height open bag bay One, two, or four bags ST05 Coat Rack Five pegs on a solid hardwood wall-mounted rail 80 cm wide
14. **[missing_interaction]** `/` — Missing on Shopify: button "Explore the collection" (main)
   Interactive element absent from the clone.
15. **[missing_interaction]** `/` — Missing on Shopify: button "Watch the room take shape" (main)
   Interactive element absent from the clone.
16. **[missing_interaction]** `/` — Missing on Shopify: button "S01 Slab Bench · $1,450" (main)
   Interactive element absent from the clone.
17. **[missing_interaction]** `/` — Missing on Shopify: button "Explore Bedroom, 3 pieces" (main)
   Interactive element absent from the clone.
18. **[interaction_target]** `/about` — "About" behaves differently — on every page
   React: no visible effect · Shopify: opens overlay/modal

## Detail reports

- Sections: `qa/reports/factory/sections-3.md`
- Interactions: `qa/reports/factory/interactions-3.md`
- Screenshots: `qa/screenshots/factory/3/`

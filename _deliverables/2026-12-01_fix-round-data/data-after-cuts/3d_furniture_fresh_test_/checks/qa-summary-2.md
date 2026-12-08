# QA summary — iteration 2 for 3d furniture (fresh test)

**Composite score: 91.4%** (threshold 92%)
Subscores — section presence: 92% · text match: 95% · interactions: 84%

## Fixed since last iteration (4)

- ~~/ — Missing on Shopify: button "Search the collection" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Shopping bag, 0 items" (header) — on every page~~
- ~~/ — Missing on Shopify: label "Newsletter, new makers, new pieces, fallen trees" (footer) — on every page~~
- ~~/ — Missing on Shopify: button "Subscribe" (footer) — on every page~~

## FIX THESE (34, in priority order)

1. **[missing_section]** `/collection` — Missing section: "What owners say." (band 10 of 12)
   React band at y=7016 (677px, 4 media, 0 links). Excerpt: What owners say. The live-edge table is the first thing guests ask about. You can read the whole tree in it, and the founder walked us through exactly where it grew. RACHEL & TOM BRENNER · T01 DINING 
2. **[missing_page]** `/journal` — Shopify page /blogs/field-notes does not exist (HTTP 404)
   React route /journal (7 sections) has no working Shopify counterpart at /blogs/field-notes.
3. **[text_drift]** `/` — "Furniture with a past worth preserving." text drifts from React (48% match)
   React strings missing/different on Shopify:
   > VIOR WOODWORKS — MADE TO ORDER Furniture with a past worth preserving.
   > Handcrafted from downed trees and locally sourced timber.
   > Pieces made to become part of your home.
4. **[text_drift]** `/collection` — "New in the shop." text drifts from React (73% match)
   React strings missing/different on Shopify:
   > NEW QUICK VIEW WHITE BLACK SMOKED HARD T01 Dining Table TABLES $8,000 NEW QUICK VIEW WHITE BLACK SMOKED HARD T08 Trestle Dining Table TABLES $6,200 NEW QUICK VIEW WHITE BLACK SMOKED HARD T09 Low Coffee Table TABLES $2,300 NEW QUICK VIEW WHITE BLACK SMOKED HARD S01 Slab Bench SEATING $1,450
5. **[text_drift]** `/collection` — "For the bedroom." text drifts from React (80% match)
   React strings missing/different on Shopify:
   > COMING SOON QUICK VIEW WHITE BLACK SMOKED HARD BD01 Floating Bed Frame BEDROOM $5,000 QUICK VIEW WHITE BLACK SMOKED HARD BD02 Nightstand BEDROOM $680 QUICK VIEW WHITE BLACK SMOKED HARD BD03 Live Edge Mirror BEDROOM $640
6. **[text_drift]** `/custom-furniture` — "perspective front side top tables coffee table white" text drifts from React (87% match)
   React strings missing/different on Shopify:
   > PERSPECTIVE FRONT SIDE TOP TABLES · COFFEE TABLE · WHITE OAK · SPRAY FINISH (STANDARD) ESTIMATED TOTAL $1,450 WOOD SPECIES VIEW GRAIN White Oak Black Walnut Smoked Oak Hard Maple American Cherry Pale Ash Mahogany White Oak No surcharge Cedar is available as a choice for outdoor custom orders only.
   > Mahogany carries no surcharge on custom orders..
   > SIZE Coffee table End table Sofa table Dining · 6' Dining · 8' 48 × 24 in COFFEE-TABLE DESIGN Upright table Low slab table Legacy S-curved base The Upright table follows the supplied 360-degree design: a contoured slab, two open trestle frames, and a low curved stretcher.
7. **[text_drift]** `/kitchen` — "What each piece is for." text drifts from React (85% match)
   React strings missing/different on Shopify:
   > PIECE WHAT IT DOES WOOD PRICE SHIPS K01 Slab Cutting Board Set Three boards (16, 12, 8 in) cut from one flitch, finished in Odie's Oil Black walnut or maple $450 2 to 3 weeks K02 Magnetic Knife Holder A wall-mounted rail with rare-earth magnets for a full chef's set Black walnut $140 2 to 3 weeks K03 Coffee Pour-Over Stand Includes 100 filters and your choice of ceramic filter housing Black walnut $150 2 to 3 weeks K04 Kitchen Island Top Butcher-block or slab top, built to your kitchen plan All six standard species $2,400 8 to 12 weeks
8. **[text_drift]** `/storage` — "What each piece is for." text drifts from React (60% match)
   React strings missing/different on Shopify:
   > PIECE WHAT IT DOES SIZING ST01 Wall Shelving Wall-mounted rails with floating shelves and a closed cabinet, 6 ft tall Widths fully adjustable ST02 Sideboard Four-door case with dovetailed casework Sized with you ST03 Bookshelf Architectural open shelves in an interlocking solid-timber frame 36 in wide, 78 in tall ST04 Golf Bag Storage Shelves, accessory drawer, and full-height open bag bay One, two, or four bags ST05 Coat Rack Five pegs on a solid hardwood wall-mounted rail 80 cm wide
9. **[missing_interaction]** `/` — Missing on Shopify: button "View T01 Dining Table" (main)
   Interactive element absent from the clone.
10. **[missing_interaction]** `/` — Missing on Shopify: button "View S01 Slab Bench" (main)
   Interactive element absent from the clone.
11. **[missing_interaction]** `/` — Missing on Shopify: button "View ST02 Sideboard" (main)
   Interactive element absent from the clone.
12. **[missing_interaction]** `/` — Missing on Shopify: button "View ST01 Wall Shelving" (main)
   Interactive element absent from the clone.
13. **[missing_interaction]** `/` — Missing on Shopify: button "View T06 Coffee Table" (main)
   Interactive element absent from the clone.
14. **[missing_interaction]** `/` — Missing on Shopify: button "View T05 Sofa Table" (main)
   Interactive element absent from the clone.
15. **[missing_interaction]** `/` — Missing on Shopify: button "Explore the collection" (main)
   Interactive element absent from the clone.
16. **[missing_interaction]** `/` — Missing on Shopify: button "Watch the room take shape" (main)
   Interactive element absent from the clone.
17. **[missing_interaction]** `/` — Missing on Shopify: button "S01 Slab Bench · $1,450" (main)
   Interactive element absent from the clone.
18. **[missing_interaction]** `/` — Missing on Shopify: button "Explore Seating, 2 pieces" (main)
   Interactive element absent from the clone.
19. **[missing_interaction]** `/seating` — Missing on Shopify: button "Favorite S01 Slab Bench" (main)
   Interactive element absent from the clone.
20. **[missing_interaction]** `/seating` — Missing on Shopify: button "Quick add S01 Slab Bench to bag" (main)
   Interactive element absent from the clone.
21. **[missing_interaction]** `/storage` — Missing on Shopify: div "Quick view ST03 Bookshelf" (main)
   Interactive element absent from the clone.
22. **[missing_interaction]** `/storage` — Missing on Shopify: button "Favorite ST03 Bookshelf" (main)
   Interactive element absent from the clone.
23. **[missing_interaction]** `/storage` — Missing on Shopify: button "Quick add ST03 Bookshelf to bag" (main)
   Interactive element absent from the clone.
24. **[missing_interaction]** `/storage` — Missing on Shopify: button "Quick add ST04 Golf Bag Storage to bag" (main)
   Interactive element absent from the clone.
25. **[missing_interaction]** `/storage` — Missing on Shopify: button "Favorite ST05 Coat Rack" (main)
   Interactive element absent from the clone.
26. **[missing_interaction]** `/storage` — Missing on Shopify: button "Quick add ST05 Coat Rack to bag" (main)
   Interactive element absent from the clone.
27. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T08 Trestle Dining Table" (main)
   Interactive element absent from the clone.
28. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T08 Trestle Dining Table" (main)
   Interactive element absent from the clone.
29. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T08 Trestle Dining Table to bag" (main)
   Interactive element absent from the clone.
30. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T09 Low Coffee Table" (main)
   Interactive element absent from the clone.
31. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T09 Low Coffee Table" (main)
   Interactive element absent from the clone.
32. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T09 Low Coffee Table to bag" (main)
   Interactive element absent from the clone.
33. **[interaction_target]** `/about` — "About" behaves differently — on every page
   React: no visible effect · Shopify: opens overlay/modal
34. **[extra_section]** `/collection` — Extra Shopify section not in React: "What ownerssay."
   Excerpt: What ownerssay. The live-edge table is the first thing guests ask about. You can read the whole tree in it, and the founder walked us through exactly where it g

## Detail reports

- Sections: `qa/reports/factory/sections-2.md`
- Interactions: `qa/reports/factory/interactions-2.md`
- Screenshots: `qa/screenshots/factory/2/`

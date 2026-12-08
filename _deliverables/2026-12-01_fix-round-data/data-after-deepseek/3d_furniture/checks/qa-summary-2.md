# QA summary — iteration 2 for 3d furniture

**Composite score: 74.1%** (threshold 92%)
Subscores — section presence: 93% · text match: 76% · interactions: 23%

## Fixed since last iteration (64)

- ~~/ — Missing on Shopify: button "Vior Woodworks" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Tables" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Seating" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Storage" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Kitchen" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Collection" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Kennels" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Custom Furniture" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Woodsmiths" (header) — on every page~~
- ~~/ — Missing on Shopify: button "About" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Search the collection" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Shopping bag, 0 items" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Explore the collection" (main)~~
- ~~/ — "Watch the room take shape" behaves differently~~
- ~~/ — Missing on Shopify: button "Explore Tables, 9 pieces" (main)~~
- ~~/ — Missing on Shopify: button "Explore Storage, 5 pieces" (main)~~
- ~~/ — Missing on Shopify: button "Explore Kitchen, 4 pieces" (main)~~
- ~~/ — Missing on Shopify: button "Explore Bedroom, 3 pieces" (main)~~
- ~~/ — Missing on Shopify: button "Browse the collection" (main)~~
- ~~/ — Missing on Shopify: button "Configure a custom piece" (main)~~
- ~~/ — Missing on Shopify: button "Start consigning" (main)~~
- ~~/ — Missing on Shopify: button "How consignment works" (main)~~
- ~~/ — Missing on Shopify: button "All articles" (main)~~
- ~~/ — Missing on Shopify: button "For Woodsmiths" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Journal" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Showroom, Grass Valley" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Consignment" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Provenance on every piece" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Delivery & returns" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Care & repair" (header) — on every page~~
- ~~/ — Missing on Shopify: button "Contact the workshop" (header) — on every page~~
- ~~/about — Missing on Shopify: button "Shop tables, seating, storage & kitchen" (main)~~
- ~~/about — Missing on Shopify: button "Become a founding woodsmith" (main)~~
- ~~/collection — Missing on Shopify: button "06Dog Kennels4 sizes · fit check" (header) — on every page~~
- ~~/collection — Missing on Shopify: button "Explore Tables" (main)~~
- ~~/collection — Link "Request a consultation" points to the wrong place~~
- ~~/collection — Link "Visit the showroom" points to the wrong place~~
- ~~/collection — Missing on Shopify: button "Tables" (header) — on every page~~
- ~~/collection — Missing on Shopify: button "Seating" (header) — on every page~~
- ~~/collection — Missing on Shopify: button "Storage" (header) — on every page~~
- ~~/collection — Missing on Shopify: button "Kitchen" (header) — on every page~~
- ~~/custom-furniture — "Tables" behaves differently — on every page~~
- ~~/custom-furniture — "Kitchen" behaves differently — on every page~~
- ~~/custom-furniture — Missing on Shopify: button "Add to bag — $1,450" (main)~~
- ~~/custom-furniture — Missing on Shopify: button "Request consultation" (main)~~
- ~~/dog-kennels — Link "Start the fit check" points to the wrong place~~
- ~~/dog-kennels — Link "Configure a kennel" points to the wrong place~~
- ~~/kitchen — Link "Browse the collection" points to the wrong place~~
- ~~/kitchen — Link "Configure custom" points to the wrong place~~
- ~~/seating — Link "Visit the showroom" points to the wrong place~~
- ~~/seating — Link "Browse the collection" points to the wrong place~~
- ~~/seating — Missing on Shopify: button "Odie's Oil" (main)~~
- ~~/seating — Missing on Shopify: button "Add to bag, $450" (main)~~
- ~~/storage — Link "Browse the collection" points to the wrong place~~
- ~~/storage — Link "Configure custom" points to the wrong place~~
- ~~/storage — Missing on Shopify: button "Odie's Oil" (main)~~
- ~~/storage — Missing on Shopify: button "Add to bag, $450" (main)~~
- ~~/tables — Link "Browse the collection" points to the wrong place~~
- ~~/tables — Link "Configure custom" points to the wrong place~~
- ~~/tables — Missing on Shopify: button "Odie's Oil" (main)~~
- ~~/tables — Missing on Shopify: button "Add to bag, $450" (main)~~
- ~~/woodsmiths — Missing on Shopify: button "Back to the shop" (main)~~
- ~~/woodsmiths — Missing on Shopify: button "Odie's Oil" (main)~~
- ~~/woodsmiths — Missing on Shopify: button "Add to bag, $450" (main)~~

## FIX THESE (285, in priority order)

1. **[missing_page]** `/journal` — Shopify page /blogs/field-notes does not exist (HTTP 404)
   React route /journal (7 sections) has no working Shopify counterpart at /blogs/field-notes.
2. **[text_drift]** `/` — "Furniture with a past worth preserving." text drifts from React (70% match)
   React strings missing/different on Shopify:
   > T01 Dining Table · View piece S01 Slab Bench · View piece VIOR WOODWORKS — MADE TO ORDER Furniture with a past worth preserving.
   > Explore the collection Watch the room take shape 03 A place to gather.
   > A solid-timber bench pulls up beside the table, grain running with it.
3. **[text_drift]** `/collection` — "New in the shop." text drifts from React (73% match)
   React strings missing/different on Shopify:
   > NEW QUICK VIEW WHITE BLACK SMOKED HARD T01 Dining Table TABLES $8,000 NEW QUICK VIEW WHITE BLACK SMOKED HARD T08 Trestle Dining Table TABLES $6,200 NEW QUICK VIEW WHITE BLACK SMOKED HARD T09 Low Coffee Table TABLES $2,300 NEW QUICK VIEW WHITE BLACK SMOKED HARD S01 Slab Bench SEATING $1,450
4. **[text_drift]** `/collection` — "For the bedroom." text drifts from React (80% match)
   React strings missing/different on Shopify:
   > COMING SOON QUICK VIEW WHITE BLACK SMOKED HARD BD01 Floating Bed Frame BEDROOM $5,000 QUICK VIEW WHITE BLACK SMOKED HARD BD02 Nightstand BEDROOM $680 QUICK VIEW WHITE BLACK SMOKED HARD BD03 Live Edge Mirror BEDROOM $640
5. **[text_drift]** `/collection` — "Fair questions." text drifts from React (62% match)
   Wording differs — compare the screenshots.
6. **[text_drift]** `/custom-furniture` — "perspective front side top tables coffee table white" text drifts from React (89% match)
   React strings missing/different on Shopify:
   > PERSPECTIVE FRONT SIDE TOP TABLES · COFFEE TABLE · WHITE OAK · SPRAY FINISH (STANDARD) ESTIMATED TOTAL $1,450 WOOD SPECIES VIEW GRAIN White Oak Black Walnut Smoked Oak Hard Maple American Cherry Pale Ash Mahogany White Oak No surcharge Cedar is available as a choice for outdoor custom orders only.
   > Mahogany carries no surcharge on custom orders..
   > SIZE Coffee table End table Sofa table Dining · 6' Dining · 8' 48 × 24 in COFFEE-TABLE DESIGN Upright table Low slab table Legacy S-curved base The Upright table follows the supplied 360-degree design: a contoured slab, two open trestle frames, and a low curved stretcher.
7. **[text_drift]** `/custom-furniture` — "Fair questions." text drifts from React (62% match)
   Wording differs — compare the screenshots.
8. **[text_drift]** `/dog-kennels` — "Fair questions." text drifts from React (59% match)
   Wording differs — compare the screenshots.
9. **[text_drift]** `/kitchen` — "What each piece is for." text drifts from React (85% match)
   React strings missing/different on Shopify:
   > PIECE WHAT IT DOES WOOD PRICE SHIPS K01 Slab Cutting Board Set Three boards (16, 12, 8 in) cut from one flitch, finished in Odie's Oil Black walnut or maple $450 2 to 3 weeks K02 Magnetic Knife Holder A wall-mounted rail with rare-earth magnets for a full chef's set Black walnut $140 2 to 3 weeks K03 Coffee Pour-Over Stand Includes 100 filters and your choice of ceramic filter housing Black walnut $150 2 to 3 weeks K04 Kitchen Island Top Butcher-block or slab top, built to your kitchen plan All six standard species $2,400 8 to 12 weeks
10. **[text_drift]** `/kitchen` — "Fair questions." text drifts from React (62% match)
   Wording differs — compare the screenshots.
11. **[text_drift]** `/seating` — "The collection." text drifts from React (88% match)
   React strings missing/different on Shopify:
   > NEW QUICK VIEW WHITE BLACK SMOKED HARD S01 Slab Bench SEATING $1,450 COMING SOON QUICK VIEW WHITE BLACK SMOKED HARD S02 Mudroom Bench Cabinet SEATING $1,950
12. **[text_drift]** `/seating` — "Fair questions." text drifts from React (63% match)
   Wording differs — compare the screenshots.
13. **[text_drift]** `/storage` — "The collection." text drifts from React (86% match)
   React strings missing/different on Shopify:
   > QUICK VIEW WHITE BLACK SMOKED HARD ST01 Wall Shelving STORAGE $3,200 QUICK VIEW WHITE BLACK SMOKED HARD ST02 Sideboard STORAGE $3,800 QUICK VIEW WHITE BLACK SMOKED HARD ST03 Bookshelf STORAGE $2,200 NEW QUICK VIEW WHITE BLACK SMOKED HARD ST04 Golf Bag Storage STORAGE $1,850 QUICK VIEW BLACK WHITE ST05 Coat Rack STORAGE $420
14. **[text_drift]** `/storage` — "What each piece is for." text drifts from React (60% match)
   React strings missing/different on Shopify:
   > PIECE WHAT IT DOES SIZING ST01 Wall Shelving Wall-mounted rails with floating shelves and a closed cabinet, 6 ft tall Widths fully adjustable ST02 Sideboard Four-door case with dovetailed casework Sized with you ST03 Bookshelf Architectural open shelves in an interlocking solid-timber frame 36 in wide, 78 in tall ST04 Golf Bag Storage Shelves, accessory drawer, and full-height open bag bay One, two, or four bags ST05 Coat Rack Five pegs on a solid hardwood wall-mounted rail 80 cm wide
15. **[text_drift]** `/storage` — "Fair questions." text drifts from React (61% match)
   Wording differs — compare the screenshots.
16. **[text_drift]** `/tables` — "The collection." text drifts from React (89% match)
   React strings missing/different on Shopify:
   > NEW QUICK VIEW WHITE BLACK SMOKED HARD T01 Dining Table TABLES $8,000 QUICK VIEW WHITE BLACK SMOKED HARD T02 Dining Table TABLES $5,000 QUICK VIEW WHITE BLACK SMOKED HARD T03 Coffee Table TABLES $2,300 QUICK VIEW WHITE BLACK SMOKED HARD T04 End Table TABLES $800 QUICK VIEW WHITE BLACK SMOKED HARD T05 Sofa Table TABLES SINGLE OR DOUBLE WATERFALL $1,400 QUICK VIEW WHITE BLACK SMOKED HARD T06 Coffee Table TABLES SINGLE OR DOUBLE WATERFALL $3,100 QUICK VIEW WHITE BLACK SMOKED HARD T07 Farmhouse Dining Table TABLES $3,600 NEW QUICK VIEW WHITE BLACK SMOKED HARD T08 Trestle Dining Table TABLES $6,200 NEW QUICK VIEW WHITE BLACK SMOKED HARD T09 Low Coffee Table TABLES $2,300
17. **[text_drift]** `/woodsmiths` — "Fair questions." text drifts from React (43% match)
   Wording differs — compare the screenshots.
18. **[missing_interaction]** `/` — Missing on Shopify: button "View T01 Dining Table" (main)
   Interactive element absent from the clone.
19. **[missing_interaction]** `/` — Missing on Shopify: button "View S01 Slab Bench" (main)
   Interactive element absent from the clone.
20. **[missing_interaction]** `/` — Missing on Shopify: button "View ST02 Sideboard" (main)
   Interactive element absent from the clone.
21. **[missing_interaction]** `/` — Missing on Shopify: button "View ST01 Wall Shelving" (main)
   Interactive element absent from the clone.
22. **[missing_interaction]** `/` — Missing on Shopify: button "View T06 Coffee Table" (main)
   Interactive element absent from the clone.
23. **[missing_interaction]** `/` — Missing on Shopify: button "View T05 Sofa Table" (main)
   Interactive element absent from the clone.
24. **[missing_interaction]** `/` — Missing on Shopify: button "S01 Slab Bench · $1,450" (main)
   Interactive element absent from the clone.
25. **[missing_interaction]** `/` — Missing on Shopify: button "Explore Seating, 2 pieces" (main)
   Interactive element absent from the clone.
26. **[missing_interaction]** `/collection` — Missing on Shopify: button "01Tables9 pieces" (header) — on every page
   Interactive element absent from the clone.
27. **[missing_interaction]** `/collection` — Missing on Shopify: button "02Seating2 pieces" (header) — on every page
   Interactive element absent from the clone.
28. **[missing_interaction]** `/collection` — Missing on Shopify: button "03Storage5 pieces" (header) — on every page
   Interactive element absent from the clone.
29. **[missing_interaction]** `/collection` — Missing on Shopify: button "04Kitchen4 pieces" (header) — on every page
   Interactive element absent from the clone.
30. **[missing_interaction]** `/collection` — Missing on Shopify: button "05Bedroom3 pieces" (header) — on every page
   Interactive element absent from the clone.
31. **[missing_interaction]** `/collection` — Missing on Shopify: button "07Custom FurnitureConfigured to you" (header) — on every page
   Interactive element absent from the clone.
32. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite T01 Dining Table" (main)
   Interactive element absent from the clone.
33. **[missing_interaction]** `/collection` — Missing on Shopify: button "Quick add T01 Dining Table to bag" (main)
   Interactive element absent from the clone.
34. **[missing_interaction]** `/collection` — Missing on Shopify: div "Quick view T08 Trestle Dining Table" (main)
   Interactive element absent from the clone.
35. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite T08 Trestle Dining Table" (main)
   Interactive element absent from the clone.
36. **[missing_interaction]** `/collection` — Missing on Shopify: button "Quick add T08 Trestle Dining Table to bag" (main)
   Interactive element absent from the clone.
37. **[missing_interaction]** `/collection` — Missing on Shopify: div "Quick view T09 Low Coffee Table" (main)
   Interactive element absent from the clone.
38. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite T09 Low Coffee Table" (main)
   Interactive element absent from the clone.
39. **[missing_interaction]** `/collection` — Missing on Shopify: button "Quick add T09 Low Coffee Table to bag" (main)
   Interactive element absent from the clone.
40. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite S01 Slab Bench" (main)
   Interactive element absent from the clone.
41. **[missing_interaction]** `/collection` — Missing on Shopify: button "Quick add S01 Slab Bench to bag" (main)
   Interactive element absent from the clone.
42. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite K01 Slab Cutting Board Set" (main)
   Interactive element absent from the clone.
43. **[missing_interaction]** `/collection` — Missing on Shopify: button "Quick add K01 Slab Cutting Board Set to bag" (main)
   Interactive element absent from the clone.
44. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite K02 Magnetic Knife Holder" (main)
   Interactive element absent from the clone.
45. **[missing_interaction]** `/collection` — Missing on Shopify: button "Quick add K02 Magnetic Knife Holder to bag" (main)
   Interactive element absent from the clone.
46. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite K03 Coffee Pour-Over Stand" (main)
   Interactive element absent from the clone.
47. **[missing_interaction]** `/collection` — Missing on Shopify: button "Quick add K03 Coffee Pour-Over Stand to bag" (main)
   Interactive element absent from the clone.
48. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite K04 Kitchen Island Top" (main)
   Interactive element absent from the clone.
49. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite BD01 Floating Bed Frame" (main)
   Interactive element absent from the clone.
50. **[missing_interaction]** `/collection` — Missing on Shopify: div "Quick view BD02 Nightstand" (main)
   Interactive element absent from the clone.
51. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite BD02 Nightstand" (main)
   Interactive element absent from the clone.
52. **[missing_interaction]** `/collection` — Missing on Shopify: button "Quick add BD02 Nightstand to bag" (main)
   Interactive element absent from the clone.
53. **[missing_interaction]** `/collection` — Missing on Shopify: div "Quick view BD03 Live Edge Mirror" (main)
   Interactive element absent from the clone.
54. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite BD03 Live Edge Mirror" (main)
   Interactive element absent from the clone.
55. **[missing_interaction]** `/collection` — Missing on Shopify: button "Quick add BD03 Live Edge Mirror to bag" (main)
   Interactive element absent from the clone.
56. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Mirrors" (main)
   Interactive element absent from the clone.
57. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Farmhouse Table" (main)
   Interactive element absent from the clone.
58. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Upright table" (main)
   Interactive element absent from the clone.
59. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Low slab table" (main)
   Interactive element absent from the clone.
60. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Legacy S-curved base" (main)
   Interactive element absent from the clone.
61. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Waterfall" (main)
   Interactive element absent from the clone.
62. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
63. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Close quick view" (main)
   Interactive element absent from the clone.
64. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Spray Finish (Standard)" (main)
   Interactive element absent from the clone.
65. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Rubio Monocoat with Ceramic Coating" (main)
   Interactive element absent from the clone.
66. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Decrease quantity" (main)
   Interactive element absent from the clone.
67. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Increase quantity" (main)
   Interactive element absent from the clone.
68. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Add to bag, $8,000" (main)
   Interactive element absent from the clone.
69. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
70. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Construction" (main)
   Interactive element absent from the clone.
71. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Care" (main)
   Interactive element absent from the clone.
72. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: div "Quick view K01 Dog Kennel — Small" (main)
   Interactive element absent from the clone.
73. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Favorite K01 Dog Kennel — Small" (main)
   Interactive element absent from the clone.
74. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Quick add K01 Dog Kennel — Small to bag" (main)
   Interactive element absent from the clone.
75. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: div "Quick view K01 Dog Kennel — Medium" (main)
   Interactive element absent from the clone.
76. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Favorite K01 Dog Kennel — Medium" (main)
   Interactive element absent from the clone.
77. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Quick add K01 Dog Kennel — Medium to bag" (main)
   Interactive element absent from the clone.
78. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: div "Quick view K01 Dog Kennel — Large" (main)
   Interactive element absent from the clone.
79. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Favorite K01 Dog Kennel — Large" (main)
   Interactive element absent from the clone.
80. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Quick add K01 Dog Kennel — Large to bag" (main)
   Interactive element absent from the clone.
81. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: div "Quick view K01 Dog Kennel — Extra Large" (main)
   Interactive element absent from the clone.
82. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Favorite K01 Dog Kennel — Extra Large" (main)
   Interactive element absent from the clone.
83. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Quick add K01 Dog Kennel — Extra Large to bag" (main)
   Interactive element absent from the clone.
84. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
85. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Close quick view" (main)
   Interactive element absent from the clone.
86. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "White Oak" (main)
   Interactive element absent from the clone.
87. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Black Walnut" (main)
   Interactive element absent from the clone.
88. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Smoked Oak" (main)
   Interactive element absent from the clone.
89. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Hard Maple" (main)
   Interactive element absent from the clone.
90. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "American Cherry" (main)
   Interactive element absent from the clone.
91. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Pale Ash" (main)
   Interactive element absent from the clone.
92. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Spray Finish (Standard)" (main)
   Interactive element absent from the clone.
93. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Rubio Monocoat with Ceramic Coating" (main)
   Interactive element absent from the clone.
94. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Decrease quantity" (main)
   Interactive element absent from the clone.
95. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Increase quantity" (main)
   Interactive element absent from the clone.
96. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Add to bag, $8,000" (main)
   Interactive element absent from the clone.
97. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
98. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Construction" (main)
   Interactive element absent from the clone.
99. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Care" (main)
   Interactive element absent from the clone.
100. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Favorite K01 Slab Cutting Board Set" (main)
   Interactive element absent from the clone.
101. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Quick add K01 Slab Cutting Board Set to bag" (main)
   Interactive element absent from the clone.
102. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Favorite K02 Magnetic Knife Holder" (main)
   Interactive element absent from the clone.
103. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Quick add K02 Magnetic Knife Holder to bag" (main)
   Interactive element absent from the clone.
104. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Favorite K03 Coffee Pour-Over Stand" (main)
   Interactive element absent from the clone.
105. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Quick add K03 Coffee Pour-Over Stand to bag" (main)
   Interactive element absent from the clone.
106. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Favorite K04 Kitchen Island Top" (main)
   Interactive element absent from the clone.
107. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
108. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Close quick view" (main)
   Interactive element absent from the clone.
109. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "White Oak" (main)
   Interactive element absent from the clone.
110. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Black Walnut" (main)
   Interactive element absent from the clone.
111. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Smoked Oak" (main)
   Interactive element absent from the clone.
112. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Hard Maple" (main)
   Interactive element absent from the clone.
113. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "American Cherry" (main)
   Interactive element absent from the clone.
114. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Pale Ash" (main)
   Interactive element absent from the clone.
115. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Spray Finish (Standard)" (main)
   Interactive element absent from the clone.
116. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Rubio Monocoat with Ceramic Coating" (main)
   Interactive element absent from the clone.
117. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Decrease quantity" (main)
   Interactive element absent from the clone.
118. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Increase quantity" (main)
   Interactive element absent from the clone.
119. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Add to bag, $8,000" (main)
   Interactive element absent from the clone.
120. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
121. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Construction" (main)
   Interactive element absent from the clone.
122. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Care" (main)
   Interactive element absent from the clone.
123. **[missing_interaction]** `/seating` — Missing on Shopify: div "Quick view S01 Slab Bench" (main)
   Interactive element absent from the clone.
124. **[missing_interaction]** `/seating` — Missing on Shopify: button "Favorite S01 Slab Bench" (main)
   Interactive element absent from the clone.
125. **[missing_interaction]** `/seating` — Missing on Shopify: button "Quick add S01 Slab Bench to bag" (main)
   Interactive element absent from the clone.
126. **[missing_interaction]** `/seating` — Missing on Shopify: div "Quick view S02 Mudroom Bench Cabinet" (main)
   Interactive element absent from the clone.
127. **[missing_interaction]** `/seating` — Missing on Shopify: button "Favorite S02 Mudroom Bench Cabinet" (main)
   Interactive element absent from the clone.
128. **[missing_interaction]** `/seating` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
129. **[missing_interaction]** `/seating` — Missing on Shopify: button "Close quick view" (main)
   Interactive element absent from the clone.
130. **[missing_interaction]** `/seating` — Missing on Shopify: button "White Oak" (main)
   Interactive element absent from the clone.
131. **[missing_interaction]** `/seating` — Missing on Shopify: button "Black Walnut" (main)
   Interactive element absent from the clone.
132. **[missing_interaction]** `/seating` — Missing on Shopify: button "Smoked Oak" (main)
   Interactive element absent from the clone.
133. **[missing_interaction]** `/seating` — Missing on Shopify: button "Hard Maple" (main)
   Interactive element absent from the clone.
134. **[missing_interaction]** `/seating` — Missing on Shopify: button "American Cherry" (main)
   Interactive element absent from the clone.
135. **[missing_interaction]** `/seating` — Missing on Shopify: button "Pale Ash" (main)
   Interactive element absent from the clone.
136. **[missing_interaction]** `/seating` — Missing on Shopify: button "Spray Finish (Standard)" (main)
   Interactive element absent from the clone.
137. **[missing_interaction]** `/seating` — Missing on Shopify: button "Rubio Monocoat with Ceramic Coating" (main)
   Interactive element absent from the clone.
138. **[missing_interaction]** `/seating` — Missing on Shopify: button "Decrease quantity" (main)
   Interactive element absent from the clone.
139. **[missing_interaction]** `/seating` — Missing on Shopify: button "Increase quantity" (main)
   Interactive element absent from the clone.
140. **[missing_interaction]** `/seating` — Missing on Shopify: button "Add to bag, $8,000" (main)
   Interactive element absent from the clone.
141. **[missing_interaction]** `/seating` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
142. **[missing_interaction]** `/seating` — Missing on Shopify: button "Construction" (main)
   Interactive element absent from the clone.
143. **[missing_interaction]** `/seating` — Missing on Shopify: button "Care" (main)
   Interactive element absent from the clone.
144. **[missing_interaction]** `/storage` — Missing on Shopify: div "Quick view ST01 Wall Shelving" (main)
   Interactive element absent from the clone.
145. **[missing_interaction]** `/storage` — Missing on Shopify: button "Favorite ST01 Wall Shelving" (main)
   Interactive element absent from the clone.
146. **[missing_interaction]** `/storage` — Missing on Shopify: button "Quick add ST01 Wall Shelving to bag" (main)
   Interactive element absent from the clone.
147. **[missing_interaction]** `/storage` — Missing on Shopify: div "Quick view ST02 Sideboard" (main)
   Interactive element absent from the clone.
148. **[missing_interaction]** `/storage` — Missing on Shopify: button "Favorite ST02 Sideboard" (main)
   Interactive element absent from the clone.
149. **[missing_interaction]** `/storage` — Missing on Shopify: button "Quick add ST02 Sideboard to bag" (main)
   Interactive element absent from the clone.
150. **[missing_interaction]** `/storage` — Missing on Shopify: div "Quick view ST03 Bookshelf" (main)
   Interactive element absent from the clone.
151. **[missing_interaction]** `/storage` — Missing on Shopify: button "Favorite ST03 Bookshelf" (main)
   Interactive element absent from the clone.
152. **[missing_interaction]** `/storage` — Missing on Shopify: button "Quick add ST03 Bookshelf to bag" (main)
   Interactive element absent from the clone.
153. **[missing_interaction]** `/storage` — Missing on Shopify: div "Quick view ST04 Golf Bag Storage" (main)
   Interactive element absent from the clone.
154. **[missing_interaction]** `/storage` — Missing on Shopify: button "Favorite ST04 Golf Bag Storage" (main)
   Interactive element absent from the clone.
155. **[missing_interaction]** `/storage` — Missing on Shopify: button "Quick add ST04 Golf Bag Storage to bag" (main)
   Interactive element absent from the clone.
156. **[missing_interaction]** `/storage` — Missing on Shopify: div "Quick view ST05 Coat Rack" (main)
   Interactive element absent from the clone.
157. **[missing_interaction]** `/storage` — Missing on Shopify: button "Favorite ST05 Coat Rack" (main)
   Interactive element absent from the clone.
158. **[missing_interaction]** `/storage` — Missing on Shopify: button "Quick add ST05 Coat Rack to bag" (main)
   Interactive element absent from the clone.
159. **[missing_interaction]** `/storage` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
160. **[missing_interaction]** `/storage` — Missing on Shopify: button "Close quick view" (main)
   Interactive element absent from the clone.
161. **[missing_interaction]** `/storage` — Missing on Shopify: button "White Oak" (main)
   Interactive element absent from the clone.
162. **[missing_interaction]** `/storage` — Missing on Shopify: button "Black Walnut" (main)
   Interactive element absent from the clone.
163. **[missing_interaction]** `/storage` — Missing on Shopify: button "Smoked Oak" (main)
   Interactive element absent from the clone.
164. **[missing_interaction]** `/storage` — Missing on Shopify: button "Hard Maple" (main)
   Interactive element absent from the clone.
165. **[missing_interaction]** `/storage` — Missing on Shopify: button "American Cherry" (main)
   Interactive element absent from the clone.
166. **[missing_interaction]** `/storage` — Missing on Shopify: button "Pale Ash" (main)
   Interactive element absent from the clone.
167. **[missing_interaction]** `/storage` — Missing on Shopify: button "Spray Finish (Standard)" (main)
   Interactive element absent from the clone.
168. **[missing_interaction]** `/storage` — Missing on Shopify: button "Rubio Monocoat with Ceramic Coating" (main)
   Interactive element absent from the clone.
169. **[missing_interaction]** `/storage` — Missing on Shopify: button "Decrease quantity" (main)
   Interactive element absent from the clone.
170. **[missing_interaction]** `/storage` — Missing on Shopify: button "Increase quantity" (main)
   Interactive element absent from the clone.
171. **[missing_interaction]** `/storage` — Missing on Shopify: button "Add to bag, $8,000" (main)
   Interactive element absent from the clone.
172. **[missing_interaction]** `/storage` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
173. **[missing_interaction]** `/storage` — Missing on Shopify: button "Construction" (main)
   Interactive element absent from the clone.
174. **[missing_interaction]** `/storage` — Missing on Shopify: button "Care" (main)
   Interactive element absent from the clone.
175. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T01 Dining Table" (main)
   Interactive element absent from the clone.
176. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T01 Dining Table" (main)
   Interactive element absent from the clone.
177. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T01 Dining Table to bag" (main)
   Interactive element absent from the clone.
178. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T02 Dining Table" (main)
   Interactive element absent from the clone.
179. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T02 Dining Table" (main)
   Interactive element absent from the clone.
180. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T02 Dining Table to bag" (main)
   Interactive element absent from the clone.
181. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T03 Coffee Table" (main)
   Interactive element absent from the clone.
182. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T03 Coffee Table" (main)
   Interactive element absent from the clone.
183. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T03 Coffee Table to bag" (main)
   Interactive element absent from the clone.
184. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T04 End Table" (main)
   Interactive element absent from the clone.
185. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T04 End Table" (main)
   Interactive element absent from the clone.
186. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T04 End Table to bag" (main)
   Interactive element absent from the clone.
187. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T05 Sofa Table" (main)
   Interactive element absent from the clone.
188. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T05 Sofa Table" (main)
   Interactive element absent from the clone.
189. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T05 Sofa Table to bag" (main)
   Interactive element absent from the clone.
190. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T06 Coffee Table" (main)
   Interactive element absent from the clone.
191. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T06 Coffee Table" (main)
   Interactive element absent from the clone.
192. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T06 Coffee Table to bag" (main)
   Interactive element absent from the clone.
193. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T07 Farmhouse Dining Table" (main)
   Interactive element absent from the clone.
194. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T07 Farmhouse Dining Table" (main)
   Interactive element absent from the clone.
195. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T07 Farmhouse Dining Table to bag" (main)
   Interactive element absent from the clone.
196. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T08 Trestle Dining Table" (main)
   Interactive element absent from the clone.
197. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T08 Trestle Dining Table" (main)
   Interactive element absent from the clone.
198. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T08 Trestle Dining Table to bag" (main)
   Interactive element absent from the clone.
199. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T09 Low Coffee Table" (main)
   Interactive element absent from the clone.
200. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T09 Low Coffee Table" (main)
   Interactive element absent from the clone.
201. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T09 Low Coffee Table to bag" (main)
   Interactive element absent from the clone.
202. **[missing_interaction]** `/tables` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
203. **[missing_interaction]** `/tables` — Missing on Shopify: button "Close quick view" (main)
   Interactive element absent from the clone.
204. **[missing_interaction]** `/tables` — Missing on Shopify: button "White Oak" (main)
   Interactive element absent from the clone.
205. **[missing_interaction]** `/tables` — Missing on Shopify: button "Black Walnut" (main)
   Interactive element absent from the clone.
206. **[missing_interaction]** `/tables` — Missing on Shopify: button "Smoked Oak" (main)
   Interactive element absent from the clone.
207. **[missing_interaction]** `/tables` — Missing on Shopify: button "Hard Maple" (main)
   Interactive element absent from the clone.
208. **[missing_interaction]** `/tables` — Missing on Shopify: button "American Cherry" (main)
   Interactive element absent from the clone.
209. **[missing_interaction]** `/tables` — Missing on Shopify: button "Pale Ash" (main)
   Interactive element absent from the clone.
210. **[missing_interaction]** `/tables` — Missing on Shopify: button "Spray Finish (Standard)" (main)
   Interactive element absent from the clone.
211. **[missing_interaction]** `/tables` — Missing on Shopify: button "Rubio Monocoat with Ceramic Coating" (main)
   Interactive element absent from the clone.
212. **[missing_interaction]** `/tables` — Missing on Shopify: button "Decrease quantity" (main)
   Interactive element absent from the clone.
213. **[missing_interaction]** `/tables` — Missing on Shopify: button "Increase quantity" (main)
   Interactive element absent from the clone.
214. **[missing_interaction]** `/tables` — Missing on Shopify: button "Add to bag, $8,000" (main)
   Interactive element absent from the clone.
215. **[missing_interaction]** `/tables` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
216. **[missing_interaction]** `/tables` — Missing on Shopify: button "Construction" (main)
   Interactive element absent from the clone.
217. **[missing_interaction]** `/tables` — Missing on Shopify: button "Care" (main)
   Interactive element absent from the clone.
218. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
219. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Close quick view" (main)
   Interactive element absent from the clone.
220. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "White Oak" (main)
   Interactive element absent from the clone.
221. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Black Walnut" (main)
   Interactive element absent from the clone.
222. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Smoked Oak" (main)
   Interactive element absent from the clone.
223. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Hard Maple" (main)
   Interactive element absent from the clone.
224. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "American Cherry" (main)
   Interactive element absent from the clone.
225. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Pale Ash" (main)
   Interactive element absent from the clone.
226. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Spray Finish (Standard)" (main)
   Interactive element absent from the clone.
227. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Rubio Monocoat with Ceramic Coating" (main)
   Interactive element absent from the clone.
228. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Decrease quantity" (main)
   Interactive element absent from the clone.
229. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Increase quantity" (main)
   Interactive element absent from the clone.
230. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Add to bag, $8,000" (main)
   Interactive element absent from the clone.
231. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
232. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Construction" (main)
   Interactive element absent from the clone.
233. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Care" (main)
   Interactive element absent from the clone.
234. **[interaction_noop]** `/custom-furniture` — "Tables" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: no visible effect
235. **[interaction_noop]** `/custom-furniture` — "Zoom in" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: no visible effect
236. **[interaction_noop]** `/custom-furniture` — "Zoom out" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: no visible effect
237. **[interaction_noop]** `/custom-furniture` — "Reset view" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: no visible effect
238. **[interaction_noop]** `/custom-furniture` — "Show dimensions" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: no visible effect
239. **[interaction_noop]** `/dog-kennels` — "Chapter 01: Frame" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: no visible effect
240. **[interaction_noop]** `/dog-kennels` — "Chapter 02: Cabinet" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: no visible effect
241. **[interaction_noop]** `/dog-kennels` — "Chapter 03: Top" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: no visible effect
242. **[interaction_noop]** `/woodsmiths` — "Your email" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: no visible effect
243. **[interaction_target]** `/` — "Vior Woodworks" behaves differently — on every page
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: opens overlay/modal
244. **[interaction_target]** `/` — "Tables" behaves differently — on every page
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: navigates to /pages/tables
245. **[interaction_target]** `/` — "Seating" behaves differently — on every page
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: navigates to /pages/seating
246. **[interaction_target]** `/` — "Storage" behaves differently — on every page
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: navigates to /pages/storage
247. **[interaction_target]** `/` — "Kitchen" behaves differently — on every page
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: navigates to /pages/kitchen
248. **[interaction_target]** `/` — "Collection" behaves differently — on every page
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: navigates to /pages/collection
249. **[interaction_target]** `/` — "Kennels" behaves differently — on every page
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: navigates to /pages/dog-kennels
250. **[interaction_target]** `/` — "Custom Furniture" behaves differently — on every page
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: navigates to /pages/custom-furniture
251. **[interaction_target]** `/` — "Woodsmiths" behaves differently — on every page
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: navigates to /pages/woodsmiths
252. **[interaction_target]** `/` — "About" behaves differently — on every page
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: navigates to /pages/about
253. **[interaction_target]** `/` — "Search the collection" behaves differently — on every page
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: navigates to /search
254. **[interaction_target]** `/` — "Collection" behaves differently — on every page
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: navigates to /pages/collection
255. **[interaction_target]** `/` — "Shopping bag, 0 items" behaves differently — on every page
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: navigates to /cart
   Shopify console errors: Failed to load resource: the server responded with a status of 404 ()
256. **[interaction_target]** `/about` — "About" behaves differently — on every page
   React: no visible effect · Shopify: opens overlay/modal
257. **[interaction_target]** `/about` — "Journal" behaves differently — on every page
   React: navigates to /#/ · Shopify: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi
258. **[interaction_target]** `/about` — "Showroom, Grass Valley" behaves differently — on every page
   React: no visible effect · Shopify: opens overlay/modal
259. **[interaction_target]** `/custom-furniture` — "Shelves" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: mutates DOM (-4 nodes)
260. **[interaction_target]** `/custom-furniture` — "Cabinet / Storage" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: mutates DOM (-8 nodes)
261. **[interaction_target]** `/custom-furniture` — "Bed Frames" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: mutates DOM (-16 nodes)
262. **[interaction_target]** `/custom-furniture` — "Nightstands" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: mutates DOM (-18 nodes)
263. **[interaction_target]** `/custom-furniture` — "Kitchen" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: mutates DOM (-23 nodes)
264. **[interaction_target]** `/custom-furniture` — "Golf Stand" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: mutates DOM (-14 nodes)
265. **[interaction_target]** `/custom-furniture` — "Bookshelves" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: mutates DOM (-13 nodes)
266. **[interaction_target]** `/custom-furniture` — "Full screen" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: opens overlay/modal
267. **[interaction_target]** `/kitchen` — "Quick view K01 Slab Cutting Board Set" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: opens overlay/modal
268. **[interaction_target]** `/kitchen` — "Quick view K02 Magnetic Knife Holder" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: opens overlay/modal
269. **[interaction_target]** `/kitchen` — "Quick view K03 Coffee Pour-Over Stand" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: opens overlay/modal
270. **[interaction_target]** `/kitchen` — "Quick view K04 Kitchen Island Top" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: opens overlay/modal
271. **[interaction_target]** `/kitchen` — "Are the cutting boards dishwasher safe?" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: toggles expanded state
272. **[interaction_target]** `/kitchen` — "How strong is the magnetic knife holder?" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: toggles expanded state
273. **[interaction_target]** `/kitchen` — "Can I order kitchen cabinets or a backsplash?" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: toggles expanded state
274. **[interaction_target]** `/kitchen` — "How fast do kitchen pieces ship?" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: toggles expanded state
275. **[interaction_target]** `/seating` — "Why benches only?" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: toggles expanded state
276. **[interaction_target]** `/seating` — "Can a bench be sized to my table or entry?" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: toggles expanded state
277. **[interaction_target]** `/seating` — "How does a slab bench stay level?" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: toggles expanded state
278. **[interaction_target]** `/seating` — "Care & repair" behaves differently — on every page
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: navigates to /pages/collection#faq
279. **[interaction_target]** `/seating` — "Contact the workshop" behaves differently — on every page
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: navigates to /pages/woodsmiths#apply
280. **[interaction_target]** `/woodsmiths` — "What does the consignment split look like?" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: toggles expanded state
281. **[interaction_target]** `/woodsmiths` — "Who pays for photography and delivery?" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: toggles expanded state
282. **[interaction_target]** `/woodsmiths` — "Do I have to use your timber sources?" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: toggles expanded state
283. **[interaction_target]** `/woodsmiths` — "What kinds of pieces are you looking for?" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: toggles expanded state
284. **[interaction_target]** `/woodsmiths` — "What happens if a piece doesn't sell?" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: toggles expanded state
285. **[interaction_target]** `/woodsmiths` — "Back to the shop" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: navigates to /

## Detail reports

- Sections: `qa/reports/factory/sections-2.md`
- Interactions: `qa/reports/factory/interactions-2.md`
- Screenshots: `qa/screenshots/factory/2/`

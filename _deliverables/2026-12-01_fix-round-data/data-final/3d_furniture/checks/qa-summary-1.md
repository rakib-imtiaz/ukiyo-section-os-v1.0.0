# QA summary — iteration 1 for 3d furniture

**Composite score: 70.5%** (threshold 92%)
Subscores — section presence: 93% · text match: 76% · interactions: 5%

## FIX THESE (234, in priority order)

1. **[missing_page]** `/journal` — Shopify page /blogs/field-notes does not exist (HTTP 404)
   React route /journal (7 sections) has no working Shopify counterpart at /blogs/field-notes.
2. **[text_drift]** `/collection` — "New in the shop." text drifts from React (73% match)
   React strings missing/different on Shopify:
   > NEW QUICK VIEW WHITE BLACK SMOKED HARD T01 Dining Table TABLES $8,000 NEW QUICK VIEW WHITE BLACK SMOKED HARD T08 Trestle Dining Table TABLES $6,200 NEW QUICK VIEW WHITE BLACK SMOKED HARD T09 Low Coffee Table TABLES $2,300 NEW QUICK VIEW WHITE BLACK SMOKED HARD S01 Slab Bench SEATING $1,450
3. **[text_drift]** `/collection` — "For the bedroom." text drifts from React (80% match)
   React strings missing/different on Shopify:
   > COMING SOON QUICK VIEW WHITE BLACK SMOKED HARD BD01 Floating Bed Frame BEDROOM $5,000 QUICK VIEW WHITE BLACK SMOKED HARD BD02 Nightstand BEDROOM $680 QUICK VIEW WHITE BLACK SMOKED HARD BD03 Live Edge Mirror BEDROOM $640
4. **[text_drift]** `/collection` — "Fair questions." text drifts from React (62% match)
   Wording differs — compare the screenshots.
5. **[text_drift]** `/custom-furniture` — "perspective front side top tables coffee table white" text drifts from React (89% match)
   React strings missing/different on Shopify:
   > PERSPECTIVE FRONT SIDE TOP TABLES · COFFEE TABLE · WHITE OAK · SPRAY FINISH (STANDARD) ESTIMATED TOTAL $1,450 WOOD SPECIES VIEW GRAIN White Oak Black Walnut Smoked Oak Hard Maple American Cherry Pale Ash Mahogany White Oak No surcharge Cedar is available as a choice for outdoor custom orders only.
   > Mahogany carries no surcharge on custom orders..
   > SIZE Coffee table End table Sofa table Dining · 6' Dining · 8' 48 × 24 in COFFEE-TABLE DESIGN Upright table Low slab table Legacy S-curved base The Upright table follows the supplied 360-degree design: a contoured slab, two open trestle frames, and a low curved stretcher.
6. **[text_drift]** `/custom-furniture` — "Fair questions." text drifts from React (62% match)
   Wording differs — compare the screenshots.
7. **[text_drift]** `/dog-kennels` — "Fair questions." text drifts from React (59% match)
   Wording differs — compare the screenshots.
8. **[text_drift]** `/kitchen` — "What each piece is for." text drifts from React (85% match)
   React strings missing/different on Shopify:
   > PIECE WHAT IT DOES WOOD PRICE SHIPS K01 Slab Cutting Board Set Three boards (16, 12, 8 in) cut from one flitch, finished in Odie's Oil Black walnut or maple $450 2 to 3 weeks K02 Magnetic Knife Holder A wall-mounted rail with rare-earth magnets for a full chef's set Black walnut $140 2 to 3 weeks K03 Coffee Pour-Over Stand Includes 100 filters and your choice of ceramic filter housing Black walnut $150 2 to 3 weeks K04 Kitchen Island Top Butcher-block or slab top, built to your kitchen plan All six standard species $2,400 8 to 12 weeks
9. **[text_drift]** `/kitchen` — "Fair questions." text drifts from React (62% match)
   Wording differs — compare the screenshots.
10. **[text_drift]** `/seating` — "The collection." text drifts from React (88% match)
   React strings missing/different on Shopify:
   > NEW QUICK VIEW WHITE BLACK SMOKED HARD S01 Slab Bench SEATING $1,450 COMING SOON QUICK VIEW WHITE BLACK SMOKED HARD S02 Mudroom Bench Cabinet SEATING $1,950
11. **[text_drift]** `/seating` — "Fair questions." text drifts from React (63% match)
   Wording differs — compare the screenshots.
12. **[text_drift]** `/storage` — "The collection." text drifts from React (86% match)
   React strings missing/different on Shopify:
   > QUICK VIEW WHITE BLACK SMOKED HARD ST01 Wall Shelving STORAGE $3,200 QUICK VIEW WHITE BLACK SMOKED HARD ST02 Sideboard STORAGE $3,800 QUICK VIEW WHITE BLACK SMOKED HARD ST03 Bookshelf STORAGE $2,200 NEW QUICK VIEW WHITE BLACK SMOKED HARD ST04 Golf Bag Storage STORAGE $1,850 QUICK VIEW BLACK WHITE ST05 Coat Rack STORAGE $420
13. **[text_drift]** `/storage` — "What each piece is for." text drifts from React (60% match)
   React strings missing/different on Shopify:
   > PIECE WHAT IT DOES SIZING ST01 Wall Shelving Wall-mounted rails with floating shelves and a closed cabinet, 6 ft tall Widths fully adjustable ST02 Sideboard Four-door case with dovetailed casework Sized with you ST03 Bookshelf Architectural open shelves in an interlocking solid-timber frame 36 in wide, 78 in tall ST04 Golf Bag Storage Shelves, accessory drawer, and full-height open bag bay One, two, or four bags ST05 Coat Rack Five pegs on a solid hardwood wall-mounted rail 80 cm wide
14. **[text_drift]** `/storage` — "Fair questions." text drifts from React (61% match)
   Wording differs — compare the screenshots.
15. **[text_drift]** `/tables` — "The collection." text drifts from React (89% match)
   React strings missing/different on Shopify:
   > NEW QUICK VIEW WHITE BLACK SMOKED HARD T01 Dining Table TABLES $8,000 QUICK VIEW WHITE BLACK SMOKED HARD T02 Dining Table TABLES $5,000 QUICK VIEW WHITE BLACK SMOKED HARD T03 Coffee Table TABLES $2,300 QUICK VIEW WHITE BLACK SMOKED HARD T04 End Table TABLES $800 QUICK VIEW WHITE BLACK SMOKED HARD T05 Sofa Table TABLES SINGLE OR DOUBLE WATERFALL $1,400 QUICK VIEW WHITE BLACK SMOKED HARD T06 Coffee Table TABLES SINGLE OR DOUBLE WATERFALL $3,100 QUICK VIEW WHITE BLACK SMOKED HARD T07 Farmhouse Dining Table TABLES $3,600 NEW QUICK VIEW WHITE BLACK SMOKED HARD T08 Trestle Dining Table TABLES $6,200 NEW QUICK VIEW WHITE BLACK SMOKED HARD T09 Low Coffee Table TABLES $2,300
16. **[text_drift]** `/woodsmiths` — "Fair questions." text drifts from React (43% match)
   Wording differs — compare the screenshots.
17. **[missing_interaction]** `/` — Missing on Shopify: button "Vior Woodworks" (header) — on every page
   Interactive element absent from the clone.
18. **[missing_interaction]** `/` — Missing on Shopify: button "Tables" (header) — on every page
   Interactive element absent from the clone.
19. **[missing_interaction]** `/` — Missing on Shopify: button "Seating" (header) — on every page
   Interactive element absent from the clone.
20. **[missing_interaction]** `/` — Missing on Shopify: button "Storage" (header) — on every page
   Interactive element absent from the clone.
21. **[missing_interaction]** `/` — Missing on Shopify: button "Kitchen" (header) — on every page
   Interactive element absent from the clone.
22. **[missing_interaction]** `/` — Missing on Shopify: button "Collection" (header) — on every page
   Interactive element absent from the clone.
23. **[missing_interaction]** `/` — Missing on Shopify: button "Kennels" (header) — on every page
   Interactive element absent from the clone.
24. **[missing_interaction]** `/` — Missing on Shopify: button "Custom Furniture" (header) — on every page
   Interactive element absent from the clone.
25. **[missing_interaction]** `/` — Missing on Shopify: button "Woodsmiths" (header) — on every page
   Interactive element absent from the clone.
26. **[missing_interaction]** `/` — Missing on Shopify: button "About" (header) — on every page
   Interactive element absent from the clone.
27. **[missing_interaction]** `/` — Missing on Shopify: button "Search the collection" (header) — on every page
   Interactive element absent from the clone.
28. **[missing_interaction]** `/` — Missing on Shopify: button "Collection" (header) — on every page
   Interactive element absent from the clone.
29. **[missing_interaction]** `/` — Missing on Shopify: button "Shopping bag, 0 items" (header) — on every page
   Interactive element absent from the clone.
30. **[missing_interaction]** `/` — Missing on Shopify: button "Explore the collection" (main)
   Interactive element absent from the clone.
31. **[missing_interaction]** `/` — Missing on Shopify: button "Explore Tables, 9 pieces" (main)
   Interactive element absent from the clone.
32. **[missing_interaction]** `/` — Missing on Shopify: button "Explore Seating, 2 pieces" (main)
   Interactive element absent from the clone.
33. **[missing_interaction]** `/` — Missing on Shopify: button "Explore Storage, 5 pieces" (main)
   Interactive element absent from the clone.
34. **[missing_interaction]** `/` — Missing on Shopify: button "Explore Kitchen, 4 pieces" (main)
   Interactive element absent from the clone.
35. **[missing_interaction]** `/` — Missing on Shopify: button "Explore Bedroom, 3 pieces" (main)
   Interactive element absent from the clone.
36. **[missing_interaction]** `/` — Missing on Shopify: button "Browse the collection" (main)
   Interactive element absent from the clone.
37. **[missing_interaction]** `/` — Missing on Shopify: button "Configure a custom piece" (main)
   Interactive element absent from the clone.
38. **[missing_interaction]** `/` — Missing on Shopify: button "Start consigning" (main)
   Interactive element absent from the clone.
39. **[missing_interaction]** `/` — Missing on Shopify: button "How consignment works" (main)
   Interactive element absent from the clone.
40. **[missing_interaction]** `/` — Missing on Shopify: button "All articles" (main)
   Interactive element absent from the clone.
41. **[missing_interaction]** `/` — Missing on Shopify: button "Tables" (header) — on every page
   Interactive element absent from the clone.
42. **[missing_interaction]** `/` — Missing on Shopify: button "Seating" (header) — on every page
   Interactive element absent from the clone.
43. **[missing_interaction]** `/` — Missing on Shopify: button "Storage" (header) — on every page
   Interactive element absent from the clone.
44. **[missing_interaction]** `/` — Missing on Shopify: button "Kitchen" (header) — on every page
   Interactive element absent from the clone.
45. **[missing_interaction]** `/` — Missing on Shopify: button "Kennels" (header) — on every page
   Interactive element absent from the clone.
46. **[missing_interaction]** `/` — Missing on Shopify: button "Custom Furniture" (header) — on every page
   Interactive element absent from the clone.
47. **[missing_interaction]** `/` — Missing on Shopify: button "About" (header) — on every page
   Interactive element absent from the clone.
48. **[missing_interaction]** `/` — Missing on Shopify: button "For Woodsmiths" (header) — on every page
   Interactive element absent from the clone.
49. **[missing_interaction]** `/` — Missing on Shopify: button "Journal" (header) — on every page
   Interactive element absent from the clone.
50. **[missing_interaction]** `/` — Missing on Shopify: button "Showroom, Grass Valley" (header) — on every page
   Interactive element absent from the clone.
51. **[missing_interaction]** `/` — Missing on Shopify: button "Consignment" (header) — on every page
   Interactive element absent from the clone.
52. **[missing_interaction]** `/` — Missing on Shopify: button "Provenance on every piece" (header) — on every page
   Interactive element absent from the clone.
53. **[missing_interaction]** `/` — Missing on Shopify: button "Delivery & returns" (header) — on every page
   Interactive element absent from the clone.
54. **[missing_interaction]** `/` — Missing on Shopify: button "Care & repair" (header) — on every page
   Interactive element absent from the clone.
55. **[missing_interaction]** `/` — Missing on Shopify: button "Contact the workshop" (header) — on every page
   Interactive element absent from the clone.
56. **[missing_interaction]** `/about` — Missing on Shopify: button "Shop tables, seating, storage & kitchen" (main)
   Interactive element absent from the clone.
57. **[missing_interaction]** `/about` — Missing on Shopify: button "Become a founding woodsmith" (main)
   Interactive element absent from the clone.
58. **[missing_interaction]** `/collection` — Missing on Shopify: button "01Tables9 pieces" (header) — on every page
   Interactive element absent from the clone.
59. **[missing_interaction]** `/collection` — Missing on Shopify: button "02Seating2 pieces" (header) — on every page
   Interactive element absent from the clone.
60. **[missing_interaction]** `/collection` — Missing on Shopify: button "03Storage5 pieces" (header) — on every page
   Interactive element absent from the clone.
61. **[missing_interaction]** `/collection` — Missing on Shopify: button "04Kitchen4 pieces" (header) — on every page
   Interactive element absent from the clone.
62. **[missing_interaction]** `/collection` — Missing on Shopify: button "05Bedroom3 pieces" (header) — on every page
   Interactive element absent from the clone.
63. **[missing_interaction]** `/collection` — Missing on Shopify: button "06Dog Kennels4 sizes · fit check" (header) — on every page
   Interactive element absent from the clone.
64. **[missing_interaction]** `/collection` — Missing on Shopify: button "07Custom FurnitureConfigured to you" (header) — on every page
   Interactive element absent from the clone.
65. **[missing_interaction]** `/collection` — Missing on Shopify: button "Explore Tables" (main)
   Interactive element absent from the clone.
66. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite T01 Dining Table" (main)
   Interactive element absent from the clone.
67. **[missing_interaction]** `/collection` — Missing on Shopify: button "Quick add T01 Dining Table to bag" (main)
   Interactive element absent from the clone.
68. **[missing_interaction]** `/collection` — Missing on Shopify: div "Quick view T08 Trestle Dining Table" (main)
   Interactive element absent from the clone.
69. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite T08 Trestle Dining Table" (main)
   Interactive element absent from the clone.
70. **[missing_interaction]** `/collection` — Missing on Shopify: button "Quick add T08 Trestle Dining Table to bag" (main)
   Interactive element absent from the clone.
71. **[missing_interaction]** `/collection` — Missing on Shopify: div "Quick view T09 Low Coffee Table" (main)
   Interactive element absent from the clone.
72. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite T09 Low Coffee Table" (main)
   Interactive element absent from the clone.
73. **[missing_interaction]** `/collection` — Missing on Shopify: button "Quick add T09 Low Coffee Table to bag" (main)
   Interactive element absent from the clone.
74. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite S01 Slab Bench" (main)
   Interactive element absent from the clone.
75. **[missing_interaction]** `/collection` — Missing on Shopify: button "Quick add S01 Slab Bench to bag" (main)
   Interactive element absent from the clone.
76. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite K01 Slab Cutting Board Set" (main)
   Interactive element absent from the clone.
77. **[missing_interaction]** `/collection` — Missing on Shopify: button "Quick add K01 Slab Cutting Board Set to bag" (main)
   Interactive element absent from the clone.
78. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite K02 Magnetic Knife Holder" (main)
   Interactive element absent from the clone.
79. **[missing_interaction]** `/collection` — Missing on Shopify: button "Quick add K02 Magnetic Knife Holder to bag" (main)
   Interactive element absent from the clone.
80. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite K03 Coffee Pour-Over Stand" (main)
   Interactive element absent from the clone.
81. **[missing_interaction]** `/collection` — Missing on Shopify: button "Quick add K03 Coffee Pour-Over Stand to bag" (main)
   Interactive element absent from the clone.
82. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite K04 Kitchen Island Top" (main)
   Interactive element absent from the clone.
83. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite BD01 Floating Bed Frame" (main)
   Interactive element absent from the clone.
84. **[missing_interaction]** `/collection` — Missing on Shopify: div "Quick view BD02 Nightstand" (main)
   Interactive element absent from the clone.
85. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite BD02 Nightstand" (main)
   Interactive element absent from the clone.
86. **[missing_interaction]** `/collection` — Missing on Shopify: button "Quick add BD02 Nightstand to bag" (main)
   Interactive element absent from the clone.
87. **[missing_interaction]** `/collection` — Missing on Shopify: div "Quick view BD03 Live Edge Mirror" (main)
   Interactive element absent from the clone.
88. **[missing_interaction]** `/collection` — Missing on Shopify: button "Favorite BD03 Live Edge Mirror" (main)
   Interactive element absent from the clone.
89. **[missing_interaction]** `/collection` — Missing on Shopify: button "Quick add BD03 Live Edge Mirror to bag" (main)
   Interactive element absent from the clone.
90. **[missing_interaction]** `/collection` — Missing on Shopify: button "Tables" (header) — on every page
   Interactive element absent from the clone.
91. **[missing_interaction]** `/collection` — Missing on Shopify: button "Seating" (header) — on every page
   Interactive element absent from the clone.
92. **[missing_interaction]** `/collection` — Missing on Shopify: button "Storage" (header) — on every page
   Interactive element absent from the clone.
93. **[missing_interaction]** `/collection` — Missing on Shopify: button "Kitchen" (header) — on every page
   Interactive element absent from the clone.
94. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Mirrors" (main)
   Interactive element absent from the clone.
95. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Farmhouse Table" (main)
   Interactive element absent from the clone.
96. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Upright table" (main)
   Interactive element absent from the clone.
97. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Low slab table" (main)
   Interactive element absent from the clone.
98. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Legacy S-curved base" (main)
   Interactive element absent from the clone.
99. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Waterfall" (main)
   Interactive element absent from the clone.
100. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Add to bag — $1,450" (main)
   Interactive element absent from the clone.
101. **[missing_interaction]** `/custom-furniture` — Missing on Shopify: button "Request consultation" (main)
   Interactive element absent from the clone.
102. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: div "Quick view K01 Dog Kennel — Small" (main)
   Interactive element absent from the clone.
103. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Favorite K01 Dog Kennel — Small" (main)
   Interactive element absent from the clone.
104. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Quick add K01 Dog Kennel — Small to bag" (main)
   Interactive element absent from the clone.
105. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: div "Quick view K01 Dog Kennel — Medium" (main)
   Interactive element absent from the clone.
106. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Favorite K01 Dog Kennel — Medium" (main)
   Interactive element absent from the clone.
107. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Quick add K01 Dog Kennel — Medium to bag" (main)
   Interactive element absent from the clone.
108. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: div "Quick view K01 Dog Kennel — Large" (main)
   Interactive element absent from the clone.
109. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Favorite K01 Dog Kennel — Large" (main)
   Interactive element absent from the clone.
110. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Quick add K01 Dog Kennel — Large to bag" (main)
   Interactive element absent from the clone.
111. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: div "Quick view K01 Dog Kennel — Extra Large" (main)
   Interactive element absent from the clone.
112. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Favorite K01 Dog Kennel — Extra Large" (main)
   Interactive element absent from the clone.
113. **[missing_interaction]** `/dog-kennels` — Missing on Shopify: button "Quick add K01 Dog Kennel — Extra Large to bag" (main)
   Interactive element absent from the clone.
114. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Favorite K01 Slab Cutting Board Set" (main)
   Interactive element absent from the clone.
115. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Quick add K01 Slab Cutting Board Set to bag" (main)
   Interactive element absent from the clone.
116. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Favorite K02 Magnetic Knife Holder" (main)
   Interactive element absent from the clone.
117. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Quick add K02 Magnetic Knife Holder to bag" (main)
   Interactive element absent from the clone.
118. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Favorite K03 Coffee Pour-Over Stand" (main)
   Interactive element absent from the clone.
119. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Quick add K03 Coffee Pour-Over Stand to bag" (main)
   Interactive element absent from the clone.
120. **[missing_interaction]** `/kitchen` — Missing on Shopify: button "Favorite K04 Kitchen Island Top" (main)
   Interactive element absent from the clone.
121. **[missing_interaction]** `/seating` — Missing on Shopify: div "Quick view S01 Slab Bench" (main)
   Interactive element absent from the clone.
122. **[missing_interaction]** `/seating` — Missing on Shopify: button "Favorite S01 Slab Bench" (main)
   Interactive element absent from the clone.
123. **[missing_interaction]** `/seating` — Missing on Shopify: button "Quick add S01 Slab Bench to bag" (main)
   Interactive element absent from the clone.
124. **[missing_interaction]** `/seating` — Missing on Shopify: div "Quick view S02 Mudroom Bench Cabinet" (main)
   Interactive element absent from the clone.
125. **[missing_interaction]** `/seating` — Missing on Shopify: button "Favorite S02 Mudroom Bench Cabinet" (main)
   Interactive element absent from the clone.
126. **[missing_interaction]** `/seating` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
127. **[missing_interaction]** `/seating` — Missing on Shopify: button "Close quick view" (main)
   Interactive element absent from the clone.
128. **[missing_interaction]** `/seating` — Missing on Shopify: button "Black Walnut" (main)
   Interactive element absent from the clone.
129. **[missing_interaction]** `/seating` — Missing on Shopify: button "Hard Maple" (main)
   Interactive element absent from the clone.
130. **[missing_interaction]** `/seating` — Missing on Shopify: button "Odie's Oil" (main)
   Interactive element absent from the clone.
131. **[missing_interaction]** `/seating` — Missing on Shopify: button "Decrease quantity" (main)
   Interactive element absent from the clone.
132. **[missing_interaction]** `/seating` — Missing on Shopify: button "Increase quantity" (main)
   Interactive element absent from the clone.
133. **[missing_interaction]** `/seating` — Missing on Shopify: button "Add to bag, $450" (main)
   Interactive element absent from the clone.
134. **[missing_interaction]** `/seating` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
135. **[missing_interaction]** `/seating` — Missing on Shopify: button "Construction" (main)
   Interactive element absent from the clone.
136. **[missing_interaction]** `/seating` — Missing on Shopify: button "Care" (main)
   Interactive element absent from the clone.
137. **[missing_interaction]** `/storage` — Missing on Shopify: div "Quick view ST01 Wall Shelving" (main)
   Interactive element absent from the clone.
138. **[missing_interaction]** `/storage` — Missing on Shopify: button "Favorite ST01 Wall Shelving" (main)
   Interactive element absent from the clone.
139. **[missing_interaction]** `/storage` — Missing on Shopify: button "Quick add ST01 Wall Shelving to bag" (main)
   Interactive element absent from the clone.
140. **[missing_interaction]** `/storage` — Missing on Shopify: div "Quick view ST02 Sideboard" (main)
   Interactive element absent from the clone.
141. **[missing_interaction]** `/storage` — Missing on Shopify: button "Favorite ST02 Sideboard" (main)
   Interactive element absent from the clone.
142. **[missing_interaction]** `/storage` — Missing on Shopify: button "Quick add ST02 Sideboard to bag" (main)
   Interactive element absent from the clone.
143. **[missing_interaction]** `/storage` — Missing on Shopify: div "Quick view ST03 Bookshelf" (main)
   Interactive element absent from the clone.
144. **[missing_interaction]** `/storage` — Missing on Shopify: button "Favorite ST03 Bookshelf" (main)
   Interactive element absent from the clone.
145. **[missing_interaction]** `/storage` — Missing on Shopify: button "Quick add ST03 Bookshelf to bag" (main)
   Interactive element absent from the clone.
146. **[missing_interaction]** `/storage` — Missing on Shopify: div "Quick view ST04 Golf Bag Storage" (main)
   Interactive element absent from the clone.
147. **[missing_interaction]** `/storage` — Missing on Shopify: button "Favorite ST04 Golf Bag Storage" (main)
   Interactive element absent from the clone.
148. **[missing_interaction]** `/storage` — Missing on Shopify: button "Quick add ST04 Golf Bag Storage to bag" (main)
   Interactive element absent from the clone.
149. **[missing_interaction]** `/storage` — Missing on Shopify: div "Quick view ST05 Coat Rack" (main)
   Interactive element absent from the clone.
150. **[missing_interaction]** `/storage` — Missing on Shopify: button "Favorite ST05 Coat Rack" (main)
   Interactive element absent from the clone.
151. **[missing_interaction]** `/storage` — Missing on Shopify: button "Quick add ST05 Coat Rack to bag" (main)
   Interactive element absent from the clone.
152. **[missing_interaction]** `/storage` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
153. **[missing_interaction]** `/storage` — Missing on Shopify: button "Close quick view" (main)
   Interactive element absent from the clone.
154. **[missing_interaction]** `/storage` — Missing on Shopify: button "Black Walnut" (main)
   Interactive element absent from the clone.
155. **[missing_interaction]** `/storage` — Missing on Shopify: button "Hard Maple" (main)
   Interactive element absent from the clone.
156. **[missing_interaction]** `/storage` — Missing on Shopify: button "Odie's Oil" (main)
   Interactive element absent from the clone.
157. **[missing_interaction]** `/storage` — Missing on Shopify: button "Decrease quantity" (main)
   Interactive element absent from the clone.
158. **[missing_interaction]** `/storage` — Missing on Shopify: button "Increase quantity" (main)
   Interactive element absent from the clone.
159. **[missing_interaction]** `/storage` — Missing on Shopify: button "Add to bag, $450" (main)
   Interactive element absent from the clone.
160. **[missing_interaction]** `/storage` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
161. **[missing_interaction]** `/storage` — Missing on Shopify: button "Construction" (main)
   Interactive element absent from the clone.
162. **[missing_interaction]** `/storage` — Missing on Shopify: button "Care" (main)
   Interactive element absent from the clone.
163. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T01 Dining Table" (main)
   Interactive element absent from the clone.
164. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T01 Dining Table" (main)
   Interactive element absent from the clone.
165. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T01 Dining Table to bag" (main)
   Interactive element absent from the clone.
166. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T02 Dining Table" (main)
   Interactive element absent from the clone.
167. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T02 Dining Table" (main)
   Interactive element absent from the clone.
168. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T02 Dining Table to bag" (main)
   Interactive element absent from the clone.
169. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T03 Coffee Table" (main)
   Interactive element absent from the clone.
170. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T03 Coffee Table" (main)
   Interactive element absent from the clone.
171. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T03 Coffee Table to bag" (main)
   Interactive element absent from the clone.
172. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T04 End Table" (main)
   Interactive element absent from the clone.
173. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T04 End Table" (main)
   Interactive element absent from the clone.
174. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T04 End Table to bag" (main)
   Interactive element absent from the clone.
175. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T05 Sofa Table" (main)
   Interactive element absent from the clone.
176. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T05 Sofa Table" (main)
   Interactive element absent from the clone.
177. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T05 Sofa Table to bag" (main)
   Interactive element absent from the clone.
178. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T06 Coffee Table" (main)
   Interactive element absent from the clone.
179. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T06 Coffee Table" (main)
   Interactive element absent from the clone.
180. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T06 Coffee Table to bag" (main)
   Interactive element absent from the clone.
181. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T07 Farmhouse Dining Table" (main)
   Interactive element absent from the clone.
182. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T07 Farmhouse Dining Table" (main)
   Interactive element absent from the clone.
183. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T07 Farmhouse Dining Table to bag" (main)
   Interactive element absent from the clone.
184. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T08 Trestle Dining Table" (main)
   Interactive element absent from the clone.
185. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T08 Trestle Dining Table" (main)
   Interactive element absent from the clone.
186. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T08 Trestle Dining Table to bag" (main)
   Interactive element absent from the clone.
187. **[missing_interaction]** `/tables` — Missing on Shopify: div "Quick view T09 Low Coffee Table" (main)
   Interactive element absent from the clone.
188. **[missing_interaction]** `/tables` — Missing on Shopify: button "Favorite T09 Low Coffee Table" (main)
   Interactive element absent from the clone.
189. **[missing_interaction]** `/tables` — Missing on Shopify: button "Quick add T09 Low Coffee Table to bag" (main)
   Interactive element absent from the clone.
190. **[missing_interaction]** `/tables` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
191. **[missing_interaction]** `/tables` — Missing on Shopify: button "Close quick view" (main)
   Interactive element absent from the clone.
192. **[missing_interaction]** `/tables` — Missing on Shopify: button "Black Walnut" (main)
   Interactive element absent from the clone.
193. **[missing_interaction]** `/tables` — Missing on Shopify: button "Hard Maple" (main)
   Interactive element absent from the clone.
194. **[missing_interaction]** `/tables` — Missing on Shopify: button "Odie's Oil" (main)
   Interactive element absent from the clone.
195. **[missing_interaction]** `/tables` — Missing on Shopify: button "Decrease quantity" (main)
   Interactive element absent from the clone.
196. **[missing_interaction]** `/tables` — Missing on Shopify: button "Increase quantity" (main)
   Interactive element absent from the clone.
197. **[missing_interaction]** `/tables` — Missing on Shopify: button "Add to bag, $450" (main)
   Interactive element absent from the clone.
198. **[missing_interaction]** `/tables` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
199. **[missing_interaction]** `/tables` — Missing on Shopify: button "Construction" (main)
   Interactive element absent from the clone.
200. **[missing_interaction]** `/tables` — Missing on Shopify: button "Care" (main)
   Interactive element absent from the clone.
201. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Back to the shop" (main)
   Interactive element absent from the clone.
202. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
203. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Close quick view" (main)
   Interactive element absent from the clone.
204. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Black Walnut" (main)
   Interactive element absent from the clone.
205. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Hard Maple" (main)
   Interactive element absent from the clone.
206. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Odie's Oil" (main)
   Interactive element absent from the clone.
207. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Decrease quantity" (main)
   Interactive element absent from the clone.
208. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Increase quantity" (main)
   Interactive element absent from the clone.
209. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Add to bag, $450" (main)
   Interactive element absent from the clone.
210. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Dimensions" (main)
   Interactive element absent from the clone.
211. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Construction" (main)
   Interactive element absent from the clone.
212. **[missing_interaction]** `/woodsmiths` — Missing on Shopify: button "Care" (main)
   Interactive element absent from the clone.
213. **[interaction_noop]** `/` — "Watch the room take shape" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: no visible effect
214. **[interaction_noop]** `/custom-furniture` — "Tables" behaves differently — on every page
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: no visible effect
215. **[interaction_noop]** `/custom-furniture` — "Tables" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: no visible effect
216. **[interaction_target]** `/collection` — Link "Request a consultation" points to the wrong place
   React -> #/custom-furniture · Shopify -> /pages/custom-furniture (expected /pages/)
217. **[interaction_target]** `/collection` — Link "Visit the showroom" points to the wrong place
   React -> #/about · Shopify -> /pages/about (expected /pages/)
218. **[interaction_target]** `/custom-furniture` — "Kitchen" behaves differently — on every page
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: mutates DOM (-23 nodes)
219. **[interaction_target]** `/custom-furniture` — "Shelves" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       - waiting for element to be visi · Shopify: mutates DOM (-4 nodes)
220. **[interaction_target]** `/dog-kennels` — Link "Start the fit check" points to the wrong place
   React -> #/custom-furniture · Shopify -> /pages/custom-furniture (expected /pages/)
221. **[interaction_target]** `/dog-kennels` — Link "Configure a kennel" points to the wrong place
   React -> #/custom-furniture · Shopify -> /pages/custom-furniture (expected /pages/)
222. **[interaction_target]** `/kitchen` — "Quick view K02 Magnetic Knife Holder" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: opens overlay/modal
223. **[interaction_target]** `/kitchen` — Link "Browse the collection" points to the wrong place
   React -> #/collection · Shopify -> /pages/collection (expected /pages/)
224. **[interaction_target]** `/kitchen` — Link "Configure custom" points to the wrong place
   React -> #/custom-furniture · Shopify -> /pages/custom-furniture (expected /pages/)
225. **[interaction_target]** `/seating` — Link "Visit the showroom" points to the wrong place
   React -> #/about · Shopify -> /pages/about (expected /pages/)
226. **[interaction_target]** `/seating` — Link "Browse the collection" points to the wrong place
   React -> #/collection · Shopify -> /pages/collection (expected /pages/)
227. **[interaction_target]** `/storage` — Link "Browse the collection" points to the wrong place
   React -> #/collection · Shopify -> /pages/collection (expected /pages/)
228. **[interaction_target]** `/storage` — Link "Configure custom" points to the wrong place
   React -> #/custom-furniture · Shopify -> /pages/custom-furniture (expected /pages/)
229. **[interaction_target]** `/tables` — Link "Browse the collection" points to the wrong place
   React -> #/collection · Shopify -> /pages/collection (expected /pages/)
230. **[interaction_target]** `/tables` — Link "Configure custom" points to the wrong place
   React -> #/custom-furniture · Shopify -> /pages/custom-furniture (expected /pages/)
231. **[interaction_target]** `/woodsmiths` — "What does the consignment split look like?" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: toggles expanded state
232. **[interaction_target]** `/woodsmiths` — "Who pays for photography and delivery?" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: toggles expanded state
233. **[interaction_target]** `/woodsmiths` — "Do I have to use your timber sources?" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: toggles expanded state
234. **[interaction_target]** `/woodsmiths` — "What kinds of pieces are you looking for?" behaves differently
   React: error: elementHandle.click: Timeout 4000ms exceeded.
   Call log:
     - attempting click action
       2 × waiting for element to be vi · Shopify: toggles expanded state

## Detail reports

- Sections: `qa/reports/factory/sections-1.md`
- Interactions: `qa/reports/factory/interactions-1.md`
- Screenshots: `qa/screenshots/factory/1/`

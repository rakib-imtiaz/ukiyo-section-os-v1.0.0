# Section comparison — iteration 1

React (truth): https://egypteclipse.kimi.page
Shopify (clone): https://manasites-build-2.myshopify.com

> Scoring note: the text subscore blends per-section text similarity with DOM structure:
> pairScore = 0.8 x textScore + 0.2 x (structureMatch ? 1 : 0). The per-section `textScore`
> column below stays pure text similarity; `structureMatch` shows the structure signal.
> Prices are compared without their currency; "You may also like" bands match on their heading.

**Section presence: 95.2%** (59/62) · **Text match: 79.5%**

| Route | Status | Sections (R) | Matched | Missing | Extra | Text |
|---|---|---|---|---|---|---|
| / | ok | 2 | 2 | 0 | 3 | 96% |
| /contact | ok | 9 | 8 | 1 | 0 | 99% |
| /faq | ok | 6 | 6 | 0 | 0 | 100% |
| /giveaway-rules | ok | 9 | 9 | 0 | 0 | 100% |
| /pathways | ok | 9 | 8 | 1 | 0 | 99% |
| /pathways/gathering | ok | 0 | 0 | 0 | 9 | - |
| /pathways/giza | ok | 0 | 0 | 0 | 10 | - |
| /pathways/lions-gate | ok | 0 | 0 | 0 | 9 | - |
| /pathways/marsam | ok | 0 | 0 | 0 | 9 | - |
| /pathways/nile-cruise | ok | 0 | 0 | 0 | 9 | - |
| /pathways/omda | ok | 0 | 0 | 0 | 9 | - |
| /terms-and-conditions | ok | 9 | 9 | 0 | 0 | 99% |
| /totality | ok | 9 | 9 | 0 | 0 | 100% |
| /trilogy | ok | 9 | 8 | 1 | 0 | 100% |

## Issues (61)

- **[extra_section]** `/` Extra Shopify section not in React: "egypt eclipse minutes 23 seconds egypt eclipse minutes"
  Excerpt: egypt eclipse 6 MINUTES · 23 SECONDS egypt eclipse 6 MINUTES · 23 SECONDS egypt eclipse 6 MINUTES · 23 SECONDS egypt eclipse 6 MINUTES · 23 SECONDS
- **[extra_section]** `/` Extra Shopify section not in React: "23 minutes of totality 06 pathways in 01"
  Excerpt: 6:23 MINUTES OF TOTALITY 06 PATHWAYS IN 01 SHARED JOURNEY
- **[extra_section]** `/` Extra Shopify section not in React: "Meet herunder the Sun."
  Excerpt: YOUR WAY INTO EGYPT ECLIPSE SHARED BY ISIS INDRIYA Meet her under the Sun. Isis has returned to Egypt again and again. Now she is sharing this journey with the 
- **[missing_section]** `/contact` Missing section: "marhaba email whatsapp isis community marhaba email whatsapp" (band 3 of 9)
  React band at y=1052 (132px, 0 media, 0 links). Excerpt: Marhaba✦ Email✦ WhatsApp✦ Isis✦ Community✦ Marhaba✦ Email✦ WhatsApp✦ Isis✦ Community✦ Marhaba✦ Email✦ WhatsApp✦ Isis✦ Community✦ Marhaba✦ Email✦ WhatsApp✦ Isis✦ Community✦
- **[missing_section]** `/pathways` Missing section: "river courtyard domes gathering plateau sphinx river courtyard" (band 3 of 9)
  React band at y=1052 (132px, 0 media, 0 links). Excerpt: River✦ Courtyard✦ Domes✦ Gathering✦ Plateau✦ Sphinx✦ River✦ Courtyard✦ Domes✦ Gathering✦ Plateau✦ Sphinx✦ River✦ Courtyard✦ Domes✦ Gathering✦ Plateau✦ Sphinx✦ River✦ Courtyard✦ Domes✦ Gathering✦ Plate
- **[extra_section]** `/pathways/gathering` Extra Shopify section not in React: "Luxor Eclipse Gathering"
  Excerpt: PATHWAY 04 Luxor Eclipse Gathering About thirty-six hours around totality for those with their own place to stay in Luxor. Continue through Isis PATHWAY 04 SCRO
- **[extra_section]** `/pathways/gathering` Extra Shopify section not in React: "36 hours aug west bank 13 01 totality"
  Excerpt: 36 HOURS 1 - 3 AUG WEST BANK 13:01 TOTALITY BEGINS
- **[extra_section]** `/pathways/gathering` Extra Shopify section not in React: "The heart of every pathway"
  Excerpt: THE SHAPE OF IT 01 The heart of every pathway The cruise, the hotels, and independent travelers meet on the same private ground near the Colossi of Memnon. 02 H
- **[extra_section]** `/pathways/gathering` Extra Shopify section not in React: "in frames from the flight 01 torchlight on"
  Excerpt: IN FRAMES FROM THE FLIGHT 01 Torchlight on the ground 02 The approach 03 The hall 04 The pyramids beyond
- **[extra_section]** `/pathways/gathering` Extra Shopify section not in React: "Thirty-six hours at the centre."
  Excerpt: THE GATHERING IN NUMBERS TAP TO EXPLORE THE NUMBERS Thirty-six hours at the centre. One shared arc, from the New Moon ceremony to the send-off brunch. Open the 
- **[extra_section]** `/pathways/gathering` Extra Shopify section not in React: "Step by step."
  Excerpt: THE ARC HOW IT UNFOLDS Step by step. 1 AUG · DUSK The New Moon ceremony Every pathway converges on private ground near the Colossi of Memnon as the light soften
- **[extra_section]** `/pathways/gathering` Extra Shopify section not in React: "compare pathways every path includes the gathering pathway"
  Excerpt: COMPARE PATHWAYS EVERY PATH INCLUDES THE GATHERING PATHWAY 01 Nile River Cruise PATHWAY 02 Marsam Historic Hotel PATHWAY 03 Omda Wellness Retreat PATHWAY 05 Giz
- **[extra_section]** `/pathways/gathering` Extra Shopify section not in React: "Questions, answered."
  Excerpt: GOOD TO KNOW 3 ANSWERS Questions, answered. Who is the Gathering pass for? For travelers with their own place to stay in Luxor. You get the full arc: ceremony, 
- **[extra_section]** `/pathways/gathering` Extra Shopify section not in React: "Find your place in the journey."
  Excerpt: EGYPT ECLIPSE · SHARED BY ISIS INDRIYA Find your place in the journey. See the pathways with Isis
- **[extra_section]** `/pathways/giza` Extra Shopify section not in React: "Giza Activation"
  Excerpt: AFTER LUXOR Giza Activation An optional three-night extension at the plateau, closing the odyssey beside the Pyramids and the Sphinx. CONTINUE THROUGH ISIS AFTE
- **[extra_section]** `/pathways/giza` Extra Shopify section not in React: "nights aug giza aug lion gate"
  Excerpt: 3 NIGHTS 6 - 9 AUG GIZA 8 AUG LION’S GATE
- **[extra_section]** `/pathways/giza` Extra Shopify section not in React: "plateau museum first light sphinx lion gate plateau"
  Excerpt: Plateau ✦ Museum ✦ First Light ✦ Sphinx ✦ Lion’s Gate ✦ Plateau ✦ Museum ✦ First Light ✦ Sphinx ✦ Lion’s Gate ✦ Plateau ✦ Museum ✦ First Light ✦ Sphinx ✦ Lion’s
- **[extra_section]** `/pathways/giza` Extra Shopify section not in React: "The oldest edge of the story"
  Excerpt: THE SHAPE OF IT 01 The oldest edge of the story After Luxor, the architecture still holds its alignment with the sky. The last nights unfold at the plateau. 02 
- **[extra_section]** `/pathways/giza` Extra Shopify section not in React: "in frames from the flight 01 cairo on"
  Excerpt: IN FRAMES FROM THE FLIGHT 01 Cairo on the approach 02 The plateau from above 03 The pyramids 04 Final approach
- **[extra_section]** `/pathways/giza` Extra Shopify section not in React: "Three nights at the oldest edge."
  Excerpt: THE EXTENSION IN NUMBERS TAP TO EXPLORE THE NUMBERS Three nights at the oldest edge. The final chapter of the odyssey, measured in mornings and one last night. 
- **[extra_section]** `/pathways/giza` Extra Shopify section not in React: "Step by step."
  Excerpt: THE ARC HOW IT UNFOLDS Step by step. 6 AUG North to the plateau After Luxor, three nights at Giza begin. Dinner facing the pyramids. 7 AUG The Grand Egyptian Mu
- **[extra_section]** `/pathways/giza` Extra Shopify section not in React: "compare pathways every path includes the gathering pathway"
  Excerpt: COMPARE PATHWAYS EVERY PATH INCLUDES THE GATHERING PATHWAY 01 Nile River Cruise PATHWAY 02 Marsam Historic Hotel PATHWAY 03 Omda Wellness Retreat PATHWAY 04 Lux
- **[extra_section]** `/pathways/giza` Extra Shopify section not in React: "Questions, answered."
  Excerpt: GOOD TO KNOW 3 ANSWERS Questions, answered. What is included with Giza Activation? Three nights at Giza, museum and plateau visits, dinner facing the pyramids, 
- **[extra_section]** `/pathways/giza` Extra Shopify section not in React: "Find your place in the journey."
  Excerpt: EGYPT ECLIPSE · SHARED BY ISIS INDRIYA Find your place in the journey. See the pathways with Isis
- **[extra_section]** `/pathways/lions-gate` Extra Shopify section not in React: "Lion’s Gate Celebration"
  Excerpt: FINAL CELEBRATION Lion’s Gate Celebration One evening near the Sphinx and pyramids on 8 August, open on its own or included with the Giza Activation. Continue t
- **[extra_section]** `/pathways/lions-gate` Extra Shopify section not in React: "aug one evening giza near the sphinx open"
  Excerpt: 8 AUG ONE EVENING GIZA NEAR THE SPHINX OPEN TO ALL
- **[extra_section]** `/pathways/lions-gate` Extra Shopify section not in React: "The final shared night"
  Excerpt: THE SHAPE OF IT 01 The final shared night On 8/8, the date tied to the rising of Sirius, the community gathers near the Sphinx and pyramids. 02 Included with Gi
- **[extra_section]** `/pathways/lions-gate` Extra Shopify section not in React: "in frames from the flight 01 the pyramids"
  Excerpt: IN FRAMES FROM THE FLIGHT 01 The pyramids at dusk 02 The Sphinx approach 03 Cairo beyond 04 Torchlight
- **[extra_section]** `/pathways/lions-gate` Extra Shopify section not in React: "One night, the whole arc."
  Excerpt: THE EVENING IN NUMBERS TAP TO EXPLORE THE NUMBERS One night, the whole arc. A single evening that closes ten days of river, temples, and shadow. Open the infogr
- **[extra_section]** `/pathways/lions-gate` Extra Shopify section not in React: "Step by step."
  Excerpt: THE ARC HOW IT UNFOLDS Step by step. 8 AUG · AFTERNOON Arrive at the plateau The community gathers near the Sphinx and pyramids as the heat leaves the stone. 8 
- **[extra_section]** `/pathways/lions-gate` Extra Shopify section not in React: "compare pathways every path includes the gathering pathway"
  Excerpt: COMPARE PATHWAYS EVERY PATH INCLUDES THE GATHERING PATHWAY 01 Nile River Cruise PATHWAY 02 Marsam Historic Hotel PATHWAY 03 Omda Wellness Retreat PATHWAY 04 Lux
- **[extra_section]** `/pathways/lions-gate` Extra Shopify section not in React: "Questions, answered."
  Excerpt: GOOD TO KNOW 3 ANSWERS Questions, answered. Can I join Lion’s Gate without Giza? Yes. The evening is open separately to travelers staying elsewhere, and it is a
- **[extra_section]** `/pathways/lions-gate` Extra Shopify section not in React: "Find your place in the journey."
  Excerpt: EGYPT ECLIPSE · SHARED BY ISIS INDRIYA Find your place in the journey. See the pathways with Isis
- **[extra_section]** `/pathways/marsam` Extra Shopify section not in React: "Marsam Historic Hotel"
  Excerpt: PATHWAY 02 Marsam Historic Hotel Five nights inside a century-old dig house on the West Bank, the closest stay to the Gathering grounds. Continue through Isis P
- **[extra_section]** `/pathways/marsam` Extra Shopify section not in React: "nights aug arrive aug depart"
  Excerpt: 5 NIGHTS 1 AUG ARRIVE 6 AUG DEPART
- **[extra_section]** `/pathways/marsam` Extra Shopify section not in React: "The archaeologists’ house"
  Excerpt: THE SHAPE OF IT 01 The archaeologists’ house Low mud-brick walls, a garden courtyard, and the Theban hills behind. The Marsam still carries the feeling of a wor
- **[extra_section]** `/pathways/marsam` Extra Shopify section not in React: "in frames from the flight 01 karnak at"
  Excerpt: IN FRAMES FROM THE FLIGHT 01 Karnak at first light 02 The tomb valley 03 Torchlight near the West Bank 04 The Nile nearby
- **[extra_section]** `/pathways/marsam` Extra Shopify section not in React: "A century of dig house history."
  Excerpt: THE STAY IN NUMBERS TAP TO EXPLORE THE NUMBERS A century of dig house history. Why the Marsam is the most immediate way to meet the week. Open the infographic 5
- **[extra_section]** `/pathways/marsam` Extra Shopify section not in React: "Step by step."
  Excerpt: THE ARC HOW IT UNFOLDS Step by step. 1 AUG Arrive at the house Check in beneath the Theban hills. First shared meal in the garden courtyard. 2 AUG Walk to total
- **[extra_section]** `/pathways/marsam` Extra Shopify section not in React: "compare pathways every path includes the gathering pathway"
  Excerpt: COMPARE PATHWAYS EVERY PATH INCLUDES THE GATHERING PATHWAY 01 Nile River Cruise PATHWAY 03 Omda Wellness Retreat PATHWAY 04 Luxor Eclipse Gathering AFTER LUXOR 
- **[extra_section]** `/pathways/marsam` Extra Shopify section not in React: "Questions, answered."
  Excerpt: GOOD TO KNOW 3 ANSWERS Questions, answered. How close is Marsam to the Gathering? It is the closest stay to the Gathering grounds. You walk from the garden cour
- **[extra_section]** `/pathways/marsam` Extra Shopify section not in React: "Find your place in the journey."
  Excerpt: EGYPT ECLIPSE · SHARED BY ISIS INDRIYA Find your place in the journey. See the pathways with Isis
- **[extra_section]** `/pathways/nile-cruise` Extra Shopify section not in React: "Nile River Cruise"
  Excerpt: PATHWAY 01 Nile River Cruise Seven nights from Aswan to Luxor and back, with temples by morning, the river by afternoon, and the Gathering held at the heart of 
- **[extra_section]** `/pathways/nile-cruise` Extra Shopify section not in React: "nights 30 jul departs aswan aug returns south"
  Excerpt: 7 NIGHTS 30 JUL DEPARTS ASWAN 6 AUG RETURNS SOUTH
- **[extra_section]** `/pathways/nile-cruise` Extra Shopify section not in React: "Eight days on the river"
  Excerpt: THE SHAPE OF IT 01 Eight days on the river Cruise north through Edfu and the Esna lock to Luxor, then return by Edfu, Kom Ombo, Abu Simbel, and Philae. 02 A flo
- **[extra_section]** `/pathways/nile-cruise` Extra Shopify section not in React: "in frames from the flight 01 dawn departure"
  Excerpt: IN FRAMES FROM THE FLIGHT 01 Dawn departure on the Nile 02 Low over the water 03 Karnak passing north 04 The hall of columns
- **[extra_section]** `/pathways/nile-cruise` Extra Shopify section not in React: "Eight days, one river."
  Excerpt: THE ROUTE IN NUMBERS TAP TO EXPLORE THE NUMBERS Eight days, one river. The distance each chapter holds in the week, from temples at dawn to the longest night. O
- **[extra_section]** `/pathways/nile-cruise` Extra Shopify section not in React: "Step by step."
  Excerpt: THE ARC HOW IT UNFOLDS Step by step. 30 JUL Aswan, all aboard The Jaz Crown Prince casts off north. First evening on deck as the river widens. 31 JUL - 1 AUG Te
- **[extra_section]** `/pathways/nile-cruise` Extra Shopify section not in React: "compare pathways every path includes the gathering pathway"
  Excerpt: COMPARE PATHWAYS EVERY PATH INCLUDES THE GATHERING PATHWAY 02 Marsam Historic Hotel PATHWAY 03 Omda Wellness Retreat PATHWAY 04 The Gathering PATHWAY 05 Giza Ac
- **[extra_section]** `/pathways/nile-cruise` Extra Shopify section not in React: "Questions, answered."
  Excerpt: GOOD TO KNOW 3 ANSWERS Questions, answered. What ship is the cruise on? The chartered Jaz Crown Prince, sailing Aswan to Luxor and back over seven nights, with 
- **[extra_section]** `/pathways/nile-cruise` Extra Shopify section not in React: "Find your place in the journey."
  Excerpt: EGYPT ECLIPSE · SHARED BY ISIS INDRIYA Find your place in the journey. See the pathways with Isis
- **[extra_section]** `/pathways/omda` Extra Shopify section not in React: "Omda Wellness Retreat"
  Excerpt: PATHWAY 03 Omda Wellness Retreat Seven nights around a pool and garden among the domes, at a gentler pace on Luxor’s West Bank. Continue through Isis PATHWAY 03
- **[extra_section]** `/pathways/omda` Extra Shopify section not in React: "nights 10 min to the grounds 30 jul"
  Excerpt: 7 NIGHTS 10 MIN TO THE GROUNDS 30 JUL TO 6 AUGUST
- **[extra_section]** `/pathways/omda` Extra Shopify section not in React: "A gentler pace"
  Excerpt: THE SHAPE OF IT 01 A gentler pace Omda is built around rest: mornings at the pool, quiet paths through the village, and space to return to yourself between shar
- **[extra_section]** `/pathways/omda` Extra Shopify section not in React: "in frames from the flight 01 sunrise over"
  Excerpt: IN FRAMES FROM THE FLIGHT 01 Sunrise over the West Bank 02 Temple mornings 03 The valley nearby 04 The quiet approach
- **[extra_section]** `/pathways/omda` Extra Shopify section not in React: "Rest is the itinerary."
  Excerpt: THE RETREAT IN NUMBERS TAP TO EXPLORE THE NUMBERS Rest is the itinerary. How a week at Omda balances stillness and ceremony. Open the infographic 7 10 3+ Most
- **[extra_section]** `/pathways/omda` Extra Shopify section not in React: "Step by step."
  Excerpt: THE ARC HOW IT UNFOLDS Step by step. 30 JUL Arrive and exhale Seven nights begin among the domes. The pool, the garden, and nothing on the schedule. 31 JUL - 1 
- **[extra_section]** `/pathways/omda` Extra Shopify section not in React: "compare pathways every path includes the gathering pathway"
  Excerpt: COMPARE PATHWAYS EVERY PATH INCLUDES THE GATHERING PATHWAY 01 Nile River Cruise PATHWAY 02 Marsam Historic Hotel PATHWAY 04 The Gathering PATHWAY 05 Giza Activa
- **[extra_section]** `/pathways/omda` Extra Shopify section not in React: "Questions, answered."
  Excerpt: GOOD TO KNOW 3 ANSWERS Questions, answered. What makes Omda different? Pace. Omda is built around rest: the pool, the garden, village paths, and space between s
- **[extra_section]** `/pathways/omda` Extra Shopify section not in React: "Find your place in the journey."
  Excerpt: EGYPT ECLIPSE · SHARED BY ISIS INDRIYA Find your place in the journey. See the pathways with Isis
- **[missing_section]** `/trilogy` Missing section: "iceland 2026 egypt 2027 australasia 2028 the saga" (band 3 of 9)
  React band at y=1052 (132px, 0 media, 0 links). Excerpt: Iceland 2026✦ Egypt 2027✦ Australasia 2028✦ The Saga✦ Iceland 2026✦ Egypt 2027✦ Australasia 2028✦ The Saga✦ Iceland 2026✦ Egypt 2027✦ Australasia 2028✦ The Saga✦ Iceland 2026✦ Egypt 2027✦ Australasia 

Screenshots: `qa/screenshots/factory/1/<route>/{react,shopify}-{desktop,mobile}.png`

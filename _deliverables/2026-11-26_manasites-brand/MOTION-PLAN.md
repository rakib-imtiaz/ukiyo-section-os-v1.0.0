# Manasites motion plan: landing page and dashboard

Date: 2026-11-26. Written by a design agent (plan only). Decisions taken by Claude for the build are at the end ("Decisions for this build").

## 0. Findings that shape the plan

**The code today**
- `site/index.html` is still the Vibeport v1 page. Its JS is 2.1 KB gzip.
- The scroll-driven demo, the Publish demo and the smarter dock are in `site/v2/` (`v2.js`, 9.2 KB gzip), the "port chart" idea that Matchmark replaces.
- Reuse from `v2.js`: the connector geometry (`draw()` with ResizeObserver), the hover pairing (`setHot()`), the sticky stage CSS (`100svh`), the Publish toggle logic (`setPublished()`), the dock logic and the reveal observer.
- Do not reuse: the all-SVG scene with transforms on `<g>` (Safari repaints the whole SVG each frame); the `setTimeout` chains (drift in background tabs); the blurred nav and the endless dash animation.

**Truth check on the match score (important)**
- In `cloud/src/qa/summary.ts` the score is a weighted mix: sections present 50%, text match 30%, interactions 20%. It is not a pixel-difference score.
- The app's Pictures tab shows the two screenshots side by side only. Differences are a list with kinds such as "Text drift" and "Missing section".
- So the motion must not show a pixel heat map. Section 05 shows differences by section, with the real kinds.

**Browser facts (checked 2026-11-26)**
- Playwright 1.61.1 WebKit here is Safari 26.5: `animation-timeline: scroll()/view()`, named view timelines on a sticky stage, `animation-range`, `@property`, `linear()`, `::details-content` and View Transitions work. `interpolate-size` does not.
- Scroll-driven CSS: Chrome 115+, Safari 26+, Firefox 159+. iPhones on iOS 18 or older do not have it, so a fallback path is needed and must be tested with a switch (section 4).
- GSAP on cdnjs is 3.15.1: `gsap.min.js` 28.4 KB gzip, `ScrollTrigger.min.js` 18.0 KB gzip. Standard license allows free commercial use on our site.
- Caddy sends no CSP header, so a cdnjs script loads. Its cache rule covers only `/styles.css` and `/main.js`.

## 1. Motion concept

**The page calibrates itself.** Every motion is one of four verbs, the same four steps the product does:
- **Scan** (Measure): a 1 px blue line moves across a thing at constant speed, with a mono readout.
- **Cut** (Section): a hairline draws across, a numbered marker drops at its end, the pieces separate by a fixed gap.
- **Place** (Rebuild): a piece travels along a guide and lands. Registration corners close around it.
- **Register** (Match): two offset copies slide into alignment. The ruler fills to the reading. The 92 target marker is always visible.

One demo site (Golden Crumb, 5 parts) goes through the whole page: scanned in the hero, cut and rebuilt in the pinned sequence, compared in verification, published in draft protection. If a motion is not one of the four verbs, it does not ship. A lot of motion through coverage, not size: three big moments (hero, pinned sequence, publish) and short micro motion everywhere else.

**Motion rules**
- Instruments move at constant speed (linear): scan lines, scrubbed ruler fills.
- Placed objects ease out fast and settle. No bounce, no elastic, no overshoot.
- Yellow shows only while something is measured or different. It leaves when the thing is resolved.
- Text reveals are time-based and play once. Only lines and marks follow the scroll position.
- Nothing loops forever on the landing page. Each timed sequence plays once and lasts less than 5 s.
- Tickers show measurements only. Never tick a price, a discount or a promise.

**Tokens (`:root`)**

| Token | Value | Use |
|---|---|---|
| `--ease-snap` | `cubic-bezier(.16,1,.3,1)` | Enter, place |
| `--ease-move` | `cubic-bezier(.65,0,.35,1)` | Travel A to B |
| `--ease-exit` | `cubic-bezier(.4,0,1,1)` | Leave |
| `--t-press` | 90 ms | Button press |
| `--t-hover` | 150 ms | Hover, colour |
| `--t-state` | 200 ms | Small state change |
| `--t-place` | 320 ms | Reveal, menu |
| `--t-travel` | 520 ms | Slice travel, FLIP |
| `--t-read` | 1200 ms | Ruler fill, ticker |
| `--t-scan` | 1400 ms | Scan line (linear) |

Stagger: 40 ms for marks, 60 ms for cards, 80 ms for connectors; at most 6 items. Reveals move 12 px at most. Exits take about 60% of the enter time.

## 2. Storyboard for the 13 sections

### 01 Navigation

**Logo assembly** (page load, once, CSS only)

| Start (ms) | Length | Part | Motion |
|---|---|---|---|
| 0 | 280 | 4 brackets | Snap in from 6 units out, stagger 40 |
| 200 | 420 | 2 rectangles | Slide from double offset into register |
| 620 | 180 | Dot | Scale 0 to 1, lands yellow |
| 800 | 400 | Dot | Yellow turns blue |
| 300 | 360 | Wordmark | Clip reveal, left to right |

- Bracket order: top-left, top-right, bottom-right, bottom-left, each along its own diagonal, opacity 0 to 1, `--ease-snap`.
- Rectangles: the back one starts 4 units right and 4.5 up; the front one the opposite way. `--ease-move`.
- Inline SVG with 7 named parts; CSS keyframes with `animation-fill-mode: backwards`; `transform-box: fill-box; transform-origin: center` on each part (Safari).
- Hover on the logo (mouse only): the rectangles move out 2 units and register again, 240 ms.

**Nav bar**
- Solid porcelain, no blur. At `scrollY > 8` a bottom hairline draws left to right (`scaleX`, 320 ms).
- Reading ruler: a 2 px blue line on the bottom edge, `scaleX` = page progress (`animation-timeline: scroll(root)`); hidden where unsupported.
- Active link: two small corner brackets close 4 px around it (200 ms, on `aria-current`).
- Link hover: underline draws from the left (200 ms), leaves to the right (160 ms).
- Phone menu: `clip-path: inset(0 0 100% 0)` to `inset(0)`, 240 ms; links stagger 30 ms, move 6 px; close 160 ms; menu icon to a cross in 200 ms.
- Phone only: nav hides on scroll down after 200 px (`translateY(-100%)`, 240 ms), returns on scroll up; stays hidden inside section 04.

**Phone dock**
- Enters when the hero buttons leave the screen: `translateY(110%)` to 0, 320 ms, `--ease-snap`.
- Hides over section 04, pricing and the final CTA; `inert` while hidden (v2 logic).
- Reserve the footer padding in CSS by screen width, not JS.

### 02 Hero
- H1, lead and buttons are final at first paint (protect LCP). One small mark: a dimension line draws under "editable Shopify theme" (`scaleX`, 400 ms, from 200 ms).
- The visual is a calibration bench: original site left, measurement spine with markers in the middle, Shopify section list right, match ruler below.

**Calibration sequence** (bench 40% in view; starts 300 ms later; once; about 4.1 s)

| Start (ms) | Length | Part | Motion |
|---|---|---|---|
| 0 | 400 | Bench corners | Close in 8 px, stagger 40 |
| 100 | 400 | Rulers | Ticks wipe in |
| 400 | 1400 | Scan line | Top to bottom, linear |
| 482, 1020, 1388, 1708 | 180 | Cut lines | Draw across (`scaleX`) |
| 482 to 1800 | 220 | Markers 01–05 | Drop 8 px, yellow then blue |
| 1900 | 320 each | Alignment lines | Draw, stagger 80 |
| 2220 onward | 240 | Section rows | Slide in 12 px |
| 2600 | 300 | Row 02 settings | Clip open |
| 2700 | 1200 | Match ruler | Fill to reading, count up |
| At value 92 | 400 | Target marker | Yellow flash once |
| 3900 | 200 | Draft tag | Corners close |

- Cut times come from the real part positions in `site/img/site-golden-crumb.json` (5.85%, 44.28%, 70.59%, 93.45% of the page height). Marker n drops when the scan line passes the end of part n.
- A mono readout rides on the scan line and shows the y position in px.
- Alignment lines are elbow paths (H, V, H) from a marker to its row; `pathLength="1"`, `stroke-dashoffset` 1 to 0.
- Row 02 "Hero" shows two settings (Heading, Button); reserve its open height from the start.
- Ruler fill = `scaleX` 0 → reading/100, origin left. The number reads the fill animation's progress each frame (`getAnimations()[0].effect.getComputedTiming().progress`) so number and bar never disagree. Detect the 92 crossing from the value.
- CSS keyframes with delays from a `--t` custom property. JS only: start (IntersectionObserver), measure connectors, run tickers, replay.
- Safety: overlays hidden only under `html.motion .bench:not(.is-in)`; a CSS failsafe shows them after 3 s if `main.js` never runs.
- After the sequence: hover/focus on a marker, part or row lights its pair (150 ms; tap toggles on touch). Inspect on hover (mouse only): crosshair over the original with a mono chip "02 Hero · 454 px". A small "Replay" button.
- Phone: stacked (original card, section list overlapping its bottom edge, ruler below); no connector lines; marker and row flash together.

### 03 What makes this different
- Three-column table (Original website, Reconstruction, Shopify result), four rows. Trigger: 30% in view, once.
- Each row resolves left to right: hairline to the middle cell (`scaleX`, 240 ms), middle chip places (220 ms), second hairline (240 ms), right cell places and its corners close. Row stagger 120 ms; total about 1.3 s.
- Hover (mouse): the row's hairlines turn blue, the right cell's corners close 2 px more. Phone: stacked cards, vertical connectors (`scaleY`).

### 04 Measure. Section. Rebuild. Match. (pinned scroll sequence)
- `.proc` tall section: 4 × 90svh + 100svh desktop, 4 × 70svh + 100svh phone. `.proc__stage` is `position: sticky; top: 0; height: 100svh` (CSS pinning, not ScrollTrigger `pin`).
- Stage: four captions (a real `<ol>`, all in the DOM), the bench (`aria-hidden`), a rail with four step buttons and "Skip to results".
- Bench from HTML layers, not one SVG. Each page slice is a `div` with the same background image and its own `background-position`.
- One GSAP timeline, 100 units, labels at 0, 25, 50, 75:
  - **Measure 0–25:** caption 01 enters; scan line moves down the original with a y readout; a ruler tick and boundary hairline at each part boundary; dimension lines along top and right ("1200 px", "1180 px"); page chips place (Home, About, Order); chip "5 parts".
  - **Section 25–50:** captions swap; four cut lines draw, a 6 px yellow tick leads each; the five slices separate (slice i moves `(i − 2) × 10 px`; stack scales to 0.94); corners fade in; markers 01–05 drop with name tags (Header, Hero, Product cards, Call to action, Footer); three outlines draw inside slice 03 with chip "3 blocks".
  - **Rebuild 50–75:** one slice after another (stagger 3 units): a wireframe copy travels across the spine to its slot in the draft card (`power2.inOut`); its dashed row turns solid with its name and "2 settings"; the rebuilt slice wipes in (`clip-path`). Originals stay in place (we rebuild, we don't move your site). Chips count up under the draft: Pages, Menus, Products. Original slices close up.
  - **Match 75–100:** the cards overlap (draft 14 px right/down at 60% opacity, like the logo); the draft slides into register and a dot lands; round 1: ruler fills to the first reading, two yellow flags with real kinds ("Text drift · 02 Hero", "Missing block · 03 Product cards"); rounds 2–3: fixes wipe in, flags turn to blue checks and fade, the ruler crosses 92, the marker flashes once, label "Target reached"; the draft moves back, tag "Draft theme · ready to review".
- `scrub: 0.6` mouse, `0.25` touch; snap to labels with a mouse only (`snapTo: 'labelsDirectional'`); `ScrollTrigger.config({ ignoreMobileResize: true })`; `invalidateOnRefresh: true`; function-based distances. No `scroll-behavior: smooth` on `html`.
- Rail: active step marked, a line fills between dots, a click scrolls to that label. Phone: `gsap.matchMedia()` second timeline, one card at a time.
- **Calm version** (reduced motion, no JS, or GSAP missing): not pinned; the four captions as a list, each with a still picture of its stage.

### 05 Visual verification (compare demo)
- One frame, three modes (radio group), Desktop / Mobile switch, Round 1 / 2 / 3 picker.
- **Slider (default):** draft on top with `clip-path: inset(0 0 0 var(--pos))`; blue handle with a registration grip; first view sweeps 50 → 22 → 78 → 50 in 1600 ms once (any input stops it); drag 1:1 with pointer capture, `touch-action: pan-y`; keyboard via a real `<input type="range">` with `aria-valuetext`.
- **Overlay:** the draft enters 14 px off and registers in 520 ms; dot lands; frame corners close 4 px; opacity range (default 50%); hold-to-offset button.
- **Differences:** carbon veil (opacity 0 → .45, 200 ms); yellow outline boxes on sections with a difference (scale .96 → 1, 200 ms, stagger 80 ms) with numbered mono tags; a list beside the frame (kind, section, status), hover/focus pairs list item and box.
- Round change: image cross-fade 180 ms; fixed boxes turn to a blue check and fade (300 ms); the ruler moves. Mode change: 180 ms cross-fade, then the mode's own entrance.
- **Match ruler:** 0–100, minor ticks every 2, major every 10, fixed target flag at 92. First view: fill 0 → reading in 1200 ms with the counter. Round change: 600 ms from old to new; a ghost tick stays at each earlier round. At the 92 crossing: one yellow flash, "Target reached", a check draws. Three sub-rulers show how the score is built: Sections present, Text match, Interactions (100 ms stagger, 700 ms each).
- Plain JS (about 120 lines) and CSS variables.

### 06 What you receive
- Four cards place on enter (12 px, 320 ms, stagger 60 ms); corners close 200 ms later.
- Product pictures use the **scan reveal**: the image appears behind a scan line top to bottom (`clip-path` + 1 px line, 600 ms, linear). Use it for every product picture.
- One demo per card (once at 60% in view): theme file-tree lines tick in + file count; editable sections: the visitor types in a "Heading" field and the preview changes, a "Show button" switch hides the button (no auto-play); pages/menus/products counters; report mini ruler with page checks.
- Hover (mouse): border blue, corners close 2 px. No lift, no tilt.

### 07 Draft theme protection (the publish moment)
- Enter (40% in view, once): current theme row places with one ring ping (0, 300); draft row slides in and stops at the gate (200, 500); storefront window scan reveal (700, 400); Publish button corners close and open once (1100, 400).
- The gate: a dashed vertical hairline labelled "Your OK"; the draft row's corners stay open 8 px ("not live"); storefront captioned "Customers see: Current theme".
- Click Publish (a real button, labelled as an example): press .98 (90); gate retracts (`scaleY`, 260); rows swap (FLIP, 120–640); tags Draft→Live cross-fade; storefront wipes to the new theme; draft corners close, dot lands. Button then reads "Show the draft again" (reverse 400 ms). Polite live region: "Example: the draft is now the live theme." Caption: "Example only. In your store, you press Publish in Shopify."
- CSS + hand-written FLIP with the Web Animations API (about 25 lines).

### 08 Three steps
- A spine with markers 01–03; its fill follows the section's scroll progress (named CSS view timeline; fallback a full line). On enter per step: marker drops, hairline draws to the card, wizard picture scan reveal. Phone: no spine.

### 09 Two products
- A vertical cut line draws between the panels (`scaleY`, 480 ms); panels place from 10 px on their outer sides. Each panel has a "where the AI engine runs" line that draws, with a chip: "AI engine included" / "Your own AI engine account". Desktop seats selector (Solo, Studio, Agency): computer icons place in a grid, count ticks 1, 3 or 10.

### 10 Pricing
- Calm on purpose. Cards place on enter (stagger 60 ms). Prices never count up.
- Size ruler: a "How many kinds of page?" slider with three bands; the matching price card is selected (soft blue surface, 2 px yellow marker on top, corners closed); one shared highlight moves between cards with `transform` (240 ms).
- Monthly/yearly switch: price text cross-fades (120 out, 160 in); "Save" chip places. Guarantee line: a check draws once. Buy button after click: "Opening checkout…" with a scanning hairline.

### 11 FAQ
- Divider hairlines draw on enter (stagger 40 ms). Open: answer reveals with `clip-path` + opacity + 4 px (220 ms); plus icon rotates 45°; two corners close around the open question. Don't animate height. Don't use the exclusive `name` accordion.

### 12 Final call to action
- Background: the logo mark very large, stroke only, with a ruler along the bottom. As the section enters, the brackets move in from 48 px and the rectangles slide into the logo offset; ruler ticks wipe in (`animation-timeline: view()`, `animation-range: entry 10% cover 50%`). At 60% in view (once): the dot lands yellow → blue, the button's corners close. Fallback: the same as an 800 ms sequence via IntersectionObserver.

### 13 Footer
- Almost still: the top ruler's ticks wipe in once (600 ms). Links use the nav underline. Optional "Motion: on / off" switch.

### Buttons and links (whole page)
- Primary hover (mouse only): an outline copy appears 4 px down-right at 35% (150 ms); arrow moves 3 px. Press: the outline snaps back under the button (registers), scale .98 (90 ms); release 160 ms.
- Ghost button: same outline at lower opacity; border turns blue.
- Focus: 2 px ultramarine ring, 3 px offset. Never yellow for focus.
- Single-line links: underline draws in from the left, out to the right. Body links: static underline, colour change.
- In-page anchors: after scrolling, the target section's number marker flashes yellow once.
- Section heads: mono number marker places, hairline draws (320 ms); H2 and lead reveal (opacity + 12 px, stagger 60 ms).
- All hover effects inside `@media (hover: hover) and (pointer: fine)`; `:active` for touch.

### Number tickers
- Scan readout, match readings, sub-scores, section/page/menu/product counts, seats.
- Length `clamp(600, 300 + 12 × change, 1400)` ms, ease-out, whole numbers; `tabular-nums` + fixed `min-width` in `ch`.
- Final value in the HTML; the moving span is `aria-hidden`; a visually hidden span holds the final value. Start once at 50% in view; numbers tied to a bar read the bar's progress.

## 3. Technique, loading and budget

| Effect | Tool | Loads |
|---|---|---|
| Logo assembly | CSS keyframes, inline SVG | With the page |
| Buttons, links, nav, FAQ | CSS transitions | With the page |
| Hero sequence | CSS keyframes + small JS | `main.js`, defer |
| Hero connectors | SVG path, dashoffset | `main.js` |
| Straight guide lines | 1 px `div`, `scaleX/Y` | CSS |
| Reveals | CSS + IntersectionObserver | `main.js` |
| Nav ruler, rails, final mark | CSS scroll timelines | CSS only |
| Pinned sequence (04) | GSAP 3.15.1 + ScrollTrigger | Lazy |
| Compare demo | CSS variables, `clip-path` | `main.js` |
| Publish demo | CSS + WAAPI FLIP | `main.js` |
| Tickers | `requestAnimationFrame` | `main.js` |
| Lottie / WebGL | Not used | — |

- GSAP only for section 04 (about 50 linked moves, labels, snapping, measured distances). Everything else CSS/vanilla.
- GSAP 3.15.1 on cdnjs:
  - `https://cdnjs.cloudflare.com/ajax/libs/gsap/3.15.1/gsap.min.js` — SRI `sha512-VMHB/Dy1/3d+djJPdMhxbplbZgbfPNHy+yWCxB1MSrwUEcNE+gnviL/DwlGsh9wwobnRTiQc6ChK2ZoJamshXA==`
  - `https://cdnjs.cloudflare.com/ajax/libs/gsap/3.15.1/ScrollTrigger.min.js` — SRI `sha512-D5qw2l97FMLBYpI6cEo6DrCnswh1uRJUPWZnFz31dip5SubdDrsNB/crWM38QEvZbRDobtyvxFRPx9o0ksViMg==`
  - Use `integrity` + `crossorigin="anonymous"`.
- **Load order:**
  1. Inline `<head>` script (~0.3 KB) sets the mode before first paint:
     ```html
     <script>(function(d,q){var off=matchMedia('(prefers-reduced-motion: reduce)').matches||/[?&]motion=off/.test(q);
     d.classList.add('js');if(!off)d.classList.add('motion');
     if(!(window.CSS&&CSS.supports('animation-timeline: view()'))||/[?&]motion=fallback/.test(q))d.classList.add('no-sda');
     })(document.documentElement,location.search)</script>
     ```
  2. `styles.css` blocks render; preload Sora 600 and Inter 400.
  3. `main.js` with `defer`.
  4. Hero picture `fetchpriority="high"`; every other image `loading="lazy"` with width/height.
  5. GSAP, ScrollTrigger and `sequence.js` load when section 04 is within 1.5 screens (`rootMargin: '150% 0px'`) or 2.5 s after `load` when idle; injected in order with `async = false`.
  6. Not loaded with reduced motion, Save-Data or `?motion=off`.
  7. If GSAP fails or takes over 4 s: `html.no-seq` → section 04 calm version.
  8. Compare images load for the chosen round and size only; prefetch the next on hover/focus.
- **JS budget (gzip):** inline 0.3 KB; `main.js` ≤ 14 KB; `sequence.js` ≤ 5 KB; GSAP 28.4 KB; ScrollTrigger 18.0 KB; total ≈ 66 KB, hard limit 70 KB. CSS ≤ 16 KB gzip.
- Server note: add new JS files to the Caddy cache rule with versioned names (only at "deploy").

## 4. Performance and access rules
- Animate only `transform`, `opacity`, `clip-path`, `stroke-dashoffset` (colour on small controls ≤ 200 ms is the one exception). Never width, height, top, left, margin, padding, `box-shadow`, blur, `border-radius` or SVG `d`.
- `will-change: transform` only while a sequence runs; ≤ 12 promoted layers on a phone. Serve a 1200 px hero image to phones (`srcset`). No layout reads in scroll handlers; one shared rAF loop; passive listeners; stop off-screen work.
- Targets at 4× CPU slowdown, 390 × 844: scripting ≤ 4 ms per frame in the section 04 scrub; no frame > 32 ms; no long task > 50 ms after first paint. LCP ≤ 2.0 s on Fast 4G, INP ≤ 200 ms, CLS 0.00.
- No layout shift: width/height or `aspect-ratio` on every image; section 04's tall height set in CSS under `html.motion`; tickers in fixed-width boxes; demo panels keep their open size; fixed nav height; overlays don't push content; preload fonts and use fallback metrics (`size-adjust`).
- **Reduced motion:** no timed or scroll-linked motion, GSAP never loads; hero shows the finished calibration; section 04 = captions + still pictures; compare slider still works (user-driven), mode/round changes instant; Publish swaps at once and says so; tickers show final numbers; colour changes and ≤ 150 ms cross-fades allowed; keep the blanket safety rule.
- **Search and screen readers:** all copy is plain HTML at load in reading order; start states only via opacity/transform/clip-path under `html.motion` (never `display:none`/`visibility:hidden`); CSS failsafe shows everything after 3 s; each demo is a `<figure>` with `aria-hidden` moving parts and a real `<figcaption>`; section 04 captions all in the DOM; live regions only for results of a user's own action; "Skip to results"; dock and closed menus `inert`.
- **Safari/iPhone:** `100svh` for the pinned stage; sticky breaks under `overflow: hidden` — use `overflow-x: clip` on `body`; write `animation-timeline` after the `animation` shorthand; keep animated SVGs small and move big pieces as HTML layers; no `vector-effect: non-scaling-stroke` with dash drawing; don't rely on `linear()`; `requestIdleCallback` fallback; Low Power Mode is 30 fps; clamp scroll progress to 0–1. Target iOS 16.4+ for everything except scroll timelines.
- **Tests (Playwright WebKit + one real iPhone if possible):** default; `?motion=fallback`; `reducedMotion: 'reduce'`; JavaScript off (all text visible); CLS 0 during a scripted scroll; a screenshot at each section-04 label (also makes the four still pictures).

## 5. Dashboard motion (light and functional)
- React 19 + Tailwind 4 + CSS keyframes in `src/factory/theme.css`; no library. Keep the Animations setting (`src/motion.ts`, `data-motion="off"`).
- The app polls every 3 s: motion only when data changes. Lengths 120–240 ms; progress fills 600 ms; first ruler fill 900 ms. One live indicator at a time (running build's status dot, slow 2 s pulse). No scroll-linked motion, no shake, no confetti.
- **Build progress:** bar `scaleX` 600 ms ease-out, never backward (except an instant reset on rebuild); percentage tweens 400 ms; replace the endless shimmer with a 2 px yellow leading tick (blue when done); finished step: check draws, row dims, live dot moves on; stat numbers tween 300 ms with one soft blue flash; a four-node stage rail: Measure, Section, Rebuild, Match.
- **Live log:** new line opacity + 4 px (140 ms); > 5 at once: stagger the first 5 by 20 ms; instant auto-scroll unless the user scrolled up ("N new lines" pill); newest line's left border fades in 1.2 s; errors red with an icon; window the list above ~500 lines.
- **Match ruler:** first score 0 → value in 900 ms; later rounds 600 ms with a tick per earlier round; 92 crossing: one yellow flash + "Target reached"; worse round: moves back with an amber "↓"; page mini rulers 400 ms.
- **Compare view:** mode change 180 ms cross-fade (layers stay mounted); overlay registers in 240 ms; difference boxes 160 ms, stagger 30, max 8; page/size change cross-fade 150 ms; selecting an issue pans to its region (240 ms) and flashes its box; slider 1:1.
- **Wizard:** step change out 16 px (120 ms), in from 16 px (200 ms); progress = four-part ruler (320 ms); site preview scan reveal; detected page rows stagger 30 ms (max 8); permission checks draw as real results arrive; busy buttons show a scanning hairline.
- **Toasts:** in 8 px + opacity 180 ms, out 140 ms; FLIP on removal; a 5 s life hairline that pauses on hover/focus; `role="status"` / `role="alert"`.
- **Other:** side panel in 240 / out 180; dialog backdrop 150, card .98 → 1 in 180; dropdown 120; tab indicator 200; build finished = one ring ping, the target flash, corners closing on the build card. Long lists: no entrance motion after the first 10 rows.

## 6. Build order

| # | Effect | Size | Why first |
|---|---|---|---|
| 1 | Tokens, logo assembly, buttons | S | On every view, CSS only |
| 2 | Match ruler with ticker | S | Used in 4 places and the app |
| 3 | Hero calibration sequence | M | The first impression |
| 4 | Compare slider with rounds | M | The strongest proof |
| 5 | Draft to Publish moment | S | Reuses the v2 logic |

Then: 6. the pinned section 04 sequence (L); 7. reveals, section markers, rails, scan reveal (S); 8. sections 03, 06, 08, 09, 10 demos (M); 9. final CTA mark, FAQ, footer (S); 10. dashboard motion with the new dashboard build (M).

## 7. Assets
1. Logo as inline SVG with 7 named parts (see `site/img/brand/mark.svg`).
2. Fonts: Sora 600, Inter 400/600, IBM Plex Mono 500 (self-hosting is a follow-up; see decisions).
3. The demo pair: `site/img/site-golden-crumb.webp` + `.json` exist. Real draft screenshots, scores and difference lists per round need one real build of the demo site (dev store + owner go-ahead). Until then, label the demo "Example".
4. Page slices: five `div`s with the same background image: for a part with top `t`% and height `h`%: `background-size: 100% calc(10000% / h)`, `background-position: 0 calc(t / (100 − h) × 100%)`.
5. Four still pictures of section 04 from Playwright at the timeline labels.
6. Product picture crops for 06 and 08 from the redesigned app later (the current wizard pictures show the old brand).
7. Calibration marks kit in CSS only (corner brackets, ruler ticks via `repeating-linear-gradient`, marker chips, target flag, alignment dot, crosshair) + one inline SVG icon sprite.
8. No Lottie, video or 3D models.

## 8. Risks
- The landing page's product pictures depend on the new dashboard design (build order matters).
- Pricing is still open (TODO.md).
- `site/` and `TODO.md` are not tracked in git (a restore archive exists in `_backups/2026-11-25_pre-rename/`).
- Playwright WebKit is not a real iPhone (no address-bar collapse, no touch momentum): test section 04 on a real device.

## Decisions for this build (Claude, 2026-11-26)
- **D1 Demo numbers:** label the demo "Example" until a real build of the demo site gives real numbers.
- **D2 Compare modes:** the landing page shows Side by side, Overlay and Differences (labelled "Example"); Overlay and Differences are added to the app in the dashboard restyle, before any deploy. Differences are shown per section with the real kinds, never as a pixel heat map.
- **D3 GSAP host:** cdnjs 3.15.1 with SRI for now (no file downloads); self-hosting is a follow-up.
- **D4 Demo site:** Golden Crumb.
- **Fonts:** Sora + IBM Plex Mono from Google Fonts for now; self-hosting needs the owner's OK to download the font files.

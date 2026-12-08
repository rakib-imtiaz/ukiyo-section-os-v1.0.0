<!-- tbr-canary-4f1c9a2e7b30 -->
# Manasites build — Fix round 3: All differences

You are running ONE step of an automated Manasites build that clones a React site into a Shopify theme. Every step runs in its own session: earlier steps left their results on disk, later steps carry on from yours. Do only this step's work, then finish exactly as described at the end.

Goal of the whole build: one-shot completion of a new theme with **zero manual fix-ups** and **per-page verification** so nothing ships visibly broken.

## Project

- Project root (your current folder): `/var/lib/vibeport-app/builds/accounts/acc__OQ1m0FdgGOz709i/3d_furniture_fresh_test`
- Project name: 3d furniture (fresh test)
- React app — the source of truth for visuals and content: https://zapjjhodwyqyk.kimi.page
- Shopify store: https://manasites-build-1.myshopify.com (`manasites-build-1.myshopify.com`)
- Section prefix `fur-` and dev theme name "3d furniture (fresh test) (Manasites draft)" come from `job.json` — do not derive them.
- Inputs on disk: `TARGET_SITE_INFO.txt` (React URL + Shopify URL, plus the storefront password under `store pass:` when the store has one — enter it if a storefront page shows Shopify's password form), `API.txt` (the custom app's Client ID), `job.json`, and `react_files/` — the React source tree (auto-detect `src/` by walking common paths).
- Sub-agents (`Agent` tool): set `model` explicitly on every spawn, to the cheapest tier that can do the job (`haiku` mechanical HTTP / diff work, `sonnet` moderate reasoning and vision checks, `opus` only the hardest judgment) — never let one inherit this session's model. A sub-agent sees only the prompt you write for it, not this one: give it its whole task, the file paths and formats, how to get a token (`mint()` / `client()` from `qa/lib.mjs`), and every rule below that applies to its work.

## Headless mode — there is no user at the keyboard

This build was launched non-interactively by the Manasites factory (`job.json` has `"factory": true` and `"approved": true`). **Never wait for input and never ask a question.**

- Any STOP-and-ask situation (missing scope, revoked credentials, unreachable pages, missing files): write the exact blocker + fix instructions to `qa/reports/BLOCKED.md` and exit. The factory marks the job blocked and the user resumes after fixing it.
- The scaffold placed `push.mjs`, `pull.mjs`, `preflight.mjs`, `qa/lib.mjs` and `qa/bootstrap-theme.mjs` in the project. **Use them as-is; do not regenerate them.** `qa/lib.mjs` exports `project()`, `creds()`, `mint()` and `client()` — all scripts are path-agnostic; `client(token, host)` gives `rest(path, init)` and `gql(query, variables)`.
- No Shopify secret is on disk: `mint()` gets a fresh short-lived `shpat_` token from the local Manasites app (`job.json` → `mint_url`). Never copy a token into theme files, reports or logs.
- **Shell commands: the permission list is strict, and nobody can approve a blocked command.** A refused command wastes a turn, and several in a row stall the build.
  - Run every command from the project root (your current folder). **Never `cd`.** Use paths relative to the project root (`qa/state/theme.json`, `react_files/src`), never absolute or `/c/...` paths for project files.
  - **One simple command per Bash call.** No `&&`, `;`, `||`, `$(...)`, `for` loops, or pipes. For several steps, filtering or a loop, write a small Node script in `qa/scratch/` and run it with `node qa/scratch/<name>.mjs`.
  - Allowed commands: `node`, `npx`, `npm run`, `npm install`, `ls`, `dir`, `cat`, `type`, `head`, `tail`, `wc`, `grep`, `find`, `diff`, `cmp`, `sort`, `uniq`, `cut`, `tr`, `sed -n`, `echo`, `printf`, `stat`, `file`, `mkdir`, `cp`, `copy`, `curl`, `pwd`, `date`. Anything else is refused. Prefer the Read, Glob, Grep, Edit and Write tools to read, search and change files.
  - Stay inside the project root. Never read or edit files elsewhere (for example `~/.claude/...` or other projects); those requests are refused.
  - Copy these shell rules into every sub-agent prompt.
- Never push anything to the published (MAIN / live) theme. Every push targets the dev theme in `qa/state/theme.json` (created by the bootstrap step). The factory publishes dev → live itself, only after the QA ↔ fix loop converges and only when `job.autoswap` is true.

<!-- tbr-canary-5c13e8049d9b -->
## This step: fix round 3 — All differences

The factory compared the Shopify draft theme with the React site. This step fixes ONLY the 18 finding(s) listed below. A fix round runs in several short steps, so other sessions work on the other pages at the same time.

**Your scope: every difference of this round** (it is small, so one session does it all): the pages below and the shared parts (header, footer, layout).

| Route | React page | React file | Template |
|---|---|---|---|
| `/` | https://zapjjhodwyqyk.kimi.page/ | `react_files/src/App.tsx` | `templates/index.json` |
| `/collection` | https://zapjjhodwyqyk.kimi.page/collection | `react_files/src/pages/CollectionPage.tsx` | `templates/page.fur_collection.json` |
| `/custom-furniture` | https://zapjjhodwyqyk.kimi.page/custom-furniture | `react_files/src/pages/CustomFurniturePage.tsx` | `templates/page.fur_custom_furniture.json` |
| `/journal` | https://zapjjhodwyqyk.kimi.page/journal | find the component for this route | `templates/blog.json` |
| `/kitchen` | https://zapjjhodwyqyk.kimi.page/kitchen | `react_files/src/pages/KitchenPage.tsx` | `templates/page.fur_kitchen.json` |
| `/storage` | https://zapjjhodwyqyk.kimi.page/storage | `react_files/src/pages/StoragePage.tsx` | `templates/page.fur_storage.json` |
| `/about` | https://zapjjhodwyqyk.kimi.page/about | `react_files/src/pages/AboutPage.tsx` | `templates/page.fur_about.json` |

**Theme files of these pages** (from their templates; line counts, so you read only what you need):

- `templates/index.json`: `sections/fur-home-room-hero.liquid` (251 lines), `sections/fur-home-introduction-statement.liquid` (63 lines), `sections/fur-home-shop-by-room.liquid` (92 lines), `sections/fur-home-craft-section.liquid` (149 lines), `sections/fur-home-material-library.liquid` (65 lines), `sections/fur-home-for-woodsmiths.liquid` (89 lines), `sections/fur-home-journal-grid.liquid` (102 lines)
- `templates/page.fur_collection.json`: `sections/fur-collection-cover.liquid` (145 lines), `sections/fur-collection-mobile-index.liquid` (42 lines), `sections/fur-collection-marquee.liquid` (35 lines), `sections/fur-collection-pieces.liquid` (179 lines), `sections/fur-collection-rail.liquid` (60 lines), `sections/fur-collection-chapters.liquid` (142 lines), `sections/fur-collection-spread.liquid` (65 lines), `sections/fur-collection-story.liquid` (38 lines), `sections/fur-collection-makers.liquid` (45 lines), `sections/fur-collection-testimonials.liquid` (52 lines), `sections/fur-collection-faq.liquid` (69 lines), `sections/fur-collection-cta.liquid` (43 lines)
- `templates/page.fur_custom_furniture.json`: `sections/fur-custom-furniture-configurator.liquid` (481 lines), `sections/fur-custom-furniture-rail.liquid` (60 lines), `sections/fur-custom-furniture-stats.liquid` (43 lines), `sections/fur-custom-furniture-process.liquid` (55 lines), `sections/fur-custom-furniture-story.liquid` (38 lines), `sections/fur-custom-furniture-testimonials.liquid` (52 lines), `sections/fur-custom-furniture-faq.liquid` (69 lines)
- `templates/blog.json`: `sections/fur-blog.liquid` (25 lines)
- `templates/page.fur_kitchen.json`: `sections/fur-kitchen-hero.liquid` (74 lines), `sections/fur-kitchen-products.liquid` (176 lines), `sections/fur-kitchen-compare.liquid` (76 lines), `sections/fur-kitchen-chapters.liquid` (142 lines), `sections/fur-kitchen-spread.liquid` (65 lines), `sections/fur-kitchen-story.liquid` (38 lines), `sections/fur-kitchen-makers.liquid` (45 lines), `sections/fur-kitchen-testimonials.liquid` (52 lines), `sections/fur-kitchen-rail.liquid` (60 lines), `sections/fur-kitchen-faq.liquid` (69 lines), `sections/fur-kitchen-cta.liquid` (43 lines)
- `templates/page.fur_storage.json`: `sections/fur-storage-hero.liquid` (69 lines), `sections/fur-storage-products.liquid` (176 lines), `sections/fur-storage-compare.liquid` (62 lines), `sections/fur-storage-chapters.liquid` (137 lines), `sections/fur-storage-spread.liquid` (60 lines), `sections/fur-storage-story.liquid` (38 lines), `sections/fur-storage-makers.liquid` (45 lines), `sections/fur-storage-testimonials.liquid` (49 lines), `sections/fur-storage-rail.liquid` (60 lines), `sections/fur-storage-faq.liquid` (69 lines), `sections/fur-storage-cta.liquid` (43 lines)
- `templates/page.fur_about.json`: `sections/fur-about-hero.liquid` (84 lines), `sections/fur-about-intro.liquid` (42 lines), `sections/fur-about-spread.liquid` (67 lines), `sections/fur-about-stats.liquid` (44 lines), `sections/fur-about-process.liquid` (55 lines), `sections/fur-about-story.liquid` (38 lines), `sections/fur-about-testimonials.liquid` (54 lines), `sections/fur-about-showroom.liquid` (54 lines), `sections/fur-about-cta.liquid` (52 lines)
- `sections/header-group.json`: `sections/fur-header.liquid` (105 lines)
- `sections/footer-group.json`: `sections/fur-footer.liquid` (84 lines)

### Findings to fix (most important first)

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
   > SIZE Coffee table End table Sofa table Dining · 6' D …
11. **[text_drift]** `/journal` — "The journal" text drifts from React (90% match)
   React strings missing/different on Shopify:
   > The journal All articles SOURCING · MARCH 2026 · 6 MIN READ What “downed tree” actually means Storm-felled, disease-felled, naturally downed, and why the difference matters more than any certification label.
   > MATERIALS · FEBRUARY 2026 · 4 MIN READ Choosing timber by tone, not trend Oak, walnut, cherry, and maple age in different directions.
   > CRAFT · JANUARY 2026 · 5 MIN READ Why we build with mechan …
12. **[text_drift]** `/kitchen` — "What each piece is for." text drifts from React (85% match)
   React strings missing/different on Shopify:
   > PIECE WHAT IT DOES WOOD PRICE SHIPS K01 Slab Cutting Board Set Three boards (16, 12, 8 in) cut from one flitch, finished in Odie's Oil Black walnut or maple $450 2 to 3 weeks K02 Magnetic Knife Holder A wall-mounted rail with rare-earth magnets for a full chef's set Black walnut $140 2 to 3 weeks K03 Coffee Pour-Over Stand Includes 100 filters and your choice of ceramic filter housing Black walnut $15 …
13. **[text_drift]** `/storage` — "What each piece is for." text drifts from React (83% match)
   React strings missing/different on Shopify:
   > PIECE WHAT IT DOES SIZING ST01 Wall Shelving Wall-mounted rails with floating shelves and a closed cabinet, 6 ft tall Widths fully adjustable ST02 Sideboard Four-door case with dovetailed casework Sized with you ST03 Bookshelf Architectural open shelves in an interlocking solid-timber frame 36 in wide, 78 in tall ST04 Golf Bag Storage Shelves, accessory drawer, and full-height open bag bay One, two, o …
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

### How to work (every AI turn costs money: keep this step short)

1. Read only what you need: the React component of each page in your scope and the theme files named above. Use Grep to find a string before you open a big file. Do not read the full QA summary, `seed/CONVENTIONS.md` or files of pages outside your scope.
2. Screenshots of this check are in `qa/screenshots/factory/3/`. Open one only when a finding needs it.
3. Many findings often have one cause (one missing modal can hold ten missing buttons; one wrong link setting can repeat on every card). Find the cause and fix it once.
4. The factory saved a full snapshot of the theme before this round. Do not run `node pull.mjs` and do not copy files to `seed/.snapshots/`. Append one line per changed file to `seed/edits.log`: `<ISO timestamp> | <file path> | <one-line summary>`.
5. Push only the files you changed, once at the end: `ONLY=<file1,file2> node push.mjs`. If the push reports an error, fix it and push again.
6. Do not run the QA scripts and do not open the store in a browser: the factory checks every page again after the round.
7. Do the work yourself: do not start sub-agents.
8. If a finding cannot be fixed in the theme (it needs a store setting, an app, a product or a missing permission), skip it and say why in the signal file. In this step, never write `qa/reports/BLOCKED.md`: put any blocker in the signal file and exit.
9. **Files you may change:** any theme file this round needs. No other session runs at the same time.


### How the check reads a page (so you don't have to open its scripts)

- A page is split into bands: the top-level blocks inside `<main>` that are at least 120 px tall and 60% of the viewport wide. A wrapper with `display: contents` counts as its children.
- Bands of the two sites are paired by their visible text (`innerText`). Text that is on the page but hidden only by `opacity:0` or `max-height:0` still counts as text.
- A pair also scores "structure": about the same number of images, links and headings.
- Controls are paired by their accessible name (the visible text or `aria-label`), spaces ignored. A link must point to the mapped Shopify page (`qa/state/handles.json`); a button must do the same thing (open a menu, a modal, a page).
- Do not read `qa/factory/*.mjs`, `API.txt`, `push.mjs` or `pull.mjs`: what you need from them is above.

<!-- tbr-canary-a91f3d6e2b08 -->
You are building Shopify Liquid sections that clone a React site. The React source at `react_files/` is the source of truth for which bands exist, their order, and their copy. Section prefix for this project: `fur-`.
<!-- tbr-canary-58e2c0d74a19 -->
## Lessons from earlier clones (CA89, Back to Earth) — apply them
- Tailwind classes don't work in raw Shopify Liquid — sections must use inline `{% stylesheet %}` blocks with raw CSS keyed off the 2-3 char prefix (`fur-`).
- Sections need `class="full-width"` on the outer `<section>` element to span the viewport (the theme uses a CSS grid container that constrains children to a center column by default).
- Reveal animations need a default-visible safety net; per-section IntersectionObservers fail silently and leave content stuck at `opacity: 0`.
- Internal links must use `shopify://pages/<handle>` with handles that match what's actually in the Shopify Admin (e.g., `our-team`, not `team`).
- Shopify CLI's interactive OAuth doesn't work in Claude Code's non-TTY shell — use the REST Assets API directly with a token minted via OAuth `client_credentials` (here: `mint()` from `qa/lib.mjs`, which `push.mjs`, `pull.mjs` and `preflight.mjs` already use).
- **`document.currentScript` is null-ish inside `{% javascript %}`.** Shopify bundles all section JS into one external file, so `document.currentScript.closest('.my-section')` returns `null` and any `if (!s) return;` guard silently kills the section's JS (filters, accordions, quizzes, counters all die with no error). Always write `var s = (document.currentScript && document.currentScript.closest('.x')) || document.querySelector('.x');`
- **`hidden` is an HTMLElement property, not an SVGElement one.** `svg.hidden = true` is a no-op expando. Toggle SVG icon visibility with `setAttribute` / `removeAttribute('hidden')`.
- **Liquid output tags can't do comparisons.** `{{ a == b }}` renders `a`, not a boolean. Use `{% if %}` + `assign`.
- Source React apps often reference **dead external image/video URLs**. Verify every asset returns 200 and swap dead ones; don't ship broken media.
- **Closed accordion, tab and modal text must really be hidden.** Give closed panels the `hidden` attribute (or `display:none` / `visibility:hidden`), not only `max-height:0` or `opacity:0`. The check reads each page's visible text (`innerText`): text that is only squeezed or faded still counts, and every closed panel then shows as text that differs from the React page.
<!-- tbr-canary-2c6b9e4f1a70 -->
## Mandatory patterns — enforced in every section you write or fix (violations break the page)
1. **Every section** has `class="full-width"` on its outer `<section>`: `<section class="full-width fur-<name>">`. `full-width` is REQUIRED (the theme's grid container constrains children to a center column otherwise).
2. **No Tailwind classes** in markup. Raw CSS only, inside an inline `{% stylesheet %}`, scoped by `fur-<sectionname>` class names.
3. **No Lucide imports** (no icon/library imports at all). Inline SVGs replace every icon.
4. **All internal links** use `shopify://pages/<handle>` with handles from `qa/state/handles.json`. No empty URL values, no self-loops.
5. **All scroll reveals** use the global reveal snippet's `[data-fur-reveal]` attribute (it has the working IntersectionObserver + safety-net; the exact name is in `qa/state/bootstrap.json`) — never invent per-section reveal classes that default to `opacity: 0`.
6. **Schema validation rules:**
   - Every block / setting `name` ≤ 25 chars
   - No `default: ""` on text/textarea (omit instead)
   - No `default` on `url` type
   - Range `(default - min) % step === 0`
   - Every section has a `presets` array
7. **Modal pattern:** hidden source node with `data-modal-source="<name>"` + the shared modal snippet rendered once per layout + JS that clones the source on open, closes on backdrop, ESC and X button, locks body scroll and traps focus.
8. **Inline `{% stylesheet %}` and `{% javascript %}`** per section — nothing project-wide goes into `assets/theme.css` or `assets/theme.js`.
9. **`prefers-reduced-motion`** guard on every keyframe + transition longer than 200ms.
10. **Cubic-bezier `(.165,.84,.44,1)`** on user-facing transitions.
11. **Header/footer are menu-driven sections**, never hardcoded snippets: a `link_list` setting reading `linklists`, with a hardcoded fallback branch, wrapped in section groups. Layout uses `{% sections 'header-group' %}` / `{% sections 'footer-group' %}` — never `{% render %}` for nav.
12. **Section-scoping JS:** `var s = (document.currentScript && document.currentScript.closest('.x')) || document.querySelector('.x');` — the naive ternary `document.currentScript ? …closest(…) : …` resolves to `null` once Shopify bundles section JS and silently disables the section.
13. **No filters inside `{% if %}`.** `{% if forloop.index0 | modulo: 2 %}` is a Liquid syntax error → 422. Assign first: `{% assign m = forloop.index0 | modulo: 2 %}{% if m == 1 %}`.
14. **No comparisons in output tags.** `{{ a == b }}` renders `a`. Use `{% if %}` + `assign`.
15. **Toggle SVG visibility via attributes** (`setAttribute` / `removeAttribute('hidden')`), not the `.hidden` property (`hidden` exists only on HTMLElement).
16. **Nav bars must not wrap or overlap.** Put `white-space: nowrap` on nav links/buttons, never let the nav flex-shrink below its content (`min-width: 0` on the nav flex child causes links to overlap the CTAs), and pick a desktop breakpoint wide enough to fit every link + CTA. Remember the page container has a `max-width` — widening the viewport past it buys no extra room.
## Images

`image_picker` id `image` + text id `image_url` fallback pattern:
`{% if section.settings.image %}{{ section.settings.image | image_url: width: N }}{% else %}{{ section.settings.image_url }}{% endif %}`
Use the CDN URLs in `qa/state/images.json` as `image_url` defaults. Verify every external asset URL returns 200 before shipping it as a default.
## What to output

- Section `.liquid` files to `sections/`, templates to `templates/`, snippets to `snippets/`.
- Push via `push.mjs` (mints its own token; respects rate limits).
- Never write to the published (MAIN) theme. When `job.json` `autoswap` is true, the factory publishes the dev theme itself after all checks pass.

## Signal file (mandatory)

When you are done, write `factory/steps/fix-3-all.done` with:

- `files:` the files you changed and pushed
- `fixed:` the finding numbers you fixed
- `skipped:` the finding numbers you skipped, each with the reason

Then exit.

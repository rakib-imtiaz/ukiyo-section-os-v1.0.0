<!-- tbr-canary-4f1c9a2e7b30 -->
# Manasites build — Fix round 3: Collection pages (5)

You are running ONE step of an automated Manasites build that clones a React site into a Shopify theme. Every step runs in its own session: earlier steps left their results on disk, later steps carry on from yours. Do only this step's work, then finish exactly as described at the end.

Goal of the whole build: one-shot completion of a new theme with **zero manual fix-ups** and **per-page verification** so nothing ships visibly broken.

## Project

- Project root (your current folder): `/var/lib/vibeport-app/builds/accounts/acc__OQ1m0FdgGOz709i/hearth_and_wick_fix_steps_test`
- Project name: Hearth and Wick (fix steps test)
- React app — the source of truth for visuals and content: https://site1.179-197-243-215.sslip.io
- Shopify store: https://manasites-build-3.myshopify.com (`manasites-build-3.myshopify.com`)
- Section prefix `haw-` and dev theme name "Hearth and Wick (fix steps test) (Manasites draft)" come from `job.json` — do not derive them.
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
## This step: fix round 3 — Collection pages (5)

The factory compared the Shopify draft theme with the React site. This step fixes ONLY the 11 finding(s) listed below. A fix round runs in several short steps, so other sessions work on the other pages at the same time.

**Your scope:**

| Route | React page | React file | Template |
|---|---|---|---|
| `/shop` | https://site1.179-197-243-215.sslip.io/shop | `react_files/src/pages/Shop.tsx` | `templates/collection.json` |
| `/shop?cat=candles` | https://site1.179-197-243-215.sslip.io/shop?cat=candles | find the component for this route | `templates/collection.json` |
| `/shop?cat=diffusers` | https://site1.179-197-243-215.sslip.io/shop?cat=diffusers | find the component for this route | `templates/collection.json` |
| `/shop?cat=room-sprays` | https://site1.179-197-243-215.sslip.io/shop?cat=room-sprays | find the component for this route | `templates/collection.json` |
| `/shop?cat=gift-sets` | https://site1.179-197-243-215.sslip.io/shop?cat=gift-sets | find the component for this route | `templates/collection.json` |

**Theme files of these pages** (from their templates; line counts, so you read only what you need):

- `templates/collection.json`: `sections/haw-shop-header.liquid` (30 lines), `sections/haw-shop-toolbar.liquid` (96 lines), `sections/haw-shop-grid.liquid` (80 lines)

### Findings to fix (most important first)

1. **[missing_interaction]** `/shop` — Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main)
   React link -> /product/cedar-and-smoke
2. **[missing_interaction]** `/shop` — Missing on Shopify: a "BestsellerFig LeafCandlesFrom $22" (main)
   React link -> /product/fig-leaf
3. **[missing_interaction]** `/shop` — Missing on Shopify: a "NewSalt & SageCandlesFrom $22" (main)
   React link -> /product/salt-and-sage
4. **[missing_interaction]** `/shop` — Missing on Shopify: a "BestsellerMeadow Reed DiffuserDiffusersFrom $38" (main)
   React link -> /product/meadow-reed-diffuser
   (Same finding on 1 other page(s): /product/winter-orchard-diffuser.)
5. **[missing_interaction]** `/shop` — Missing on Shopify: a "NewWinter Orchard DiffuserDiffusersFrom $38" (main)
   React link -> /product/winter-orchard-diffuser
   (Same finding on 1 other page(s): /product/meadow-reed-diffuser.)
6. **[missing_interaction]** `/shop` — Missing on Shopify: a "BestsellerThe Slow Sunday SetGift SetsFrom $72" (main)
   React link -> /product/the-slow-sunday-set
   (Same finding on 1 other page(s): /product/the-cabin-trio.)
7. **[interaction_target]** `/shop` — "All" behaves differently
   React: no visible effect · Shopify: opens overlay/modal
8. **[interaction_target]** `/shop` — "Candles" behaves differently
   React: navigates to /shop · Shopify: navigates to /collections/candles
9. **[interaction_target]** `/shop` — "Diffusers" behaves differently
   React: navigates to /shop · Shopify: navigates to /collections/diffusers
10. **[interaction_target]** `/shop` — "Room Sprays" behaves differently
   React: navigates to /shop · Shopify: navigates to /collections/room-sprays
11. **[interaction_target]** `/shop` — "Gift Sets" behaves differently
   React: navigates to /shop · Shopify: navigates to /collections/gift-sets

**Notes, not work** (no score weight; never delete or rewrite a section because of them): the check found 1 band(s) on Shopify that it could not pair with the React page:
- `/shop` — Extra Shopify section not in React: "all candles diffusers room sprays gift sets sort"

### How to work (every AI turn costs money: keep this step short)

1. Read only what you need: the React component of each page in your scope and the theme files named above. Use Grep to find a string before you open a big file. Do not read the full QA summary, `seed/CONVENTIONS.md` or files of pages outside your scope.
2. Screenshots of this check are in `qa/screenshots/factory/3/`. Open one only when a finding needs it.
3. Many findings often have one cause (one missing modal can hold ten missing buttons; one wrong link setting can repeat on every card). Find the cause and fix it once.
4. The factory saved a full snapshot of the theme before this round. Do not run `node pull.mjs` and do not copy files to `seed/.snapshots/`. Append one line per changed file to `seed/edits.log`: `<ISO timestamp> | <file path> | <one-line summary>`.
5. Push only the files you changed, once at the end: `ONLY=<file1,file2> node push.mjs`. If the push reports an error, fix it and push again.
6. Do not run the QA scripts and do not open the store in a browser: the factory checks every page again after the round.
7. Do the work yourself: do not start sub-agents.
8. If a finding cannot be fixed in the theme (it needs a store setting, an app, a product or a missing permission), skip it and say why in the signal file. In this step, never write `qa/reports/BLOCKED.md`: put any blocker in the signal file and exit.
9. **Files you may change:** the template and the sections of the page(s) in your scope, and snippets that only these pages use (`snippets/haw-<page slug>-*.liquid`). Shared files (layout, header, footer, shared snippets, `assets/`, `config/`) belong to the shared step, which runs after the page steps. If a finding needs a change in a shared file, do not edit it: append the file, the problem and the change it needs to `qa/reports/fix-3-shared-requests.md`, and list the finding as skipped.


### How the check reads a page (so you don't have to open its scripts)

- A page is split into bands: the top-level blocks inside `<main>` that are at least 120 px tall and 60% of the viewport wide. A wrapper with `display: contents` counts as its children.
- Bands of the two sites are paired by their visible text (`innerText`). Text that is on the page but hidden only by `opacity:0` or `max-height:0` still counts as text.
- A pair also scores "structure": about the same number of images, links and headings.
- Controls are paired by their accessible name (the visible text or `aria-label`), spaces ignored. A link must point to the mapped Shopify page (`qa/state/handles.json`); a button must do the same thing (open a menu, a modal, a page).
- Do not read `qa/factory/*.mjs`, `API.txt`, `push.mjs` or `pull.mjs`: what you need from them is above.

<!-- tbr-canary-a91f3d6e2b08 -->
You are building Shopify Liquid sections that clone a React site. The React source at `react_files/` is the source of truth for which bands exist, their order, and their copy. Section prefix for this project: `haw-`.
<!-- tbr-canary-58e2c0d74a19 -->
## Lessons from earlier clones (CA89, Back to Earth) — apply them
- Tailwind classes don't work in raw Shopify Liquid — sections must use inline `{% stylesheet %}` blocks with raw CSS keyed off the 2-3 char prefix (`haw-`).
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
1. **Every section** has `class="full-width"` on its outer `<section>`: `<section class="full-width haw-<name>">`. `full-width` is REQUIRED (the theme's grid container constrains children to a center column otherwise).
2. **No Tailwind classes** in markup. Raw CSS only, inside an inline `{% stylesheet %}`, scoped by `haw-<sectionname>` class names.
3. **No Lucide imports** (no icon/library imports at all). Inline SVGs replace every icon.
4. **All internal links** use `shopify://pages/<handle>` with handles from `qa/state/handles.json`. No empty URL values, no self-loops.
5. **All scroll reveals** use the global reveal snippet's `[data-haw-reveal]` attribute (it has the working IntersectionObserver + safety-net; the exact name is in `qa/state/bootstrap.json`) — never invent per-section reveal classes that default to `opacity: 0`.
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

When you are done, write `factory/steps/fix-3-collection.done` with:

- `files:` the files you changed and pushed
- `fixed:` the finding numbers you fixed
- `skipped:` the finding numbers you skipped, each with the reason

Then exit.

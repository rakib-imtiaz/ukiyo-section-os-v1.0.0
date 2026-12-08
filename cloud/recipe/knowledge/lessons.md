Lessons from the earlier clones (CA89, Back to Earth). Each fragment is one lesson; the manifest
decides which steps receive which lessons. Text before the first fragment marker is never sent.

<!-- @fragment lessons-intro -->
<!-- tbr-canary-58e2c0d74a19 -->
## Lessons from earlier clones (CA89, Back to Earth) — apply them

<!-- @fragment lesson-tailwind -->
- Tailwind classes don't work in raw Shopify Liquid — sections must use inline `{% stylesheet %}` blocks with raw CSS keyed off the 2-3 char prefix (`{{PREFIX}}-`).
<!-- @fragment lesson-full-width -->
- Sections need `class="full-width"` on the outer `<section>` element to span the viewport (the theme uses a CSS grid container that constrains children to a center column by default).
<!-- @fragment lesson-reveal -->
- Reveal animations need a default-visible safety net; per-section IntersectionObservers fail silently and leave content stuck at `opacity: 0`.
<!-- @fragment lesson-handles -->
- Internal links must use `shopify://pages/<handle>` with handles that match what's actually in the Shopify Admin (e.g., `our-team`, not `team`).
<!-- @fragment lesson-cli-oauth -->
- Shopify CLI's interactive OAuth doesn't work in Claude Code's non-TTY shell — use the REST Assets API directly with a token minted via OAuth `client_credentials` (here: `mint()` from `qa/lib.mjs`, which `push.mjs`, `pull.mjs` and `preflight.mjs` already use).
<!-- @fragment lesson-header-footer -->
- **Header + footer must be SECTIONS driven by Shopify navigation menus (`linklists`), never hardcoded snippets.** A hardcoded nav leaves Online Store → Navigation showing the stock "Home, Catalog, Contact" menu, and the merchant can't edit the nav.
<!-- @fragment lesson-current-script -->
- **`document.currentScript` is null-ish inside `{% javascript %}`.** Shopify bundles all section JS into one external file, so `document.currentScript.closest('.my-section')` returns `null` and any `if (!s) return;` guard silently kills the section's JS (filters, accordions, quizzes, counters all die with no error). Always write `var s = (document.currentScript && document.currentScript.closest('.x')) || document.querySelector('.x');`
<!-- @fragment lesson-svg-hidden -->
- **`hidden` is an HTMLElement property, not an SVGElement one.** `svg.hidden = true` is a no-op expando. Toggle SVG icon visibility with `setAttribute` / `removeAttribute('hidden')`.
<!-- @fragment lesson-liquid-output -->
- **Liquid output tags can't do comparisons.** `{{ a == b }}` renders `a`, not a boolean. Use `{% if %}` + `assign`.
<!-- @fragment lesson-dead-media -->
- Source React apps often reference **dead external image/video URLs**. Verify every asset returns 200 and swap dead ones; don't ship broken media.
<!-- @fragment lesson-hidden-text -->
- **Closed accordion, tab and modal text must really be hidden.** Give closed panels the `hidden` attribute (or `display:none` / `visibility:hidden`), not only `max-height:0` or `opacity:0`. The check reads each page's visible text (`innerText`): text that is only squeezed or faded still counts, and every closed panel then shows as text that differs from the React page.
<!-- @fragment lesson-shared-template -->
- **A shared template shows every item, so it must read the item from Shopify.** A `product`, `collection`, `article` or `blog` template is one file for all items: take the title, price, description, images and options from the `product` (or `collection`, `article`) object, never from section settings seeded with the first item's text. A product template that hard-codes one product shows that product on every product URL (2026-12-02 test). Before pushing, `grep` the item's name in its sections and template: it must not be there as a fixed string.

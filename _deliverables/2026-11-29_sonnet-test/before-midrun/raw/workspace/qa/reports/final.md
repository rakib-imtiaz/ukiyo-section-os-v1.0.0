# Final report: Hearth and Wick (before)

**Dev theme preview (NOT live):** https://manasites-build-2.myshopify.com/?preview_theme_id=190794858729
Dev theme ID 190794858729. Live theme 190783521001 (Horizon) was not modified. No live swap, as required in factory mode.

## What was built
- Layout: `layout/theme.liquid` with `{% sections 'header-group' %}` / `{% sections 'footer-group' %}`, `layout/password.liquid`, `assets/critical.css`.
- Header and footer are menu-driven sections (`haw-header`, `haw-footer`). They read the `haw-main-menu` and `haw-footer` menus, seeded via GraphQL, with a hardcoded fallback branch. Section groups are `header-group.json` and `footer-group.json`. Rendered output confirmed `data-use-menu="true"`, so the DOM comes from `linklists`.
- Cart drawer is a section (`haw-cart-drawer`) on the AJAX cart API. It has line items, quantity stepper, remove, free-shipping progress and checkout. The cart page is `haw-cart-page`.
- Home (`index.json`): hero, features, bestsellers (collection `bestsellers`), story, auto-rotating reviews.
- Shop: `page.haw_shop.json` at `/pages/shop`. It has category tabs (supports `?cat=`), sort and a live count, over the manual collection `shop-all`. `collection.json` reuses it.
- Product: `product.json` with a gallery, size variants, quantity, add to cart (opens the drawer), specs and related products.
- About, FAQ (accordion, single-open) and Contact (client-side validation matching the React messages, then a native Shopify contact form). 404 and generic page templates.
- Store seed (`seed/seed-all.mjs`):
  - 10 products with variants, images, metafields (`custom.tagline`, `custom.notes`, `custom.burn_time`) and tags `bestseller` / `new`.
  - Collections `bestsellers` and `shop-all`.
  - Pages shop, about, faq, contact, with template suffixes.
  - Hero and story images uploaded to Files (`qa/state/images.json`).
  - Menus `haw-main-menu` and `haw-footer`.

## Checked
- All 37 theme files pushed with no errors.
- Server-rendered the home, shop, about, faq, contact, product, collection, cart and 404 pages on the dev theme. All returned 200 with no Liquid errors. Product cards, nav links, hero image and review text rendered.

## NOT checked (honest gaps)
- The 7-specialist QA loop was not run, and there was no browser. No visual comparison, responsive check, or JS interaction test was done: FAQ accordion, shop filter and sort, add to cart, cart drawer, contact validation, review rotation, mobile menu.
- No pixel comparison against the React site.

## Notes and punch list
- The store currency is BDT ("Tk"). Prices carry the same numbers as the React `$` prices, but the symbol follows the store currency. Change it in Settings > Store currency if USD is wanted.
- Contact: the "Thank you, Name" greeting depends on sessionStorage across the post-redirect. The server cannot know the name.
- The React cart is client-only with an alert checkout. This theme uses real Shopify checkout.
- `preflight.mjs` requires the literal `read_themes` scope, which the minted token does not list. This is harmless, but the check could be relaxed to accept `write_themes`.
- The shared store already had a `contact` page. It was updated to use the `haw_contact` template.

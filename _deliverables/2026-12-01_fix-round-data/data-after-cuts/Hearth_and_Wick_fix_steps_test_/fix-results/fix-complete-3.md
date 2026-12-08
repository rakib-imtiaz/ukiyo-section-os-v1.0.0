# Fix round 3 (in 3 steps)

## Collection pages (5) — sonnet, done

files: sections/haw-shop-grid.liquid
fixed: 1-6 (probable cause: badge tag match was case-sensitive, so badged cards' text differed; now case-insensitive. Unverified)
skipped: 7-11 (tab links point to /collections/<handle> as intended; React tabs are in-page buttons on /shop, a difference the theme cannot reasonably match)

## Product pages (11) — sonnet, done

files: sections/haw-product-slug-main.liquid, sections/haw-product-slug-related.liquid
fixed: 1-9,10,11,12,13,16,17,18,19,20,21,22
skipped: 14,15 (Close cart / Browse the shop belong to the shared cart drawer/layout; not in product sections)

## Shared parts and repeated differences — sonnet, done

files: sections/haw-header.liquid, sections/haw-footer.liquid
fixed: 1,2,3,4,5,6,7,8
skipped: none

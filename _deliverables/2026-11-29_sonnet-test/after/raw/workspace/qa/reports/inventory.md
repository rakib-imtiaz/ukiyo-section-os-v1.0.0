# Inventory

| Route | Name | Handle | Template | Bands | Tier |
|---|---|---|---|---|---|
| / | Home | home | index.json | 5 (hero, trust-bar, bestsellers, story, reviews-carousel) | complex/opus |
| /shop | Shop | all | collection.json | 2 (header, product-grid-with-category-tabs-and-sort) | complex/opus |
| /product/cedar-and-smoke | Product | cedar-and-smoke | product.json | 2 (product-main (gallery, variants, qty, add to cart), related-products) | complex/opus |
| /about | Our Story | about | page.haw_about.json | 3 (story-hero, values, visit-workshop) | simple/sonnet |
| /faq | FAQ | faq | page.haw_faq.json | 1 (faq-accordion) | simple/sonnet |
| /contact | Contact | contact | page.haw_contact.json | 2 (contact-info, contact-form) | simple/sonnet |

## Notes
- 404 page (NotFound) excluded. /product/:slug covers 10 products; /shop is a collection (handle `all`) with ?cat= filter.
- Header: centered logo, links Shop / Our Story / FAQ / Contact, cart drawer (CartDrawer is a global modal). No dropdowns.
- Footer: newsletter + columns Shop and Company; no social or policy links.
- Blog: none.
- Images: 8 Unsplash photos, all HTTP 200.
- Animation libs: none (auto-rotating reviews carousel on Home).

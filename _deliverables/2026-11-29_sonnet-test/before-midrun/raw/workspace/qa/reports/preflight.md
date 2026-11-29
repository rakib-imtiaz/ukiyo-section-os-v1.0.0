# Preflight

- Token mint via factory endpoint: OK (scopes: write_themes, write_content, write_online_store_navigation, write_products, write_publications, write_files)
- `preflight.mjs` stopped on its own `read_themes` check, because the minted scope list only names `write_themes` (which includes read). Bootstrap (list + create theme) and all asset PUTs succeeded, so write access is proven.
- Store: Manasites Build 2 (manasites-build-2.myshopify.com), domain matches job.json. Currency is BDT, not USD.
- React routes /, /shop, /about, /faq, /contact, /product/fig-leaf all 200.
- All 8 Unsplash images return 200.
- Dev theme: 190794858729. Live theme 190783521001 (Horizon) was not touched.

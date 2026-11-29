# Hearth and Wick (after) — Final report

## Preview links

- **Dev theme preview (all pages live here for review):** https://manasites-build-3.myshopify.com?preview_theme_id=148094124116
- Live theme (not touched by this build; the factory publishes dev → live after convergence when `job.autoswap` is true): https://manasites-build-3.myshopify.com (live theme id 148084195412)

No page was published to the live theme in this step. Every page stays on the dev theme.

## Per-page results

| Page | Route | Result | Iterations | Notes |
|---|---|---|---|---|
| Home | `/` | needs_manual_review | 0 | Specialists not run; no rendered comparison possible |
| Shop | `/shop` | needs_manual_review | 1 | Rendered preview not verifiable; only static source review done |
| Product | `/product/cedar-and-smoke` | passed (7/7) | 1 | Currency shared issue (see punch list) |
| Our Story | `/about` | needs_manual_review | 0 | Specialists not run; no rendered comparison possible |
| FAQ | `/faq` | passed (7/7) | 1 | — |
| Contact | `/contact` | needs_manual_review | 0 | Failing: Visual/Responsiveness (2/5 + 3/5 grid vs stacked sections); Content (thank-you message omits first name and email) |

Not built: none. All 6 pages in `qa/state/inventory.json` have a result file.

Summary: 2 passed, 4 need manual review, 0 not built.

Screenshots: no PNG files exist under `qa/screenshots/`, so no side-by-side comparison is available. No page reached an iteration limit.

## Punch list for manual fixes

1. **Currency (shared, Shopify admin, not theme):** product prices render as `Tk 24` because the store currency is BDT. React shows `$24`. Change the store currency in Shopify admin settings. Affects every page with prices.
2. **`config/settings_schema.json` (shared, already fixed):** it was missing in the dev theme, which caused a 422 on preview. The Shop step added a minimal file and pushed it. Check that it is kept in the final theme.
3. **Contact layout:** the React page uses a 2/5 + 3/5 side-by-side grid on desktop. The Shopify page stacks the info and the form in separate sections. Make them a two-column layout in the contact template or section.
4. **Contact thank-you message:** the React version shows the visitor's first name and email. The Shopify form has no client state, so this needs a Liquid-based message or a small script that reads the submitted values.
5. **Home, Shop, Our Story, Contact (needs_manual_review):** the specialist checks were not run on these pages, or could not verify the rendered output, because the storefront is password-gated for automated fetches and the React site is client-rendered. Verify each in the dev preview against the React site.

No `qa/reports/<page>/shared-issues.md` files exist.

## How to finish a page that needs manual review

For each page marked needs_manual_review:

1. Open the dev theme preview URL for that page (for example `…?preview_theme_id=148094124116` plus the page path). Enter the storefront password if the form appears.
2. Read the 7 specialist reports in `qa/reports/<page>/`.
3. Fix the issue in the theme files.
4. Re-push that page only: `ONLY=<files> node push.mjs`.
5. Re-run that page's 7 checks once.

## Notes

- The `qa/reports/shop/` folder does not exist, although the Shop progress file points to it. The Shop step's specialist reports are missing.
- Progress was merged from six per-page files into `qa/state/progress.json`.

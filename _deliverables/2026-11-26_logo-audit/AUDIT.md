# Manasites logo audit (impeccable audit, 2026-11-26)

Scope: the live mark (`site/img/brand/mark.svg`, `favicon.svg`, `app-icon.svg`, the inline mark in the navbar and footer of `site/index.html`) and 4 new options (`_qa/logo-v2/marks.js`).
Evidence: `logo-options-sheet.png` (each mark big, at 32 and 16 px, on dark and light, in the navbar lockup, as an app icon, and the real 16/32 px tab raster blown up 5x), `favicon-now-16-32px.png` (the live favicon at real size, blown up), the impeccable detector on `site/index.html`, and computed contrast.

## Audit Health Score (the live logo)

| # | Dimension | Score | Key finding |
|---|---|---|---|
| 1 | Accessibility | 3 | Brand link named ("Manasites home"), mark hidden from screen readers; contrast fine (7.5:1 dark, 5.2:1 light) |
| 2 | Performance | 4 | Inline SVG, about 600 bytes, no requests |
| 3 | Responsive | 1 | Unreadable at 16 px; hairline strokes (1.0 to 1.3 px) in the navbar and footer |
| 4 | Theming | 2 | Inline mark uses currentColor; the files hard-code colours; 3+ separate copies of the geometry |
| 5 | Implementation integrity | 2 | Generic crop/screenshot-tool shape; nothing ties it to the name |
| **Total** | | **12/20** | **Acceptable: significant work needed** |

## Implementation integrity verdict: FAIL

The mark does not express a product-specific identity. Corner brackets around rectangles are the standard "crop" and "screenshot" icon, so the mark is interchangeable with a screen-capture tool. It combines three ideas (brackets, two offset frames, a point) with no dominant shape, and it carries no link to the name Manasites.

## Findings

- **[P1] Unreadable at favicon size.** Location: `site/img/brand/favicon.svg`, browser tab. Category: Responsive. Impact: at 16 px the tab shows a blue square with grey fuzz; the yellow point turns grey. People find the tab by its icon. Recommendation: a mark with one bold solid shape (option B passes at 16 px). Command: /impeccable polish.
- **[P1] Hairline strokes in the navbar and footer.** Location: `.nv__brand .mark` (30 to 34 px), `.ft__brand .mark` (28 px). Category: Responsive. Impact: strokes are set in the 64-unit box (2.4 units), so the inner frames render at 1.0 to 1.3 px and look fuzzy next to the 27 px wordmark. Recommendation: solid shapes or strokes of 3.5+ px at the display size. Command: /impeccable polish.
- **[P1] No PNG/ICO favicon and no Apple touch icon.** Location: `<head>` of `site/index.html` and `thanks.html` (SVG icon only). Category: Accessibility / platform. Impact: older Safari, iOS home screens, and some search and share previews ignore SVG favicons and show a blank or generic icon. Recommendation: add `favicon.ico` (16/32/48), `apple-touch-icon.png` (180), and `icon-192/512.png`. Command: /impeccable harden.
- **[P2] Several copies of the mark.** Location: `site/img/brand/*`, `public/brand/*` (copies), inline SVG in the navbar and footer, the final call-to-action graphic, `src/brand/Logo.tsx` in the app. Category: Theming. Impact: a change in one place leaves others out of date. Recommendation: one master SVG and a build step or one shared symbol (`<use>`). Command: /impeccable extract.
- **[P2] Yellow point vanishes on light backgrounds (new options B to D).** Category: Accessibility. Impact: Signal Yellow on Porcelain is 1.1:1, so the "match point" disappears on the light lockup. Recommendation: on light backgrounds draw the point in Ink, or give it a thin Ink keyline. Command: /impeccable colorize.

## The 4 options (design judgment)

- **A, Section M:** fails. It reads as "iVi" and turns into blobs at small sizes.
- **B, Match-point M:** strongest. A clear M at 16 px; the yellow target square keeps the "match" idea; works as an app icon. Risk: M monograms are common, so the yellow point and the cut angles must carry the identity.
- **C, Framed M:** keeps continuity with the navbar's viewfinder frame, but the corners turn to noise at 16 px. Good as a large or animated version.
- **D, Half and half M:** a good story (outline = original, solid = rebuilt draft), but the outline half disappears at small sizes.

**Recommendation:** B as the main mark and favicon, refined (stem widths, the V's angle, the point fused into the V tip, an Ink point on light backgrounds). C's corners stay as the motion/frame language (navbar viewfinder, final call to action).

## Also flagged by the detector on the page (not the logo)

- **[P1] Light text on yellow (verified):** the "92% target" label and the difference badges "4" and "5" in the check section are light text on Signal Yellow (about 1.0:1). Fix: Ink text on yellow.
- **[P2] Labels at 10.5 px (9 places), below the 11 px floor.**
- **[P3] Eyebrow label above the hero headline ("Measure — Rebuild — Match"), cards inside cards (7), thin border plus wide shadow (4).** Style notes, not defects.

## Outcome (2026-11-26)

The owner chose **B**. Refined as B3: the yellow point sits inside the V tip (on blue), so it reads on light and dark backgrounds. On dark backgrounds the M is `#5B6EFF` (4.6:1 on Carbon; the point 3.2:1 on the M). Tab and app icons use the mark on a Carbon tile. Deployed on manasites.com with `favicon.ico`, `apple-touch-icon.png`, `icon-192/512.png` and `site.webmanifest`. The light-text-on-yellow badges are fixed.

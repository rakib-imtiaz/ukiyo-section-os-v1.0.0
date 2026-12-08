# Fix complete — iteration 1 (cinamtic flight)

All edits were pushed to the dev theme 190808654057 only. The live theme 190783521001 was not touched.
Protocol followed: `node pull.mjs` (cloud backup `qa/state/cloud-backup/2026-11-29T09-42-46-144Z/`; all target files were byte-identical to it), a snapshot to `seed/.snapshots/2026-11-29T09-47-34-732Z/`, 11 lines appended to `seed/edits.log`, then `ONLY=<keys> node push.mjs`.
Push result: 11/11 ok, then 5/5 ok for the motion-guard follow-up. `qa/scratch/fix1-verify.mjs` read each asset back from the dev theme: 11/11 are byte-identical to the local files.

## Files changed
1. `sections/cf-contact-marquee.liquid`
2. `sections/cf-pathways-marquee.liquid`
3. `sections/cf-trilogy-marquee.liquid`
4. `sections/cf-home-flight-runway.liquid`
5. `sections/cf-home-stops.liquid`
6. `sections/cf-footer.liquid`
7. `sections/cf-faq-infographic.liquid`
8. `sections/cf-pathways-infographic.liquid`
9. `sections/cf-terms-and-conditions-infographic.liquid`
10. `sections/cf-totality-infographic.liquid`
11. `sections/cf-contact-faq.liquid`

## Items addressed
- **#1 [missing_section] `/contact` marquee "Marhaba ✦ Email ✦ …"**
  - The section's outer class was `cf-marquee`, so none of its `.cf-contact-marquee*` CSS applied.
  - It is now `full-width cf-contact-marquee`.
  - The markup now matches React: two halves, two repeats each.
  - The CSS now uses React's metrics: font `clamp(48px,6.4vw,96px)`, line-height .95, padding 18px/24px, 1px borders, `<i>` margin 0 36px in 13px Cinzel, and 15vw / 22px / 11px under 799px. The band is about 132px tall, as in React. Before, it was under the segmenter's 120px minimum.
- **#2 [missing_section] `/pathways` marquee "River ✦ Courtyard ✦ …":** the stylesheet was rebuilt with React's marquee metrics, so the band is about 132px tall instead of under 120px. Background #d9b26a kept.
- **#3 [missing_section] `/trilogy` marquee "Iceland 2026 ✦ Egypt 2027 ✦ …":** now uses two halves with two repeats each (with `shopify_attributes`) and React's marquee metrics, so the band is about 132px tall.
- **#4–#8 [missing_interaction] `/` buttons "Go to the nile" / "Go to giza plateau" / "Go to karnak" / "Go to luxor temple" / "Go to giza · sunset":** the flight-runway rail buttons now carry `aria-label="Go to {{ location | downcase }}"`, the same names React uses.
- **#9–#16 [missing_interaction] `/` buttons "01The NileDawn departure" … "08The pyramidsFinal approach":** removed the whitespace between the number, title and subtitle spans in the stop buttons. Their text content now runs together exactly like React's.
- **#17 [missing_interaction] footer link "https://egypteclipse.com/isis":** the footer wordmark image is now wrapped in `a.cf-footer__brandlink` linking to https://egypteclipse.com/isis. This matches React's `footer-brand` link: an `<img alt="Egypt Eclipse">` inside the link. The image falls back to the CDN Egypt Eclipse wordmark.
- **#18 [missing_interaction] footer link "Shared by Isis Indriya":** added `a.cf-footer__isis` with an inline SVG arrow after the tagline. The tagline now has React's line break.
- **#19 [missing_interaction] footer link "EGYPTECLIPSE.COM/ISIS":** the bottom-bar `<span>` is now `a.cf-footer__isislink` linking to the Isis URL. New settings `isis_url` (url, no default) and `isis_label` (text) are available, with Liquid fallbacks so it works with no setup.
- **#20 [missing_interaction] `/faq` "Open infographic: Everything, at a glance.":** `aria-label` changed to `Open infographic: {{ title }}`.
- **#21 [missing_interaction] `/pathways` "Open infographic: Six ways in. One shared centre.":** added `aria-label="Open infographic: {{ title }}"`.
- **#22 [missing_interaction] `/terms-and-conditions` "Open infographic: The essentials, before you book.":** added the same `aria-label`.
- **#23 [missing_interaction] `/totality` "Open infographic: Six minutes the sky will not repeat.":** added the same `aria-label`.
- **#24 [interaction_noop] `/contact` "Can I apply as an ambassador?"** and **#25 [interaction_noop] `/contact` "What is the application deposit?":**
  - The section's outer element was `class="full-width cf-faq"`, while its JS and CSS target `.cf-contact-faq`. The click handler never attached and the open/close CSS never applied.
  - The outer class is now `full-width cf-contact-faq`, and the id is now `cf-contact-faq-{{ section.id }}` (nothing referenced the old id).
  - The global `@media (prefers-reduced-motion){*{…}}` rule is now scoped to `.cf-contact-faq *`.

Convention 9 follow-up on touched files: added `prefers-reduced-motion` guards for transitions longer than 200ms that were missing them:
- runway rail buttons
- pathways, terms and totality infographic `__btn` / `__open`
- footer column links

## Items skipped, and why
- **#26–#28 [extra_section] `/` (gold "egypt eclipse 6 MINUTES · 23 SECONDS" marquee, the "6:23 / 06 / 01" counters, "Meet her under the Sun.")**
  - React's `App.tsx` HomePage renders all three sections. They sit inside one `.after-flight` wrapper div, which React's segmenter counted as a single band. The clone renders them as separate Shopify sections.
  - Removing them would delete real React content, so this is a quirk of how QA compares structure, not extra clone content. Left as is.
- **#29–#83 [extra_section] `/pathways/gathering`, `/pathways/giza`, `/pathways/lions-gate`, `/pathways/marsam`, `/pathways/nile-cruise`, `/pathways/omda`**
  - React's capture recorded 0 sections on these routes.
  - The React source (`ContentPage.tsx` with `lib/pages.ts` and `lib/cinema.ts`) renders exactly these bands: hero, stats, marquee, "The shape of it", frames, numbers infographic, "Step by step", compare, FAQ and CTA.
  - Direct loads of these deep paths on egypteclipse.kimi.page return the Kimi 404 page. This is a failure on the React capture side, not extra clone content, so nothing was removed.

## Not checked
- Rendering was not checked in a browser. The storefront is password-protected, and this fix step does not run QA or take screenshots. The pushes succeeded (no 422 or Liquid errors), and the dev theme content was read back and matches locally. The factory's QA re-run will confirm whether the bands and interactions now match.
- Pre-existing deviation, deliberately not changed: `cf-footer` uses `<footer class="full-width cf-footer">` rather than `<section>`. This matches React's `<footer>` element and keeps the contentinfo landmark. It was not a reported item.

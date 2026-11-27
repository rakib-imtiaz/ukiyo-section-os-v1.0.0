---
target: ThemeBot landing page
total_score: 21
max_score: 36
na_heuristics: 7
p0_count: 1
p1_count: 2
target_identity: "file:C:\\patrick_workspace\\SHOPIFY_APP\\themebot-desktop\\site\\index.html"
target_fingerprint: "sha256:cb343ad28addcf24d548443c48bd041177cf60ff359f3824690eb9fcc35ca13e"
target_path: "C:\\patrick_workspace\\SHOPIFY_APP\\themebot-desktop\\site\\index.html"
timestamp: 2026-10-14T07-09-25Z
slug: site-index-html
---
Method: dual-agent (A: design review · B: detector + browser)

| # | Heuristic | Score | Key issue |
|---|---|---|---|
| 1 | Visibility of System Status | 2 | Nothing says what "Start building" leads to; menu icon never becomes × |
| 2 | Match System / Real World | 3 | Plain merchant language; "store keys", "Claude plan" unexplained |
| 3 | User Control and Freedom | 3 | Draft theme + budget cap reassure; menu lacks outside-tap close |
| 4 | Consistency and Standards | 2 | "No subscription" above "$29 per month"; two look-alike 1-2-3 systems |
| 5 | Error Prevention | 2 | Custom-app/two-keys requirement hidden in collapsed FAQ |
| 6 | Recognition Rather Than Recall | 2 | $20–35 per build anchor in fine print below cards; 11–16 builds inconsistent |
| 7 | Flexibility and Efficiency | n/a | Single-scroll marketing page |
| 8 | Aesthetic and Minimalist Design | 3 | Clean; repeated "live store untouched", near-identical screenshots, 6 cards |
| 9 | Error Recovery | 2 | Nothing on failed builds, refunds, revoking access |
| 10 | Help and Documentation | 2 | Good FAQ; no contact, privacy, terms |
| Total | | 21/36 | Acceptable |

Design specificity: category template (pill eyebrow, gradient serif em, glow blobs, mono kickers, 6 icon cards, 3 tiers "Most popular", FAQ, gradient CTA). The page never shows the result — every image is the input wizard.
Detector: CLI 58 (exit 2), browser 42. Real: low-contrast primary buttons 3.7:1; kicker-above-heading ×5; gradient-text; radial-spotlight-glow; icon-tile-stack ×6; FAQ line-length 92–99ch; hero clips crystal. Mechanical only: kicker 3.4:1, .plan__bonus 3.0:1, .cta p 3.2:1. False positives: body overflow, most thin-border-wide-shadow, nested-cards.

Priority issues
- [P0] No trust details at the two high-stakes moments (store keys, prepayment): no contact/privacy/terms, no access statement. Fix: access + revoke FAQ, failed-build line, footer legal links (owner input needed).
- [P1] Promises vs product: "No subscription" vs $29/mo; "until they match" vs 5 rounds/92%; "Most popular" unverifiable; 11–16 builds vs $20–35; custom-app step hidden.
- [P1] The transformation is never shown. Fix: site → Shopify sections visual in the hero.
- [P2] Contrast: buttons, kicker, bonus pill, CTA text, focus ring on blue.
- [P2] Phone composition: menu overhang, CTA edge-to-edge, unreadable screenshots, no thumb-zone CTA.

Persona red flags
- Jordan: store + custom app only in FAQ; "$39 / $40" reads as two prices; "Claude" unexplained.
- Riley: no-subscription contradiction; unverifiable badge; build-count maths; no refund/privacy/contact.
- Casey: top-right-only CTA; unreadable screenshots; 6 stacked cards; pricing over 2.3 screens.

Minor: featured lift overridden by reveal transform; chips cover screenshot heading; "theme ." gap; centred ticks ragged; see-pricing full-width; step-2 capture shows two progress bars; theme-color not dark-aware; og:image relative webp; generic headings.

Questions
- Why does no pixel show the theme?
- Would surfacing the custom-app step lose buyers or just refunds?
- Does a $29/mo desktop plan belong under "No subscription"?

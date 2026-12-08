# Manasites promo — script, timings and captions (2026-12-06)

Voice: Kokoro `af_heart` (local, free), speed 1.0, US English. "Manasites" is spoken from a fixed
phoneme spelling (`mˈɑːnəsˌaɪts`, MAH-nuh-sites). Each line is its own WAV; the timeline is built from
the measured lengths (`scripts/mix.py`), and every cut and caption is timed from those lengths.

Captions are burned in. They show the spoken words, word by word, in the caption zone under the
picture (16:9: y 884–1034; 9:16: y 1190–1520, inside the safe area). Exceptions are listed per line.

## Main film — 61.6 s, 158 words (16:9 1920×1080 and 9:16 1080×1920)

Times are start–end of the voice line.

1. **0:00.55–0:02.66 · hook1** — "You built a beautiful website with AI."
   - Shot: the Aurelune demo site in a browser window ("aurelune.com"), scrolling, slight 3D tilt.
2. **0:03.01–0:05.79 · hook2** — "But to sell on Shopify, you need a real theme."
   - Shot: the site falls back and blurs. Caption is big centred type (hero style), the end point is the yellow brand dot.
3. **0:06.39–0:07.48 · meet** — "Meet Manasites."
   - Shot: the logo. A hairline draws the M, it fills, the yellow point drops in, the brackets lock round it, the wordmark resolves.
   - Caption: drawn by the shot ("Meet" over the "manasites." lockup).
4. **0:08.43–0:12.78 · bring** — "Bring in your site. Paste its link, and add the project files if you have them."
   - Shot: New build, step 1 (Website). The cursor clicks the link field, the link types in, then the zip drop zone lights up.
5. **0:13.23–0:16.45 · plan** — "The AI engine plans every page, and every section."
   - Shot: the site map of every page (desktop and phone), then the home page splits into its 8 numbered sections.
6. **0:16.85–0:19.48 · map** — "Then you watch it build, live, on the build map."
   - Shot: the build map while it builds (pages, sections, theme files, helpers at work). Labelled "Build map · coming soon".
7. **0:19.98–0:23.63 · check** — "Each page is checked against your original, section by section."
   - Shot: compare, side by side (round 1, 85%), then the Differences view with numbered differences.
8. **0:23.98–0:27.62 · fix** — "Anything that's off gets fixed automatically, round after round."
   - Shot: the match score over the rounds: 85% → 91% → 94% "Target reached". The screens carry the "Example" tag.
9. **0:28.17–0:34.15 · theme** — "You get a real Shopify theme. Native sections and blocks you edit in the theme editor. No code."
   - Shot: the site docks into the theme editor (section list, desktop and phone), then the product grid section with its settings and blocks.
10. **0:34.65–0:38.61 · draft** — "It lands as a draft. Your current theme stays live until you publish."
    - Shot: the themes card. The Aurelune draft row lights up, then the "Current theme · Live" row.
11. **0:39.36–0:43.96 · mont1** — "Download it as a zip, or build it in your store, with pages and menus set up."
    - Shot: "How do you want the theme?" (Download a theme zip / Send it to my Shopify store), then "What you get" with the theme editor view.
12. **0:44.26–0:49.86 · mont2** — "Compare side by side. Watch the code being written. Pause any time, and keep everything built."
    - Shots: compare overlay view; Live code with the code writing in line by line; the build card's menu (Open details, Resume, Rebuild, Pause, Stop, Delete).
13. **0:50.16–0:53.78 · mont3** — "On the web, on your phone, or in the desktop app for agencies."
    - Shots: Builds in dark mode; Builds on a phone; a text tile "Desktop app · For agencies · Windows · Mac (beta)".
14. **0:53.9–0:55.4 · feature wall (no voice)** — nine labelled tiles: Sign in with an email code, Numbered differences, Dark mode, Connect a store, Sections and blocks, Build map · coming soon, Match report, Draft-first, publish when ready, Rebuild, pause or stop.
15. **0:55.23–0:58.70 · cta** — "Your site, rebuilt in Shopify. Manasites dot com."
    - Shot: end card. "Your site, rebuilt in Shopify." word by word, then the mark and "manasites.com".
    - Caption: drawn by the end card; "Manasites dot com" shows as "manasites.com".
16. **0:57.6–1:01.6 · legal line** — "Shopify is a trademark of Shopify Inc. Windows is a trademark of Microsoft Corporation. Mac is a trademark of Apple Inc. Manasites is an independent product, not affiliated with or endorsed by Shopify. Product screens show demo data."

## Teaser — 19.0 s, 40 words (9:16)

1. **0:00.45–0:02.56 · hook1** — "You built a beautiful website with AI." (the site)
2. **0:02.86–0:05.64 · hook2** — "But to sell on Shopify, you need a real theme." (hero type)
3. **0:06.14–0:07.23 · meet** — "Meet Manasites." (logo)
4. **0:07.83–0:12.46 · teaser** — "It rebuilds your site as an editable Shopify theme, checked against your original."
   - Shots: the site splits into sections → the theme editor → compare side by side, then the 94% score.
5. **0:13.21–0:16.68 · cta** — "Your site, rebuilt in Shopify. Manasites dot com." (end card and legal line)

## Where each claim comes from

- Rebuilds an AI-built site as an editable Shopify theme, native sections, a draft theme, checked against the original: `site/index.html` (hero and meta description).
- "Your current theme stays live until you publish.": `site/index.html`, the wizard's delivery cards and the build panel.
- Section-by-section checks, fix rounds, 92% target: `site/index.html` (Match section); `docs/UI_CONTEXT.md` (review step, statuses).
- Theme editor, "No code": `site/index.html` (Rebuild story step: "Change text, images and layout in the Shopify theme editor. No code").
- Zip or store, pages and menus set up: wizard step 2 cards; `site/index.html` ("Pages, menus and products set up for you, or a setup list").
- Live code, card menu (pause, resume, rebuild, stop; anything built is kept): `docs/UI_CONTEXT.md`.
- Web, phone, desktop app for agencies (Windows and Mac beta): the web app's phone layout; `site/index.html` and the download page.
- Build map: in the code (`src/factory/BuildMapConsole.tsx`) but not deployed, so it is labelled "coming soon" on screen.

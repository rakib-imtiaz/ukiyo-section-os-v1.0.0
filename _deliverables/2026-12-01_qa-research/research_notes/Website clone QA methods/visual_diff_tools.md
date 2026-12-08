# Screenshot-based visual comparison tools, judged for React-site vs Shopify-theme-copy QA

Scope: compare a React site (source of truth) with its Shopify Liquid copy. The two pages are different code, so content can shift, heights can differ and the DOM is not the same. Research date: 2026-12-01. Vendor pages were read on that date unless noted. "Local experiment" = a test I ran on this machine (script: `_deliverables/2026-12-01_qa-research/research_notes/Website clone QA methods/visual_diff_shift_bench.js`, Playwright 1.61.1, Chrome headless, Windows 11 desktop). Its numbers are indicative only, not a benchmark on the Linux server.

## Key question 1 — Pixel and perceptual diff libraries: speed, licence, anti-aliasing, behaviour under shifted content

### Takeaway
All pixel libraries (pixelmatch, odiff, looks-same, resemble.js, Playwright's comparator) compare pixel (x,y) with pixel (x,y). A 1 px vertical shift of everything below a section gives a larger full-page score than a real colour or spacing change, so a whole-page score cannot be used across two implementations. The same libraries work well on paired section crops. odiff is the fastest (about 5–7x pixelmatch, MIT). Perceptual metrics (SSIM/MS-SSIM, LPIPS) are also not shift-tolerant, and butteraugli/DSSIM have licence or maintenance problems.

### Cited Findings
**pixelmatch (Mapbox)**
- Licence ISC; zero dependencies; works on raw typed arrays; "smallest, simplest and fastest JavaScript pixel-level image comparison library" (self-description) — [pixelmatch README](https://github.com/mapbox/pixelmatch)
- Anti-aliasing detection uses Vyšniauskas (2009) anti-aliased pixel and intensity slope detector; `includeAA: false` by default (AA pixels ignored) — [pixelmatch README](https://github.com/mapbox/pixelmatch)
- `threshold` 0–1, default 0.1; the current README says colours are compared in OKLab with HyAB distance (older versions and Playwright's docs describe YIQ) — [pixelmatch README](https://github.com/mapbox/pixelmatch); Playwright docs still say "YIQ color space" — [Playwright PageAssertions](https://playwright.dev/docs/api/class-pageassertions)
- "All three images need to have the same dimensions"; CLI is PNG only; has a `windowSize` option to reduce noise from scattered stray pixels — [pixelmatch README](https://github.com/mapbox/pixelmatch)

**odiff**
- Licence MIT; now written in Zig with SIMD (SSE2, AVX2, AVX512, NEON); originally OCaml — [odiff README](https://github.com/dmtrKovalenko/odiff)
- Benchmark (vendor README): full-size cypress.io page: odiff 1.168 s vs pixelmatch 7.712 s vs ImageMagick 8.881 s; 8K image pair: odiff 1.951 s vs pixelmatch 10.614 s vs ImageMagick 9.326 s; "produced diff is the same" for all three — [odiff README](https://github.com/dmtrKovalenko/odiff)
- Options: `antialiasing` (ignore AA pixels), `threshold` 0–1, `ignoreRegions` (rectangles), `failOnLayoutDiff`; "supports comparison of images with different layouts" (i.e., different dimensions); output gives `diffCount`, `diffPercentage`, optional `diffLines`/`diffCols` (which rows/columns differ) — [odiff README](https://github.com/dmtrKovalenko/odiff)
- Node API `npm install odiff-bin`, `compare(base, compare, diffPath, options)`; `ODiffServer` / `odiff --server` keeps a process alive (JSON over stdio, one server per core) to avoid spawn cost; `compareBuffers` method — [odiff README](https://github.com/dmtrKovalenko/odiff)

**looks-same (Yandex/testplane)**
- Licence MIT; compares PNGs "taking into account human color perception"; default tolerance 2.3 ΔE (README does not name the ΔE formula); `strict` mode; `ignoreAntialiasing` and `ignoreCaret` on by default; `antialiasingTolerance` (advise ≤10); `pixelRatio` — [looks-same README](https://github.com/gemini-testing/looks-same)
- Returns `diffBounds` and, with `shouldCluster: true`, `diffClusters` (diff areas split into clusters, size set by `clustersSize`) — useful to locate *where* in a crop the difference is — [looks-same README](https://github.com/gemini-testing/looks-same)
- README does not say whether different-size images are supported — [looks-same README](https://github.com/gemini-testing/looks-same)

**Resemble.js (used by BackstopJS)**
- Licence MIT; options `ignoreAntialiasing`, `ignoreColors`, `scaleToSameSize`, `boundingBox(es)`, `ignoredBox(es)`, `ignoreAreasColoredWith`, `errorType` (e.g. "movement"), `setReturnEarlyThreshold` — [Resemble.js README](https://github.com/rsmbl/Resemble.js)
- Caveats: by default it *skips pixels* on images wider or taller than 1200 px "to mitigate performance issues" (set `largeImageThreshold: 0` to disable) — a 1440 px desktop screenshot falls in this; Node needs `node-canvas`, which "may fail in certain environments"; `outputSettings` mutates global state; project is in "Ultra low-maintenance mode" — [Resemble.js README](https://github.com/rsmbl/Resemble.js)

**Playwright `toHaveScreenshot`**
- Uses pixelmatch; `threshold` default 0.2; `maxDiffPixels`, `maxDiffPixelRatio`; `animations: "disabled"` by default (finite animations jump to end, infinite reset); `caret: "hide"` default; `mask` (locators painted with `maskColor`, default #FF00FF); `stylePath` (CSS injected during capture, pierces Shadow DOM, v1.41+); `scale: "css"` default; `fullPage`; `clip` — [Playwright PageAssertions](https://playwright.dev/docs/api/class-pageassertions)
- Waits until two consecutive screenshots match before comparing — [Playwright PageAssertions](https://playwright.dev/docs/api/class-pageassertions); docs say rendering differs by "host OS, version, settings, hardware, power source... headless mode" and baselines must be made in the same environment — [Playwright visual comparisons](https://playwright.dev/docs/test-snapshots)
- When sizes differ, Playwright pads both images to the larger width/height, still runs pixelmatch, and fails with "Expected an image W×H, received W×H" plus the pixel count (source code, `compareImages` in `playwright-core/lib/coreBundle.js` v1.61.1, local install) — [Local source: playwright-core 1.61.1 coreBundle.js lines 7237–7277](file:///C:/patrick_workspace/SHOPIFY_APP/themebot-desktop/node_modules/playwright-core/lib/coreBundle.js)
- Playwright also ships an undocumented experimental comparator `ssim-cie94` (set via `_comparator`), which flags pixels above ΔE94 = 1 ("just noticeable difference") combined with SSIM — same local source, lines 7252–7257 and `playwright/lib/matchers/expect.js` line 12008 — [Local source](file:///C:/patrick_workspace/SHOPIFY_APP/themebot-desktop/node_modules/playwright-core/lib/coreBundle.js). Undocumented = may change without notice.

**SSIM / MS-SSIM / DSSIM / butteraugli / LPIPS**
- ssim.js: MIT, default algorithm "Weber" (port of Wang et al. 2004), returns `mssim` (0–1) and `performance` (ms); README gives no speed numbers — [ssim.js README](https://github.com/obartra/ssim)
- DSSIM (kornelski): dual licence **AGPL or commercial** (AGPL is a problem for a hosted SaaS); multi-scale SSIM in L\*a\*b\*; output = 1/SSIM − 1 (0 = identical, unbounded); CLI plus C/Rust/WASM library, no Node binding — [dssim README](https://github.com/kornelski/dssim)
- butteraugli (Google): Apache-2.0; designed as a research metric for lossy compression, tuned for JPEG quality ~90–95; **repository archived 2023-11-14** — [butteraugli README](https://github.com/google/butteraugli)
- Shift sensitivity of perceptual metrics: Ghildyal & Liu (ECCV 2022) show that a 1-pixel translation, invisible to people, can flip the judgement of MS-SSIM and LPIPS; PSNR/RMSE assume pixel registration; they propose a shift-tolerant LPIPS variant — [Shift-tolerant Perceptual Similarity Metric, arXiv 2207.13686](https://arxiv.org/abs/2207.13686v1); [ECCV 2022 page](https://ecva.net/papers/eccv_2022/papers_ECCV/html/1551_ECCV_2022_paper.php)

**Local experiment: shifts vs real changes (1440 px wide synthetic store page, 1440×1105)**
- Same page rendered twice: 0 px different (rendering is deterministic on one machine/browser) — [local experiment script](file:///C:/patrick_workspace/SHOPIFY_APP/themebot-desktop/_deliverables/2026-12-01_qa-research/research_notes/Website%20clone%20QA%20methods/visual_diff_shift_bench.js)
- Full-page pixelmatch (threshold 0.2) scores: hero padding +1 px (everything below moves 1 px) = **0.73 %**; +4 px = **2.47 %**; H1 56→52 px (real typography change) = 2.78 %; button colour #2f4f3a→#b0413e (obvious) = 0.51 %; grid gap 32→24 px = 0.67 %; letter-spacing +1 px on H1 = 0.69 % — same script. A 1 px shift scored higher than an obvious colour change.
- Same comparisons on an element crop of the product-card grid (`locator('.grid').screenshot()`): shift variants = **0 px**, grid-gap change = 1.47 % — the crop removes the upstream shift and keeps the real finding — same script.
- pixelmatch at threshold 0.2 scored a subtle button colour change (#2f4f3a→#3a5f47) as **0 px**; Playwright's `ssim-cie94` flagged it (0.46 %) — same script.
- `ssim-cie94` reacts even more to shifts than pixelmatch (1 px shift = 1.97 %, 4 px = 4.07 %) — same script.

### Inferences
- For two different implementations, never threshold a full-page diff. Use the diff libraries only on paired section crops (our bands), after aligning each band at its own top-left corner.
- odiff is the best default engine for a Node server: MIT, fastest, accepts different-size images, gives `diffLines`/`diffCols` to locate rows of difference, server mode for many crops. pixelmatch (via Playwright or directly) is the fallback; it needs same-size images (pad or crop first).
- A two-metric setup catches more: pixelmatch/odiff (where are the changed pixels) plus a ΔE colour check (CIEDE2000/ΔE94) to catch subtle brand-colour errors that pixelmatch's default threshold misses.
- Perceptual hashes (pHash/dHash/blockhash) are near-duplicate detectors; they give one number per image and cannot say what changed, so they are not actionable for an AI fixer. (No source fetched; general knowledge — see Gaps.)
- Avoid DSSIM (AGPL) and butteraugli (archived, compression-oriented) in a commercial hosted product. LPIPS adds a PyTorch dependency and is still shift-sensitive.

### Gaps
- No independent 2025–2026 benchmark comparing pixelmatch, odiff, looks-same and resemble.js on web screenshots was found; odiff numbers are from its own README (image sizes not stated).
- No source found that measures perceptual hashes on UI screenshots.
- LPIPS licence and CPU run time per 1440 px screenshot were not checked.
- My local timings are from a Windows desktop, not the Linux server.

## Key question 2 — Visual regression frameworks and services: pricing, self-host, privacy, two-URL comparison

### Takeaway
Only the open-source CLIs (BackstopJS, reg-suit, Playwright, Lost Pixel OSS mode) keep screenshots on our server. Every SaaS (Applitools, Percy, Chromatic, Argos, Happo, Meticulous, Diffy) uploads page data, and none published a zero-data-retention option; private cloud/on-prem is enterprise-only (Applitools). Two-URL comparison is native in BackstopJS (`referenceUrl`) and Diffy, and documented as a workaround in Percy (two branches) and Applitools (same test name, `setSaveDiffs(false)`). Lost Pixel is shutting down (archived April 2026).

### Cited Findings
**Applitools Eyes**
- Match levels: Exact (pixel-to-pixel, not recommended), Strict (changes a human notices; ignores rendering noise), Ignore Colors, **Layout** (identifies text, images, buttons, columns and checks relative positions; ignores text content, graphics, colour and style; flags elements that appear, disappear or move; recommended for cross-environment testing with one baseline), Dynamic (text pattern matching; tolerates shifts around dynamic content; web only, default for web on supported SDKs) — [Applitools match levels](https://applitools.com/docs/common/cmn-eyes-match-levels.html)
- Match levels can be set per region (`strict(regions)`, `layout(regions)` …); element-based regions follow the element if it moves (needs useDOM); floating regions allow an element to move inside a larger box; ignore regions are called a "last resort" — [Applitools match levels](https://applitools.com/docs/common/cmn-eyes-match-levels.html)
- `ignoreDisplacements` ignores features "that have only been displaced" by added/removed content; available per checkpoint, per test via configuration, and as a toggle in Test Manager; tutorials say it applies to Strict and Ignore Colors — [Applitools hide displacements](https://applitools.com/docs/eyes/concepts/best-practices/hide-displacements); [Displacement diff tool](https://applitools.com/docs/topics/test-manager/viewers/tm-diff-displacement.html)
- Two URLs: Applitools help says comparing production vs pre-production URLs can be done by running the same test against both, with `setSaveDiffs(false)` on the second run so it does not overwrite the baseline; `setBaselineEnvName` lets a run use another environment's baseline; Layout match recommended for cross-environment — [Applitools: Comparing URLs using Eyes](https://help.applitools.com/hc/en-us/articles/360006914672-Comparing-URLs-using-Eyes) (page returned 403 to my fetcher; content from search snippet); [setBaselineEnvName](https://applitools.com/docs/api/selenium-ide/method-eyes-setbaselineenvname-seleniumide-command.html); [cross-environment testing](https://applitools.com/docs/eyes/concepts/test-execution/cross-environment-testing)
- Ultrafast Grid: SDK captures a **DOM snapshot** (HTML, CSS, images; *no JavaScript*) and uploads it; Applitools renders it in cloud containers per browser/viewport; JS-driven responsive layouts may render wrongly unless `LayoutBreakpoints` is used — [Applitools Ultrafast Grid docs](https://applitools.com/docs/eyes/concepts/test-execution/ultrafast-grid); [Ultrafast Grid overview](https://applitools.com/docs/topics/overview/using-the-ultrafast-grid.html)
- Pricing (Dec 2026): Starter **$667/month billed annually** for 100,000 component checkpoints **or 1,000 page checkpoints**, unlimited users; Professional and Enterprise are quote-only; private cloud + SSO is a Professional add-on and included in Enterprise; on-prem is an Enterprise add-on; private cloud is single-tenant with "customizable data retention policies" — [Applitools pricing](https://applitools.com/pricing/)
- Security: ISO/IEC 27001:2022 listed in Trust Center; retention period for the public cloud not shown publicly — [Applitools Trust Center](https://trust.applitools.com/); older help article says Eyes is hosted on Azure with HTTPS — [Applitools security guarantees (older)](https://help.applitools.com/hc/en-us/articles/360006914892-Applitools-Eyes-Security-Guarantees)

**Percy (BrowserStack)**
- Free plan: 5,000 screenshots/month, unlimited users and projects; one "screenshot" = one page × one browser × one width (2 pages × 2 browsers × 3 widths = 12 screenshots) — [Percy plans and billing](https://www.browserstack.com/docs/percy/overview/plans-and-billing)
- Paid prices could not be read from the official page; third-party figures conflict: Desktop $199/month (various screenshot counts), Desktop & Mobile $269 or $599/month; G2 lists overage $0.01 per screenshot (Desktop), $0.02 (Desktop & Mobile) — [positioniseverything](https://www.positioniseverything.net/percy-pricing-how-much-does-visual-testing-cost/); [Vertice](https://www.vertice.one/vendors/browserstack); [G2](https://www.g2.com/es/products/browserstack/pricing). Treat as unverified.
- Two URLs: documented. Run a build on branch `production` (`PERCY_BRANCH=production percy exec -- node snapshots.js`), wait for it to finish, then run against the second URL with `PERCY_BRANCH=staging PERCY_TARGET_BRANCH=production`; snapshot names must match and must not contain the URL — [Percy: compare two URLs](https://www.browserstack.com/docs/percy/advanced-snapshots/two-urls)
- How it captures: the SDK serializes the DOM (form values, CSSOM, canvas → images) and uploads DOM + discovered assets; screenshots are rendered on Percy's infrastructure across browsers/widths; asset discovery waits for 100 ms network idle — [Percy SDK workflow](https://www.browserstack.com/docs/percy/integrate/percy-sdk-workflow); [@percy/core](https://www.npmjs.com/package/%40percy%2Fcore)
- Shift handling: Intelli Ignore applies "a component shift algorithm to handle layout movements", reducing false diffs from minor shifts; override with a consider region — [Percy Intelli Ignore](https://www.browserstack.com/docs/percy/visual-testing-workflows/view-percy-build-results/intelli-ignore). Visual Review Agent (launched 14 Oct 2025, paid plans) suppresses noise from banners, animations, AA and text rendering; works only on comparisons under 13,500 px tall; does not work together with Layout testing — [Percy Visual Review Agent](https://www.browserstack.com/docs/percy/ai-agents/visual-review-agent/overview); [release note](https://www.browserstack.com/release-notes/en/introducing-percys-visual-review-agent-iqB3J3UT)
- No self-host option found; no retention terms found on the billing page — [Percy plans and billing](https://www.browserstack.com/docs/percy/overview/plans-and-billing)

**Chromatic**
- Free $0: 5,000 snapshots/month, Chrome only; Starter **$179/month**: 35,000 snapshots, overage **$0.008** each, adds Safari/Firefox/Edge; Pro $399/month: 85,000; Enterprise custom with "data retention" listed as an Enterprise feature; no self-hosting mentioned — [Chromatic pricing](https://www.chromatic.com/pricing)
- Diff: compares colour at the same (x,y) in YIQ; `diffThreshold` default **0.063**; AA pixels ignored by default (`diffIncludeAntiAliasing` to include); a high threshold (e.g. 0.8) can hide position changes; a separate "Page Shift Detection" feature exists (not read) — [Chromatic threshold docs](https://www.chromatic.com/docs/threshold)
- Baselines follow git branches/commits (Storybook, Playwright, Cypress, Vitest) — [Chromatic threshold docs](https://www.chromatic.com/docs/threshold). No documented two-URL mode found.

**Argos CI**
- Hobby free: 5,000 screenshots/month, uploads pause at limit, 30-day media retention; Pro **$100/month**: 35,000 screenshots, overage **$0.004** (Storybook $0.0015), 1-year retention; Enterprise custom — [Argos pricing](https://argos-ci.com/pricing)
- Code is MIT (backend, frontend, comparison engine in argos-ci/argos); for strict hosting/compliance the docs point to the Enterprise plan — [Argos docs (llms-full)](https://argos-ci.com/docs/llms-full.txt); [argos-ci/argos](https://github.com/argos-ci/argos). Third-party posts say self-hosting is undocumented and unsupported — [Cloudzy comparison](https://cloudzy.com/blog/argos-vs-lost-pixel-vs-backstopjs-compared/) (unverified with maintainer).
- Accepts screenshots from "any tool that can send screenshots" — [Argos pricing](https://argos-ci.com/pricing)

**Happo**
- Pay-as-you-go **$4 per 1,000** snapshots; Team $199/month (66,000; then $3/1,000); Pro $599/month (300,000; $2/1,000); Enterprise from $1,499/month (1,000,000; $1.50/1,000); 14-day free period; no self-host; no retention period stated — [Happo pricing](https://happo.io/pricing)

**Lost Pixel**
- MIT; OSS mode runs locally (`generateOnly`, `failOnDifference`); Platform mode adds review UI; "custom shots" mode diffs any directory of screenshots you supply (`currentShotsPath`) — [lost-pixel README](https://github.com/lost-pixel/lost-pixel)
- **"Lost Pixel is joining Figma… We are sunsetting the product"; repository archived (read-only) on 2026-04-22** — [lost-pixel README](https://github.com/lost-pixel/lost-pixel)

**BackstopJS**
- MIT; engine Resemble.js; **`referenceUrl`** per scenario: `backstop reference` captures from `referenceUrl`, `backstop test` from `url` — built for comparing two environments — [BackstopJS README](https://github.com/garris/BackstopJS)
- `selectors` capture individual elements (sections) with `selectorExpansion` for all matches; `misMatchThreshold` default 0.1 %; `requireSameDimensions` default true (set false to allow height changes); `hideSelectors` (visibility hidden) and `removeSelectors` (display none); `readySelector`, `readyEvent`, `delay`; onReady scripts with `clickSelector`, `hoverSelector`, `scrollToSelector`; `--docker` for consistent rendering — [BackstopJS README](https://github.com/garris/BackstopJS)

**reg-suit**
- MIT CLI; `thresholdRate`, `thresholdPixel`, `enableAntialias`, `matchingThreshold` (YUV); optional `x-img-diff-js` engine shows which parts were inserted or moved; publishes to S3/GCS buckets you own; compares against expected images located by a git-hash key — [reg-suit README](https://github.com/reg-viz/reg-suit)

**Meticulous**
- Records real or agent-generated sessions via a script tag, generates visual end-to-end tests, comments on PRs; claims "1000s of screens in under 120 seconds"; SOC/GDPR badges; no public pricing — [Meticulous](https://www.meticulous.ai/); pricing quote-only per aggregators — [G2](https://www.g2.com/products/meticulous/pricing)

**Diffy**
- Hosted website VRT built around comparing environments (production vs staging/dev) — [Diffy](https://diffy.website/); pricing sources conflict ($67/month to $149/month) — [Capterra](https://www.capterra.com/p/216055/Diffy/); [itechguides](https://www.itechguides.com/products/diffy/)

**Privacy general**
- A GDPR-focused article advises that cloud tools (Applitools, Percy, Chromatic) need extra precautions and to keep screenshots local where possible (opinion piece) — [DEV Community](https://dev.to/delta-qa/gdpr-and-visual-testing-why-your-screenshots-shouldnt-leave-europe-18c7)

### Inferences
- For customer screenshots with a no-third-party rule, the only compliant options are self-run: Playwright + odiff/pixelmatch (our stack), BackstopJS (if we accept Resemble.js limits), reg-suit (local compare; skip the S3 publisher), or Lost Pixel OSS custom-shots mode (but it is archived — do not adopt).
- Percy and Applitools UFG upload the DOM and assets, not only images. For a Shopify theme copy this means the full storefront HTML/CSS goes to the vendor.
- Of the SaaS options, Applitools Layout match + region match levels is the closest to "same sections, different code"; it is also the most expensive (1,000 page checkpoints for $667/month at Starter).
- Percy's and Chromatic's baselines follow git branches, so a two-site comparison needs a branch-name trick per run; Argos and Happo accept any uploaded screenshots, so the same trick should work (not documented for two URLs).

### Gaps
- No vendor publishes a zero-data-retention mode for screenshots; Applitools public-cloud retention and Percy retention were not found.
- Percy's official paid pricing could not be fetched; third-party numbers conflict.
- Meticulous pricing is not public; it appears to compare versions of one codebase, not two apps (not confirmed).
- Wraith (BBC, historically "compare two domains") could not be verified: the GitHub URL now shows an unrelated repo.
- Chromatic's "Page Shift Detection" page was not read.

## Key question 3 — Handling shifted/resized sections, animations, lazy images, fonts and cookie banners

### Takeaway
Shift tolerance exists only in the commercial "Visual AI" tools (Applitools Layout/ignoreDisplacements/floating regions, Percy Intelli Ignore, Chromatic page-shift detection) and in reg-suit's x-img-diff-js. Open-source pixel tools handle shifts only by cropping to elements first (BackstopJS `selectors`, Playwright `locator.screenshot`). Stabilisation is a solved checklist: disable animations, hide carets/scrollbars, wait for fonts and images, hide or remove dynamic widgets with selectors or injected CSS.

### Cited Findings
- Applitools Layout match checks relative positions of elements and ignores text/graphics/colour, but still flags moved elements; Dynamic level tolerates shifts around dynamic content; floating regions allow movement within bounds — [Applitools match levels](https://applitools.com/docs/common/cmn-eyes-match-levels.html)
- Applitools `ignoreDisplacements` hides diffs caused only by displacement — [Applitools hide displacements](https://applitools.com/docs/eyes/concepts/best-practices/hide-displacements)
- Percy Intelli Ignore "component shift algorithm" reduces false diffs from minor shifts — [Percy Intelli Ignore](https://www.browserstack.com/docs/percy/visual-testing-workflows/view-percy-build-results/intelli-ignore); Review Agent "detect[s] layout shifts by tracking the relative position of elements" — [Percy AI agents](https://www.browserstack.com/percy/ai-agents)
- reg-suit's x-img-diff-js shows "which parts of an image were inserted or moved" — [reg-suit README](https://github.com/reg-viz/reg-suit)
- odiff accepts images "with different layouts"; `failOnLayoutDiff` returns `reason: "layout-diff"` instead — [odiff README](https://github.com/dmtrKovalenko/odiff); Resemble.js `scaleToSameSize` — [Resemble.js README](https://github.com/rsmbl/Resemble.js); pixelmatch requires same dimensions — [pixelmatch README](https://github.com/mapbox/pixelmatch); Playwright pads to the larger size — [local source](file:///C:/patrick_workspace/SHOPIFY_APP/themebot-desktop/node_modules/playwright-core/lib/coreBundle.js)
- BackstopJS captures per element with `selectors`; `requireSameDimensions: false` lets height changes pass — [BackstopJS README](https://github.com/garris/BackstopJS)
- Animations: Playwright `animations: "disabled"` stops CSS animations, transitions and Web Animations; `caret: "hide"` — [Playwright PageAssertions](https://playwright.dev/docs/api/class-pageassertions). Argos stops CSS animations/transitions, pauses infinite SVG animations, pauses GIFs at the first frame — [Argos stabilization](https://argos-ci.com/docs/screenshot-stabilization)
- Fonts and images: Argos waits for fonts and images to settle, waits for `aria-busy` elements, forces font antialiasing, hides scrollbars; `data-visual-test-wait-bg-img` for CSS background images — [Argos stabilization](https://argos-ci.com/docs/screenshot-stabilization). Percy waits for 100 ms network idle during asset discovery — [@percy/core](https://www.npmjs.com/package/%40percy%2Fcore)
- Lazy content: BackstopJS onReady `scrollToSelector` — [BackstopJS README](https://github.com/garris/BackstopJS). Applitools UFG does not run JS, so JS-driven layout may need `LayoutBreakpoints` — [Applitools UFG](https://applitools.com/docs/eyes/concepts/test-execution/ultrafast-grid)
- Cookie banners / dynamic widgets: Playwright `mask` and `stylePath` (example hides iframes) — [Playwright visual comparisons](https://playwright.dev/docs/test-snapshots); BackstopJS `hideSelectors` / `removeSelectors` — [BackstopJS README](https://github.com/garris/BackstopJS); Argos `data-visual-test` attributes — [Argos stabilization](https://argos-ci.com/docs/screenshot-stabilization)
- Hover: move the mouse away first (`page.mouse.move(-1,-1)`) — [Playwright visual comparisons](https://playwright.dev/docs/test-snapshots)
- Playwright waits for two consecutive identical screenshots before comparing (stability check) — [Playwright PageAssertions](https://playwright.dev/docs/api/class-pageassertions)

### Inferences
- `removeSelectors` (display:none) changes layout and can hide real differences; `hideSelectors` / masking keeps layout. For fixed-position cookie bars, chat widgets and Shopify's preview bar, removing is fine; for in-flow dynamic blocks, mask instead.
- Shopify themes often use `loading="lazy"` and scroll-reveal classes; the React site may use framer-motion. Both must be forced to their final state (scroll the full page once, inject CSS that sets reveal classes to opacity 1 / transform none, `animations: "disabled"`) before band screenshots, or the two sites will differ for reasons the AI cannot fix.
- Fonts: `await page.evaluate(() => document.fonts.ready)` before capture is the standard equivalent of Argos's font wait (not separately sourced).

### Gaps
- No tool documents explicit lazy-image handling beyond waiting for images or scrolling; I found no benchmark of how often lazy images cause false diffs.
- Exact algorithms behind Applitools Layout and Percy Intelli Ignore are proprietary.

## Key question 4 — Best practical way to compare two different sites section by section

### Takeaway
Pair the sections first (our Dice text pairing), then screenshot each paired band as its own element at the same viewport width, and diff the crops — never the full page. Report height and width differences as their own finding, diff the overlapping area top-aligned, and add a colour (ΔE) check. For actionable output, pair pixel findings with DOM/computed-style facts. The Design2Code benchmark uses the same idea for "two different implementations that should look the same": match blocks by text, then score position, text, colour (CIEDE2000) and CLIP similarity per block.

### Cited Findings
- Local experiment: element crops removed the effect of an upstream 1–4 px shift (0 px diff) and still detected a grid-gap change (1.47 %), while full-page diffs scored the shift as large as a real H1 size change — [local experiment script](file:///C:/patrick_workspace/SHOPIFY_APP/themebot-desktop/_deliverables/2026-12-01_qa-research/research_notes/Website%20clone%20QA%20methods/visual_diff_shift_bench.js)
- Design2Code (484 real web pages) evaluates generated pages against references with: Block-Match (share of reference elements reproduced, penalises missing/hallucinated blocks), Text (character-level Sørensen–Dice), Position (alignment of matched block coordinates), Color (CIEDE2000 on text colour), and CLIP similarity with text masked — [Design2Code paper, arXiv 2403.03163](https://arxiv.org/pdf/2403.03163); [Design2Code repo](https://github.com/NoviScl/Design2Code); example GPT-4V scores: Block-Match 0.624, Text 0.977, Position 0.779, Color 0.707, CLIP 0.892 — [alphaXiv Design2Code overview](https://www.alphaxiv.org/overview/2403.03163)
- Later work aggregates these into a "Visual Score"; definitions vary across papers (average of five metrics vs. other conventions) — [Design2Code benchmark page](https://alphaxiv.org/benchmarks/google-deepmind/design2code); [LaTCoder](https://arxiv.org/pdf/2508.03560)
- Tools that support region-level comparison: Applitools region match levels (Strict for page, Layout for regions) — [Applitools match levels](https://applitools.com/docs/common/cmn-eyes-match-levels.html); BackstopJS `selectors` + `selectorExpansion` — [BackstopJS README](https://github.com/garris/BackstopJS); looks-same `diffClusters` to locate changed areas — [looks-same README](https://github.com/gemini-testing/looks-same); odiff `diffLines`/`diffCols` — [odiff README](https://github.com/dmtrKovalenko/odiff)
- Same environment for both captures is required for pixel comparison to be meaningful — [Playwright visual comparisons](https://playwright.dev/docs/test-snapshots); BackstopJS uses Docker to reduce text-rendering differences — [BackstopJS README](https://github.com/garris/BackstopJS)
- Tolerances in practice: Chromatic default `diffThreshold` 0.063 — [Chromatic threshold](https://www.chromatic.com/docs/threshold); Playwright 0.2 — [Playwright PageAssertions](https://playwright.dev/docs/api/class-pageassertions); pixelmatch 0.1 — [pixelmatch README](https://github.com/mapbox/pixelmatch); BackstopJS 0.1 % mismatch — [BackstopJS README](https://github.com/garris/BackstopJS); looks-same 2.3 ΔE — [looks-same README](https://github.com/gemini-testing/looks-same); Playwright ssim-cie94 ΔE94 = 1 — [local source](file:///C:/patrick_workspace/SHOPIFY_APP/themebot-desktop/node_modules/playwright-core/lib/coreBundle.js)

### Inferences (proposed pipeline for our checker; not from a single source)
1. Capture both sites in the same Chromium build on the same Linux server, same viewport (1440 / 375), `scale: "css"`, same `deviceScaleFactor`.
2. Stabilise both pages: wait for `document.fonts.ready` and network idle; scroll to the bottom and back to load lazy images; inject one CSS file that disables animations/transitions and forces reveal classes visible; hide cookie bars, chat widgets, Shopify preview bar, and the React dev overlay.
3. Keep the current band pairing (Dice on text). For each pair, take `locator.screenshot()` of each band (not a crop of the full-page image, so that sticky headers and fixed elements do not bleed in).
4. Record geometry first: band width, height, and y-offset on both sites. A height delta > ~4 px is a "layout/spacing" finding by itself.
5. Diff the overlapping area (min height, top-aligned) with odiff (`antialiasing: true`, threshold ~0.1) to get diff %, and use `diffLines` or looks-same clusters to say *where* inside the band (e.g., "rows 120–180 of the hero = heading area").
6. Add a colour check: sample dominant colours per band (or compare ΔE of sampled text/button pixels), because pixelmatch's default threshold missed a visible brand-colour change in the local test.
7. For sections whose height differs, compare sub-blocks: pair child elements by text (as Design2Code does) and compare each child's crop, position (x,y relative to the band), size, and computed styles (font-family, font-size, weight, line-height, colour, background, padding, gap). The computed-style facts are what make the finding actionable for the AI fixer ("hero H1 is 52 px vs 56 px"); the pixel diff confirms that the difference is visible.
8. Do not scale crops to match heights (it distorts text and creates diffs everywhere); only normalise width if the two bands differ by a scrollbar width.
9. Save the band pair plus diff image per finding, so the AI and a human can see it.

### Gaps
- No published study evaluates section-crop pixel diff vs. DOM/computed-style comparison for clone QA specifically; Design2Code is the closest benchmark (design-to-code), not regression tooling.
- No source gives recommended threshold values for cross-implementation comparison; the defaults above are for same-code regression.

## Key question 5 — Concrete numbers: run time, cost per 1,000 screenshots, accuracy

### Takeaway
Self-hosted diffing costs only CPU: about 0.1–0.5 s per 1440 px full-page pixelmatch diff on a desktop, about 0.05–0.36 s per section crop, and odiff is about 5–7x faster than pixelmatch per its own benchmark. SaaS costs range from about $1.50 to $10 per 1,000 screenshots for pixel-diff services, and about $667 per 1,000 page checkpoints for Applitools Starter. One page × 2 sites × 2 widths = 4 billable screenshots at minimum on any SaaS.

### Cited Findings
**Run time**
- odiff vs pixelmatch: 1.168 s vs 7.712 s (full cypress.io page); 1.951 s vs 10.614 s (8K pair) — [odiff README](https://github.com/dmtrKovalenko/odiff)
- Local experiment (Windows desktop, 1440×1105 page): Chrome screenshot 196–254 ms after warm-up (first 664 ms); pixelmatch full-page diff 104–509 ms; Playwright `ssim-cie94` 153–944 ms; element-crop diffs 50–99 ms (pixelmatch) and 81–358 ms (ssim-cie94) — [local experiment script](file:///C:/patrick_workspace/SHOPIFY_APP/themebot-desktop/_deliverables/2026-12-01_qa-research/research_notes/Website%20clone%20QA%20methods/visual_diff_shift_bench.js)
- Meticulous claims "1000s of screens in under 120 seconds" on its own cluster (vendor claim) — [Meticulous](https://www.meticulous.ai/)

**Cost per 1,000 screenshots (computed from list prices, Dec 2026)**
- Argos Pro: $100 / 35,000 = **$2.86** per 1,000 included; overage **$4.00** per 1,000 ($1.50 for Storybook) — [Argos pricing](https://argos-ci.com/pricing)
- Chromatic Starter: $179 / 35,000 = **$5.11** per 1,000 included; overage **$8.00** per 1,000; Pro $399 / 85,000 = $4.69 — [Chromatic pricing](https://www.chromatic.com/pricing)
- Happo: **$4.00** (pay-as-you-go), Team $199/66,000 = $3.02 then $3.00, Pro $599/300,000 = $2.00, Enterprise $1.50 — [Happo pricing](https://happo.io/pricing)
- Percy: overage reported as **$10** per 1,000 (Desktop) / $20 (Desktop & Mobile) by G2 — unverified — [G2](https://www.g2.com/es/products/browserstack/pricing); Percy counts each browser × width as a screenshot — [Percy billing](https://www.browserstack.com/docs/percy/overview/plans-and-billing)
- Applitools Starter: $667/month (annual) for 1,000 page checkpoints ≈ **$667 per 1,000 page checkpoints**, or 100,000 component checkpoints ≈ $6.67 per 1,000 — [Applitools pricing](https://applitools.com/pricing/)
- Free tiers: Chromatic, Argos, Percy each 5,000/month — [Chromatic](https://www.chromatic.com/pricing); [Argos](https://argos-ci.com/pricing); [Percy](https://www.browserstack.com/docs/percy/overview/plans-and-billing)
- Self-hosted (BackstopJS, reg-suit, Playwright + odiff/pixelmatch): licence cost $0 (MIT/ISC) — [BackstopJS](https://github.com/garris/BackstopJS); [reg-suit](https://github.com/reg-viz/reg-suit); [odiff](https://github.com/dmtrKovalenko/odiff); [pixelmatch](https://github.com/mapbox/pixelmatch)

**Accuracy notes**
- Shift sensitivity: 1 px shift scored 0.73 % (full page), more than an obvious button colour change at 0.51 % — local experiment (above).
- Perceptual metrics flip judgement after a 1 px shift (MS-SSIM, LPIPS) — [Ghildyal & Liu 2022](https://arxiv.org/abs/2207.13686v1)
- Design2Code shows even strong models get Block-Match 0.624 / Position 0.779 / Color 0.707 while Text is 0.977 — i.e., text-level similarity is easy and layout/colour similarity is where clones fail — [alphaXiv Design2Code overview](https://www.alphaxiv.org/overview/2403.03163)
- Percy Review Agent diffing limited to pages under 13,500 px tall — [Percy Review Agent](https://www.browserstack.com/docs/percy/ai-agents/visual-review-agent/overview)
- Resemble.js samples pixels on images above 1,200 px unless `largeImageThreshold: 0` — accuracy loss on full pages by default — [Resemble.js README](https://github.com/rsmbl/Resemble.js)

### Inferences
- Example load: 30-page site × 2 sites × 2 widths = 120 full-page screenshots per run; with ~8 bands per page, ~960 band crops. Self-hosted diff time ≈ 1–5 min CPU with pixelmatch, under 1 min with odiff in server mode (estimated from the numbers above). On SaaS, 120 screenshots per run ≈ $0.35–$1.20 (Argos/Chromatic/Happo rates) — cheap per check but needs DOM/screenshot upload.
- Applitools is ~100x more expensive per page than the pixel-diff SaaS options; its value is Layout match and region levels, which we can approximate with section crops plus computed-style checks.

### Gaps
- No independent accuracy benchmark (false-positive/false-negative rates) for Applitools Visual AI, Percy Review Agent or Chromatic on web pages was found; only vendor claims exist.
- No published per-page run time for Applitools UFG, Percy or Chromatic rendering was verified (vendor blog claims only, not fetched).
- Local timings need a re-run on the Linux server with real React and Shopify pages.

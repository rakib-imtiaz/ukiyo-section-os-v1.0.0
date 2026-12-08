# Structural (non-pixel) comparison of two different implementations of one design (React source vs Shopify Liquid copy)

Scope note: the target is a headless Node.js + Playwright check on our own Linux server. It compares a React site (the source of truth) with a Shopify Liquid theme that copies it. The two DOMs are different by design. Findings must be per section and actionable for an AI fixer. Research date: 2026-12-01. Several key sources are old (2003–2015). I mark them as older where it matters. "(snippet-level)" means I saw only a search summary, not the full page.

---

## Q1. Computed-style comparison: which properties matter, how to match elements across two different DOMs, which libraries exist

### Takeaway
I found no maintained open-source tool that diffs computed styles between two *different* DOMs. The usable building blocks are (a) Chrome's `DOMSnapshot.captureSnapshot`, which returns layout boxes, text boxes and a chosen list of computed styles in one call, and (b) the Design2Code matching method: extract rendered text blocks, then pair them with an optimal one-to-one assignment on text similarity. Matching must use rendered text, accessible role/name and visual order. Tag, XPath and attribute matching (the cross-browser research tradition) assumes the same source HTML, so it fails for React vs Liquid. That is the same reason our "structure" score never matched.

### Cited Findings

**CDP DOMSnapshot (the cheapest way to get styles + boxes for every element at once)**
- `DOMSnapshot` is declared an `experimental domain`. `captureSnapshot` takes a required `computedStyles` array described as a "Whitelist of computed styles to return", plus optional `includePaintOrder`, `includeDOMRects` (offset/client/scroll rects), and experimental `includeBlendedBackgroundColors` (background colours blended from overlapping elements, default false) and `includeTextColorOpacities` (text opacity that accounts for overlapping elements' opacity). — [DOMSnapshot.pdl (Chrome DevTools Protocol source)](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/pdl/domains/DOMSnapshot.pdl)
- It returns `documents` plus one shared `strings` table. Each document has a `NodeTreeSnapshot` (parallel arrays: parent index, node name/value, backend node ID, attributes, form state, pseudo-element data, shadow-root type, **clickability**, source URLs), a `LayoutTreeSnapshot` (`nodeIndex`, `styles`, `bounds`, `text`, `stackingContexts`, optional `paintOrders`, `offsetRects`, `scrollRects`, `clientRects`, `blendedBackgroundColors`, `textColorOpacities`) and a `TextBoxSnapshot` (`layoutIndex`, `bounds`, `start`, `length` per post-layout text run). — [DOMSnapshot.pdl](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/pdl/domains/DOMSnapshot.pdl)
- Layout entries exist only for "an element in the DOM tree with a LayoutObject". — [DOMSnapshot.pdl](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/pdl/domains/DOMSnapshot.pdl)

**Design2Code (2024) – the best-documented recipe for matching blocks across two different implementations of one design**
- Block extraction for reference pages avoids OCR ("too noisy"). Each text segment gets a unique colour, two extra screenshots are taken, and the pixels of each colour give that segment's bounding box. Text comes from the HTML. — [Design2Code, arXiv 2403.03163](https://arxiv.org/html/2403.03163)
- Matching uses the Jonker-Volgenant algorithm (SciPy `linear_sum_assignment`) for an optimal one-to-one assignment. The cost matrix is −(text similarity). Pairs with sequence similarity below 0.5 are discarded. The matcher also tries merging *neighbouring* text blocks to handle different granularity (no non-contiguous merging). — [Design2Code](https://arxiv.org/html/2403.03163)
- Metrics: **Block-Match** = size-weighted share of matched blocks over all matched + unmatched blocks on both pages (so missing *and* extra blocks lower it). **Text** = character-level Sørensen-Dice over matched pairs. **Position** = 1 − max(|Δx|, |Δy|) on block centres normalised to [0, 1]. **Color** = CIEDE2000 difference of *text* colours of matched pairs. **CLIP** = cosine similarity of CLIP-ViT-B/32 embeddings of the two screenshots after text regions are inpainted out. — [Design2Code](https://arxiv.org/html/2403.03163)
- Human agreement: a logistic regression on 435 pairwise human judgments reached 79.9% test accuracy. Coefficients: Block-Match 0.74, Position 0.76, CLIP 0.49, Color 0.35, Text −0.35. Humans weight layout and block presence over exact text. Fleiss' kappa 0.46. — [Design2Code](https://arxiv.org/html/2403.03163)
- Stated or evident limits: colour covers only text, not backgrounds. Position uses only centres. No ΔE→similarity conversion is given. Interactivity is not measured. — [Design2Code](https://arxiv.org/html/2403.03163)
- Later design-to-code papers reuse these metrics and add a combined "Visual Score" (average of block-level measures and CLIP). — [LaTCoder, arXiv 2508.03560](https://arxiv.org/pdf/2508.03560) (snippet-level)

**Cross-browser inconsistency (XBI) research – older, same-source-HTML assumption**
- X-PERT (Roy Choudhary, Prasad, Orso; ICSE 2013, older) combines several differencing techniques. Each aspect of the app uses the technique best suited to it. It adds a new approach for layout XBIs. — [ICSE 2013 programme page](https://2013.icse-conferences.org/content/x-pert-accurate-identification-cross-browser-issues-web-applications.html)
- X-PERT's structure check uses an "alignment graph" of hierarchical and geometric relations between DOM elements. A 2018 paper notes that it ignores actual content, which can produce false positives. — [Xu & Miller 2018](https://publikasi.dinus.ac.id/index.php/jais/article/view/1809/1302) (snippet-level)
- The X-PERT prototype reported 76% precision and 95% recall on a very small set of pages. The Browserbite authors question the statistical significance. — [Browserbite, arXiv 1503.03378](https://arxiv.org/pdf/1503.03378) (snippet-level)
- A USPTO patent on cross-platform differences describes a "matching index" from ids, tag names and XPath similarity. It pairs nodes between two "relative layout models". I could not confirm that this patent is X-PERT's (the PDF is a scanned image). — [US 9418173](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/9418173) (snippet-level)
- CrossT (Mesbah & Prasad, ICSE 2011, older) matches elements by edit distance over "event types, tag names, attributes and their values, as well as the XPath positions of the two elements". A match needs a distance below a threshold. The matcher can switch to persistent IDs. Its screen diff (XMLUnit) ignores case, node whitespace, attribute order and node text values. — [Mesbah & Prasad, ICSE 2011 PDF](https://people.ece.ubc.ca/amesbah/resources/papers/icse11.pdf)
- A 2025 survey-style paper lists DOM-analysis limits: "differing DOM models for the same page", interactive elements, security measures that block DOM extraction, and missed `<canvas>`. — [XBIDetective, arXiv 2512.15804](https://arxiv.org/html/2512.15804v1)

**Practitioner sources on migration parity (2020–2026)**
- InfoQ argues against DOM diffs alone: identical DOM structures can render differently, and different DOMs can render identically. — [InfoQ, visual AI web app testing](https://www.infoq.com/articles/visual-ai-web-app-testing) (snippet-level)
- A Drupal migration project found that screenshot comparison misses some differences. Values such as `font-weight`, `line-height` and container width are exactly measurable with `getComputedStyle` even when they are barely visible in screenshots. It moved to a three-tier, component-level comparison. — [Drupal canvas_ai_migrations issue 3588778](https://git.drupalcode.org/project/canvas_ai_migrations/-/work_items/3588778) (snippet-level)
- Diffy recommends comparing URL by URL, with both sites captured the same way. It warns against comparing view-source of one site with the post-hydration DOM of the other. — [Diffy migration testing checklist](https://diffy.website/blog/website-migration-testing-checklist/) (snippet-level)

**Libraries**
- `css-wrangler` (npm) crawls an original and a revised URL, scrapes computed styles of elements, and writes a JSON diff. Its roadmap mentions Selenium. Running custom JS before capture is listed as *planned*, not done. It appears to pair elements by DOM position, which suits redesigns of one codebase, not two codebases. — [css-wrangler on npm](https://www.npmjs.com/package/css-wrangler) (snippet-level; pairing method not confirmed)
- `computed-style-diff` (npm) toggles a stylesheet on one page and diffs. It does not compare two pages, and it does not handle media queries. — [computed-style-diff on npm](https://www.npmjs.com/package/computed-style-diff) (snippet-level)
- Other hits (docs-differ, visual-diff-tool, Builder.io SSDiff, BackstopJS migration frameworks) are pixel diffs. — [docs-differ](https://github.com/ktabors/docs-differ); [Builder.io SSDiff](https://www.builder.io/blog/ssdiff-frontend-migration); [rtCamp BackstopJS migration](https://rtcamp.com/?p=199874) (all snippet-level)

**Matching labels that differ in wording**
- In GUI test reuse research, the step that pairs events between a source and a target app is "semantic matching". Sentence-level embeddings outperform word-level ones. Matching a chosen subset of event types beats matching all types. — [Khalili et al. 2024, Empirical Software Engineering (open access)](https://pmc.ncbi.nlm.nih.gov/articles/PMC11636732)

### Inferences
- **Compare outcome properties, not mechanism properties.** React (often Tailwind/flex) and Liquid (often grid/custom CSS) reach the same look by different means. So `display`, `flex-direction`, `margin` and `padding` differ even when the result matches. Compare what the user sees:
  - Typography per text block: first resolved `font-family`, `font-size`, `font-weight`, `font-style`, `line-height`, `letter-spacing`, `text-transform`, `text-align`, `color`, `text-decoration-line`.
  - Box per element: rendered width/height (from `bounds`), `border-radius`, border width/colour, `box-shadow` present/absent, `opacity`.
  - Background: the *effective* background behind each text block. `blendedBackgroundColors` gives this directly, so a transparent wrapper in one site and a coloured one in the other do not create a false finding. Also `background-image` present (gradient vs url vs none) and `object-fit` for images.
  - Spacing: measure it from boxes (gap between a heading's bottom and the paragraph's top; section padding = first child top − section top). Do not compare `margin`/`padding` values, because the two sites put spacing on different elements.
- **Recommended capture:** one `CDPSession.send('DOMSnapshot.captureSnapshot', {computedStyles:[...~25 props], includeDOMRects:true, includeBlendedBackgroundColors:true, includeTextColorOpacities:true, includePaintOrder:true})` per page and viewport. It is one round-trip, and it gives each text run's box (`TextBoxSnapshot`) and its owner's styles. This beats thousands of `getComputedStyle` calls. It is experimental CDP, so pin the Chromium version that Playwright ships.
- **Recommended matching (hierarchical, Design2Code-style):**
  1. Match sections first (Q3), so repeated strings ("Shop now", "Learn more") only compete inside one section.
  2. Inside a matched section pair, build candidate elements of three kinds: text blocks (text runs merged per block-level owner), images (match key = file basename without the Shopify CDN size suffix, alt text, aspect ratio), and interactive elements (accessible role + name, Q4).
  3. Cost = weighted sum of (1 − text Dice), role mismatch penalty, |Δ normalised vertical order|, and |log size ratio|. Solve with Hungarian/Jonker-Volgenant (npm packages exist for this, for example `munkres-js`; not checked in this research). Drop pairs above a threshold. Allow merging neighbour blocks, as Design2Code does.
  4. For each matched pair, emit concrete diffs with property, React value, Liquid value and section label, for example: "Section 1 (hero) › heading 'Grown with care' › font-size 48px vs React 64px".
- **Colour comparison:** convert both colours to Lab and use CIEDE2000, as Design2Code does. The ΔE threshold has to be tuned on our own pages, because Design2Code gives no conversion.
- Design2Code's human-preference weights (Position and Block-Match highest, Text negative) support our weighting of section presence over text. They also suggest a box-position score adds more than a tag-structure score.

### Gaps
- I could not open the full X-PERT paper (the Georgia Tech host refused the connection). Its exact match-index formula, thresholds and alignment-graph edge types are unverified here.
- I found no peer-reviewed or maintained open-source tool that diffs computed styles across two independently written DOMs. `css-wrangler`'s pairing method is not confirmed.
- I found no study that ranks which CSS properties drive perceived parity. The property list above is an inference.
- I did not verify a specific CIEDE2000 "just noticeable" threshold.

---

## Q2. Bounding-box / layout comparison: positions and sizes of matched elements, normalising for different page heights, layout similarity metrics

### Takeaway
Use section-relative coordinates and relational checks (above/left-of/aligned/overlap), not absolute page coordinates. One missing or taller section otherwise shifts every later element. Layout-generation research gives ready similarity scores (DocSim, LTSim) that also handle unmatched elements. Older XBI and responsive-layout research (X-PERT's alignment graph, ReDeCheck's responsive layout graph) shows that relations are more robust than coordinates.

### Cited Findings
- Design2Code normalises block centres to [0, 1] of page size and scores position as 1 − max(|Δx|, |Δy|). — [Design2Code](https://arxiv.org/html/2403.03163)
- X-PERT's alignment graph records hierarchical (containment) and geometric relations between elements. Content is ignored. — [Xu & Miller 2018](https://publikasi.dinus.ac.id/index.php/jais/article/view/1809/1302) (snippet-level, older)
- ReDeCheck (Walsh, McMinn, Kapfhammer; 2015–2020, older) models a page as a **responsive layout graph (RLG)**. The RLG records how visibility and alignment between elements change as viewport width changes. It is an automated tool that reports layout failures at different viewport widths. — [ReDeCheck tool paper 2017](https://www.cs.allegheny.edu/sites/gkapfham/research/papers/Walsh2017a); [ISSTA 2017](https://www.cs.allegheny.edu/sites/gkapfham/research/papers/Walsh2017)
- Without a reference version, ReDeCheck found failures in 16 of 26 real production pages (33 distinct failures). A 2015 version found 91% of inserted layout faults. A regression mode compares the RLG of a page's latest and previous versions. — [Walsh 2017](https://www.cs.allegheny.edu/sites/gkapfham/research/papers/Walsh2017); [Walsh 2015](https://www.cs.allegheny.edu/sites/gkapfham/research/papers/Walsh2015); [STVR 2020 journal article](https://eprints.whiterose.ac.uk/163400/8/stvr.1748.pdf) (snippet-level)
- **DocSim** (from the READ paper) builds a bipartite graph between the boxes of two layouts. It weights edges by shape, location and role, and scores the maximum-weight matching. — [READ, arXiv 1909.00302](https://arxiv.org/pdf/1909.00302)
- Critiques of DocSim: it ignores unmatched elements and cross-category matches. — [LTSim, arXiv 2407.12356](https://arxiv.org/html/2407.12356v1). It also measures only absolute box-position errors and ignores pairwise spatial relations. — [arXiv 2208.06162](https://arxiv.org/pdf/2208.06162)
- **LTSim** (2024) is an optimal-transport layout similarity that handles unmatched and cross-category elements. Its position term uses GIoU (range −1 to 1). Similarity is an exponential transform of the transport cost. — [LTSim, arXiv 2407.12356](https://arxiv.org/html/2407.12356v1)
- Layout-generation work also uses an overlap index (total overlap area), average IoU between elements, and an alignment loss. — [Variational Transformer Networks, arXiv 2104.02416](https://arxiv.org/pdf/2104.02416) (snippet-level)
- CDP gives every layout object's `bounds`, plus `offsetRects`/`clientRects`/`scrollRects` when `includeDOMRects` is set, and per-text-run `bounds` in `TextBoxSnapshot`. — [DOMSnapshot.pdl](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/pdl/domains/DOMSnapshot.pdl)

### Inferences
- **Normalisation that suits our case:** both sites render at the same viewport width, so x needs no scaling (report px, and % of viewport width). For y, use coordinates relative to the *matched section's* top. Report section height as its own finding ("Hero: 820 px tall, React 640 px"). Do not divide by full page height. One extra banner in the theme would shift every element otherwise.
- **Relational check per matched section (the X-PERT/RLG idea, adapted):** for each pair of matched elements inside a section, compute relations: above / below / left-of / right-of / overlaps / contains, and edge alignment (left, centre, right, top) within a tolerance of a few px. Then diff the relation sets between React and Liquid. This finds "image is right of text in React but below it in Liquid" or "cards in 3 columns vs 2". It ignores small absolute offsets.
- **Grid/column detection:** cluster the x positions of repeated matched items (cards, logos, team members). Report column count and gutter. AI fixers act on this well ("product grid is 2 columns at 1440, React is 4").
- **Score:** a Design2Code-like size-weighted Block-Match per section, plus LTSim or a simple mean IoU over matched boxes in section-relative coordinates. A score alone is not actionable, so always attach the top 3–5 concrete deltas.
- **Tolerance:** use relative tolerances (for example, width within 3% or 8 px) so that sub-pixel and font-rendering noise does not create findings. The exact values must be tuned on our own pages.

### Gaps
- I found no published layout-similarity metric that was validated on *web page* implementation pairs (LTSim and DocSim come from document/graphic layout generation).
- I could not verify the exact RLG edge types (the thesis with the formal definition was seen only as a table of contents).

---

## Q3. Web page segmentation: VIPS and successors, screenshot-based block detection, heuristics; robustness to `display: contents`, Shopify section wrappers, nested containers

### Takeaway
In the largest independent benchmark (2020–2021), classic rule-based VIPS (2003) still segmented best, closely followed by a purely visual method. No maintained Node/Playwright VIPS exists. Screenshot detectors such as OmniParser find UI *elements*, not page sections. The robust and cheap fix for our splitter is to segment on the layout tree (only nodes that have a box), descend through box-less and single-child wrappers, and cut at visual separators (background change, full-width boundaries). A `display: contents` wrapper has no layout object, so a layout-tree walker skips it automatically.

### Cited Findings
- VIPS (Cai et al., Microsoft Research TR-2003-79, older) is the reference vision-based page segmentation algorithm. — [MSR-TR-2003-79 PDF](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/tr-2003-79.pdf)
- Webis-WebSeg-20 (Kiesel et al., CIKM 2020): 8,490 pages with 42,450 crowdsourced segmentations (5 workers each, fused). The evaluation framework measures similarity over visual, structural and textual elements. Disagreement between people is mostly about granularity, so people generally agree on the visual structure. — [Webis anthology](https://ir.webis.de/anthology/2020.cikm_conference-2020.382); [AMiner abstract](https://www.aminer.cn/pub/5f8d6be69fced0a24bbaaffc/web-page-segmentation-revisited-evaluation-framework-and-dataset)
- "An Empirical Comparison of Web Page Segmentation Algorithms" (ECIR 2021) reproduced five algorithms and tuned each to the dataset. VIPS achieved the highest performance, closely followed by the purely visual approach of Cormier et al. Segmentations of five algorithms, one ensemble and one baseline are on Zenodo. — [Springer chapter](https://link.springer.com/10.1007/978-3-030-72240-1_5) (abstract, snippet-level); [Zenodo data](https://zenodo.org/record/4146889)
- Implementations: a JavaScript VIPS on PhantomJS (`drogbadvc/vips_segmentation_web_js`, about 3 KB, unmaintained since 2021, PhantomJS discontinued). The Webis ECIR repo contains a port of `tpopela/vips_java`. — [ecosyste.ms entry](https://awesome.ecosyste.ms/projects/github.com%2Fdrogbadvc%2Fvips_segmentation_web_js) (snippet-level)
- OmniParser (Microsoft, 2024; V2 current) parses UI screenshots into elements with a fine-tuned YOLOv8 detector and a fine-tuned Florence-2 captioner. It targets GUI agents. With screenshot-only input it beats GPT-4V baselines on Mind2Web and AITW. — [Hugging Face model card](https://huggingface.co/microsoft/omniparser-v2.0); [GitHub](https://github.com/microsoft/OmniParser); [arXiv 2408.00203](https://arxiv.org/html/2408.00203v1)
- Only DOM elements "with a LayoutObject" appear in the CDP layout tree. — [DOMSnapshot.pdl](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/pdl/domains/DOMSnapshot.pdl)
- `display: contents` is "not a CSS reset". It removes the element's box, and in several browsers it also dropped the element's semantics. Safari still had regressions in mid-2022. — [Adrian Roselli 2018](https://adrianroselli.com/2018/05/display-contents-is-not-a-css-reset.html); [Adrian Roselli 2022](https://adrianroselli.com/2022/07/its-mid-2022-and-browsers-mostly-safari-still-break-accessibility-via-display-properties.html)
- Computer-vision approaches struggle with variable elements such as carousels and with getting accurate screenshots. — [XBIDetective](https://arxiv.org/html/2512.15804v1)

### Inferences
- **Why our splitter saw 0 bands:** a `display: contents` element has no layout object, so its `getBoundingClientRect()` is empty (0×0). The "≥120 px tall, ≥60% wide" filter then rejects every section wrapper.
- **Robust band finder (layout-tree based):**
  1. Start at `<main>` if it exists and has a box (else `#MainContent`, else `<body>`).
  2. Walk children. If a child has no box (`display: contents`, or not in the layout tree), replace it with its own children (flatten).
  3. If a node has exactly one boxed child that covers ≥90% of its area (a Shopify `.shopify-section` > `div.page-width` > `section` chain), descend into it.
  4. If a candidate's box contains several stacked full-width children with *different* effective backgrounds, split it into those children.
  5. Keep candidates ≥120 px tall and ≥60% wide. Sort by top. Merge vertical slivers.
  6. If the result is fewer than 2 bands, fall back to cutting the full-page screenshot at rows where the background colour changes across the full width (a VIPS-like visual separator).
- Use the *same* algorithm on both sites, then align band sequences with an order-preserving alignment (Needleman-Wunsch-style: match score = text Dice + heading match + image overlap, with a gap penalty). This finds missing or extra sections without assuming equal counts. It also stops one missing section from pushing all later pairs out of order.
- Shopify-specific hint: in Online Store 2.0 themes each section is wrapped in an element with id `shopify-section-…` and class `shopify-section`. Header and footer groups also have wrappers. These are reliable section anchors on the Liquid side. (This is from general Shopify knowledge, not verified in this research; see Gaps.)
- Screenshot detectors (OmniParser, UIED) are best kept as a second opinion for elements that the DOM hides: canvas, background-image text, SVG text. They do not segment sections.

### Gaps
- I did not read the full ECIR 2021 paper. Per-algorithm F-scores and details of Cormier et al.'s method are not captured here.
- UIED (screenshot UI element detection) did not show up in my searches, so it is not verified here.
- I found no benchmark of segmentation on Shopify themes or React SPAs specifically.
- The Shopify section wrapper markup (`shopify-section-*`) was not verified against Shopify docs in this research.

---

## Q4. Accessibility-tree comparison: Playwright aria snapshots, Chrome AX tree; roles, names, headings, landmarks, link targets across implementations

### Takeaway
The accessibility tree is the most implementation-neutral *structure* signal we can get headless. React and Liquid markup differ, but a heading is a heading, a link has a name and a URL, and a button has a label. Playwright's `ariaSnapshot()` gives a compact YAML of this tree, and CDP's `Accessibility.getFullAXTree` gives the raw tree with `backendDOMNodeId`, which joins each node to the DOMSnapshot boxes and styles. Limits: it says nothing about style or layout. It also reflects markup quality on both sides: div-based buttons become `generic`, and decorative images vanish.

### Cited Findings
- `page.ariaSnapshot()` / `locator.ariaSnapshot()` produce YAML of accessible elements. Each node is `role "name" [attribute=value]`, and indentation shows nesting. Attributes include `checked`, `disabled`, `expanded`, `invalid`, `level`, `pressed`, `selected`. Links carry a `/url:` child property. — [Playwright aria snapshots](https://playwright.dev/docs/aria-snapshots)
- `toMatchAriaSnapshot` matches a *template* against the live tree. "You can perform partial matches on nodes by omitting attributes or accessible names." By default "a template containing the subset of children will be matched". `/children` modes are `contain` (default), `equal` and `deep-equal`. Names, text and `/url` accept regular expressions. Matching is case-sensitive, normalises whitespace and is order-sensitive. "A template is a constraint, not necessarily a complete serialization of the accessibility tree." — [Playwright aria snapshots](https://playwright.dev/docs/aria-snapshots)
- `page.ariaSnapshot` is marked "Added in: v1.59". — [Playwright Page API](https://playwright.dev/docs/api/class-page)
- CDP `Accessibility` is an `experimental domain`. `getFullAXTree(depth?, frameId?)` returns all nodes. `queryAXTree` finds nodes by `accessibleName` and/or `role`. Each `AXNode` has `ignored`, `ignoredReasons`, `role`, `chromeRole`, `name`, `description`, `value`, `properties`, `parentId`, `childIds` and `backendDOMNodeId`. Property names include `level`, `url`, `focusable`, `expanded`, `hasPopup`, `focused`, `disabled` and `hidden`. — [Accessibility.pdl](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/pdl/domains/Accessibility.pdl)
- `display: contents` has historically removed semantics (list, table, button roles) in some browsers. Safari regressions were still documented in 2022. — [Adrian Roselli 2022](https://adrianroselli.com/2022/07/its-mid-2022-and-browsers-mostly-safari-still-break-accessibility-via-display-properties.html)
- Semantic matching with sentence-level embeddings beats word-level matching for pairing GUI elements across different apps. This is relevant when labels differ slightly ("Shop now" vs "Shop Now →"). — [Khalili et al. 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC11636732)

### Inferences
- **What AX comparison catches well (per section):** missing or extra headings and wrong heading level ("h2 'Our Story' is h3 in Liquid"); button/link label differences; link target differences; missing alt text; nav menu items missing or reordered; form fields missing (label, type, required); landmark changes (no `navigation`/`contentinfo`).
- **What it misses:** fonts, colours, spacing, sizes, image crop, column count, animation. So it complements Q1/Q2 and does not replace them.
- **Do not use `toMatchAriaSnapshot` as React-template vs Liquid-page directly.** Order-sensitivity and exact names will flood it with failures. Parse both YAMLs (or both CDP trees) into node lists per matched section. Align them with the same matcher as Q1 (role equal + name similarity). Then diff attributes (`level`, `/url`, `expanded`).
- **URL normalisation is mandatory:** React routes (`/about`) map to Shopify routes (`/pages/about`, `/collections/...`, `/products/...`). Keep a route-mapping table, and compare normalised targets, not raw hrefs.
- **Join key:** CDP AX `backendDOMNodeId` ↔ DOMSnapshot `backendNodeId` gives one record per element with role + name + box + computed style. This record is the best unit for matching interactive elements across the two DOMs.
- Using `getByRole(role, {name})` locators in both sites is itself a parity test. If a locator resolves in React but not in Liquid, that is an actionable finding.

### Gaps
- I found no published study that uses accessibility-tree diffs for clone/migration QA specifically.
- The Playwright version that first added `toMatchAriaSnapshot` / `locator.ariaSnapshot()` is not confirmed on the pages I read (only `page.ariaSnapshot` v1.59 is confirmed). From memory it was v1.49 (late 2024), but this is unverified.
- Whether current headless Chromium still drops semantics for any element type under `display: contents` was not confirmed for 2026.

---

## Q5. Responsive and dynamic content: several viewports; freezing animations, lazy images, carousels, scroll reveals, font loading; deterministic capture recipes

### Takeaway
Playwright has the main levers: `reducedMotion: 'reduce'`, screenshot `animations: 'disabled'`, an injected stylesheet, `page.clock`, and `document.fonts.ready`. But `animations: 'disabled'` acts only at screenshot time and only on CSS/Web Animations. A style/box capture must therefore force the final state itself: scroll through the page to fire lazy loads and reveals, then force reveal classes to their end state, then capture. Compare at a fixed viewport list, and sample between breakpoints, as ReDeCheck does.

### Cited Findings
- Screenshot `animations: "disabled"`: "finite animations are fast-forwarded to completion, so they'll fire `transitionend` event"; "infinite animations are canceled to initial state, and then played over after the screenshot." Default is `"allow"`. A `-default-disabled` variant (used by `toHaveScreenshot`) defaults to `"disabled"`. — [Playwright params.md (docs source)](https://raw.githubusercontent.com/microsoft/playwright/main/docs/src/api/params.md)
- The option covers CSS animations, CSS transitions and Web Animations only. Script-driven motion can continue. — [Playwright screenshot animation guides, third-party](https://qaskills.sh/blog/playwright-screenshot-animation-caret-disable) (snippet-level; consistent with the official param text above)
- Screenshot `style`: "Text of the stylesheet to apply while making the screenshot. This stylesheet pierces the Shadow DOM and applies to the inner frames." `caret: "hide"` hides the text caret. `mask` takes locators to mask. `scale: "css"` gives one pixel per CSS pixel. — [Playwright params.md](https://raw.githubusercontent.com/microsoft/playwright/main/docs/src/api/params.md)
- `reducedMotion` "Emulates 'prefers-reduced-motion' media feature, supported values are 'reduce', 'no-preference'" (context option, and `page.emulateMedia` since v1.12). `colorScheme` and `forcedColors` are also emulatable. — [Playwright params.md](https://raw.githubusercontent.com/microsoft/playwright/main/docs/src/api/params.md); [Playwright Page API](https://playwright.dev/docs/api/class-page)
- `page.clock` "overrides native global classes and functions related to time". This includes `Date`, `setTimeout`/`setInterval`, `requestAnimationFrame`, `requestIdleCallback`, `performance` and `Event.timeStamp`. `install` "MUST occur before any other clock related calls". `pauseAt`, `runFor` and `fastForward` control time. `setFixedTime` fixes only `Date`. — [Playwright Clock docs](https://playwright.dev/docs/clock)
- `document.fonts.ready` resolves "once the document has completed loading fonts, layout operations are completed, and no further font loads are needed." — [MDN FontFaceSet.ready](https://developer.mozilla.org/en-US/docs/Web/API/FontFaceSet/ready)
- XBIDetective takes 5 screenshots one second apart and overlays them to separate dynamic regions (carousels, video, live content) from static ones. Without dynamic-element detection, accuracy dropped from 77% to 73% (thinking model). Dynamic pictures, backgrounds and placeholder text were common false positives. Pop-ups caused 24–31 false negatives. — [XBIDetective](https://arxiv.org/html/2512.15804v1)
- An earlier pixel-diff localiser (Mahajan & Halfond 2015) needed developers to mark dynamic regions by hand. — [XBIDetective related work](https://arxiv.org/html/2512.15804v1)
- ReDeCheck checks layout consistency across a *range* of viewport widths, not just a few fixed ones. — [Walsh 2017](https://www.cs.allegheny.edu/sites/gkapfham/research/papers/Walsh2017)
- Migration teams compare new vs legacy sites at all configured viewports (BackstopJS). — [rtCamp](https://rtcamp.com/?p=199874) (snippet-level)

### Inferences
- **Deterministic capture recipe (same for both sites, per viewport):**
  1. New context per site with the same `viewport`, `deviceScaleFactor: 1`, `reducedMotion: 'reduce'`, `colorScheme: 'light'`, locale and timezone.
  2. Install `page.clock` before navigation if the pages use timed carousels or counters. Otherwise skip it, because frozen timers can block lazy loaders that use `setTimeout`.
  3. `goto` → wait for `load`, then `await document.fonts.ready`.
  4. Scroll to the bottom in viewport-height steps, with a short wait at each step. This fires lazy images and IntersectionObserver reveals. Then scroll back to the top.
  5. Wait until all `img` are `complete` and have `naturalWidth > 0` (or time out and record "image failed" as a finding).
  6. Force the end state: inject CSS such as `*,*::before,*::after{animation:none!important;transition:none!important}`. Add per-theme overrides for reveal classes (for example `.rv`, `[data-aos]`, `.reveal` → `opacity:1;transform:none`). Optionally call `document.getAnimations().forEach(a => a.finish())`.
  7. Carousels: record slide count and the first slide only. Detect them by repeated same-size siblings inside an `overflow: hidden` track, or by a `role="region"` / `aria-roledescription="carousel"`.
  8. Close or remove pop-ups and cookie banners before capture (Shopify apps such as Klaviyo inject them), so they do not appear as "extra section".
  9. Capture DOMSnapshot + AX tree, then the screenshot.
- **Viewports:** use a fixed set (for example 390, 768, 1024, 1440). For layout-flip bugs, also sample a few widths just below and above each site's breakpoints. The React (Tailwind) and Liquid breakpoints often differ, and that is where clones diverge.
- `reducedMotion: 'reduce'` only helps if the site honours `prefers-reduced-motion`. Many React sites using Framer Motion do, and many Liquid copies do not. So step 6 is still required. The difference in honouring it is itself a possible parity finding.

### Gaps
- I found no primary-source, end-to-end "deterministic capture" guide from Playwright beyond per-option docs. The recipe above is assembled from the cited options.
- I did not verify current Framer Motion or Shopify Dawn behaviour under `prefers-reduced-motion` in this research.

---

## Q6. Behaviour / interaction equivalence: clicks, hovers, menus, modals, forms across two implementations (state-diff, record-and-replay)

### Takeaway
The research model is "crawl each implementation into a state-flow graph, then check trace equivalence" (CrossT on Crawljax, 2011, older). It matched events by element descriptors and found far fewer false positives than raw DOM diffs. For two *different* implementations, the descriptor must change from tag/XPath to role + accessible name + section. GUI test-migration research (mostly Android) shows that semantic label matching is the key step. A light version fits our check: enumerate interactive elements per matched section, act on each in both sites, and diff the resulting state, not the DOM.

### Cited Findings
- CrossT (Mesbah & Prasad, ICSE 2011, older) treats cross-browser testing as a "functional consistency check". It crawls each browser with Crawljax into a finite-state model. It then (1) checks **trace equivalence** of the two state graphs as a graph isomorphism from the start state, matching edges by event type + element descriptor below an edit-distance threshold, and (2) compares each matched screen pair at DOM level. — [Mesbah & Prasad ICSE 2011](https://people.ece.ubc.ca/amesbah/resources/papers/icse11.pdf)
- Results vs a plain XMLUnit diff ("XDiff"): on the CNN subject, CrossT flagged 41% of screen pairs with 12% false positives and 42 DOM mismatches per pair. XDiff flagged 100% with 55% false positives and 737 mismatches per pair. On Organizer: 23% / 33% / 8 vs 100% / 84% / 102. Crawl depth was 3. — [Mesbah & Prasad ICSE 2011, Table 3](https://people.ece.ubc.ca/amesbah/resources/papers/icse11.pdf)
- The CrossT report showed the transition path to each mismatched screen, plus both DOM trees with differences highlighted and screenshots. — [Mesbah & Prasad ICSE 2011](https://people.ece.ubc.ca/amesbah/resources/papers/icse11.pdf)
- Crawljax infers a state-flow graph of UI states and event-based transitions (onclick, onmouseover). It was extended for cross-browser, regression and CSS-usage testing. — [ICSE 2011 programme page](https://2011.icse-conferences.org/content/automated-cross-browser-compatibility-testing.html); [Mesbah TWEB paper](https://people.ece.ubc.ca/amesbah/resources/papers/tweb-final.pdf) (snippet-level)
- Navigation-model analysis struggles with state-change triggers, unreachable states and interactive elements. — [XBIDetective](https://arxiv.org/html/2512.15804v1)
- GUI test reuse: semantic matching has four components (corpus, embeddings, event-descriptor extractor, matching algorithm). Sentence-level embeddings do better than word-level ones. The paper proposes SemFinder. — [Khalili et al. 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC11636732)
- CraftDroid (ASE 2019) transfers tests between apps with similar features by NLP matching of widget text. MACdroid (2024) uses abstraction then concretisation. Both are Android. — [CraftDroid](https://www.ics.uci.edu/~seal/projects/craftdroid/2019_ASE.pdf); [MACdroid, arXiv 2409.05028](https://arxiv.org/pdf/2409.05028) (snippet-level)
- Semter (FSE 2023) repairs broken *web* test locators semantically. It is the closest web-side work, but it does not migrate tests between two web apps. — [search summary of Semter](https://unpaywall.org/10.1145%2F3611643.3616324) (snippet-level)
- A "visual parity screenshot gate" pattern notes that screenshots cannot describe behavioural differences, so visual parity alone does not cover behaviour. — [sysdesign-wiki pattern](https://sysdesign-wiki.pages.dev/patterns/visual-parity-screenshot-gate/) (snippet-level)
- CDP `NodeTreeSnapshot` exposes per-node "clickability", which helps list candidate interactive elements in one call. — [DOMSnapshot.pdl](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/pdl/domains/DOMSnapshot.pdl)

### Inferences
- **Lightweight behaviour diff (CrossT idea, adapted to different DOMs):**
  1. Per matched section, list interactive elements in both sites: AX role in {link, button, menuitem, tab, combobox, textbox, checkbox} plus CDP-clickable nodes. Key = (section, role, normalised name).
  2. Pair them with the Q1 matcher. Report unpaired ones directly ("'Add to cart' button missing in section 3").
  3. For each pair, run the same action in a fresh page state (click, hover, focus+Enter, open/close menu). Record a **state signature**: final URL after route normalisation; new dialog (`role=dialog`/`alertdialog`) and its heading; `aria-expanded` changes; elements that became visible (new AX nodes or boxes); focus target; scroll position change (anchor links); network requests by category (cart add, form post, navigation).
  4. Diff the signatures. Report per element, for example: "Section 2 › 'Menu' button: React opens a dialog with 6 links; Liquid toggles nothing".
- **Hover:** read computed styles of the element before and after `hover()` (colour, background, transform, text-decoration, box-shadow). Diff the *delta* in each site, not the absolute values.
- **Forms:** compare field set (label, type, required, autocomplete) and submit outcome category. Do not submit real forms on live Shopify stores. Shopify contact forms can need a captcha and create real records, so stop at validation, or use a dev store.
- **Record-and-replay** with recorded selectors does not transfer between React and Liquid. Replay with role + name locators (`getByRole`) instead. When the replay fails on Liquid, that failure is a parity finding.
- Keep depth at 1 (one action from the loaded page) for a fast QA pass. Deeper crawls (menus → sub-pages) explode in cost, as the CrossT study limited depth to 3 on small apps.

### Gaps
- I found no tool or paper that migrates or compares interaction behaviour between two *different web implementations* of one design. The evidence is Android test migration and same-app cross-browser work.
- I did not verify how robust semantic label matching is on e-commerce UI text specifically (short labels like "Shop", "Menu", "+").

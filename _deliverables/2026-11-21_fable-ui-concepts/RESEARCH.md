# Research before the design

Date: 21 Nov 2026. I searched the web first, then designed.

How I read: I ran the searches below and read the result summaries. I opened two pages in full (marked "opened").
Two three.js manual pages returned a 404 error, so I did not read them.

## 1. What is everywhere now (so the variants avoid it)

Search: "UI design trends 2026 overused styles bento glassmorphism what comes next spatial interfaces".

- [18 UI design trends for 2026 (daisyUI)](https://trends.daisyui.com/ui-design-trends-2026/)
- [8 UI Design Trends in 2026 (Wavespace)](https://www.wavespace.agency/blog/ui-design-trends)
- [UI & UX Trends That Will Shape 2026 (ABP)](https://abp.io/community/articles/UI-UX-Trends-That-Will-Shape-2026-bx4c2kow)
- [Five UI/UX Patterns Quietly Defining 2026 (dev.to)](https://dev.to/teriann_boisvert_5a7ad677/five-uiux-patterns-quietly-defining-2026-and-the-products-already-shipping-them-1mal)
- [12 Product Design Trends for 2026 (UX Pilot)](https://uxpilot.ai/blogs/product-design-trends)

What I took:
- Frosted glass, bento grids and soft "clean SaaS" cards are still the default look. The brief bans them, and these lists confirm why.
- A bento layout "only works when block sizes carry meaning". I used the same test for 3D: a 3D object earns its place only when its shape carries data.
- "Spatial design" on a flat screen means depth and position that explain structure. It does not mean decoration.

## 2. The 3D tools

Searches: "three.js r183 release notes WebGPURenderer TSL changes".

- [three.js r183 write-up (Cinevva, opened)](https://app.cinevva.com/news/2026-03-18-threejs-r183-render-pipeline)
- [three.js forum, WebGPU renderer topics (opened)](https://discourse.threejs.org/tag/webgpu-renderer/1686)
- [three.js releases](https://www.github.com/mrdoob/three.js/releases)
- [three.js manual: WebGPURenderer](https://threejs.org/manual/en/webgpurenderer) (404 for me; not read)

What I took:
- r183 renames `PostProcessing` to `RenderPipeline`, adds a written TSL spec, and deprecates `Clock`. The variants do not use `Clock`.
- In r183, `MeshLambertMaterial` and `MeshPhongMaterial` take light from `scene.environment`. The variants use this for soft studio light with no image file.
- A forum report (Oct 2026) says `WebGPURenderer` in r183 is about 2× slower on the CPU and 5–10× slower on the first frame than `WebGLRenderer` for scenes with many meshes. This PC is low on memory, so light scenes matter more than the newest renderer.
- **Limit I found:** `vendor/three/` holds only the WebGL build. It has no `three.webgpu.js` and no `three.tsl.js`, and the brief forbids downloads. So the variants run on `WebGLRenderer`. They use standard materials only (no custom shader code), so a later move to `WebGPURenderer` needs no rewrite.

## 3. Real notations that show "how close is the copy?" and "where is the work?"

I looked for working notations from other trades. Each one became one variant.

**Print registration** (variant 1). Search: "print registration marks colour bar overprint misregistration proofing explained".
- [Printing registration (Wikipedia)](https://en.wikipedia.org/wiki/Printing_registration)
- [Printer's marks (PrintNinja)](https://printninja.com/printers-marks/)
- [The colour bar (4OVER4)](https://v2.4over4.com/guide/what-is-a-cmyk-color-calibration-bar)

Idea taken: separate plates must land on top of each other. When they do not, colour fringes show at the edges. Vibeport's match has three parts, so each build is three plates, and sharpness shows the match.

**Railway signalling panels** (variant 2). Search: "railway signalling control panel track diagram mimic panel route setting".
- [Signalling control (Wikipedia)](https://www.Wikipedia.org/wiki/Signalbox)
- [Network Rail safety glossary: panel](https://safety.networkrail.co.uk/?p=2907)
- [Rail Engineer on panels and route lights](https://www.railengineer.co.uk/?p=24559)

Idea taken: the controls sit on the track diagram itself. A set route shows as a row of white lights. Track occupation shows where each train is. Vibeport's check-and-fix loop becomes a real loop on the line, and a build that needs you is a train held at a signal.

**Weaving drafts** (variant 3). Search: "weaving draft notation threading tie-up treadling drawdown explained".
- [Learn to read a multi-shaft draft (Handwoven)](https://handwovenmagazine.com/learn-to-read-a-simple-multi-shaft-draft/)
- [What is a weaving draft (Schacht)](https://schachtspindle.com/blogs/faqs/what-is-a-weaving-draft-and-how-do-i-use-it)
- [How to read a weaving draft (Gist Yarn)](https://www.gistyarn.com/blogs/how-to-weave/how-to-read-a-weaving-draft)

Idea taken: a draft has four parts in an L shape: threading on top, treadling at the side, the tie-up in the corner, the drawdown (the cloth) in the middle. Pages become the long threads, sections become the passes across, and a difference becomes a flaw at its exact place in the cloth.

**Pop-up paper engineering** (variant 4). Search: "pop-up book paper engineering mechanisms V-fold parallel fold box layer explained".
- [How to make a pop-up book with engineering (Science Friday)](https://sciencefriday.com/educational-resources/pop-up-book-engineering/)
- [Multi-style paper pop-up designs (NUS paper)](https://www.comp.nus.edu.sg/~lowkl/publications/multistyle_popup_eg2014.pdf)
- [Physics of paper engineering (Georgia Tech)](https://paper.gatech.edu/index.php/kinetic-joy/physics-paper-engineering)

Idea taken: in a parallel fold every piece stays parallel to the pages, so a row of cards can stand up out of one fold. The app becomes one folded strip, and a build raises one standing card per page.

**Stringline charts** (variant 5). Search: "Marey graphical train schedule time-distance diagram".
- [Charles Ibry (Wikipedia)](https://en.wikipedia.org/wiki/Charles_Ibry)
- [Marey's Trains (Bostock)](https://gist.github.com/mbostock/5544008)
- [Survey of string charts (TU Graz)](https://courses.isds.tugraz.at/ivis/surveys/ss2025/ivis-ss2025-g3-survey-string-charts.pdf)

Idea taken: one line per train on a time axis shows a whole railway at a glance. One string per build shows who reached the goal, who is still climbing and who stopped.

## 4. An app that stays open for an hour

Search: "calm technology principles peripheral attention glanceable ambient display".
- [Calm technology (Wikipedia)](https://en.wikipedia.org/wiki/Calm_technology)
- [Principles of calm technology (O'Reilly, Amber Case)](https://oreilly.com/content/principles-calm-technology-we-are-not-bad-at-technology-technology-is-bad-at-us)

What I took: keep information at the edge of attention and move it to the centre only when it needs you. In every variant the 3D stands still until the data changes. In variant 4 the folded panels at the sides are that edge.

## 5. Rules I set from the research

1. Every 3D object shows build data: pages, sections, the three parts of the match, rounds, or time.
2. The 3D moves only when the data changes. It pauses off screen and when the window is hidden.
3. Every picture has plain words and numbers next to it. Nobody has to learn the notation to use the app.
4. Each variant takes one notation from one trade. No variant mixes two.

# Vibeport: five interface concepts

Five different ideas for the Vibeport desktop app. Each one is a working prototype. All five use the same sample
data: four builds, and one of them (Lumen Candles) runs live.

## How to view

```
cd C:\patrick_workspace\SHOPIFY_APP\themebot-desktop\_deliverables\2026-11-21_fable-ui-concepts
node serve.mjs
```

Then open http://127.0.0.1:5301/ and pick a variant. Stop the server with Ctrl+C when you finish.

- The Lumen Candles build runs for about two minutes, then finishes. Reload the page to see it again.
- Each variant has a small **Demo states** menu. It shows the states that need special conditions: the first-run start
  screen, the intro, "server unreachable", an empty Home, a stuck build, the four kinds of toast.
- Each variant has the **Dark mode** switch. The choice is saved on this computer.
- Add `?freeze=1` to a variant's address to hold the simulation still.

## The five variants

### 1. Register (`v1/`)

**Idea.** A build is done when the copy lines up with the original. Printers call this register. Vibeport's match has
three parts (every section is there, same words, buttons and menus work the same), so every build is three plates.
Where the plates line up, the mark is sharp and dark. Where they do not, you see coloured fringes. Sharpness is the match.

**3D.** The proofing bed: a base sheet for one page of your website, and three see-through plates above it, one for
each part of the match. Each plate sits off its true place by as much as its score is short. A section that is not
written is a hole in the plates. Why: you see at once which part is off, and on which section.

**From the research.** Print registration marks, the colour bar on the sheet edge (the left navigation rail), and
overprint: three inks print black where they meet. In dark mode the same three colours add up to white instead.

### 2. Mainline (`v2/`)

**Idea.** Every build runs the same line: your website, prepare, build, check and fix, done, your Shopify store. It is
drawn like a railway signalling panel. The check-and-fix loop is a real loop in the track, and each trip round it is
one round. A build that needs you is a train held at a red signal, and its button sits at that signal.

**3D.** The yard model: one build's line as a small model. The train has one wagon per page and one crate per section.
A crate is solid when its section is written. The train moves along the line as the build moves. Why: it shows how
much of each page is built, and where the build is, in one object.

**From the research.** On signalling panels the controls sit on the track diagram, a set route shows as a row of white
lights, and track occupation shows where each train is.

### 3. Loom (`v3/`)

**Idea.** The theme is woven from the website. The pages are the long threads and each section is one pass across.
Woven cloth is what is written. Bare threads are what is still to write. A flaw in the cloth sits at the exact page
and section where the copy differs from your website, so you see where a problem is without reading a list.

**3D.** The loom: real threads, one band per page. Stitches appear when a section is written, and a shuttle crosses
the cloth. A difference is a loose stitch in a clashing colour at its place. Why: progress and problems share one
picture, and each has an exact position.

**From the research.** The weaving draft. Its four parts sit in an L shape: threading on top (the pages), treadling at
the side (the rounds), the tie-up in the corner (how the match is counted), and the drawdown in the middle (the cloth).
The build detail uses that layout.

### 4. Fold (`v4/`)

**Idea.** The whole app is one folded strip of card. The panel you work on lies flat. The other panels stand folded
at its sides and still show their headline ("2 need you", "1 building"), so you know what happens next door. Each
area has its own card colour.

**3D.** The pop-up: opening a build raises a paper model of the site out of the fold. There is one standing card per
page and one band per section. A section that is not written is a cut-out window. A difference carries a small flag.
Why: you see the size of the site, what exists and what is missing, as one object you can turn.

**From the research.** Paper engineering: in a parallel fold every piece stays parallel to the pages, so a row of
cards can rise from one fold. Calm technology: keep information at the edge of attention until it needs you. The
folded panels are that edge.

### 5. Stringline (`v5/`)

**Idea.** Time runs left to right, and every build is a string that climbs toward its goal line. One look shows who
reached the goal, who is still climbing, and who stopped. Each build keeps one colour everywhere in the app.

**3D.** The climb: the same chart as a model. Each build is a ribbon in its own lane, and the goal is a see-through
plane. A ribbon that rises through the plane is done. In the build detail, three thinner ribbons show the three parts
of the match. Why: strings never hide each other, and you see which part holds a build back.

**From the research.** The railway time-distance chart (stringline or Marey chart, first drawn by Charles Ibry in the
1840s): one line per train shows a whole railway at a glance.

## What the variants share, and what they do not

They share **content and behaviour**, in `shared/`:

- `data.js`: the sample data and the copy.
- `core.js`: the state, the live simulation, the actions, the routes and the keyboard rules.
- `vm.js`: the words and numbers for each main screen, as plain objects.
- `blocks.js`: plain HTML for the long forms (settings, the new-build steps, the AI engine panel). It has no classes and no CSS.
- `pics.js`: stand-in pictures of the customers' websites, drawn in code. No image files.
- `stage.js`: the three.js set-up and its pause rules. `game.js`: the mini-game logic.

They share **no CSS, no layout, no colours, no fonts and no 3D scene**. Each variant has its own `index.html`,
`app.css`, `app.js`, `scene.js` and `models.js`.

Each variant builds its own 3D models in code (`models.js`). `node _qa/make-glb.mjs vN` saves them as `.glb` files in
`vN/models/`, and the variant loads them from there.

## How it was made

I did the research, chose the five ideas, wrote the shared kit and wrote one design spec per variant (`_qa/specs/`).
Five builder agents then built one variant each from its spec, in parallel. No builder saw another variant.
Each builder looked at all the screenshots of its own variant and fixed what it found. I then reviewed the main
screens of every variant at full size (Home, Builds, the build detail) and the contact sheets of the other screens,
fixed five bugs in the shared kit that the builders reported, and ran every check again.

## What was checked

- `node _qa/shoot.mjs vN`: 46 screenshots per variant and a console check. All five end with "no console errors".
- `node _qa/livepass.mjs`: the full live run, fast-forwarded. In all five variants Lumen Candles goes from
  "Fixing differences" (78%) through two more checks (89%, 93%) to "Done", with a clean console.
- `node _qa/smoke.mjs`: every shared block in every state, with a clean console.
- The keyboard pass in `shoot.mjs`: Tab reaches the controls on Home in every variant.

The scripts start the server and one headless Chrome by themselves, and close both.
Screenshots: `shots/v1/` … `shots/v5/`, at 1440×900. `home-1280.png` and `builds-1280.png` are at 1280×800.
Contact sheets: `_qa/out/vN-sheet-*.png`.

## What does not work yet, and what was not checked

**All variants**

- **No WebGPU and no TSL.** `vendor/three/` holds only the WebGL build of three.js r183, and downloads were not
  allowed. The 3D runs on `WebGLRenderer`. The scenes use standard materials only, so a move to `WebGPURenderer`
  needs the two missing files and a small change in `shared/stage.js`.
- **Checked in headless Chrome only.** Nobody watched the motion on a real screen. The fold, the gliding plates, the
  shuttle and the moving train were checked by their end states and by a clean console, not as video.
- **Mouse hover on 3D objects was not tested** (the wagon tip in Mainline, the band tip in Fold, drag-to-turn in
  Stringline). The same information is on buttons next to each canvas, and those were checked.
- **Links do not leave the app.** "Open store", "Storefront", "Admin" and "Themes" show a toast. The video dialog
  shows its "not rendered yet" text, because there is no video file. Terminal, Browser and the mini-game are simple.
- **Build-detail tabs sit below the first screen** at 900 px high in Mainline, Loom and Stringline. You scroll to
  them. Register and Fold scroll to the tab content when you pick a tab.
- **Model names.** Settings → Speed shows "Opus / Sonnet / Haiku", as the screen inventory lists them. The words
  "Claude" and "Anthropic" appear only in the AI engine panel lists.
- **Light.** Register, Mainline and Loom use simple sky and sun lights. The soft studio light from three.js printed a
  shader note in the console on Windows, so they do not use it.

**Per variant**

- **Register:** the section names beside the proofing bed show only on the large bed. On Home they are words under
  the bed. On the Home table the store address sits under the build name at 1440 px and below.
- **Mainline:** at 1280×800, Home shows only the top of the yard model before you scroll.
- **Loom:** only differences that belong to one section show as flaws in the cloth. The others are counted in the
  page header. At 1280×800 the Home loom needs a small scroll.
- **Fold:** the pop-up on Home is small (about 330×180 px). The large pop-up is in the build detail. The text on the
  folded spines is a little slanted.
- **Stringline:** in the Tilted view on Home, one name label can cover another build's end marker. The tip for a
  single check point works with the mouse only; keyboard focus on a string shows all its rounds. Toasts cover the
  bottom left of the page while they show.

## Switches for testing

- `?freeze=1`: hold the simulation still. `?nosplash=1`: skip the intro.
- `?nogl=1` (variants 1 to 4) and `?no3d=1` (variant 5): show the 2D picture that replaces the 3D when WebGL is missing.

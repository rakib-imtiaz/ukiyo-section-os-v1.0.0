# Build panel: three layout proposals (2026-11-29)

You said the build panel "looks so old age and not friendly". These are three different layouts to choose from. Nothing here is in the app yet. Pick one (or mix parts), and Claude builds it next.

- Each layout is shown in the five states you asked for: **copying**, **checking**, **fixing**, **finished**, **stopped at the budget**.
- Each state is shown at desktop width (1440) and phone width (390). No page scrolls sideways at 390.
- The numbers are from the real Hearth and Wick test build (6 pages, $10 budget, check round 1 at 9 of 16 pages). The two page pictures are the check's real capture of the About page.
- File names: `<layout>-<state>-<width>.png`, for example `B-checking-1440.png`.
- To see them live: run `npm run hosted:dev` and open `/panel-lab.html?layout=A&state=copying` on the web app's address. It is a dev-only page and is not part of the app build.

## A · Guided story (`A-*.png`)

One calm column, read from top to bottom.

- A "Now" card leads: a 5-step tracker (Copy the site → Build the pages → Check the match → Fix differences → Make the zip), one plain sentence, one bar and "About 9 min left" with "12 min so far" next to it.
- Under it, the match (only after a score) and the cost, side by side.
- Then the tabs. They appear only when they have something. Under them, Live code next to "What happened" in plain words.
- **Good for:** owners who want to glance and leave. It is closest to today's panel, so it is the smallest change.
- **Weak spot:** on a phone the step tracker becomes a long list.

## B · Split desk (`B-*.png`)

A left rail that is always there, and one big area that changes with the stage.

- The rail holds the steps, the page list (with ticks, then match per page), and the cost.
- The big area shows what matters now. While it copies, it shows the code being written. While it checks or fixes, it shows your website and the theme side by side. When it is finished, it shows the download.
- **Good for:** following the build closely. You always see where each page is.
- **Weak spot:** the most work to build. On a phone the rail moves above the big area, so the page gets long.

## C · Feed (`C-*.png`)

A strip of four numbers stays on top: Time, Spent, Match, Pages. Under it, a feed of short updates from the AI engine, newest first. Choices appear as cards in the feed.

- The "Now" card is first (it has a blue outline). Then the choices, for example the budget stop with its two options, or "Still different" with Show me / Fix this / It's fine. Then the history.
- **Good for:** phones, and owners who like a chat-style log. The four numbers answer "how long, how much, how close" at once.
- **Weak spot:** Compare and Live code get less room. Long builds make a long feed.

## Round 2 (owner picked B, then asked for something friendlier and more interactive)

Two new layouts, both grown from B. They are **clickable**: open the lab and try them (see "Try them live" below). The screenshots are `D-*.png` and `E-*.png`.

### D · Cockpit (`D-*.png`)

B's rail and big area, but everything reacts to a click.

- **Step spine on top:** click any step. A done step shows what happened in it, a future step says what it will do, and "Back to live" returns to now.
- **Page rail:** each page has a small bar, one block per section, that fills as sections are written. A yellow badge shows how many differences are open. Click a page and the big area shows only that page. The arrow keys move between pages.
- **Compare with a slider:** drag the line across your website and the theme, or switch to side by side.
- **Differences act in place:** **Show me** dims the picture and frames the spot. **It's fine** hides it, with Undo. **Fix this** queues it, and a dark bar says "2 differences waiting · about $0.70 · Fix now".
- **Live numbers:** the time left counts down every second, and the credits tick up while the AI engine works ("LIVE" tag). A dashed mark on the credits bar shows the forecast.
- Extra shots: `D-fixing-showme-1440.png`, `D-fixing-actions-1440.png`, `D-fixing-viewstep1-1440.png`, `D-checking-slider-1440.png`.

### E · Studio (`E-*.png`)

One card per page, like a design tool's page grid.

- **Status strip:** the sentence of what happens now, a 5-part bar, and four numbers: Time, Credits, Match (a ring), Overall.
- **Page cards:** a page still to do is a dashed outline. The page being written shows its sections filling in. A built page shows its picture, and after the check a match ring (green from 92%, blue from 75%, amber below). Cards with open differences show "2 to look at".
- **Click a card:** a side sheet opens (a bottom sheet on phones) with tabs: Compare (slider), Sections, Still different, Code. Escape closes it.
- **What happened:** one line at the bottom with the newest update. Click it to see all of them.
- Extra shots: `E-fixing-sheet-1440.png`, `E-fixing-sheet-390.png`, `E-copying-sheet-1440.png`.

### Which one?

- **D** is the closest to B: same rail, but you can drive it. Best for owners who watch the build.
- **E** reads at a glance and looks the most "pro tool". Best when a site has many pages. It needs real page pictures for every page, which the check already takes.
- Parts mix well: for example E's status strip on top of D.

### Try them live

1. Run `npm run hosted:dev` (or `npx vite --port 5199`).
2. Open `/panel-lab.html` on that address.
3. Use the dark toolbar to switch layout (A to E) and state. **Play** walks through the five states every 6 seconds.

Sample pictures: every page uses the same About screenshot. "The theme" side of the slider uses the old wrong capture (Shopify's home page), so the slider shows a big difference on purpose.

## The same in all three

- The match is hidden until there is a score. The 92% goal is a dashed marker labelled "Goal 92%", never a second number.
- Cost shows credits ("Spent $2.40 of $10.00 credits") and the AI engine's own cost, a forecast once pages are done, and an amber warning at 80% with "Raise budget".
- A budget stop says so in plain words, with two choices: raise the budget and carry on, or keep what is built.
- Differences are plain sentences, grouped by page, each with Show me / Fix this / It's fine.

## Already fixed in today's panel (not waiting for the layout choice)

Screenshots of the real panel in the local demo: `real-*.png`.

- Counters count real work (page steps, the build's own page notes, templates found by address); the page-not-found page no longer counts.
- The time box shows "About N min left" that only counts down; "so far" is the small second line.
- Live code folders open and close on click, and stay as you left them.
- Card text: "Checking round 1 of 5" (was "Iteration 1/5 — running checking comparison").
- Escape closes only the ⋯ menu. The menu now has: open your website, preview the draft theme (store builds), download the theme zip (when it exists), copy the build link.
- Raw server errors (`ENOENT … theme.zip`) show as plain words.
- Builds: a build you stopped counts under "Stopped", not "Finished".
- Tabs appear only with content; Differences is now "Still different" with Show me / Fix this / It's fine and a "Developer view" for the raw list.
- The match meter is hidden until there is a score; the check shows its stage and counts when the server sends them.
- Live cost meter and the budget-stop box with two choices.

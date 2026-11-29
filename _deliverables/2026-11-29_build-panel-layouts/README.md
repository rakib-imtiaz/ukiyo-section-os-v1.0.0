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

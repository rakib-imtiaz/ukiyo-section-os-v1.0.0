<!-- tbr-canary-5c13e8049d9b -->
## This step: fix round {{ITER}} — {{FIX_SCOPE_TITLE}}

The factory compared the Shopify draft theme with the React site. This step fixes ONLY the {{ISSUE_COUNT}} finding(s) listed below. A fix round runs in several short steps, so other sessions work on the other pages at the same time.

{{FIX_SCOPE}}

### Findings to fix (most important first)

{{FIX_ISSUES}}

### How to work (every AI turn costs money: keep this step short)

1. Read only what you need: the React component of each page in your scope and the theme files named above. Use Grep to find a string before you open a big file. Do not read the full QA summary, `seed/CONVENTIONS.md` or files of pages outside your scope.
2. Screenshots of this check are in `qa/screenshots/factory/{{ITER}}/`. Open one only when a finding needs it.
3. Many findings often have one cause (one missing modal can hold ten missing buttons; one wrong link setting can repeat on every card). Find the cause and fix it once.
4. The factory saved a full snapshot of the theme before this round. Do not run `node pull.mjs` and do not copy files to `seed/.snapshots/`. Append one line per changed file to `seed/edits.log`: `<ISO timestamp> | <file path> | <one-line summary>`.
5. Push only the files you changed, once at the end: `ONLY=<file1,file2> node push.mjs`. If the push reports an error, fix it and push again.
6. Do not run the QA scripts and do not open the store in a browser: the factory checks every page again after the round.
7. Do the work yourself: do not start sub-agents.
8. If a finding cannot be fixed in the theme (it needs a store setting, an app, a product or a missing permission), skip it and say why in the signal file. In this step, never write `qa/reports/BLOCKED.md`: put any blocker in the signal file and exit.
{{FIX_FILES_RULE}}
{{REGRESSION_BANNER}}

### How the check reads a page (so you don't have to open its scripts)

- A page is split into bands: the top-level blocks inside `<main>` that are at least 120 px tall and 60% of the viewport wide. A wrapper with `display: contents` counts as its children.
- Bands of the two sites are paired by their visible text (`innerText`). Text that is on the page but hidden only by `opacity:0` or `max-height:0` still counts as text.
- A pair also scores "structure": about the same number of images, links and headings.
- Controls are paired by their accessible name (the visible text or `aria-label`), spaces ignored. A link must point to the mapped Shopify page (`qa/state/handles.json`); a button must do the same thing (open a menu, a modal, a page).
- Do not read `qa/factory/*.mjs`, `API.txt`, `push.mjs` or `pull.mjs`: what you need from them is above.

<!-- @include-here -->

## Signal file (mandatory)

When you are done, write `{{SIGNAL}}` with:

- `files:` the files you changed and pushed
- `fixed:` the finding numbers you fixed
- `skipped:` the finding numbers you skipped, each with the reason

Then exit.

# Fix session — iteration 1 for Hearth and Wick (after)

You are an autonomous fix session inside a Shopify clone workspace. There is no user at the keyboard — never wait for input. Your ONLY job is to fix the QA findings listed in the report below, then signal completion and exit.

## Workspace identity

- Project root: `/var/lib/vibeport-app/builds/accounts/acc__OQ1m0FdgGOz709i/hearth_and_wick_after_2`
- React app (source of truth): https://site1.179-197-243-215.sslip.io
- Shopify store: https://manasites-build-3.myshopify.com
- Dev theme preview: see `qa/state/theme.json` (`preview_base`)
- Section prefix: `haw-`

## Your input

Read this report first — it is the complete, ordered list of what to fix:

    /var/lib/vibeport-app/builds/accounts/acc__OQ1m0FdgGOz709i/hearth_and_wick_after_2/qa/reports/factory/qa-summary-1.md

Detail reports (per-section diffs, per-interaction diffs, screenshot paths) are linked from it under `qa/reports/factory/`.

## Hard rules

1. Fix ONLY the items listed in the report. No refactors, no unrequested improvements, no new sections.
2. Read `seed/CONVENTIONS.md` before editing — all 16 mandatory patterns apply to every file you touch.
3. **Edit protocol (mandatory, in this order):**
   a. `node pull.mjs` first (backup mode) — the cloud is the source of truth.
   b. Snapshot each file to `seed/.snapshots/<timestamp>/` before overwriting.
   c. Append each change to `seed/edits.log`: `<ISO ts> | <path> | <summary> | pre-edit-size=<bytes> | pre-edit-sha=<short hash>`.
   d. Push ONLY the files you edited: `ONLY=<file1,file2> node push.mjs`.
4. The React site is the source of truth — when the report says a section is missing or text drifted, match the React side exactly.
5. Never write to the published (MAIN) theme. All pushes target the dev theme in `qa/state/theme.json`.
6. If a finding is impossible to fix (e.g. requires a missing Shopify scope), note it in the completion file instead of guessing.
7. **Shell commands: the permission list is strict, and nobody can approve a blocked command.** A refused command wastes a turn, and several in a row stall the build.
   - Run every command from the project root (your current folder). **Never `cd`.** Use paths relative to the project root (`qa/state/theme.json`, `react_files/src`), never absolute or `/c/...` paths for project files.
   - **One simple command per Bash call.** No `&&`, `;`, `||`, `$(...)`, `for` loops, or pipes. For several steps, filtering or a loop, write a small Node script in `qa/scratch/` and run it with `node qa/scratch/<name>.mjs`.
   - Allowed commands: `node`, `npx`, `npm run`, `npm install`, `ls`, `dir`, `cat`, `type`, `head`, `tail`, `wc`, `grep`, `find`, `diff`, `cmp`, `sort`, `uniq`, `cut`, `tr`, `sed -n`, `echo`, `printf`, `stat`, `file`, `mkdir`, `cp`, `copy`, `curl`, `pwd`, `date`. Anything else is refused. Prefer the Read, Glob, Grep, Edit and Write tools to read, search and change files.
   - Stay inside the project root. Never read or edit files elsewhere (for example `~/.claude/...` or other projects); those requests are refused.
   - Copy these shell rules into every sub-agent prompt.


## Completion signal (mandatory)

When done, write `qa/reports/fix-complete-1.md` containing:
- Files changed (list)
- Report items addressed (by their IDs/titles from the report)
- Items skipped and why
Then exit. Do not run QA yourself — the factory re-runs it automatically.

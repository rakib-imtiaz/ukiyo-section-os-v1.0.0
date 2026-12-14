# Overnight batch, 2026-12-13: what was done

Everything below is **local only**: nothing is committed, deployed or released. Each item is ticked in
`TODO.md` with its details, tests and picture folder.

## Why Axiom stopped ("BLOCKED: verify-services")

- The test store `v7qtng-ms` asks visitors for a password, and the build had none saved. Every page check saw the password page.
- This PC has no Playwright Chromium, so the page checks could not start a browser.
- The build page showed the AI's raw `# BLOCKED` text instead of a password field.

**Fixed (ships in desktop 1.0.13):**

- A locked store needs its password before a build starts.
- The build page shows a "Store password" field with "Save and resume".
- The page checks use the installed Chrome, then Edge.
- Build sessions no longer load this computer's own MCP connectors.

**To finish Axiom:** install 1.0.13, type the store password in the new field, press Save and resume.

## Store safety (the deep dive)

- **Live theme:**
  - The push script refuses the live theme.
  - A build never reuses a theme by name.
  - Fix / Retry / Resume refuse a build whose theme went live.
  - No recipe swaps themes live.
  - No test write lands on the live theme.
- **The owner's content:** the recipe only ADDS to a store.
  - It never changes or deletes the owner's products, pages, collections, blog posts or policies.
  - It lists what it added in the final report.
- **Permissions:** 4 write permissions the builds never use are gone from the setup guide.
- **Found later the same night:** the old "Test with a tiny edit" button wrote to the live theme. It is removed, and the server writes nothing for it.
- **Sweep:** every other store write in the server code is guarded, or it targets Manasites' own build stores.

## Build lifecycle

- A build store is freed only after the export.
- A database blip no longer stops the queue.
- AI sessions left over from a crash are stopped at the next start.
- A Stop during start-up stays a stop.
- Two builds on one store wait for each other.
- An unhealthy build store is tried again every 10 minutes.
- Delete waits for the run to stop.
- PC sleep no longer counts toward step limits.
- A signed-out AI engine program says so.

## Screens (web app and desktop app)

- **Side bar:**
  - one account menu;
  - Stores in the side bar (the Connections page is gone);
  - the fold button sits inside the side bar;
  - a version line with "Check for updates" (desktop).
- **Phone top bar:** it fits at 390 px.
- **Settings:** one topic at a time, with presets and a closed "Fine-tune".
- **AI engine page:** no pop-up. It has a status card, engine, sign-in and keys, models, budget, and a per-day usage chart.
- **Builds:** simple build cards. The build page's "…" items are buttons.
- **New build wizard:**
  - the website picture is kept on Back / Next;
  - the keys guide shows one step at a time;
  - Review & start is redesigned;
  - "Change" no longer shakes the page;
  - a locked store's error shows next to the password box.
- **Desktop app:**
  - copy buttons really copy;
  - the app asks before it installs an update (Update now / Later).
- **Match score:** a 0.999 match no longer shows as "100%".

## Checks

- `tsc`: clean.
- Every changed area's own tests pass (about 30 files, 0 failures).
- The engine browser tests now pass on this PC (19 of 19; 13 failed before).
- Every screen was checked by eye at 390 to 1920 px (2560 for Review & start), in light and dark, with huge and empty values, and with Calm on.
- Pictures are in this folder: `build-page/`, `rail/`, `settings-engine/`, `wizard/`, `update-window/`.
- **Not run:** the full test suite. The system stopped it after 1 file because the PC ran low on memory. For that reason, **the web app was not deployed**.

## What waits for you

1. **Full test run:** run it with the PC idle (close Chrome tabs and the demo first). Then Claude can deploy the web app (standing permission, DB backup first).
2. **Desktop 1.0.13:** say "deploy". Before the release, check `desktop/release-notes.md` (the 3 "What's new" lines).
3. **Cloud deploy:** your OK. The recipe's store-content rule and "no live swap" reach web builds only after it.
4. **Decisions:**
   - the 4 video questions for the keys guide;
   - one build per store across installs (a Cloud change);
   - keep the Mac's "download first, then ask"?
5. **Commit:** about 154 files are uncommitted. The repo is public. A secret scan found only fake test values.
6. **Chrome:** two stray tabs from a UI agent may still be open in your Chrome (one blank, one dead harness page). Please close them.
7. **Demo:** the demo ports (8797 / 5187 / 8810) were already closed when this session checked. The installed app (8798) was not touched.

<!-- Plan by a Fable planning agent, 2026-12-09, for the owner's request "Chat on the build page" (TODO.md). Not built: waits for the owner's OK on section 7. -->

# Build chat redesign plan (Chat tab on the build page)

I read `CLAUDE.md`, the Kimi screenshot, `BuildChat.tsx`, `build-chat.css`, `chatTypes.ts`, all of `server/factory/chat.ts`, `chat-billing.ts`, `build-stores.ts`, `LiveCode.tsx`, `useFillHeight.ts`, `JobDetail.tsx` (page mode), `build-panel.css`, the chat tests, the Compare plan and the 2026-12-07 build chat report. I did not edit any file. I did not run anything in Chrome.

**Eight facts from the code that shape this plan**

- **The preview cannot be a live page on the web.** Shopify refuses to load a store inside another site's frame. Our own server also blocks it (`server/index.ts` sends `frame-src https://www.youtube-nocookie.com` only). The 12-07 report already decided this: the web preview is a picture.
- **A build has one draft theme.** Kimi gives each version its own website link. Here, versions are states of the same theme. Only the current version has a real link.
- **Undo works on the newest change only** (`undoChange`: "Undo the newer change first"). But every change already has its own snapshot (`snapDir`). So a rollback to an older version needs no new storage format.
- **A failed apply can still be charged.** In `runApply`, `settle(..., Boolean(failure && engineUsd === 0))` runs before the upload. If the upload fails, or a file is broken, the files are put back but the AI cost stays charged. The header of `chat-billing.ts` says such runs are waived. The code does not do that.
- **That charge is not shown.** `PlanCard` shows `planCost` only. `applyCost` of a failed apply is in the data but never on screen.
- **"· phone" is a label only.** The composer shows it, but `api.chatAsk` sends no screen size. The AI engine is not told.
- **Chat spend is separate from the build's budget** (`chatLedgerKey`, holds from free credits). The cost card in the side menu does not include it.
- **Two tests pin today's strings and layout:** `tests/build-chat-ui.test.tsx` and "fits the chat on screen" in `tests/build-panel-layout.test.ts`.

The chat is web-only today (`visibleTabs({ chat: hosted })`). This plan is for the web app. The desktop look follows later (own TODO item).

---

## 1. Verdict per Kimi feature

| Kimi feature | Verdict | In Manasites |
|---|---|---|
| Chat left, preview right | Keep | Chat 360 to 440 px, preview gets the rest |
| Short replies, bullets | Keep | Plan steps are the bullets (real data) |
| Bold numbers | Adapt | Bold only measured numbers: match, cost |
| Owner's grey bubbles, right | Keep | Exists; keep the part chip ("Home · Hero") |
| One-line "what it changed" row | Keep | From the plan's steps and files; live while running |
| Version card, V tag | Adapt | Name = plan summary, tag V2, V3… |
| "Website" + link on each card | Adapt | Link on the current version only, store builds only |
| Rollback (older versions) | Keep | Phase 2 (server). Free |
| Preview (newest version) | Adapt | "View": shows that version's picture and files |
| "All files" card | Adapt | "Theme files": View (code) and Download theme zip |
| Read aloud | Drop | No use here |
| Copy | Keep | Copies the reply text |
| Retry | Adapt | "Ask again": puts the request back in the box. Sends nothing (a plan costs credits) |
| Share | Drop | "Copy build link" is in the header menu already |
| Thumbs up / down | Drop | Nothing reads it. Later: "This result was wrong" |
| "Ask anything…" | Adapt | "Ask for a change…". The chat plans theme changes only |
| `+` attach | Adapt | `+` adds what the server takes today: a part of the page, a difference from the last check |
| Picture attach | Drop for now | The server takes text only |
| AI engine choice | Drop | Plan and apply use one fixed engine. No real choice |
| Mic | Drop | No backing |
| Round send button | Keep | Ink in light, lime in dark (`--cl-action`) |
| Desktop / phone switch | Keep | Exists |
| Code switch | Adapt | Code view reuses Live code, embedded |
| Page name | Keep | It is the page picker |
| Edit | Adapt | This is "click a part to point at it". It exists |
| Publish | Drop as a button | Links only: "Open draft theme", "Themes in Shopify", "Download theme zip". The current theme stays live until the owner publishes in Shopify |
| Menu (…) | Keep | Real items only |
| Full screen | Keep | "Focus", same as the Compare plan |
| Close preview | Drop for now | The Chat / Page switch covers narrow screens |
| Chat list, new chat | Drop | One chat per build. The header shows the version and the chat cost |

**What makes it ours, not a copy:** one flat frame with a 1 px line, no avatars, no shadows. Each version card has a **match line** ("3 of 4 parts → 4 of 4, words 91% → 93%") from the automatic page check. Kimi has nothing like it. Lime marks "now" only: the current version, the live row, the part being changed.

---

## 2. Versions and rollback

**How today's data maps (Phase 1, no server change)**

| Today's data | In the new chat |
|---|---|
| The theme before any chat change | Card "V1 · As built" at the top |
| `changes[id]`, `undoOf` empty, `applied` | Version card V2, V3… The newest is "Current" |
| Same, `reverted` | Same card, grey, "Undone". Keeps its number |
| `changes[id]`, status `undo` | One quiet row. No number |
| `proposals[id].summary` | The card's name |
| `change.check` | The match line |
| `planCost` + `change.cost` | The cost on the card |
| `snapshots/<changeId>/` | What a rollback restores |

- Numbers never change and are never used again. After a rollback to V3, the next change is V6.
- Phase 1 derives the number by order of `at`. Phase 2 stores it (`n`).
- `state.messages` keeps 200 messages, but `state.changes` keeps all. So a **History** list (button "V5 ▾" in the chat header) shows every version, also when its messages are gone.

**What "Roll back to V3" means**

- V4 and V5 are undone, newest first, in one step. Their cards stay in the chat, grey. They stay charged.
- The theme files are then exactly as they were after V3. Files a later version created are removed.
- The changed files go to the draft theme once. Then one free page check runs.
- "Roll back to V1" removes all chat changes.
- It restores theme files the chat changed. It does not restore store data or edits made in Shopify's theme editor. The confirm text says so.
- In Phase 1 the owner can already go back step by step: Undo on the newest, again and again.

**Server and data changes (minimal, all in `server/factory/chat.ts`)**

- No database migration. No Cloud change. The state stays `chat.json` with `v: 1`. New fields are optional.
- `ChatChange.n` (version number) and `ChatState.seq`. Old files get numbers by order on read.
- `rollbackTo(job, changeId | 'base')`. It reuses `claim`, `buildBlocked`, `uploadProblem`, `borrowSlot`, `restoreSnapshot`, `uploadToDraft`, `deleteFromDraft`, `startCheck`.
- `undoChange` stays and calls the same core with one change. Its messages and errors stay, so today's tests pass.
- The rollback record is today's `undo` record plus `undid: string[]` and `backTo`.
- Before any file is touched, the rollback saves the current files to its own snapshot. This gives three things:
  - **"Undo rollback"** (free), while it is the newest action and no file changed after it.
  - If the upload to the draft theme fails, everything goes back (as apply does today: "half a change on the store is worse than none").
  - After a server restart, `recover()` puts the files back (as it does for a cut-off apply).
- The view gets one new field: the oldest version that can still be a target, and why. The walk uses the same sha check as Undo today. A fix round or a rebuild changes files outside the chat; older versions then show a lock: "The build changed these files later."
- Routes: `POST /jobs/:id/chat/versions/:id/rollback` and `POST /jobs/:id/chat/rollbacks/:id/undo`. Add both to `HOSTED_ROUTES`.

**Cost rules**

- Undo, Roll back and Undo rollback are free. No AI call, no credit hold. The button says "Free".
- All checks run before a file is touched: build idle, a build slot (theme zip builds), files unchanged. A refusal changes nothing.
- The UI never offers a rollback the server would refuse for a known reason (the lock above).
- A plan stays charged when the owner cancels it (decided 12-07).
- **Proposed fix, needs the owner's OK (money):** settle the apply after the upload, and waive every apply that ends "failed". Then nothing is charged for a change that was not applied. The AI call still shows on the Usage page.
- Until then, the card must tell the truth: "Not applied. The files were put back. Charged $0.41" or "Not charged", from `applyCost`.

---

## 3. Preview pane

**What it can show for real**

| Build | In the pane | Real link out |
|---|---|---|
| Store build | Pictures from the last check, or from the check after a change | "Open draft theme" (new tab), "Themes in Shopify" |
| Theme zip build | The same pictures | None. A build store is never shown. "Download theme zip" instead |

- After each change the server already takes a new desktop and phone picture of that page (`runPageCheck`, `qa/screenshots/chat/<tag>/`). The pane swaps to it when the check ends.
- The caption says where each picture is from: "From check round 2" or "After V5 · 10:44". It also says "draft theme · not live".
- Only the page of the request gets a new picture. A header change leaves the other pages' pictures old. The caption's time shows that. Phase 2 can add "Refresh picture" (a free page check on request).
- **Theme zip builds:** a change, an undo and a rollback each borrow a build slot (`borrowSlot`). If none is free, the plan is kept and nothing is charged (`BUSY_SLOTS`). When the slot goes back, a new theme zip is saved. The "Theme files" card shows the zip's real time, and warns when the zip is older than the newest version.

**Bar (44 px), left to right:** page picker (name + match %), Desktop / Phone, Page / Code, then at the right: Open draft theme (store builds), `…` menu, Focus.

**Views**

- **Page, current:** the picture with the click areas for parts (today's `PageShot`). Drop the three fake browser dots; keep one caption line.
- **Page, an older version:** its own picture (path from `change.check.tag` and the route). A line on top: "You are looking at V3. Current is V5." with "Back to current" and "Roll back to V3". No click areas. If it has no picture: a plain line and its file list.
- **Code:** `LiveCode` with a new `embedded` prop (no heading, no `useFillHeight`, fills the pane). For a chosen version, its files are listed first. The content is the file as it is now; the label says so. A real before / after diff needs a server route: later.
- **Phone screens:** open on the Phone picture. A 1440 px capture at 358 px is unreadable (same rule as the Compare plan).

---

## 4. Layout and px budget

**Decisions**

- **Fold the build menu on Chat**, same as the Compare plan: a 64 px strip with small labels. One rule for both tabs: `.bpage-grid:is([data-tab='compare'], [data-tab='chat'])`.
- **Hide on Chat:** the cost card in the side menu (it does not include chat spend) and the "Match with your website" bar. Hide the bar with CSS, do not remove it: `CheckPanel` must keep running, because it finds the draft theme id for the preview link. A test also slices that block.
- **One frame.** Chat and preview share one border with a 1 px divider. No gap.
- **Chat width:** `clamp(360px, 30cqw, 440px)`. The preview takes the rest, with the picture edge to edge.
- **Height:** `useFillHeight(boxRef, { min: 340, gap: 16 })`. The page's bottom padding becomes 16 px on Chat (80 px today would leave the box short).
- **Under 840 px of workspace:** one pane at a time, with the Chat / Page switch (exists).
- **Focus:** `position: fixed; inset: 0; z-index: 45` on `.bc`. Button and Esc. Key F only when no field has focus.
- Keep the 1680 px page cap (Compare plan, point 7).

**Width (px), app rail folded.** Content = window − 68 − 64, at most 1616. Workspace = content − 80.

| Window | Chat | Preview today | Preview new | New, rail open | Focus |
|---|---|---|---|---|---|
| 1280 | 360 | ~444 | 707 | 535 | 895 |
| 1440 | 368 | ~604 | 859 | 695 | 1007 |
| 1650 | 431 | ~814 | 1006 | 885 | 1209 |
| 1920 | 440 | ~912 | 1095 | 1095 | 1479 |

- In Focus at 1920 the picture stops at its own 1440 px.

**Height of the chat box (px).** The box starts about 229 px from the top (theme zip build) or 269 px (store build). These two numbers are from the Compare plan; measure them in Chrome.

| Window height | Theme zip | Store build | Focus |
|---|---|---|---|
| 600 | 355 | 340 (page scrolls a little) | 600 |
| 780 | 535 | 495 | 780 |
| 950 | 705 | 665 | 950 |
| 1300 | 1055 | 1015 | 1300 |

**Desktop sketch (1650)**

```
+----+------------------------------------------------------------------------------------+
|rail| <- All builds   Store build                                                         |
| 68 | Hearth and Wick            Match 91% ---------o| goal 92%      [Rebuild] [...]     |
|    |------------------------------------------------------------------------------------|
|    | +----+ +-----------------------------+--------------------------------------------+ |
|    | | Ov | | Chat  [V5 v]     Chat $2.10 | [o Home 93% v] [Desk|Phone] [Page|Code] ^ ... [] |
|    | |>Ch | |-----------------------------|--------------------------------------------| |
|    | | Co | |        [Home · Hero]        | my-store.myshopify.com · draft theme · not live |
|    | | Lc | |        Make the heading     |                          After V5 · 10:44  | |
|    | +----+ |        smaller on phones    | +----------------------------------------+ | |
|    |  64px  | o Heading 48 px -> 36 px …  | |                                        | | |
|    |        | The heading is smaller.     | |          picture, 1006 px wide         | | |
|    |        | +-------------------------+ | |      scrolls inside the pane           | | |
|    |        | | Smaller heading [V5] Current| |    click a part to point at it        | | |
|    |        | | Home · 1 file · $0.60 · 10:44| |                                       | | |
|    |        | | Match 3 of 4 -> 4 of 4 [Undo]| |                                       | | |
|    |        | +-------------------------+ | |                                        | | |
|    |        | [copy] [ask again]          | |                                        | | |
|    |        |-----------------------------| |                                        | | |
|    |        | [Home] [Hero x]             | |                                        | | |
|    |        | Ask for a change…           | |                                        | | |
|    |        | [+]  A plan costs at most $0.75 (^)| +------------------------------------+ | |
|    |        +-----------------------------+--------------------------------------------+ |
+----+------------------------------------------------------------------------------------+
```

**Phone (390 px)**

- The build menu stays a row. The bar and the cost card are hidden on Chat.
- One pane, 358 px wide. The Chat / Page switch sits in the chat header.
- Composer: `+`, the box (1 to 6 rows), the round button. Chips wrap above the box.
- Preview bar: row 1 the page picker, full width. Row 2: Desktop / Phone, Page / Code, `…`.
- History opens as a bottom sheet (max 75% of the height).
- Box height: `calc(100dvh − the app's top bar − the menu row)`, at least 440 px. Tune it in Chrome at 390 × 844. No Focus button on phones.

**Layout-only preview for Chrome (optional, not run).** Open a build on the Chat tab and paste this in the console. It shows the strip, the one frame, the widths and the height. It does not show the new thread, cards or composer.

```js
(() => {
  const css = `@media (min-width: 961px) {
  .glass-page:has(.bc) { padding-bottom: 16px !important; }
  .bpage-grid:has(.bc) { grid-template-columns: 64px minmax(0, 1fr) !important; gap: 16px !important; }
  .bpage-grid:has(.bc) .bpage-side > .cm { display: none !important; }
  .bpage-grid:has(.bc) .bpage-nav__item { flex-direction: column; justify-content: center; gap: 2px; padding: 0; font-size: 10px; line-height: 12px; }
  .bpage-main:has(.bc) > .jd-bar { display: none !important; }
  .bc { grid-template-columns: clamp(360px, 30cqw, 440px) minmax(0, 1fr) !important; gap: 0 !important; height: var(--bcx-h, calc(100dvh - 245px)) !important; min-height: 340px !important; border: 1px solid var(--border); border-radius: 12px; overflow: hidden; }
  .bc-chat, .bc-page, .bc-frame { border: 0 !important; border-radius: 0 !important; }
  .bc-page { border-left: 1px solid var(--border) !important; }
  .bc-page__bar { border-radius: 0 !important; }
  .bc-stage { padding: 0 !important; }
}`;
  const tag = document.getElementById('bcx') || Object.assign(document.createElement('style'), { id: 'bcx' });
  tag.textContent = css; document.head.append(tag);
  const fit = () => {
    const box = document.querySelector('.bc'), main = document.querySelector('.glass-main');
    if (!box || !main) return;
    const top = box.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
    document.documentElement.style.setProperty('--bcx-h', Math.max(340, Math.floor(main.clientHeight - top - 16)) + 'px');
  };
  addEventListener('resize', fit); setInterval(fit, 400); fit();
})();
```

---

## 5. Interaction details

**Message types**

| Type | Data | Look |
|---|---|---|
| Owner text | `messages`, role user | Grey bubble, right. Part chip above |
| Work row | `running.activity`, or the plan's steps | One quiet line. Lime dot while live. Click opens steps and files |
| AI reply | `messages`, role ai | Plain text. Small "AI engine" label. Copy and Ask again under it |
| Plan card | proposal `proposed` | Summary, bullets, files (folded), warnings, cost, buttons |
| Plan line | other proposal states | One quiet line with the state and the cost |
| Question | proposal `question` | AI text with a "Question" tag |
| Version card | change `applied` / `reverted` | Name, V tag, sub-line, match line, buttons |
| Rollback row | change `undo` | Centred quiet line. "Undo rollback" in Phase 2 |
| Theme files card | once, after the newest version | View, Download |

- **Plan card:** "Plan · nothing changed yet". Buttons: **Apply change**, "Change the plan", "Cancel". Cost line stays: "about $0.36 · at most $3.00".
- **Plan line states:** Applied → V3. Cancelled. Replaced by a newer request. Old plan (ask again). Not applied (with "Charged $x" or "Not charged").
- **Version card buttons:** newest: "Current" mark + **Undo**. Older: **Roll back to V3** (Phase 2; a lock with the reason when it cannot). All: click the card to view it. "See the code" opens the Code view.
- **Match line states:** "Checking the page…" (live). Done: before → after in bold. Skipped or failed: the server's note. Upload problem: the amber line.
- **Running:** planning ("nothing changes yet"), applying, checking, rolling back. The work row shows the last activity line. The part being changed glows lime on the picture (exists).
- **One request at a time:** the box stays open for typing. The send button is off, and a line above says why (`view.blocked`). Apply, Undo and Roll back are off too. There is no Stop button: nothing on the server stops a chat run today.
- **Open plan + new request:** the hint says "A new request replaces the open plan." (true today: it becomes "Replaced by a newer request").
- **Rollback confirm** (`ConfirmDialog`): "Roll back to V3? V4 and V5 will be undone. They stay charged. Free. Theme files only."
- **Empty state:** no art. "Ask for a change to this theme." Three short steps. Up to 3 chips "From the last check" (real differences). The V1 card.
- **`+` menu:** "Point at a part of the page" and the differences from the last check. This replaces the fixed strip above the box.
- **Composer chips:** the page ("Home") and the part ("Hero ×"). Show "phone" only when it is sent to the server (Phase 2).
- **Credits text:** "A plan costs at most $0.75. Nothing changes until you press Apply." Owner: "Owner account: no credits are used." Header: "Chat $2.10" = plan + apply costs of this chat (real numbers).
- **Errors:** send or apply refused → the server's text in a line above the box, plus a toast. No credits → the same line with the Add credits button (`AddCreditsPrompt`). Load failed → a line with Retry. No build slot → the server's text; the plan stays open.
- **Demo:** the note "Demo: changes stay in the build's files…" stays.
- **Keys:** Enter sends, Shift+Enter is a new line, Esc leaves Focus.
- **Motion:** new rows fade in 160 ms; the live dot pulses. Both stop with reduced motion and with Calm (the global `:root[data-motion='off'] *` rule covers CSS; JS scrolls check `motionOff()`).
- **Access:** the thread is `role="log"`. Every icon button has a name. Lime never carries text without ink text.

---

## 6. Implementation, file by file

### Phase 1: UI only (no server change)

- `src/factory/JobDetail.tsx`
  - Add `data-tab={shownTab}` on `.bpage-grid` (shared with the Compare plan; whoever builds first adds it).
  - Pass to `BuildChat`: `previewUrl` (`shopifyPreviewUrl(job, themeId)`, store builds only), `zip` (the ready export), `onThemes`, `download`.
  - Keep the literal `<div className="jd-bar">` block with `<CostMeter` and `<CheckPanel`.
- `src/factory/build-panel.css`
  - The 64 px strip rule for `[data-tab='chat']`, the cost card and `.jd-bar` hidden, bottom padding 16 px. Inside `@media (min-width: 961px)`.
  - Keep the pinned line `.mm-jd .bc { height: clamp(460px, …) }`. Add `.mm-jd.is-page .bc { min-height: 340px; }` after it.
- `src/factory/BuildChat.tsx`: becomes the container (load, poll, state, layout, Focus).
  - Add `useFillHeight`. Keep the `--bc-top` effect (the Sheet uses it, and a test pins it).
  - State: `shown` (current or a version id), `view` (page / code), `focus`.
- New `src/factory/chat/versions.ts` (pure): `versionsOf(view)`, `shotOf(change, screen)`, `chatTotal(view)`. `shotOf` must build the same folder name as the server's `shotFolder`.
- New `src/factory/chat/Thread.tsx`: bubbles, work row, plan card and line, version card, rollback row, files card, reply actions.
- New `src/factory/chat/Composer.tsx`: chips, `+` menu, growing box, hint, round button (`aria-label="Plan it"`).
- New `src/factory/chat/PreviewPane.tsx`: bar, `PageShot` (moved), version view, Code view.
- New `src/factory/chat/History.tsx`: the version list.
- `src/factory/LiveCode.tsx`: add `embedded?: boolean` and `open?: string`. When embedded, pass a ref that is never attached to `useFillHeight`.
- `src/factory/build-chat.css`: rewrite with the same `.bc-` prefix and the same tokens (`--card`, `--border`, `--muted`, `--cl-signal`, `--cl-action`). Container rule at 839 px. Check `.lc-window` inside the pane in the clean look: no shadow.
- `src/factory/api.ts`: optional: let `request` keep the error's `status` and `code`, so "no credits" is found without reading the text.
- Docs: `docs/UI_CONTEXT.md` (Chat section), a new picture in `docs/ui-context/`, `TODO.md`, `docs/PROJECT-LOG.md`.

### Phase 2: server

- `server/factory/chat.ts`
  - 2a. `n` and `seq`; numbers for old states on read.
  - 2b. `rollbackTo`, the shared core, the rollback's own snapshot, `undoRollback`, the `recover()` branch, the "oldest target" field in `chatView`.
  - 2c. (needs the owner's OK) settle the apply after the upload; waive failed applies.
  - 2d. `ChatRequest.screen`; one line in `requestLines`.
  - 2e. (optional) "Refresh picture": a free page check for one route.
  - 2f. (optional, later) before / after text of a version's files, with the build's redaction.
- `server/factory/routes.ts`: the two new routes, in `HOSTED_ROUTES` too. Same `chatError` handling.
- `src/factory/chatTypes.ts`, `src/factory/api.ts` (`chatRollback`, `chatUndoRollback`), `chat/versions.ts` (use the server's `n` and lock), `Thread.tsx` and `History.tsx` (Roll back, Undo rollback, the confirm).
- Deploy: web app only (`--app`), database backup first. No Cloud deploy. No migration.

### Tests

- `tests/build-chat-ui.test.tsx`: keep most pinned strings on purpose ("Home · Hero", "3 of 4 parts, words 91%", "Applying", "(new)", "Question", "Undone", "Demo:", "A plan costs at most $0.75", "Plan · nothing changed yet", the cost line, "Apply change", "From check round 2"). Add: "V1", "As built", "V2", "Current", the Theme files card, no Undo while a run is going, no "Claude", no "Kimi".
- `tests/build-panel-layout.test.ts`, "fits the chat on screen": stays green (both pinned lines are kept).
- New `tests/chat-versions.test.ts`: numbers (an undone version keeps its number; an undo record gets none), the current mark, the name fallback, the chat total, `shotOf` against the server's folder names.
- New `tests/chat-layout.test.ts` (source checks): `data-tab` on the grid; the Chat strip rule; `useFillHeight` in `BuildChat.tsx`; reduced-motion lines; no `Mic`, `ThumbsUp`, `ThumbsDown`, `Volume2`, `Share2` imports; no "Publish" button text.
- `tests/build-chat.test.ts` (Phase 2), new cases:
  - Rollback over two changes: files equal the older state, each file uploaded once, no new AI usage line, no ledger change.
  - Rollback to `base`.
  - Refused when a file changed outside the chat: 409, files and states untouched, `chatBusy` false.
  - A failed upload puts everything back.
  - Undo rollback brings the versions back.
  - Numbers stay stable; an old `chat.json` without `n` still gets numbers.
  - The view marks the oldest possible target.
  - 2c: an apply whose upload fails settles with waive (mock `chat-billing`).
- `tests/theme-export.test.ts` (it tests `hostedRouteAllowed`): the two new routes are allowed.
- Then `npx tsc --noEmit`, `npx vitest run`, and Chrome at 1280, 1440, 1650, 1920 and 390, light and dark, Calm on, with `MANASITES_CHAT_FAKE_AI=1` in the local demo.

**Order with the Compare plan:** both touch `JobDetail.tsx` and `build-panel.css`. Build one after the other, not at the same time. The tree has open work in `JobDetail.tsx`, `chat.ts` and `build-panel.css` now.

---

## 7. Questions for the owner

1. **Rollback rule.** "Roll back to V3" undoes V4 and V5 in one step. They stay in the chat (grey) and stay charged. It is free, and "Undo rollback" brings them back while nothing else changed. V1 is the theme as built.
   **Recommended: yes.**

2. **Money: failed applies.** Today an apply that fails after the AI engine worked (upload failed, broken file, cost limit) is still charged, and the chat does not show that charge. Change it so a change that was not applied is never charged? Manasites then pays that AI cost. A cancelled plan stays charged.
   **Recommended: yes, and show "Not charged" on the card.**

3. **Layout.** On Chat: fold the build menu to the 64 px strip (as in the Compare plan), hide the cost card and the Match bar, and add a Focus button (not remembered, like Compare).
   **Recommended: yes.** The preview grows from about 444 to 707 px at 1280.

4. **Dropped features.** Mic, read aloud, share, thumbs, AI engine choice, picture attach and a Publish button have no real backing today. Drop them all now?
   **Recommended: yes.** Build picture attach first if you want one later (it needs an upload route, file checks and engine support).

**Also know**

- The preview is a picture, not a clickable page. A new picture comes when the page check ends, which can take a minute or more. Store builds get "Open draft theme" for the real page.
- Versions cover chat changes only. A fix round or a rebuild locks older versions.
- On theme zip builds every change and every rollback needs a free build slot.

### Critical Files for Implementation
- C:\patrick_workspace\SHOPIFY_APP\themebot-desktop\src\factory\BuildChat.tsx
- C:\patrick_workspace\SHOPIFY_APP\themebot-desktop\src\factory\build-chat.css
- C:\patrick_workspace\SHOPIFY_APP\themebot-desktop\server\factory\chat.ts
- C:\patrick_workspace\SHOPIFY_APP\themebot-desktop\src\factory\JobDetail.tsx
- C:\patrick_workspace\SHOPIFY_APP\themebot-desktop\tests\build-chat-ui.test.tsx

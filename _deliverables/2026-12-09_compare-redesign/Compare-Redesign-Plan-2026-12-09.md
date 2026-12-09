<!-- Plan by a Fable planning agent, 2026-12-09, for the owner's Compare note ("isnt looknig overwheloing?? ... 40% scren blovcked"). Not built yet: waits for the owner's OK on section 6. -->

# Compare redesign plan (Compare + "Still different")

I read the four screenshots, the code and the two TODO proposals. I did not edit any file. I did not run the prototype: it is written against the real DOM, so check it in Chrome.

Three facts from the code change the earlier proposals:

- **"Fix this" is not a single fix today.** It calls the same `api.fix(job.id, 1)` as "Fix what's left" (`JobDetail.tsx` `onFix`, `WhatsDifferent.tsx`). The server route `POST /jobs/:id/fix` reads only `rounds` (`server/factory/routes.ts`). So 33 "Fix this" buttons all start one round on everything.
- **The web app has no fix cost number.** `CheckPanel.tsx` skips the usage fetch when hosted. A button like "Fix 12 · about $1.10" would have no real data on the web.
- **The working tree is changing right now.** Someone added `src/factory/useFillHeight.ts`, a sticky `.bpage-top` block and moved the header in `JobDetail.tsx`. Build this plan on top of that work. Line numbers move, so I name symbols.

---

## 1. Verdict

**Remove "Still different" as a menu item. Keep its job. Move it into Compare.**

| Thing | Decision | Why |
|---|---|---|
| "Still different" tab | Remove. Menu becomes Overview, Chat, Compare, Live code. | It is the same list Compare already has per page, without the pictures. |
| Its list (all pages, It's fine, Undo, Fix) | Move into a "Still different" panel in Compare. | You judge a difference by looking at it. |
| "Show me" button | Remove. Clicking the row does it. | Saves 33 buttons. |
| "Fix this" per row | Remove for now. One "Fix N open" button in the panel. | It is not a single fix today (see above). |
| "Fix what's left" | Merge with "Fix differences ▾". One fix button, with the rounds menu. | Two buttons did the same thing. |
| Pages column (210 px) | Becomes a picker with ‹ › in the stage toolbar. | Costs zero width. |
| Differences column (290 px) | Becomes the panel. Closed by default. | It was empty and still took 290 px. |
| Build menu (228 px) | On Compare: a 64 px strip, small labels under the icons. | Saves 164 px. |
| Cost card | Hidden on Compare. Stays on the other tabs. | Not needed while comparing. |
| "Match with your website" card | Not shown on Compare. Run check goes to the toolbar, Fix to the panel. | The header ruler already shows 91% and the goal. Saves 92 px of height. |
| Stage height | Reaches the bottom of the window. | Today it stops early and the page scrolls. |

**Where I disagree with the earlier proposals:**

1. **The panel pushes the pictures, it does not cover them.** A panel over the right side hides the draft, which is what you are comparing.
2. **Labels under the icons, not icons only.** A checked build opens on Compare, so a new user would never see the menu words. Rows keep their 38 px height, so nothing moves under the pointer.
3. **Only Run check goes in the toolbar.** Fix lives in the panel, next to the list you fix.
4. **Group the page list by "Needs a look", not by "Products".** The question on this screen is which pages need a look. ‹ › then walk the problem pages first.
5. **No small crop on each row.** Only missing sections have a position (`bandOf` in `match.ts`). A crop on one kind out of eight looks broken.
6. **No cost on fix buttons on the web** until the server can give a real number.
7. **Do not lift the 1680 px page cap on Compare.** At 1920 the header would jump sideways on every tab change.

---

## 2. Layout and px budget

Width budget at 1650, app rail folded:

`68 rail | 32 | 64 menu strip | 16 | stage: 12 | 701 picture | 12 | 701 picture | 12 | 32`

**Width of each picture (px):**

| Window | Today | New | New, app rail open | Panel open (352) | Focus | Focus + panel |
|---|---|---|---|---|---|---|
| 1280 | ~160 | 516 | 430 | one picture, 692 | 622 | 446 |
| 1440 | ~240 | 596 | 510 | 420 | 702 | 526 |
| 1650 | ~345 | 701 | 615 | 525 | 807 | 631 |
| 1920 | ~396 | 750 | 750 | 574 | 942 | 766 |

- Formula: picture = (content − 116) / 2. Content = window − rail − 64, at most 1616.
- Rule: if two pictures would each be under 400 px, the stage shows one at a time with the Original / Draft switch. That code exists already (`solo`).

**Height of the picture box (px), theme zip build:**

| Window height | New | Focus |
|---|---|---|
| 600 (1280×720 laptop) | 259 | 504 |
| 780 (1440×900) | 439 | 684 |
| 950 (1920×1080) | 609 | 854 |
| 1300 (the owner's window) | 959 | 1204 |

- Today at 780 only about 373 px of picture shows without scrolling the page.
- The stage keeps at least 340 px. So there is no page scrollbar down to a window about 590 px tall (about 630 for a store build, whose header has one more row).
- The header does not change between tabs, so nothing jumps up or down.

**Desktop sketch, panel closed:**

```
+----+------------------------------------------------------------------------------------+
|rail| <- All builds   Theme zip build                                                     |
| 68 | Hearth and Wick (Haiku pages test)     Match 91% -------------o| goal 92% [Rebuild][...]
|    | site1... -> theme zip   [Stopped by you] [Theme zip]                                |
|    |------------------------------------------------------------------------------------|
|    | +----+ +--------------------------------------------------------------------------+ |
|    | | Ov | | < [o Product: cedar and smoke  93% v] >  6 of 13                          | |
|    | | Ch | |   [Side by side|Overlay|Differences] [1440|375]                          | |
|    | |>Co | |                         [Run check] [Still different 33] [Focus]         | |
|    | | Lc | | Original (site1...)            (lock)  Shopify draft         [Fit|100%]  | |
|    | +----+ | +----------------------------------+ +----------------------------------+ | |
|    |  64px  | |          picture 701 px          | |          picture 701 px          | | |
|    |        | |     scrolls inside its box       | |     scrolls with the left one    | | |
|    |        | +----------------------------------+ +----------------------------------+ | |
|    |        +--------------------------------------------------------------------------+ |
+----+------------------------------------------------------------------------------------+
   The toolbar is one row at 1280 and wider. The stage ends 16 px above the window edge.
```

**Panel open (1650):**

```
| Original           (lock) Shopify draft [Fit|100%] | Still different  [This page 3|All pages 33] x |
| +-----------------+ +-----------------+            | WORTH FIXING  2                               |
| |     525 px      | |     525 px      |            |  1  The words in "Questions, answered" ...    |
| |                 | |                 |            |  2  A link or button is missing: "Browse ..." |
| |                 | |                 |            |        [It's fine]                            |
| |                 | |                 |            | PROBABLY FINE  1   >                          |
| +-----------------+ +-----------------+            | [Fix 3 open v]  Skips what you marked fine.   |
```

**Phone (390 px):**

- The build menu stays a row (as today). The cost card and Match card are hidden on Compare.
- Toolbar row 1: ‹ [page picker, full width] ›. Row 2: Side by side / Overlay / Differences, full width. Row 3: Original | Draft, the size icons, Still different 33.
- One picture at a time, 370 px wide. Open on Mobile 375 by default on narrow screens: a 1440 capture at 370 px is unreadable.
- The picker and the panel open as bottom sheets (max 75% of the height, list scrolls inside).
- The page scrolls on a phone. No Focus button there.

**Limits:**

- 1 page: ‹ › are hidden and the picker is a plain label.
- 40 pages: the list scrolls in its own box and gets a "Find a page" field (shown above 10 pages).
- 0 differences: the button reads "Nothing left to fix", no badge.
- 30 differences: the panel body scrolls, the Fix button stays at its foot.
- Long names: one line with "…" in the button (max 280 px, full name in the tooltip); two lines in the list.

---

## 3. Interaction details

**Page picker**

- Button: dot, name, match %, caret. Lime dot = under the goal ("needs a look"). Green = at goal. Hollow = not measured.
- ‹ › step through the list and wrap around. A quiet "6 of 13" sits next to them.
- Keys: ← → change page, unless focus is in a field or on the Overlay slider. In the open list: ↑ ↓ move, Enter picks, Esc closes, typing filters.
- Open list (340 px): two groups from real data. "Needs a look (9)" lowest match first, then "At goal (4)", then "Not measured".
- Each row: dot, name, a count of open differences (only if above 0), match %.
- List foot: the Round select (only with more than one round) and the one-line score note.
- Use `pageLabel` from `differences.ts` for names. Today Compare has its own `pageName`, so the same page is "Product fig leaf" in one place and "Product: fig leaf" in another.

**"Still different" panel**

- The toolbar button "Still different" has a lime badge: open differences on all pages. Key D also toggles it. The open/closed state is remembered per browser. Default: closed.
- I keep the name "Still different" so the toolbar does not have two things called "Differences".
- Choosing the Differences mode opens the panel (the boxes need their list).
- Head: a switch "This page 3 | All pages 33", and ×.
- A row is one plain sentence (`plainIssue`). No buttons until you pick it.
- Click a row:
  - This page: it is picked. If it has a box, the stage shows the box and scrolls to it (today's behaviour).
  - All pages: Compare goes to that page first, then picks it. This replaces "Show me".
- The picked row opens in place: the check's own detail lines, and the action "It's fine".
- "It's fine" moves the row to "Marked fine by you (n)" at the bottom, with Undo. A toast says "Fixes skip it" with Undo.
- Foot, always visible: "Fix N open ▾" with the three round choices that exist today. Under it: "One AI engine round works on everything open. It skips what you marked fine."
- "Developer view" is a quiet link at the very bottom. It opens the raw list (`IssuesTab`) in the existing `Sheet`.

**Merging repeats (All pages)**

- Merge key: the issue kind plus the title without numbers. This is `issueKey` without the page part.
- Two or more pages give one line: "A link or button is missing: "Close cart"." with "On 5 pages: Faq, Shop, Home +2" under it. The page names are links.
- "It's fine" on a merged line marks every page in it. The API already takes a list.
- The check already lists header and footer items once ("— on every page", `interaction-verify.mjs`). The repeats left are things like the cart drawer.

**"Worth fixing" or "Probably fine"** — one pure function, `triageOf(issue)`:

| Kind in the code | Group |
|---|---|
| `missing_page`, `missing_section`, `structure_drift` | Worth fixing |
| `interaction_target` (wrong place), `interaction_noop` (does nothing) | Worth fixing |
| `catalog_unseeded` | Worth fixing, with its own hint: add the products, then run the check. The AI engine cannot fix it. |
| `text_drift` under 80% the same | Worth fixing |
| `text_drift` 80% to 89% the same | Probably fine (the check flags everything under 90%) |
| `extra_section` | Probably fine (the theme has more; nothing of yours is missing) |
| `missing_interaction`, a link (detail starts "React link") | Worth fixing |
| `missing_interaction`, a button named open, close, toggle, show, hide, next, previous, expand, collapse… | Probably fine (drawers, pop-ups, sliders: themes do these their own way) |
| `missing_interaction`, any other button ("Add to cart", "Join") | Worth fixing |
| Unknown kind | Worth fixing |

- "Probably fine" is folded. Its head has one line saying why, and "Mark all N as fine".
- The app never marks anything by itself. The rule only sorts.
- `extra_interaction` and `coverage_gap` are not in this list today (they are informational), so they need no rule.

**Focus mode**

- A button at the right end of the toolbar, and key F. Esc leaves.
- The stage covers the whole window: app rail, header and menu. The toolbar stays, with "Exit focus".
- Build it as `position: fixed; inset: 0` on `.mm-cmp`. No ancestor blocks that: `matchmark.css` turns off every backdrop filter in the shell.
- Not remembered. Every visit opens in the normal view.

**Scroll together: yes, and fix how it syncs**

- Today the two pictures sync by ratio. When the draft misses a section, the pages have different heights and the same section drifts apart more and more.
- Change to same-offset sync (both pictures have the same scale).
- Add a small lock on the seam between the pictures. Off: each side scrolls alone, so you can line up a section. On again: it keeps that offset.

**Zoom: two steps only**

- "Fit | 100%" at the right of the caption row. Double-click a picture does the same, at that spot.
- At 100% the two pictures also scroll sideways together.
- Mobile 375 pictures are never scaled up. Show the two phones next to each other in the middle, not one in each half.

**Motion:** nothing here needs animation. If the panel fades in, add it to the reduced-motion list and to `:root[data-motion='off']` in `matchmark.css`.

---

## 4. Prototype for Chrome

Open a build on the Compare tab. Run this in the page (DevTools console, or the Chrome tool's JavaScript). It only adds a style tag and three listeners. It works on the deployed DOM and on the working tree: it does not touch the header.

Keys after injecting: **P** = prototype off / on (before and after). **F** = Focus, **Esc** = leave. **← →** = previous / next page.

```js
(() => {
  const CSS = String.raw`
@media (min-width: 961px) {
  /* 1. Page: the stage ends 16 px above the window edge */
  html:not([data-cmpx="off"]) .glass-page:has(.mm-cmp) { padding-bottom: 16px !important; }

  /* 2. Build menu: a 64 px strip, labels under the icons. Cost card hidden on Compare.
        Icons only instead: set font-size to 0 in the third rule. */
  html:not([data-cmpx="off"]) .bpage-grid:has(.mm-cmp) { grid-template-columns: 64px minmax(0, 1fr) !important; gap: 16px !important; }
  html:not([data-cmpx="off"]) .bpage-grid:has(.mm-cmp) .bpage-side > .cm { display: none !important; }
  html:not([data-cmpx="off"]) .bpage-grid:has(.mm-cmp) .bpage-nav__item { flex-direction: column; justify-content: center; gap: 2px; padding: 0; font-size: 10px; line-height: 12px; }
  html:not([data-cmpx="off"]) .bpage-grid:has(.mm-cmp) .bpage-nav__item .tab-live { position: absolute; top: 5px; right: 8px; margin: 0; }

  /* 3. Match card: only its buttons stay, at the right end of the stage toolbar */
  html:not([data-cmpx="off"]) .bpage-main:has(> .mm-cmp) { position: relative; }
  html:not([data-cmpx="off"]) .bpage-main:has(> .mm-cmp) > .jd-bar { position: absolute !important; z-index: 7; top: 12px !important; right: 12px; border: 0 !important; background: none !important; }
  html:not([data-cmpx="off"]) .bpage-main:has(.mm-cmp__diffs .mm-diffs) > .jd-bar { right: 344px; }
  html:not([data-cmpx="off"]) .bpage-main:has(> .mm-cmp) > .jd-bar::before { display: none !important; }
  html:not([data-cmpx="off"]) .bpage-main:has(> .mm-cmp) > .jd-bar > .mm-check { display: flex !important; align-items: center; gap: 8px; padding: 0 !important; }
  html:not([data-cmpx="off"]) .bpage-main:has(> .mm-cmp) > .jd-bar :is(.jd-match__text, .jd-check__ok, .jd-check__warn) { display: none !important; }
  html:not([data-cmpx="off"]) .bpage-main:has(> .mm-cmp) > .jd-bar .jd-check { display: flex; flex-wrap: nowrap; gap: 8px; margin: 0; padding: 0 !important; border: 0 !important; }
  html:not([data-cmpx="off"]) .bpage-main:has(> .mm-cmp) > .jd-bar .jd-check__btn { height: 32px; padding: 0 12px; border: 1px solid rgba(255, 255, 255, .22) !important; border-radius: 8px; background: transparent !important; background-image: none !important; box-shadow: none !important; color: #ececee !important; font-size: 13px; font-weight: 600; }
  html:not([data-cmpx="off"]) .bpage-main:has(> .mm-cmp) > .jd-bar .jd-check__btn:hover:not(:disabled) { background: rgba(255, 255, 255, .08) !important; }
  html:not([data-cmpx="off"]) .bpage-main:has(> .mm-cmp) > .jd-bar .jd-check__btn small { background: #d9f24a; color: #0c0c0d; }

  /* 4. Compare: the stage takes the row and fills the height. The Differences column shows only when it has rows. */
  html:not([data-cmpx="off"]) .mm-cmp { position: relative; grid-template-columns: minmax(0, 1fr) !important; gap: 0 12px !important; align-items: stretch !important; height: var(--cmpx-h, calc(100dvh - 245px)); min-height: 340px; }
  html:not([data-cmpx="off"]) .mm-cmp:has(.mm-cmp__diffs .mm-diffs) { grid-template-columns: minmax(0, 1fr) 320px !important; }
  html:not([data-cmpx="off"]) .mm-cmp > .mm-cmp__frame { grid-column: 1; grid-row: 1; display: flex; flex-direction: column; min-height: 0; padding: 12px; box-sizing: border-box; }
  html:not([data-cmpx="off"]) .mm-cmp > .mm-cmp__diffs { grid-column: 2; grid-row: 1; min-height: 0; overflow: auto; box-sizing: border-box; }
  html:not([data-cmpx="off"]) .mm-cmp:not(:has(.mm-cmp__diffs .mm-diffs)) > .mm-cmp__diffs { display: none; }
  html:not([data-cmpx="off"]) .mm-cmp__bar { flex: none; min-height: 40px; margin-bottom: 10px; padding-left: 312px; padding-right: 330px; }
  html:not([data-cmpx="off"]) .mm-cmp__title--dark { display: none; }
  html:not([data-cmpx="off"]) .mm-cmp__stage { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; }
  html:not([data-cmpx="off"]) .mm-cmp__stage > .mm-side2 { flex: 1 1 0; min-height: 0; grid-template-rows: minmax(0, 1fr); }
  html:not([data-cmpx="off"]) .mm-side2 > figure { display: flex; flex-direction: column; min-height: 0; }
  html:not([data-cmpx="off"]) .mm-side2 > figure > figcaption { flex: none; }
  html:not([data-cmpx="off"]) .mm-cmp__stage :is(.mm-overlay, .mm-diffpic) { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; }
  html:not([data-cmpx="off"]) .mm-cmp__stage .mm-scroll { flex: 1 1 0; min-height: 0; max-height: none !important; }
  html:not([data-cmpx="off"]) .mm-cmp__stage .mm-diffpic .mm-scroll.is-fit .mm-shot { max-height: calc(var(--cmpx-h, calc(100dvh - 245px)) - 130px) !important; }

  /* 5. Pages: a picker on the toolbar. Closed: the chosen page. Hover (or Tab into it): the list. */
  html:not([data-cmpx="off"]) .mm-cmp > .mm-cmp__pages { position: absolute; z-index: 8; top: 12px; left: 12px; width: 300px; max-height: 40px; padding: 0 !important; overflow: hidden; border: 1px solid rgba(255, 255, 255, .22) !important; border-radius: 9px !important; background: #16171a !important; box-sizing: border-box; }
  html:not([data-cmpx="off"]) .mm-cmp__pages > :is(.mm-cmp__title, .mm-cmp__round, .mm-cmp__how) { display: none; }
  html:not([data-cmpx="off"]) .mm-cmp__pages ul { flex-direction: column !important; flex-wrap: nowrap !important; gap: 0 !important; }
  html:not([data-cmpx="off"]) .mm-cmp__pages li { flex: none !important; }
  html:not([data-cmpx="off"]) .mm-cmp__pages li:not(:has(.mm-page.is-on)) { display: none; }
  html:not([data-cmpx="off"]) .mm-cmp__pages .mm-page { min-height: 38px; padding: 0 12px; border: 0 !important; border-radius: 0; background: none; color: #fff; }
  html:not([data-cmpx="off"]) .mm-cmp__pages .mm-page__name { display: block; overflow: hidden; font-size: 13.5px; text-overflow: ellipsis; white-space: nowrap; }
  html:not([data-cmpx="off"]) .mm-cmp__pages .mm-page__name .mm-tag { display: none; }
  html:not([data-cmpx="off"]) .mm-cmp__pages:not(:hover):not(:has(:focus-visible)) .mm-page__score::after { content: ' \25BE'; opacity: .7; }
  html:not([data-cmpx="off"]) .mm-cmp > .mm-cmp__pages:is(:hover, :has(:focus-visible)) { max-height: min(70vh, 560px); overflow: auto; padding: 6px !important; border-color: var(--mm-line-strong) !important; background: var(--mm-surface) !important; box-shadow: var(--mm-float); }
  html:not([data-cmpx="off"]) .mm-cmp__pages:is(:hover, :has(:focus-visible)) li { display: block !important; }
  html:not([data-cmpx="off"]) .mm-cmp__pages:is(:hover, :has(:focus-visible)) .mm-page { min-height: 34px; padding: 4px 10px; border-radius: 7px; color: var(--mm-text); }
  html:not([data-cmpx="off"]) .mm-cmp__pages:is(:hover, :has(:focus-visible)) .mm-page.is-on { background: var(--mm-selected); }
  html:not([data-cmpx="off"]) .mm-cmp__pages:is(:hover, :has(:focus-visible)) .mm-cmp__round { display: flex; margin: 8px 10px 4px; }
  html:not([data-cmpx="off"]) .mm-cmp__pages:is(:hover, :has(:focus-visible)) .mm-cmp__how { display: block; margin: 8px 10px 4px; }

  /* 6. Focus (key F): the stage covers the whole window */
  html[data-cmpx-focus]:not([data-cmpx="off"]) .mm-cmp { position: fixed !important; inset: 0; z-index: 45; height: auto !important; min-height: 0; background: #0c0c0d; }
  html[data-cmpx-focus]:not([data-cmpx="off"]) .mm-cmp > .mm-cmp__frame { border: 0; border-radius: 0; }
  html[data-cmpx-focus]:not([data-cmpx="off"]) .mm-cmp > .mm-cmp__diffs { border-radius: 0; }
  html[data-cmpx-focus]:not([data-cmpx="off"]) .mm-cmp__bar { padding-right: 0; }
  html[data-cmpx-focus]:not([data-cmpx="off"]) .mm-cmp__stage .mm-diffpic .mm-scroll.is-fit .mm-shot { max-height: calc(100dvh - 130px) !important; }
}
@media (min-width: 961px) and (max-width: 1439px) {
  /* Narrow: the size switch shows its icons only, so the toolbar stays on one row */
  html:not([data-cmpx="off"]) .mm-cmp__bar .mm-seg--quiet button { gap: 0; padding: 0 10px; font-size: 0; }
}`;
  const R = document.documentElement;
  const tag = document.getElementById('cmpx') || Object.assign(document.createElement('style'), { id: 'cmpx' });
  tag.textContent = CSS;
  document.head.append(tag);
  // Exact stage height (CSS alone assumes the stage starts 229 px from the top).
  const fit = () => {
    const box = document.querySelector('.mm-cmp');
    const main = document.querySelector('.glass-main');
    if (!box || !main || R.hasAttribute('data-cmpx-focus')) return;
    const top = box.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
    R.style.setProperty('--cmpx-h', Math.max(340, Math.floor(main.clientHeight - top - 16)) + 'px');
    document.querySelectorAll('.bpage-nav__item:not([title])').forEach((b) => { b.title = b.textContent.trim(); });
  };
  const key = (e) => {
    if (!document.querySelector('.mm-cmp') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable="true"], [role="slider"]')) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') { R.removeAttribute('data-cmpx-focus'); fit(); return; }
    if (k === 'f') R.toggleAttribute('data-cmpx-focus');
    else if (k === 'p') R.dataset.cmpx = R.dataset.cmpx === 'off' ? 'on' : 'off';
    else if (k === 'arrowleft' || k === 'arrowright') {
      const all = [...document.querySelectorAll('.mm-cmp__pages .mm-page')];
      const at = all.findIndex((b) => b.classList.contains('is-on'));
      if (all.length > 1) all[(at + (k === 'arrowright' ? 1 : -1) + all.length) % all.length].click();
    } else return;
    e.preventDefault();
    fit();
  };
  if (window.__cmpx) { clearInterval(window.__cmpx.timer); window.removeEventListener('keydown', window.__cmpx.key); window.removeEventListener('resize', window.__cmpx.fit); }
  window.addEventListener('keydown', key);
  window.addEventListener('resize', fit);
  window.__cmpx = { key, fit, timer: setInterval(fit, 400) };
  fit();
})();
```

**What the prototype cannot fake:**

- **The real picker.** No ‹ › buttons, no "6 of 13", no search, no groups, no difference counts. The list opens on hover and stays open while the pointer is on it.
- **The real panel.** It shows today's per-page list as a 320 px column when the page has differences, and nothing when it has none. So the stage width changes from page to page. There is no open/close button, no All pages, no merging, no groups, no It's fine.
- **Fix in the panel.** Both Match card buttons sit in the toolbar. The status words while a check or fix runs are hidden. In Focus the two buttons are covered.
- **One picture at a time** when the panel is open on a narrow stage.
- **The scroll lock, zoom,** and the two phones side by side in Mobile 375.
- **The phone layout.** The rules only apply above 960 px.
- At 1280 with the app rail open the toolbar wraps to two rows. The real toolbar is shorter.

---

## 5. Implementation, file by file

Suggested order: A (layout), then B (the merge), then C (needs the server).

**A. Layout**

- `src/factory/JobDetail.tsx`
  - Add `data-tab={shownTab}` on `.bpage-grid`. Add `title` to each `.bpage-nav__item`.
  - On Compare in page mode: do not render the bar's `CheckPanel`. Pass a toolbar version into `CompareView` instead.
  - Keep the literal `<div className="jd-bar">` with `<CostMeter` and `<CheckPanel` inside (a test slices it).
- `src/factory/CheckPanel.tsx`
  - Add `variant?: 'card' | 'toolbar'`. Toolbar: Run check, or the busy line with Stop. The upload question opens as a small pop-up under the button.
  - Move the rounds menu into a small exported `FixMenu`, used by the card and by the panel foot.
- `src/factory/CompareView.tsx`
  - New grid: stage, plus the panel when open. Remove the Pages section and the fixed Differences section.
  - Use the existing `useFillHeight(ref, { min: 340, gap: 16 })` on `.mm-cmp`.
  - Add Focus state (`is-focus` class, F and Esc), ← → keys, the stage width check for one picture at a time.
  - New small files next to it: `compare/PagePicker.tsx`, `compare/DifferencesPanel.tsx`.
  - Replace `pageName` with `pageLabel`.
- `src/matchmark.css` ("Compare workspace" block and the `.is-fit` rules after it)
  - Remove `210px minmax(0, 1fr) 290px`, the pages column rules and the 1200 px block.
  - `.mm-scroll` loses `max-height: min(68vh, 760px)` on desktop; keep a cap for phones.
  - Add the picker, pager, panel, focus, lock and zoom rules. Add new motion to the two reduced-motion lines.
- `src/factory/build-panel.css`
  - New rules inside `@media (min-width: 961px)`: `.bpage-grid[data-tab='compare']` with the 64 px strip, the cost card hidden, and 16 px bottom padding for the page.
  - Do not edit the lines the tests pin (see below). Add next to them.
- `src/factory/useFillHeight.ts`: reuse as is. Note: it shrinks the box by whatever sits under it, so the page's 80 px bottom padding must become 16 px on the build page, or the stage stops 80 px short.

**B. Merge "Still different"**

- `src/factory/differences.ts`: add `triageOf`, `mergeKey`, `mergeAcrossPages`. Keep `groupDifferences`, `plainIssue`, `pageLabel` (Chat and the build map use them).
- `src/factory/compare/DifferencesPanel.tsx`: takes over from `WhatsDifferent.tsx` (accepted issues load, mark, undo, groups, foot). Then delete `WhatsDifferent.tsx` and the `.wd-*` rules.
- `src/factory/JobDetail.tsx`: remove the `issues` tab item and its block. `IssuesTab` stays for the developer view. `compareFocus` gets `panel?: 'page' | 'all'`. Change "Differences shows what is still off" to "Compare shows what is still off" (two places in `NextSteps`).
- `src/factory/panelModel.ts`: `visibleTabs` stops adding `'issues'`.
- `src/factory/BuildMapConsole.tsx`: `moreLine` says "in Compare" and opens Compare with the panel on All pages.
- `docs/UI_CONTEXT.md` (tabs, Compare, Differences), a new `docs/ui-context/21-detail-compare.png`, `TODO.md`, `docs/PROJECT-LOG.md`.

**C. Needs the server (ask the owner first)**

- A real single fix: `POST /jobs/:id/fix` takes `only` (issue keys). Touches `server/factory/routes.ts`, `scheduler.ts` (`RunMode`), `qa.ts` (the two places that filter accepted keys). Check whether the Cloud summary call needs a change; a Cloud deploy needs the owner's OK.
- Then the panel can offer "Fix this" and "Fix the N worth fixing".
- A cost estimate for the web, from real past fix rounds of the account.

**Tests**

- `tests/build-panel.test.ts`: the five `visibleTabs` cases drop `'issues'`.
- `tests/build-panel-layout.test.ts`: "one bar under the header" slices from `<div className="jd-bar">`. Keep that string and both components inside.
- `tests/owner-fixes-1209.test.tsx`, "build page (web app)":
  - Keep `aria-selected={shownTab === item.id} className="bpage-nav__item" onClick={() => switchTab(item.id)}` in that order. Put `title` before or after it.
  - Keep `{!page && job.cost && <CostMeter`.
  - Keep the six pinned CSS lines in `build-panel.css`.
- `tests/build-map.test.ts`: rename the test that mentions "Still different" (it checks numbers, so it still passes).
- New `tests/differences-triage.test.ts`: `triageOf` and `mergeAcrossPages` with the check's real title formats. The merge key must agree with the server's `issueKey`.
- New `tests/compare-layout.test.ts` (source checks like the others): no "Still different" menu item; `data-tab` on the grid; the 64 px rule; no `210px … 290px`; the reduced-motion lines; no "Claude" in the new files.
- Then `npx tsc --noEmit`, `npx vitest run`, and a look in Chrome at 1280, 1440, 1650, 1920 and 390, light and dark, with Calm on.

---

## 6. Risks and questions for the owner

1. **"Fix this" does not exist as a single fix today.** Choose:
   - (a) Ship now with one "Fix N open" button, and "It's fine" to skip things. I recommend this first.
   - (b) Add the single fix on the server first. That is a server change and maybe a Cloud deploy.
   - The same choice decides whether a fix button can show a cost on the web.

2. **The folded menu.** Is the 64 px strip with small labels right, or icons only (52 px)? Should Chat and Live code fold the same way? I recommend the strip, on Compare first; it is one CSS rule to add the other two tabs.

3. **The "Probably fine" rule is a guess from the kind of difference**, not from the pictures. Is the rule in section 3 OK to ship (text 80% or more, extra sections, open/close buttons)? It only sorts. It never marks anything.

Also know: on a 1280×720 laptop the pictures are only about 260 px tall in the normal view. Focus gives 504 px. And this plan must land after the sticky header and `useFillHeight` work that is open in the tree now.

### Critical Files for Implementation
- C:\patrick_workspace\SHOPIFY_APP\themebot-desktop\src\factory\CompareView.tsx
- C:\patrick_workspace\SHOPIFY_APP\themebot-desktop\src\factory\JobDetail.tsx
- C:\patrick_workspace\SHOPIFY_APP\themebot-desktop\src\factory\WhatsDifferent.tsx
- C:\patrick_workspace\SHOPIFY_APP\themebot-desktop\src\factory\differences.ts
- C:\patrick_workspace\SHOPIFY_APP\themebot-desktop\src\matchmark.css

// Owner's evening notes of 2026-12-09: Live code uses the free height (no new scrollbar), the build
// page's top block and match bar stay in place while the page scrolls, the match card keeps its title
// readable, and chat Apply / Undo work on a theme-zip build that gave its build slot back.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fillTarget, giveBack } from '../src/factory/useFillHeight';

const read = (file: string) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

describe('Live code fills the free height (owner: "make the height bigger if we have space but not introduce any scrollbar")', () => {
  it('grows to the bottom of the scroll area, less the gap, and never below the old 440 px', () => {
    // 1908 × 1185 with the ready cards above: no room, so it keeps 440 and the page scrolls as before.
    expect(fillTarget(1185, 764, 440, 24)).toBe(440);
    // A tall window: it grows.
    expect(fillTarget(1600, 764, 440, 24)).toBe(812);
    // A running build (no cards above): the box starts high and gets most of the window.
    expect(fillTarget(1185, 330, 440, 24)).toBe(831);
  });

  it('gives back what would overflow, so no scrollbar appears, and never goes below the minimum', () => {
    expect(giveBack(812, 53, 440)).toBe(759);
    expect(giveBack(812, 0, 440)).toBe(812);
    expect(giveBack(460, 100, 440)).toBe(440);
    expect(giveBack(440, 100, 440)).toBe(440);
  });

  it('runs only on the build page and wider than 640 px; Live code uses it with the old height as the minimum', () => {
    const hook = read('src/factory/useFillHeight.ts');
    expect(hook).toContain("box.closest<HTMLElement>('.bpage')");
    expect(hook).toContain("if (!page || window.innerWidth < 640) { box.style.height = ''; return; }");
    const live = read('src/factory/LiveCode.tsx');
    expect(live).toContain('useFillHeight(mainBox, { min: 440 })');
    expect(live).toContain('<div className="lc-main" ref={mainBox}>');
  });
});

describe('the build page top stays in place (owner: "this portion should be fixed / sticky")', () => {
  it('the crumbs and the header are one block, given to the page frame; the sheet keeps the header in its body', () => {
    const detail = read('src/factory/JobDetail.tsx');
    expect(detail).toContain('{!page && headEl}');
    expect(detail).toContain('head={page ? headEl : undefined}');
    expect(detail).toMatch(/<div className="bpage-top" ref=\{top\}>\s*<div className="bpage-crumbs">[\s\S]*?<\/div>\s*\{head\}\s*<\/div>\s*\{children\}/);
    // The block's height goes to --bp-top, so the side menu and the match bar stick right under it.
    expect(detail).toContain("page.style.setProperty('--bp-top'");
  });

  it('sticks only where there is room: the top block from 960 × 700, the match bar from 1200 × 760', () => {
    const css = read('src/factory/build-panel.css');
    const top = css.slice(css.indexOf('@media (min-width: 960px) and (min-height: 700px)'));
    expect(top).toMatch(/^@media \(min-width: 960px\) and \(min-height: 700px\) \{\n  \.bpage-top \{ position: sticky; top: 0;/);
    expect(top).toContain('.bpage-side { top: calc(var(--bp-top, 0px) + 14px); }');
    const bar = css.slice(css.indexOf('@media (min-width: 1200px) and (min-height: 760px)'));
    expect(bar).toMatch(/^@media \(min-width: 1200px\) and \(min-height: 760px\) \{\n  \.bpage-main > \.jd-bar \{ position: sticky; top: calc\(var\(--bp-top, 0px\) \+ 14px\);/);
    // The strip between them has the page colour (light and dark), so nothing shows through.
    expect(bar).toContain(".bpage-main > .jd-bar::before { content: ''; position: absolute;");
    expect(bar.slice(0, bar.indexOf('}\n}'))).toContain('background: var(--mm-bg, var(--background, #fff))');
  });

  it('the match card keeps 220 px for its title, so a long note never squeezes it to one word per line', () => {
    expect(read('src/matchmark.css')).toContain('.jd-match.mm-check { display: grid; grid-template-columns: minmax(220px, 1fr) auto;');
  });
});

describe('chat Apply on a theme-zip build without its build slot (owner: "its not working")', () => {
  const chat = read('server/factory/chat.ts');

  it('is no longer refused: a download build that holds no store borrows one instead', () => {
    const problem = chat.slice(chat.indexOf('async function uploadProblem'), chat.indexOf('export const BUSY_SLOTS'));
    expect(problem).toContain('if (problem && isDownloadJob(job) && !(await db.buildStoreForJob(job.id))) return null;');
    expect(chat).toContain('async function borrowSlot(job: FactoryJobRecord, slot: Slot)');
    expect(chat).toContain('bindBuildStore(fresh, { quiet: true })');
  });

  it('borrows the slot before the AI engine runs, and a busy pool costs nothing: the hold is waived and the plan stays open', () => {
    const start = chat.indexOf('async function runApply');
    const run = chat.slice(start, chat.indexOf('const before = await chatSpent(job.id);', start));
    expect(run).toContain('const withStore = await borrowSlot(job, slot)');
    expect(run).toContain('await settle(job, hold, 0, true)');
    expect(run).toContain("current.status = 'proposed'");
    expect(run).toContain('BUSY_SLOTS');
    expect(chat).toContain("export const BUSY_SLOTS = 'All build slots are busy right now. Your plan is kept: press Apply again in a few minutes.';");
  });

  it('gives the store back when the change and its check end, with a new theme zip (finishDownloadBuild)', () => {
    const borrow = chat.slice(chat.indexOf('async function borrowSlot'), chat.indexOf('// --- Fake AI engine'));
    expect(borrow).toContain('markChatLease(job.id, true)');
    expect(borrow).toContain('await finishDownloadBuild(latest)');
    expect(borrow).toContain('markChatLease(job.id, false)');
  });

  it('Undo borrows a slot the same way', () => {
    const undo = chat.slice(chat.indexOf('export async function undoChange'), chat.indexOf('// --- Read'));
    expect(undo).toContain('const withStore = await borrowSlot(job, slot)');
    expect(undo).toContain('All build slots are busy right now. Press Undo again in a few minutes.');
  });

  it('says "AI engine", never "Claude", in the new texts', () => {
    const borrow = chat.slice(chat.indexOf('export const BUSY_SLOTS'), chat.indexOf('// --- Fake AI engine'));
    expect(borrow).not.toMatch(/Claude/);
  });
});

describe('hero waves (owner: "more randomized and frequent ... from multiple sides in different colors")', () => {
  const list = (...values: number[]) => { let index = 0; return () => values[index++ % values.length]; };

  it('starts each wave on an edge of the card: right (often), top, bottom or left', async () => {
    const { waveSpec } = await import('../src/factory/HeroWaves');
    // random() < .35 → the right edge; the next value is the point along it.
    expect(waveSpec(728, 267, list(0.1, 0.5, 0, 0, 0, 0))).toMatchObject({ x: 100, y: 50 });
    // Else the side comes from the next value: 0 top, .5 bottom, .9 left.
    expect(waveSpec(728, 267, list(0.5, 0, 0.25, 0, 0, 0))).toMatchObject({ x: 25, y: 0 });
    expect(waveSpec(728, 267, list(0.5, 0.5, 0.25, 0, 0, 0))).toMatchObject({ x: 25, y: 100 });
    expect(waveSpec(728, 267, list(0.5, 0.9, 0.25, 0, 0, 0))).toMatchObject({ x: 0, y: 25 });
  });

  it('uses all four colours, and keeps width, reach and speed in range', async () => {
    const { waveSpec } = await import('../src/factory/HeroWaves');
    const hues = new Set([0, 0.3, 0.6, 0.99].map((value) => waveSpec(728, 267, list(0.1, 0.5, value, 0.5, 0.5, 0.5)).hue));
    expect([...hues].sort()).toEqual([1, 2, 3, 4]);
    for (let i = 0; i < 200; i += 1) {
      const wave = waveSpec(728, 267);
      expect(wave.width).toBeGreaterThanOrEqual(15); expect(wave.width).toBeLessThanOrEqual(50);
      expect(wave.seconds).toBeGreaterThanOrEqual(3.6); expect(wave.seconds).toBeLessThanOrEqual(6.4);
      expect(wave.reach).toBeGreaterThanOrEqual(Math.round(Math.hypot(728, 267) * 0.55) - 1);
      expect([wave.x, wave.y].some((value) => value === 0 || value === 100)).toBe(true);
    }
  });

  it('comes often (every 0.7 to 2.1 s), at most 6 at once, and never under Calm or reduced motion', async () => {
    const { nextWaveMs, MAX_WAVES } = await import('../src/factory/HeroWaves');
    expect(nextWaveMs(() => 0)).toBe(700);
    expect(nextWaveMs(() => 0.999)).toBe(2099);
    expect(MAX_WAVES).toBe(6);
    const code = read('src/factory/HeroWaves.tsx');
    expect(code).toContain('motionOff() || layer.childElementCount >= MAX_WAVES');
    const css = read('src/hosted/clean.css');
    expect(css).toContain(":root[data-motion='off'] .cs-waves { display: none; }");
    expect(css).toContain('@media (prefers-reduced-motion: reduce) { .cs-water i { animation: none !important; } .cs-waves { display: none; } }');
    expect(css).toContain("@property --csw-r { syntax: '<length>'; inherits: false; initial-value: 0px; }");
    // Four colours in each theme.
    expect(css).toMatch(/\.cs-hero__card \{ --csw-1: [^;]+; --csw-2: [^;]+; --csw-3: [^;]+; --csw-4: [^;]+; \}/);
    expect(css).toMatch(/:root\[data-app-theme='dark'\] \.cs-hero__card \{ --csw-1: [^;]+; --csw-2: [^;]+; --csw-3: [^;]+; --csw-4: [^;]+; \}/);
    expect(css).not.toContain('cs-ripple');
  });
});

describe('the chat test of 2026-12-09 (Haiku build): what it showed', () => {
  const REPLY = "I've reworked the menu and the Home banner.\n\n- **Menu:** The logo now sits on the left.\n- **Banner:** It now has a soft warm background.";

  it('an AI reply shows bold labels and a real list, never raw ** or "- " marks', async () => {
    const { createElement } = await import('react');
    const { renderToString } = await import('react-dom/server');
    const { ReplyText, replyBlocks, boldParts } = await import('../src/factory/chatText');
    expect(replyBlocks(REPLY)).toEqual([
      { kind: 'text', text: "I've reworked the menu and the Home banner." },
      { kind: 'list', items: ['**Menu:** The logo now sits on the left.', '**Banner:** It now has a soft warm background.'] },
    ]);
    expect(boldParts('**Menu:** The logo')).toEqual([{ text: 'Menu:', bold: true }, { text: ' The logo', bold: false }]);
    expect(boldParts('a lone ** stays')).toEqual([{ text: 'a lone ** stays', bold: false }]);
    const html = renderToString(createElement(ReplyText, { text: REPLY }));
    expect(html).toContain('<ul><li><b>Menu:</b> The logo now sits on the left.</li>');
    expect(html).not.toContain('**');
    // Text is never read as HTML.
    expect(renderToString(createElement(ReplyText, { text: '<img src=x onerror=alert(1)>' }))).toContain('&lt;img');
  });

  it('a long reply is cut after a full sentence, with "…", and code blocks are dropped', async () => {
    const { trimReply } = await import('../server/factory/chat');
    expect(trimReply('Short.')).toBe('Short.');
    expect(trimReply('Look:\n```liquid\n{{ x }}\n```\nDone.')).toBe('Look:\n\nDone.');
    const long = `${'The menu is tidy now. '.repeat(70)}And the banner has more room under the intro`;
    const cut = trimReply(long, 1200);
    expect(cut.endsWith('now. …')).toBe(true);
    expect(cut.length).toBeLessThanOrEqual(1202);
    expect(read('server/factory/chat.ts')).toContain('reply: reply ? trimReply(reply) : null');
  });

  it('borrowing a slot for a chat change leaves the build’s status line alone ("Moved to a new build slot" stays for real runs)', () => {
    const stores = read('server/factory/build-stores.ts');
    expect(stores).toContain('if (problems.length && quiet) console.warn(');
    expect(stores).toContain('else if (problems.length) await db.updateFactoryJob(job.id, { status_detail: `Moved to a new build slot');
  });
});

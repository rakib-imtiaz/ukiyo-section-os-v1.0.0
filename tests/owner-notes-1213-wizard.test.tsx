// Owner's notes of 2026-12-13 (night), the new-build wizard: the kept website picture, the one-step-at-
// a-time keys guide, the new Review & start, the steady Options/Start building row and the locked-store
// password error. Server render and plain functions, no browser.
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pictureUrl, previewBusy, previewKey, previewOpenAction, previewSourceOf } from '../src/factory/keptPreview';
import { KEY_STEPS, KEYS_STEP, SCOPES, StoreKeysGuide, nextOpenStep, useKeysGuide, type KeysGuide } from '../src/factory/StoreKeysGuide';
import { ReviewSummary, checkSummary, youGetText } from '../src/factory/ReviewSummary';
import { SETTLE_MS, anchorOf, steadyClick } from '../src/factory/steadyClick';
import { api, errorField } from '../src/factory/api';
import type { PreviewRun } from '../src/factory/types';

const read = (file: string) => readFileSync(file, 'utf8');
const text = (html: string) => html.replace(/<!-- -->/g, '');
const run = (id: string, phase: PreviewRun['phase']) => ({ id, phase }) as PreviewRun;

describe('1. the website picture is kept by the wizard', () => {
  it('one key per source: a new zip folder or another link is another picture', () => {
    expect(previewSourceOf('C:/intake/a/react_files', 'https://a.example.com', true)).toEqual({ path: 'C:/intake/a/react_files' });
    expect(previewSourceOf('C:/intake/a/react_files', 'https://a.example.com', false)).toEqual({ url: 'https://a.example.com' });
    expect(previewSourceOf('', '  ', false)).toBeNull();
    expect(previewKey({ url: 'https://a.example.com' })).not.toBe(previewKey({ url: 'https://b.example.com' }));
    expect(previewKey({ path: 'C:/intake/a' })).not.toBe(previewKey({ path: 'C:/intake/b' }));
    expect(previewKey(null)).toBe('');
  });
  it('reopening the step shows the kept run at once; after a reload it asks the server; a new source starts one', () => {
    const key = previewKey({ url: 'https://a.example.com' });
    expect(previewOpenAction({ id: 'p1', key }, key, run('p1', 'installing'))).toBe('keep');
    expect(previewOpenAction({ id: 'p1', key }, key, run('p1', 'done'))).toBe('keep');
    expect(previewOpenAction({ id: 'p1', key }, key, null)).toBe('status');
    expect(previewOpenAction({ id: 'p1', key }, previewKey({ url: 'https://b.example.com' }), run('p1', 'done'))).toBe('start');
    expect(previewOpenAction(null, key, null)).toBe('start');
    expect(previewBusy(run('p1', 'capturing'))).toBe(true);
    for (const phase of ['done', 'failed', 'stopped'] as const) expect(previewBusy(run('p1', phase))).toBe(false);
  });
  it('leaving the step never stops the run; Cancel and closing the wizard do; "Take a new picture" sends fresh', () => {
    const flow = read('src/factory/EasyFlow.tsx');
    const confirm = flow.slice(flow.indexOf('function PreviewConfirm('), flow.indexOf('export function EasyFlow'));
    expect(confirm).not.toContain('stopPreview');
    expect(confirm).not.toContain('startPreview');
    expect(confirm).toContain('Take a new picture');
    const kept = read('src/factory/keptPreview.ts');
    expect(kept).toContain('api.startPreview(ask > 0 ? { ...source, fresh: true } : source)');
    // Closing the wizard stops a run still going, one tick later (React's development double effect).
    expect(kept).toMatch(/return \(\) => \{ window\.setTimeout\(\(\) => \{ if \(mounts\.current === me\) stop\(\); \}, 0\); \};/);
    expect(flow).toMatch(/const reset = \(\) => \{\s*picture\.clear\(\);/);
    expect(flow).toContain('const picture = useKeptPreview(');
    expect(flow).toMatch(/previewId: shot, previewBusy: Boolean\(picture\.run && previewBusy\(picture\.run\)\)/);
    // The draft keeps the picture's id and source, so a reload finds it again.
    expect(flow).toMatch(/preview: picture\.kept, rejectedId/);
  });
});

/** A guide in a given state, without React state (for the server render). */
const guideAt = (open: number | null, done: number[] = [], extra: Partial<KeysGuide> = {}): KeysGuide => ({
  open, done, skipped: false, allDone: done.length === KEY_STEPS.length, folded: false, keysShown: false,
  toggle: () => {}, tick: () => {}, skip: () => {}, finish: () => {}, reopen: () => {}, showKeys: () => {}, ...extra,
});

describe('2. the keys guide shows one step at a time', () => {
  it('six steps; "Done, next step" opens the next one not ticked yet', () => {
    expect(KEY_STEPS).toHaveLength(6);
    expect(KEYS_STEP).toBe(4);
    expect(nextOpenStep([])).toBe(0);
    expect(nextOpenStep([0], 0)).toBe(1);
    expect(nextOpenStep([0, 1, 3], 1)).toBe(2);
    expect(nextOpenStep([1, 2, 3, 4, 5], 5)).toBe(0);
    expect(nextOpenStep([0, 1, 2, 3, 4, 5])).toBeNull();
  });
  it('a first visit: step 1 open with "Done, next step", the others closed numbered lines, the skip on top', () => {
    const Probe = () => createElement(StoreKeysGuide, { shop: 'golden-crumb-test.myshopify.com', guide: useKeysGuide('golden-crumb-test.myshopify.com') });
    const html = text(renderToString(createElement(Probe)));
    expect(html).toContain('Step 1 of 6 · about 3 minutes, once per store');
    expect(html).toContain('I already have the keys: skip');
    expect(html.match(/class="keys-step is-open"/g)).toHaveLength(1);
    expect(html.match(/data-open="true"/g)).toHaveLength(1);
    expect(html.match(/<li class="keys-step/g)).toHaveLength(6);
    expect(html).toContain('Done, next step');
    // dev.shopify.com stays in its sentence, the store name in bold.
    expect(html).toMatch(/<p>Go to <a href="https:\/\/dev\.shopify\.com\/?[^"]*"[^>]*>dev\.shopify\.com<svg[\s\S]*?<\/a> and sign in with the Shopify account that owns <b class="keys-guide__store">golden-crumb-test\.myshopify\.com<\/b>\.<\/p>/);
    // No videos yet, and no dead play button.
    expect(html).not.toMatch(/<video|▶|Watch the clip/);
  });
  it('the permission list is whole, wrapped after each comma, with its own Copy button', () => {
    const html = text(renderToString(createElement(StoreKeysGuide, { shop: 'x.myshopify.com', guide: guideAt(2, [0, 1]) })));
    const list = /<code>([\s\S]*?)<\/code>/.exec(html)?.[1] ?? '';
    expect(list.replace(/<wbr\/>/g, '')).toBe(SCOPES);
    expect(list.match(/<wbr\/>/g)).toHaveLength(SCOPES.split(',').length);
    expect(html).toContain('Copy the list');
    expect(html).toContain('Step 3 of 6');
    expect(html.match(/class="keys-step is-done"/g)).toHaveLength(2);
  });
  it('all ticked (remembered per store): one line "All steps done"; after the skip: "paste them below"', () => {
    const done = text(renderToString(createElement(StoreKeysGuide, { shop: 'x.myshopify.com', guide: guideAt(null, [0, 1, 2, 3, 4, 5], { folded: true }) })));
    expect(done).toContain('<section class="keys-guide is-folded"');
    expect(done).toContain('All steps done');
    expect(done).toContain('Show the steps');
    expect(done).not.toContain('keys-step');
    const skipped = text(renderToString(createElement(StoreKeysGuide, { shop: 'x.myshopify.com', guide: guideAt(null, [], { skipped: true, folded: true }) })));
    expect(skipped).toContain('You have the keys: paste them below');
  });
  it('the key boxes show from step 5 or the skip; pasting both keys closes the guide and focuses Test connection', () => {
    const guide = read('src/factory/StoreKeysGuide.tsx');
    expect(guide).toContain('keysShown: state.skipped || allDone || state.reveal || state.reached >= KEYS_STEP,');
    expect(guide).toContain("const STORE_KEY = 'manasites-keys-guide';");
    const wizard = read('src/factory/NewJobWizard.tsx');
    expect(wizard).toContain('{keysShown && <div className="rise-in flex flex-col gap-5">');
    expect(wizard).toMatch(/if \(bothKeys && !hadBothKeys\.current && step === 1\) \{\s*keysGuide\.finish\(\);\s*window\.requestAnimationFrame\(\(\) => testButton\.current\?\.focus\(\)\);/);
    expect(wizard).toContain('<Button ref={testButton} variant="outline"');
    // The bot and the old live-theme test stay gone.
    expect(wizard).not.toContain('Test with a tiny edit');
  });
  it('one left edge: the step text, the amber note and the last line start where the titles start', () => {
    const css = read('src/factory/store-keys-guide.css');
    expect(css).toContain('--kg-text: calc(var(--kg-num) + var(--kg-gap));');
    expect(css).toMatch(/\.keys-step__body, \.keys-step__actions \{ margin-left: calc\(var\(--kg-pad\) \+ var\(--kg-text\)\);/);
    expect(css).toMatch(/\.keys-guide__foot \{[^}]*padding: 10px var\(--kg-pad\) 14px calc\(var\(--kg-pad\) \+ var\(--kg-text\)\);/);
    expect(css).toMatch(/\.keys-step__title \{[^}]*line-height: 24px;/);
    expect(css).toMatch(/\.keys-step__fold \{ display: grid; grid-template-rows: 0fr; transition: grid-template-rows \.2s/);
    expect(css).toContain(":root[data-motion='off'] .keys-step__fold { transition: none; }");
    expect(css).toMatch(/\.keys-step__body a \{[^}]*white-space: nowrap;/);
  });
});

describe('3. Review & start: the picture left, one flat list right', () => {
  const props = { name: 'Golden Crumb Bakery', siteUrl: 'https://golden-crumb-bakery.example.com/', fromFiles: false, previewId: null, pages: ['/', '/about'],
    hosted: false, download: false, shop: 'golden-crumb-test.myshopify.com', autoQa: true, threshold: 0.92, maxIterations: 5, autoswap: false, qaEngine: 'playwright',
    settings: null, optionsOpen: false, onToggleOptions: () => {} };
  it('shows the kept picture in a browser frame with its address', () => {
    const html = text(renderToString(createElement(ReviewSummary, { ...props, previewId: 'p1' })));
    expect(html).toMatch(/<figure class="rv-browser">/);
    expect(html).toMatch(/<span class="rv-browser__addr" title="https:\/\/golden-crumb-bakery\.example\.com\/"><svg[\s\S]*?<\/svg><span>golden-crumb-bakery\.example\.com<\/span><\/span>/);
    expect(html).toMatch(/<img src="\/api\/factory\/intake\/preview\/p1\/screenshot[^"]*" alt="Home page of your website"\/>/);
    // One address per picture for the session (the URL carries a time stamp): the browser's cache shows it at once.
    expect(pictureUrl('p1')).toBe(pictureUrl('p1'));
    expect(pictureUrl('p2')).not.toBe(pictureUrl('p1'));
    expect(read('src/factory/EasyFlow.tsx')).toContain('<img src={pictureUrl(run.id)}');
  });
  it('a clean placeholder when there is no picture, and a note while it is being taken', () => {
    expect(text(renderToString(createElement(ReviewSummary, props)))).toContain('No picture yet');
    expect(text(renderToString(createElement(ReviewSummary, { ...props, previewBusy: true })))).toContain('Taking a picture of your home page…');
  });
  it('the list: Website, Store, Pages, Goal, You get, Check and fix; truthful about the live theme', () => {
    const html = text(renderToString(createElement(ReviewSummary, props)));
    const labels = [...html.matchAll(/<span class="rv-row__label"><svg[\s\S]*?<\/svg>([^<]+)<\/span>/g)].map((match) => match[1]);
    expect(labels).toEqual(['Website', 'Store', 'Pages', 'Goal', 'You get', 'Check and fix']);
    expect(html).toContain('golden-crumb-test.myshopify.com');
    expect(html).toContain('<b class="rv-num">92% match</b>');
    expect(html).toContain('up to 5 fix rounds');
    expect(html).toContain('A draft theme in your store. Your live theme stays live until you publish.');
    expect(html).not.toMatch(/untouched|Claude/i);
    expect(youGetText(true, false)).toBe('A theme zip and a setup pack. Your current theme stays live until you publish.');
    expect(checkSummary(true, 'playwright', false, false)).toBe('On · quiet check');
    expect(checkSummary(false, 'playwright', true, false)).toBe('Off · publish when it passes');
    expect(checkSummary(true, 'chrome', true, true)).toBe('On · browser check');
  });
  it('the options open inside the "Check and fix" row, folded (inert) while closed', () => {
    const closed = text(renderToString(createElement(ReviewSummary, { ...props, options: createElement('p', null, 'The options') })));
    expect(closed).toMatch(/<li class="rv-row rv-row--options"[^>]*>/);
    expect(closed).toMatch(/<div id="rv-options" class="rv-options-fold" data-open="false" aria-hidden="true" inert="">/);
    expect(closed).toMatch(/aria-expanded="false" aria-controls="rv-options">Change/);
    const open = text(renderToString(createElement(ReviewSummary, { ...props, optionsOpen: true, options: createElement('p', null, 'The options') })));
    expect(open).toMatch(/<div id="rv-options" class="rv-options-fold" data-open="true" aria-hidden="false">/);
    expect(open).toContain('Close');
  });
  it('uses the width of a big screen; the consent line has its own row', () => {
    const css = read('src/factory/review-step.css');
    expect(css).toContain('.glass-page .mx-auto.max-w-2xl.ez-flow:has(.rv) { max-width: 1560px; }');
    expect(css).toMatch(/@media \(min-width: 2200px\) \{\s*\.glass-page \.mx-auto\.max-w-2xl\.ez-flow:has\(\.rv\) \{ max-width: 1800px; \}/);
    expect(css).toMatch(/\.rv-actions \{ position: sticky; bottom: 0;[^}]*flex-direction: column;/);
    expect(read('src/factory/EasyFlow.tsx')).toContain('<div className="ez-flow relative mx-auto flex w-full max-w-2xl flex-col gap-6">');
  });
});

describe('4. "Options · Change" never shakes the page or lands a click on Start building', () => {
  const at = 10_000;
  it('Start building reacts only to a steady, full click on itself', () => {
    const press = { x: 100, y: 500, at };
    expect(steadyClick({ keyboard: false, press, now: { x: 100, y: 500 }, changedAt: at - SETTLE_MS })).toBe(true);
    expect(steadyClick({ keyboard: false, press, now: { x: 100, y: 500 }, changedAt: at - 100 })).toBe(false);  // the page just changed
    expect(steadyClick({ keyboard: false, press, now: { x: 100, y: 578 }, changedAt: 0 })).toBe(false);        // it moved while pressed
    expect(steadyClick({ keyboard: false, press: null, now: { x: 100, y: 500 }, changedAt: 0 })).toBe(false);  // pressed somewhere else
    expect(steadyClick({ keyboard: true, press: null, now: { x: 0, y: 0 }, changedAt: at })).toBe(true);       // Enter / Space
    // 2026-12-15 (owner: "why can't I start the new build"): a held click shrinks the button to 98 %
    // (active:scale-[0.98]); its left edge moves ~1.8 px, its centre does not. The guard reads the centre.
    const rest = { left: 1549, top: 1056, width: 178, height: 44 };
    const pressed = { left: rest.left + rest.width * 0.01, top: rest.top + rest.height * 0.01, width: rest.width * 0.98, height: rest.height * 0.98 };
    expect(steadyClick({ keyboard: false, press: { ...anchorOf(rest), at }, now: anchorOf(pressed), changedAt: 0 })).toBe(true);
    expect(steadyClick({ keyboard: false, press: { x: rest.left, y: rest.top, at }, now: { x: pressed.left, y: pressed.top }, changedAt: 0 })).toBe(false); // the old edge test
  });
  it('the wizard wires it to Start building, and Change marks the page as changing', () => {
    const wizard = read('src/factory/NewJobWizard.tsx');
    expect(wizard).toContain('const [startClick, pageChanged] = useSteadyClick(trySubmit, reviewBox, step === 2);');
    expect(wizard).toContain('<Button size="lg" className="bd-go" {...startClick}');
    expect(wizard).toContain('onToggleOptions={() => { pageChanged(); setOptionsOpen((value) => !value); }}');
    // No "Options" card dropped in between any more.
    expect(wizard).not.toContain('mm-review__options');
  });
  it('the options grow in about 200 ms (none with Calm); no page moves sideways when it gets taller', () => {
    const css = read('src/factory/review-step.css');
    expect(css).toMatch(/\.rv-options-fold \{ display: grid; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows \.2s/);
    expect(css).toContain(":root[data-motion='off'] .rv-options-fold, :root[data-motion='off'] .rv-browser__view img { transition: none !important; }");
    expect(read('src/glass.css')).toMatch(/\.glass-main \{ min-width: 0; min-height: 0; height: 100%; overflow: auto; scrollbar-gutter: stable; \}/);
  });
});

describe('5. a locked store: the reason shows next to the store password', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('a refusal keeps its field and status', async () => {
    const body = { error: 'golden-crumb-test.myshopify.com asks visitors for a password.', field: 'storefrontPassword' };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status: 422, headers: { 'Content-Type': 'application/json' } })));
    const caught = await api.createJob({}).catch((error: unknown) => error);
    expect(caught).toBeInstanceOf(Error);
    expect((caught as Error).message).toBe(body.error);
    expect(errorField(caught)).toBe('storefrontPassword');
    expect((caught as { status?: number }).status).toBe(422);
    expect(errorField(new Error('plain'))).toBeNull();
    expect(errorField(null)).toBeNull();
  });
  it('the wizard goes back to the Store screen, shows it under the input, focuses it, clears it on typing', () => {
    const wizard = read('src/factory/NewJobWizard.tsx');
    expect(wizard).toMatch(/if \(errorField\(error\) !== 'storefrontPassword'\) return false;[\s\S]{0,200}setPasswordError\(/);
    expect(wizard).toMatch(/setStep\(0\);\s*return true;/);
    expect(wizard).toMatch(/<Field label=\{passwordNeeded \? 'Store password \(this store needs it\)' : 'Storefront password \(optional\)'\} error=\{passwordError\}/);
    expect(wizard).toContain('onChange={(event) => { setStorefrontPassword(event.target.value); setPasswordError(null); }}');
    expect(wizard).toContain("passwordBox.current?.querySelector('input')?.focus()");
    // Both ways to start: the direct start and the budget pop-up's button.
    expect(wizard).toContain('if (!passwordRefusal(error)) setStartError(');
    expect(wizard).toContain('onConfirm={async (usd, remember) => { try { await create({ usd, remember }); } catch (error) { if (!passwordRefusal(error)) throw error; } }}');
  });
});

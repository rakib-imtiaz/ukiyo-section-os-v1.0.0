// Browser tools — Manasites Engine's counterpart of the Chrome tools Claude Code gets with --chrome:
// open a page, set the viewport, take screenshots (saved in the project, looked at with Read), click,
// type, scroll, read the visible text, the console errors and failed requests, and wait for the page
// to settle. They drive the engine's headless Chromium (browser-session.ts); every agent works in a
// tab of its own. Pages may open only on the React site, the store, localhost and 127.0.0.1.
//
// The click safety net is the QA capture's (templates/factory/qa-capture/capture-lib.mjs
// COMMERCE_CLICK_DENYLIST, isDenylistedClick): controls that would create carts, orders, sign-ups or
// form submissions are never clicked, and Enter is never pressed inside a form.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Locator, Page } from 'playwright';
import { z } from 'zod';
import { explain, type BrowserSession } from './browser-session';
import { resolvePath } from './fs';
import { fail, ok, type ToolContext, type ToolDef, type ToolResult } from './types';

/** Same pattern as capture-lib.mjs COMMERCE_CLICK_DENYLIST (a test keeps the two equal). */
export const COMMERCE_CLICK_DENYLIST = /add.?to.?cart|add.?to.?(bag|basket)|buy.?now|\bbuy\b|checkout|subscribe|sign.?up|newsletter|\bsubmit\b|place.?order|pay.?now|pre.?order/i;

const PART_HEIGHT = 4000;          // tallest single screenshot file (the API refuses images over 8000px)
const MAX_PARTS = 6;
const MAX_IMAGE_BYTES = 4.5 * 1024 * 1024;   // Read shows images up to 5 MB
const MAX_WIDTH = 3840;
const CLICK_SETTLE_MS = 600;
const DEFAULT_TEXT_CHARS = 20_000;

const NO_BROWSER = 'There is no browser in this session: Manasites Engine runs one only when it is started with --chrome. Check pages with the project\'s own scripts instead.';

const rel = (context: ToolContext, file: string) => path.relative(context.workspace, file).split(path.sep).join('/');
const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'agent';

/** Runs a browser action on this agent's page, turning Playwright errors into short tool errors. */
async function withBrowser(context: ToolContext, name: string, action: (session: BrowserSession, page: Page) => Promise<ToolResult>): Promise<ToolResult> {
  const session = context.browser;
  if (!session) return fail(NO_BROWSER);
  if (context.signal.aborted) throw new Error('The session was stopped.');
  // A stop closes this agent's tab, which ends whatever the call was waiting on at once.
  const onAbort = () => { void session.close(); };
  context.signal.addEventListener('abort', onAbort, { once: true });
  try {
    let page: Page;
    try {
      page = await session.page();
    } catch (error) {
      if (context.signal.aborted) throw error;
      return fail(`The headless browser could not start: ${explain(error)}`);
    }
    try {
      return await action(session, page);
    } catch (error) {
      if (context.signal.aborted || (error as Error)?.name === 'BudgetExceeded') throw error;
      return fail(`${name}: ${explain(error)}`);
    }
  } finally {
    context.signal.removeEventListener('abort', onAbort);
  }
}

const refusal = (session: BrowserSession, url: string) => `Refused: ${url} is not a site this build may open. Allowed hosts: ${session.policy.describe()} (the React site, the Shopify store and this computer).`;

// ---- what the page looks like now -------------------------------------------------------------

interface Layout { width: number; height: number; viewportWidth: number; viewportHeight: number; clientWidth: number; offenders: string[] }

async function layout(page: Page): Promise<Layout> {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    const width = Math.max(doc.scrollWidth, body?.scrollWidth ?? 0);
    const height = Math.max(doc.scrollHeight, body?.scrollHeight ?? 0);
    const clientWidth = doc.clientWidth || window.innerWidth;
    const offenders: string[] = [];
    if (body && width > clientWidth + 1) {
      const all = body.querySelectorAll('*');
      for (let index = 0; index < all.length && index < 5000 && offenders.length < 5; index++) {
        const element = all[index] as HTMLElement;
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0 || rect.right <= clientWidth + 1) continue;
        if (getComputedStyle(element).position === 'fixed') continue;
        const classes = typeof element.className === 'string' ? element.className.trim().split(/\s+/).filter(Boolean).slice(0, 2) : [];
        offenders.push(`${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''}${classes.map((name) => `.${name}`).join('')} (right edge ${Math.round(rect.right)}px)`);
      }
    }
    return { width, height, viewportWidth: window.innerWidth, viewportHeight: window.innerHeight, clientWidth, offenders };
  });
}

async function layoutLine(page: Page): Promise<string> {
  const view = await layout(page).catch(() => null);
  if (!view) return '';
  const overflow = view.width > view.clientWidth + 1
    ? `HORIZONTAL OVERFLOW: the page is ${view.width}px wide in a ${view.clientWidth}px viewport${view.offenders.length ? ` — reaching past the right edge: ${view.offenders.join(', ')}` : ''}`
    : 'no horizontal overflow';
  return `Viewport ${view.viewportWidth}×${view.viewportHeight} · page ${view.width}×${view.height} · ${overflow}`;
}

function eventsLine(session: BrowserSession): string {
  const { console: errors, failed, blocked } = session.events;
  const parts = [`console errors: ${errors.length}`, `failed requests: ${failed.length}`];
  if (blocked.length) parts.push(`refused navigations: ${blocked.length}`);
  return `${parts.join(' · ')}${errors.length || failed.length || blocked.length ? ' (BrowserLogs lists them)' : ''}`;
}

async function openDialogs(page: Page): Promise<number> {
  return page.evaluate(() => [...document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"]')].filter((element) => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
  }).length).catch(() => 0);
}

// ---- finding elements -------------------------------------------------------------------------

interface Target { selector?: string; text?: string; index?: number }
interface Found { locator: Locator; count: number; label: string }

/**
 * The element a call means: by selector, or by its visible text / accessible name (exact matches
 * first, then case-insensitive substrings). Only visible elements count; when one match sits inside
 * another (a button and the span holding its label) only the outer one is kept.
 */
async function find(page: Page, target: Target, kind: 'element' | 'field'): Promise<Found | string> {
  const label = target.selector ? `"${target.selector}"` : `the text "${target.text}"`;
  let candidates: Locator;
  if (target.selector) {
    candidates = page.locator(target.selector).filter({ visible: true });
  } else {
    const text = target.text ?? '';
    const by = (exact: boolean) => (kind === 'field'
      ? page.getByLabel(text, { exact }).or(page.getByPlaceholder(text, { exact })).or(page.getByRole('textbox', { name: text, exact })).or(page.getByRole('searchbox', { name: text, exact })).or(page.getByRole('combobox', { name: text, exact }))
      : page.getByRole('button', { name: text, exact }).or(page.getByRole('link', { name: text, exact })).or(page.getByText(text, { exact })).or(page.getByLabel(text, { exact })).or(page.getByTitle(text, { exact })).or(page.getByAltText(text, { exact })))
      .filter({ visible: true });
    candidates = by(true);
    if ((await candidates.count()) === 0) candidates = by(false);
  }
  const keep: number[] = target.selector
    ? Array.from({ length: await candidates.count() }, (_, index) => index)
    : await candidates.evaluateAll((elements) => elements.map((element, index) => (elements.some((other) => other !== element && other.contains(element)) ? -1 : index)).filter((index) => index >= 0));
  if (!keep.length) return `No visible element matches ${label}.`;
  const index = target.index ?? 1;
  if (index > keep.length) return `Only ${keep.length} visible element(s) match ${label}; there is no match number ${index}.`;
  return { locator: candidates.nth(keep[index - 1]), count: keep.length, label };
}

const targetFields = {
  selector: z.string().optional().describe('CSS selector, or a Playwright selector such as text=… or role=button[name="Menu"]. Only visible elements count.'),
  text: z.string().optional().describe('The element\'s visible text, aria-label, title or alt text. An exact match wins; otherwise a case-insensitive part of it.'),
  index: z.number().int().min(1).optional().describe('Which match to use when several match, in page order (1 = first, the default).'),
};

// ---- the tools --------------------------------------------------------------------------------

const navigateSchema = z.object({
  url: z.string().describe('Full http(s) URL — the React site, the Shopify store (add ?preview_theme_id=<dev theme id> for the dev theme), localhost or 127.0.0.1 — or a path relative to the page that is open.'),
});
export const browserNavigateTool: ToolDef<typeof navigateSchema> = {
  name: 'BrowserNavigate',
  description: 'Opens a URL in your own tab of the headless browser (each agent has its own tab, viewport and logs) and waits for it to load and settle. Only the React site, the Shopify store, localhost and 127.0.0.1 can be opened. The store\'s password page is passed automatically with the password in TARGET_SITE_INFO.txt. Returns the final URL, HTTP status, title, viewport/page size with any horizontal overflow, and the count of console errors and failed requests (the log restarts with each page you open).',
  schema: navigateSchema,
  parallelSafe: false,
  run: (input, context) => withBrowser(context, 'BrowserNavigate', async (session, page) => {
    const base = /^https?:/i.test(page.url()) ? page.url() : undefined;
    let target: URL;
    try { target = new URL(input.url.trim(), base); } catch { return fail(`"${input.url}" is not a valid URL${base ? '' : ' (give a full http(s) URL)'}.`); }
    if (!session.policy.allows(target)) return fail(refusal(session, target.href));
    session.resetEvents();
    const open = async () => {
      try { return { status: (await page.goto(target.href, { waitUntil: 'domcontentloaded' }))?.status() ?? null, error: null }; }
      catch (error) { return { status: null, error: explain(error) }; }
    };
    const check = async (attempt: { status: number | null; error: string | null }) => {
      const off = await session.enforce(page);
      if (off) return fail(`Refused: ${target.href} redirected to ${off}, which is not a site this build may open; the tab was cleared. Allowed hosts: ${session.policy.describe()}.`);
      if (attempt.error) return fail(`Could not open ${target.href}: ${attempt.error}`);
      return null;
    };
    let attempt = await open();
    const stop = await check(attempt);
    if (stop) return stop;
    const unlock = await session.unlock(page);
    if (unlock === 'unlocked' && page.url() !== target.href) {
      // The password form sends the visitor to the home page: open the page that was asked for.
      attempt = await open();
      const again = await check(attempt);
      if (again) return again;
    }
    await page.waitForLoadState('load', { timeout: 15_000 }).catch(() => {});
    await session.idle(page, 5000);
    const lines = [`Opened ${page.url()}${attempt.status ? ` — HTTP ${attempt.status}` : ''} — "${(await page.title().catch(() => '')).slice(0, 120)}"`];
    const view = await layoutLine(page);
    if (view) lines.push(view);
    if (unlock === 'unlocked') lines.push('The store showed its password page; the storefront password from TARGET_SITE_INFO.txt was entered.');
    if (unlock === 'no-password') lines.push('The store shows its password page, and TARGET_SITE_INFO.txt has no store password (under "store pass:"), so its pages cannot be checked.');
    if (unlock === 'refused') lines.push('The store\'s password page did not accept the password in TARGET_SITE_INFO.txt.');
    lines.push(eventsLine(session));
    return unlock === 'no-password' || unlock === 'refused' ? fail(lines.join('\n')) : ok(lines.join('\n'));
  }),
};

const resizeSchema = z.object({
  width: z.number().int().min(200).max(MAX_WIDTH).describe('Viewport width in CSS pixels. The standard checks use 375 (mobile), 768 (tablet) and 1440 (desktop).'),
  height: z.number().int().min(200).max(4000).optional().describe('Viewport height (default 812 up to 480px wide, 1024 up to 1024px wide, otherwise 900).'),
});
export const browserResizeTool: ToolDef<typeof resizeSchema> = {
  name: 'BrowserResize',
  description: 'Sets your tab\'s viewport size (the page re-lays itself out; nothing reloads). Returns the new page size and whether anything overflows horizontally (with the elements reaching past the right edge).',
  schema: resizeSchema,
  parallelSafe: false,
  run: (input, context) => withBrowser(context, 'BrowserResize', async (session, page) => {
    const height = input.height ?? (input.width <= 480 ? 812 : input.width <= 1024 ? 1024 : 900);
    await page.setViewportSize({ width: input.width, height });
    await page.waitForTimeout(300);
    await session.idle(page, 3000);
    return ok([`Viewport set to ${input.width}×${height}.`, await layoutLine(page)].filter(Boolean).join('\n'));
  }),
};

const screenshotSchema = z.object({
  path: z.string().optional().describe('Where to save it in the project, ending in .png or .jpg (default qa/screenshots/browser/<agent>-<n>.png). Folders are created; an existing file is replaced.'),
  full_page: z.boolean().optional().describe('The whole page instead of just the viewport (lazy images are loaded first). Pages taller than 4000px are saved as numbered parts: <name>.png, <name>-2.png, …'),
  selector: z.string().optional().describe('Capture only this element (first visible match).'),
});
export const browserScreenshotTool: ToolDef<typeof screenshotSchema> = {
  name: 'BrowserScreenshot',
  description: 'Saves a screenshot of your tab into the project — the visible viewport by default, the whole page with full_page, or one element with selector. Returns the saved path(s) and size; look at a screenshot with Read (it shows images).',
  schema: screenshotSchema,
  parallelSafe: false,
  run: (input, context) => withBrowser(context, 'BrowserScreenshot', async (session, page) => {
    let raw = (input.path ?? '').trim() || `qa/screenshots/browser/${slug(session.label)}-${session.hub.nextShot()}.png`;
    let ext = path.extname(raw).toLowerCase();
    if (!ext) { raw += '.png'; ext = '.png'; }
    if (!['.png', '.jpg', '.jpeg'].includes(ext)) return fail('Screenshots are saved as .png or .jpg files.');
    const resolved = await resolvePath(context, raw);
    if ('error' in resolved) return fail(resolved.error);

    type Region = { x: number; y: number; width: number; height: number };
    let region: Region | null = null;
    let what = 'the viewport';
    let restore: number | null = null;
    if (input.selector) {
      const found = await find(page, { selector: input.selector }, 'element');
      if (typeof found === 'string') return fail(found);
      await found.locator.scrollIntoViewIfNeeded().catch(() => {});
      const box = await found.locator.boundingBox();
      if (!box || box.width < 1 || box.height < 1) return fail(`${found.label} has no visible box to capture.`);
      const scroll = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
      region = { x: Math.max(0, Math.floor(box.x + scroll.x)), y: Math.max(0, Math.floor(box.y + scroll.y)), width: Math.min(MAX_WIDTH, Math.ceil(box.width)), height: Math.ceil(box.height) };
      what = `the element ${found.label}`;
    } else if (input.full_page) {
      // Scroll through once so lazy images and scroll reveals load, then capture from the top.
      restore = await page.evaluate(async () => {
        const start = window.scrollY;
        const step = Math.max(200, window.innerHeight);
        for (let y = 0; y < document.body.scrollHeight; y += step) { window.scrollTo(0, y); await new Promise((resolve) => setTimeout(resolve, 80)); }
        window.scrollTo(0, 0);
        return start;
      }).catch(() => null);
      await page.waitForTimeout(400);
      await session.idle(page, 3000);
      const size = await page.evaluate(() => ({ width: Math.max(document.documentElement.scrollWidth, document.body?.scrollWidth ?? 0), height: Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0) }));
      region = { x: 0, y: 0, width: Math.min(MAX_WIDTH, size.width), height: size.height };
      what = 'the full page';
    }

    await mkdir(path.dirname(resolved.path), { recursive: true });
    const shoot = async (file: string, clip?: Region): Promise<string> => {
      const type = /\.png$/i.test(file) ? 'png' : 'jpeg';
      const area = clip ? { fullPage: true, clip } : {};
      let target = file;
      let buffer = await page.screenshot({ type, ...(type === 'jpeg' ? { quality: 85 } : {}), ...area });
      if (type === 'png' && buffer.length > MAX_IMAGE_BYTES) {
        // Too big for Read to show: the same picture as a JPEG.
        target = file.replace(/\.png$/i, '.jpg');
        buffer = await page.screenshot({ type: 'jpeg', quality: 80, ...area });
      }
      await writeFile(target, buffer);
      return target;
    };

    const saved: string[] = [];
    let note = '';
    try {
      if (!region) {
        const view = page.viewportSize();
        saved.push(`${rel(context, await shoot(resolved.path))}${view ? ` (${view.width}×${view.height})` : ''}`);
      } else {
        const end = region.y + region.height;
        for (let part = 0, y = region.y; y < end && part < MAX_PARTS; part++, y += PART_HEIGHT) {
          const height = Math.min(PART_HEIGHT, end - y);
          const file = part === 0 ? resolved.path : resolved.path.replace(/(\.[^./\\]+)$/, `-${part + 1}$1`);
          const out = await shoot(file, { x: region.x, y, width: region.width, height });
          saved.push(`${rel(context, out)} (${region.width}×${height}${region.height > PART_HEIGHT ? `, ${y - region.y}–${y - region.y + height}px` : ''})`);
        }
        const covered = MAX_PARTS * PART_HEIGHT;
        if (region.height > covered) note = `\nThe rest (${covered}–${region.height}px) was not captured: scroll there and take viewport screenshots.`;
      }
    } finally {
      if (restore !== null) await page.evaluate((y) => window.scrollTo(0, y), restore).catch(() => {});
    }
    const head = saved.length > 1 ? `Saved ${what} in ${saved.length} parts (it is ${region?.height}px tall):` : `Saved ${what}:`;
    return ok(`${head}\n${saved.map((line) => `- ${line}`).join('\n')}${note}\nLook at it with Read.`);
  }),
};

const clickSchema = z.object(targetFields);
export const browserClickTool: ToolDef<typeof clickSchema> = {
  name: 'BrowserClick',
  description: 'Clicks an element in your tab, found by selector or by its visible text / accessible name — to open menus, dropdowns, modals, tabs and accordions, or follow a link. Reports what changed: a new URL, aria-expanded flipping, dialogs now open, new console errors. Safety net: controls that would add to cart, check out, buy, subscribe, sign up or submit a form are never clicked, and links off the allowed sites are refused.',
  schema: clickSchema,
  parallelSafe: false,
  run: (input, context) => withBrowser(context, 'BrowserClick', async (session, page) => {
    if (!input.selector && !input.text) return fail('Give the element to click: selector or text.');
    const found = await find(page, input, 'element');
    if (typeof found === 'string') return fail(found);
    const info = await found.locator.evaluate((element) => {
      const control = element.closest('a[href], button, [role="button"], input, summary, label, [onclick]') ?? element;
      const tag = control.tagName.toLowerCase();
      const type = (control.getAttribute('type') || '').toLowerCase();
      const inForm = Boolean(control.closest('form'));
      return {
        tag,
        name: (control.getAttribute('aria-label') || control.textContent || control.getAttribute('title') || control.getAttribute('alt') || (control as HTMLInputElement).value || '').replace(/\s+/g, ' ').trim().slice(0, 80),
        idClass: `${control.id || ''} ${typeof (control as HTMLElement).className === 'string' ? (control as HTMLElement).className : ''}`.trim().slice(0, 200),
        isSubmit: inForm && ((tag === 'input' && (type === 'submit' || type === 'image')) || (tag === 'button' && (type === 'submit' || type === ''))),
        expanded: control.getAttribute('aria-expanded'),
      };
    });
    if (info.isSubmit || COMMERCE_CLICK_DENYLIST.test(info.name) || COMMERCE_CLICK_DENYLIST.test(info.idClass)) {
      return fail(`Not clicked: ${info.tag} "${info.name || found.label}" ${info.isSubmit ? 'submits a form' : 'looks like a cart, checkout, order or sign-up control'}. Those are never clicked during checks (they can create real carts, orders, sign-ups or emails); check them in the code instead.`);
    }
    const before = page.url();
    const mark = { blocked: session.events.blocked.length, console: session.events.console.length, notes: session.events.notes.length };
    const dialogsBefore = await openDialogs(page);
    await found.locator.click();
    await page.waitForTimeout(CLICK_SETTLE_MS);
    if (page.url() !== before) await page.waitForLoadState('domcontentloaded').catch(() => {});
    const refused = session.events.blocked.slice(mark.blocked);
    if (refused.length) await session.recover(page, before);
    const off = await session.enforce(page);
    const unlock = await session.unlock(page);
    await session.idle(page, 3000);

    const which = found.count > 1 ? ` (match ${input.index ?? 1} of ${found.count}${input.index ? '' : ' — pass index to pick another'})` : '';
    const lines = [`Clicked ${info.tag} "${info.name || found.label}"${which}.`];
    if (refused.length) lines.push(`Refused: the click tried to open ${refused.join(', ')}, which is not a site this build may open. The tab is on ${page.url()}.`);
    if (off) lines.push(`Refused: the click led to ${off}, which is not a site this build may open; the tab was cleared.`);
    const moved = !refused.length && !off && page.url() !== before;
    if (moved) lines.push(`The tab is now on ${page.url()}.`);
    if (unlock === 'unlocked') lines.push('The store showed its password page; the storefront password was entered.');
    if (page.url() === before) {
      const expanded = await found.locator.evaluate((element) => (element.closest('a[href], button, [role="button"], input, summary, label, [onclick]') ?? element).getAttribute('aria-expanded')).catch(() => null);
      if (info.expanded !== null && expanded !== null && expanded !== info.expanded) lines.push(`aria-expanded: ${info.expanded} → ${expanded}.`);
    }
    const dialogs = await openDialogs(page);
    if (dialogs !== dialogsBefore) lines.push(`Open dialogs: ${dialogsBefore} → ${dialogs}.`);
    const newErrors = session.events.console.length - mark.console;
    if (newErrors > 0) lines.push(`New console errors: ${newErrors} (BrowserLogs lists them).`);
    lines.push(...session.events.notes.slice(mark.notes));
    if (lines.length === 1) lines.push('No navigation, no aria-expanded or dialog change (take a screenshot to see what it did).');
    return refused.length || off ? fail(lines.join('\n')) : ok(lines.join('\n'));
  }),
};

const typeSchema = z.object({
  selector: targetFields.selector,
  text: z.string().optional().describe('The field\'s label, placeholder or accessible name.'),
  index: targetFields.index,
  value: z.string().optional().describe('Text to type into the field.'),
  key: z.string().optional().describe('A key to press afterwards (or on its own): Escape, Tab, ArrowDown, Enter, … Without a field it goes to whatever has focus — Escape is how to check that a modal closes.'),
  clear: z.boolean().optional().describe('Replace what the field holds (default true); false types after it.'),
});
export const browserTypeTool: ToolDef<typeof typeSchema> = {
  name: 'BrowserType',
  description: 'Types into a field in your tab (found by selector or by its label/placeholder) and/or presses a key — Escape to close a modal, Tab to move focus, arrow keys in menus. Enter is never pressed inside a form (that would submit it).',
  schema: typeSchema,
  parallelSafe: false,
  run: (input, context) => withBrowser(context, 'BrowserType', async (session, page) => {
    if (input.value === undefined && !input.key) return fail('Give a value to type, a key to press, or both.');
    let field: Found | null = null;
    if (input.selector || input.text) {
      const found = await find(page, input, 'field');
      if (typeof found === 'string') return fail(found);
      field = found;
    } else if (input.value !== undefined) {
      return fail('Give the field to type into (selector or text). Only a key can be pressed without one.');
    }
    if (input.key && /(^|\+)(numpad)?enter$/i.test(input.key.trim())) {
      const inForm = field
        ? await field.locator.evaluate((element) => Boolean(element.closest('form')))
        : await page.evaluate(() => Boolean(document.activeElement?.closest('form')));
      if (inForm) return fail('Not pressed: Enter inside a form would submit it, and forms are never submitted during checks (they can send real orders, sign-ups or emails).');
    }
    const before = page.url();
    const mark = { blocked: session.events.blocked.length, console: session.events.console.length };
    const dialogsBefore = await openDialogs(page);
    const lines: string[] = [];
    if (field && input.value !== undefined) {
      const secret = await field.locator.evaluate((element) => (element as HTMLInputElement).type === 'password').catch(() => false);
      if (input.clear === false) await field.locator.pressSequentially(input.value);
      else await field.locator.fill(input.value);
      lines.push(`Typed ${secret ? `${input.value.length} characters` : `"${input.value.slice(0, 80)}${input.value.length > 80 ? '…' : ''}"`} into ${field.label}.`);
    }
    if (input.key) {
      if (field) await field.locator.press(input.key.trim());
      else await page.keyboard.press(input.key.trim());
      lines.push(`Pressed ${input.key.trim()}${field ? ` in ${field.label}` : ''}.`);
    }
    await page.waitForTimeout(300);
    const refused = session.events.blocked.slice(mark.blocked);
    if (refused.length) {
      await session.recover(page, before);
      lines.push(`Refused: this tried to open ${refused.join(', ')}, which is not a site this build may open. The tab is on ${page.url()}.`);
    }
    const off = await session.enforce(page);
    if (off) lines.push(`Refused: this led to ${off}, which is not a site this build may open; the tab was cleared.`);
    else if (!refused.length && page.url() !== before) lines.push(`The tab is now on ${page.url()}.`);
    await session.idle(page, 2000);
    const dialogs = await openDialogs(page);
    if (dialogs !== dialogsBefore) lines.push(`Open dialogs: ${dialogsBefore} → ${dialogs}.`);
    const newErrors = session.events.console.length - mark.console;
    if (newErrors > 0) lines.push(`New console errors: ${newErrors} (BrowserLogs lists them).`);
    return off || refused.length ? fail(lines.join('\n')) : ok(lines.join('\n'));
  }),
};

const scrollSchema = z.object({
  to: z.enum(['top', 'bottom']).optional().describe('Jump to the top or the bottom of the page.'),
  y: z.number().int().min(0).optional().describe('Scroll so this many pixels from the top are at the top of the viewport.'),
  by: z.number().int().optional().describe('Scroll by this many pixels (negative = up). With nothing else given: one screen down.'),
  selector: z.string().optional().describe('Scroll until this element is in view.'),
  text: z.string().optional().describe('Scroll until the element with this visible text is in view.'),
});
export const browserScrollTool: ToolDef<typeof scrollSchema> = {
  name: 'BrowserScroll',
  description: 'Scrolls your tab — to the top or bottom, to a position, by an amount, or until an element is in view — and waits briefly so scroll animations and lazy content can run. Returns the new position.',
  schema: scrollSchema,
  parallelSafe: false,
  run: (input, context) => withBrowser(context, 'BrowserScroll', async (session, page) => {
    if (input.selector || input.text) {
      const found = await find(page, { selector: input.selector, text: input.selector ? undefined : input.text }, 'element');
      if (typeof found === 'string') return fail(found);
      await found.locator.scrollIntoViewIfNeeded();
    } else {
      await page.evaluate(({ to, y, by }) => {
        const height = Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0);
        if (to === 'top') window.scrollTo({ top: 0, behavior: 'instant' });
        else if (to === 'bottom') window.scrollTo({ top: height, behavior: 'instant' });
        else if (typeof y === 'number') window.scrollTo({ top: y, behavior: 'instant' });
        else window.scrollBy({ top: typeof by === 'number' ? by : Math.round(window.innerHeight * 0.9), behavior: 'instant' });
      }, { to: input.to, y: input.y, by: input.by });
    }
    await page.waitForTimeout(400);
    await session.idle(page, 2000);
    const where = await page.evaluate(() => ({ y: Math.round(window.scrollY), height: Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0), viewport: window.innerHeight }));
    return ok(`Scrolled to ${where.y}px of ${where.height}px (showing ${where.y}–${Math.min(where.height, where.y + where.viewport)}px).`);
  }),
};

const textSchema = z.object({
  selector: z.string().optional().describe('Only this element\'s text (first visible match). Default: the whole page.'),
  max_chars: z.number().int().min(500).max(100_000).optional().describe(`Cut the text after this many characters (default ${DEFAULT_TEXT_CHARS}).`),
});
export const browserTextTool: ToolDef<typeof textSchema> = {
  name: 'BrowserText',
  description: 'Returns the text your tab shows (what a visitor can read: hidden elements are left out), for the whole page or one element — to compare copy between the React site and the store.',
  schema: textSchema,
  parallelSafe: true,
  run: (input, context) => withBrowser(context, 'BrowserText', async (_session, page) => {
    let text: string;
    if (input.selector) {
      const found = await find(page, { selector: input.selector }, 'element');
      if (typeof found === 'string') return fail(found);
      text = await found.locator.innerText();
    } else {
      text = await page.evaluate(() => document.body?.innerText ?? '');
    }
    text = text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    const max = input.max_chars ?? DEFAULT_TEXT_CHARS;
    const head = `${page.url()} — "${(await page.title().catch(() => '')).slice(0, 120)}"${input.selector ? ` — ${input.selector}` : ''}`;
    if (!text) return ok(`${head}\n\n(no visible text)`);
    return ok(`${head}\n\n${text.length > max ? `${text.slice(0, max)}\n\n[text cut at ${max} of ${text.length} characters]` : text}`);
  }),
};

const logsSchema = z.object({
  clear: z.boolean().optional().describe('Empty the log after reading it, so the next read shows only what happens after this.'),
});
export const browserLogsTool: ToolDef<typeof logsSchema> = {
  name: 'BrowserLogs',
  description: 'Lists what went wrong in your tab since the current page was opened: console errors and uncaught exceptions, requests that failed or answered 4xx/5xx (broken images, scripts, fonts, API calls), and navigations the browser refused.',
  schema: logsSchema,
  parallelSafe: true,
  run: (input, context) => withBrowser(context, 'BrowserLogs', async (session, page) => {
    const { console: errors, failed, blocked, notes, dropped } = session.events;
    const section = (title: string, entries: string[]) => (entries.length ? [`${title} (${entries.length}):`, ...entries.map((entry) => `- ${entry}`)] : []);
    const lines = [
      ...section('Console errors', errors),
      ...section('Failed requests', failed),
      ...section('Refused navigations (not a site this build may open)', blocked),
      ...section('Notes', notes),
    ];
    if (dropped) lines.push(`(${dropped} more entries were not kept)`);
    if (input.clear) session.resetEvents();
    if (!lines.length) return ok(`No console errors, failed requests or refused navigations on ${page.url()}.`);
    return ok([`Page: ${page.url()}`, ...lines].join('\n'));
  }),
};

const waitSchema = z.object({
  selector: z.string().optional().describe('Wait for this element.'),
  text: z.string().optional().describe('Wait for an element with this visible text.'),
  state: z.enum(['visible', 'hidden']).optional().describe('For selector/text: wait until it is visible (default) or hidden.'),
  ms: z.number().int().min(0).max(30_000).optional().describe('Just pause this many milliseconds (for an animation to finish).'),
  timeout_ms: z.number().int().min(1000).max(60_000).optional().describe('Give up after this long (default 15000).'),
});
export const browserWaitTool: ToolDef<typeof waitSchema> = {
  name: 'BrowserWait',
  description: 'Waits in your tab: by default until the page is idle (network quiet, web fonts loaded); or until an element appears or disappears; or for a fixed pause.',
  schema: waitSchema,
  parallelSafe: false,
  run: (input, context) => withBrowser(context, 'BrowserWait', async (session, page) => {
    const timeout = input.timeout_ms ?? 15_000;
    if (input.ms !== undefined) {
      await page.waitForTimeout(input.ms);
      return ok(`Waited ${input.ms} ms.`);
    }
    if (input.selector || input.text) {
      const state = input.state ?? 'visible';
      const locator = input.selector ? page.locator(input.selector) : page.getByText(input.text ?? '');
      const label = input.selector ? `"${input.selector}"` : `the text "${input.text}"`;
      const started = Date.now();
      try {
        // Several matches: visible = any one of them is; hidden = none of them is (no visible match left).
        const visible = locator.filter({ visible: true }).first();
        await visible.waitFor({ state: state === 'visible' ? 'visible' : 'detached', timeout });
      } catch {
        return fail(`${label} did not become ${state} within ${timeout / 1000}s.`);
      }
      return ok(`${label} is ${state} (after ${((Date.now() - started) / 1000).toFixed(1)}s).`);
    }
    const idle = await session.idle(page, timeout);
    return ok(idle.idle
      ? `The page is idle (after ${(idle.ms / 1000).toFixed(1)}s).`
      : `The network did not go quiet within ${timeout / 1000}s; still loading: ${idle.open.join(', ') || 'unknown'}. Carry on, or wait again.`);
  }),
};

/** In a fixed order (the tools list is part of the cached prompt). */
export const BROWSER_TOOLS: ToolDef[] = [
  browserNavigateTool, browserResizeTool, browserScreenshotTool, browserClickTool, browserTypeTool,
  browserScrollTool, browserTextTool, browserLogsTool, browserWaitTool,
] as ToolDef[];

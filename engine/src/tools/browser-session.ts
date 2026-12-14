// The engine's browser: ONE headless Chromium per engine process, launched on the first browser tool
// call and closed when the process ends or is stopped — and inside it, one tab of its own for each
// agent (its own browser context: viewport, cookies, console log), so sub-agents checking pages at
// the same time never move each other's page. An agent's tab closes when that agent finishes.
//
// Playwright is found and launched the way the QA capture scripts do it
// (templates/factory/qa-capture/capture-lib.mjs → loadPlaywright): FACTORY_PW_ROOT / PW_ROOT first,
// then the node_modules folders above this file (the desktop app ships Playwright in
// resources/node_modules), imported at runtime so it never ends up inside the engine bundle.
//
// Every page is held to the NavigationPolicy (browser-policy.ts): main-frame navigations to other
// hosts are refused before any request leaves the browser, and a server redirect off the allowed
// hosts (which a browser follows on its own) is caught as soon as it lands and the tab is cleared.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Browser, BrowserContext, Page, Request, Route } from 'playwright';
import { NavigationPolicy } from './browser-policy';

type PlaywrightModule = typeof import('playwright');

/** 2026-12-13: Playwright's own Chromium is a separate download. When it is missing (a new PC, a
 *  cleaned disk), the installed Google Chrome is used, else Microsoft Edge (same rule as the page
 *  check's launchChromium in templates/factory/qa/qa-shared.mjs). */
const BROWSER_MISSING = /Executable doesn't exist|download new browsers|browserType\.launch:.*(ENOENT|not found)/i;
async function launchWithFallback(playwright: PlaywrightModule, options: Parameters<PlaywrightModule['chromium']['launch']>[0]): Promise<Browser> {
  try { return await playwright.chromium.launch(options); }
  catch (error) {
    if (!BROWSER_MISSING.test(error instanceof Error ? error.message : String(error))) throw error;
    for (const channel of ['chrome', 'msedge']) {
      try { return await playwright.chromium.launch({ ...options, channel }); } catch { /* try the next one */ }
    }
    throw new Error("No browser on this computer: Playwright's own Chromium is not installed, and neither Google Chrome nor Microsoft Edge was found");
  }
}

export const DEFAULT_VIEWPORT = { width: 1440, height: 900 };
export const NAV_TIMEOUT_MS = 45_000;
export const ACTION_TIMEOUT_MS = 10_000;
const MAX_EVENTS = 100;
/** Requests open longer than this (long polling, streams) do not keep a page from being idle. */
const LONG_REQUEST_MS = 8000;
const PASSWORD_INPUT = 'form[action*="/password"] input[type="password"], input#Password';

/** playwright's entry file, found like capture-lib.mjs finds it; null when it is not installed. */
export function findPlaywright(env: NodeJS.ProcessEnv = process.env, from = path.dirname(fileURLToPath(import.meta.url))): string | null {
  const roots: string[] = [];
  for (const value of [env.FACTORY_PW_ROOT, env.PW_ROOT]) if (value && value.trim()) roots.push(value.trim());
  for (let dir = from; ;) {
    roots.push(path.join(dir, 'node_modules'));
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  for (const root of roots) {
    for (const name of ['index.mjs', 'index.js']) {
      const candidate = path.join(root, 'playwright', name);
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

/** A Playwright error as one or two readable lines (its call log is long and mostly noise). */
export function explain(error: unknown): string {
  const lines = String(error instanceof Error ? error.message : error).split('\n').map((line) => line.trim()).filter(Boolean);
  const first = (lines[0] ?? 'unknown error').replace(/^[\w.]+: /, '');
  const hint = lines.slice(1).reverse().find((line) => /intercepts pointer events|not visible|not enabled|detached|outside of the viewport/i.test(line));
  return `${first}${hint ? ` (${hint.replace(/^- /, '')})` : ''}`.slice(0, 400);
}

const isInternal = (url: string) => url === 'about:blank' || url.startsWith('chrome-error:') || url === '';
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A navigation in a top-level frame. A new tab's first navigation (target=_blank, window.open) is
 *  issued before its frame exists — Playwright throws for frame() then — and is top-level too. */
function isMainFrame(request: Request): boolean {
  try { return request.frame().parentFrame() === null; } catch { return true; }
}

export interface BrowserHubOptions {
  workspace: string;
  /** playwright's entry file (default: findPlaywright()); null = no browser on this computer. */
  playwrightPath?: string | null;
  /** Extra Chromium flags (the tests map every host to this computer so nothing leaves it). */
  launchArgs?: string[];
  env?: NodeJS.ProcessEnv;
}

export class BrowserHub {
  readonly policy: NavigationPolicy;
  readonly playwrightPath: string | null;
  private launching: Promise<Browser> | null = null;
  private shutDown = false;
  private shots = 0;

  constructor(private readonly options: BrowserHubOptions) {
    this.policy = new NavigationPolicy(options.workspace, options.env ?? process.env);
    this.playwrightPath = options.playwrightPath === undefined ? findPlaywright(options.env ?? process.env) : options.playwrightPath;
  }

  get workspace(): string { return this.options.workspace; }
  get available(): boolean { return Boolean(this.playwrightPath); }

  /** A new agent's own tab (nothing opens until it is first used). */
  session(label: string): BrowserSession { return new BrowserSession(this, label); }

  /** Numbers default screenshot names across every agent of the process. */
  nextShot(): number { return ++this.shots; }

  /** The shared browser, launched on first use (and again if it crashed). */
  browser(): Promise<Browser> {
    if (this.shutDown) return Promise.reject(new Error('the browser is shut down because this session is ending'));
    if (!this.launching) {
      const launching = this.launch();
      this.launching = launching;
      launching.then(
        (browser) => { browser.on('disconnected', () => { if (this.launching === launching) this.launching = null; }); },
        () => { if (this.launching === launching) this.launching = null; },
      );
    }
    return this.launching;
  }

  private async launch(): Promise<Browser> {
    if (!this.playwrightPath) throw new Error('Playwright is not installed next to Manasites Engine, so there is no browser on this computer');
    const playwright = (await import(pathToFileURL(this.playwrightPath).href)) as PlaywrightModule;
    // Signals stay with the engine: it stops its agents, then closes the browser itself (Playwright's
    // own SIGINT handler would exit the process before the engine reports how the session ended).
    const options = { headless: true, args: this.options.launchArgs ?? [], handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false };
    const browser = await launchWithFallback(playwright, options);
    if (this.shutDown) {
      await browser.close().catch(() => {});
      throw new Error('the browser is shut down because this session is ending');
    }
    return browser;
  }

  /** Whether the browser is running, and how many agent tabs (contexts) it has open. */
  async stats(): Promise<{ launched: boolean; contexts: number }> {
    if (!this.launching) return { launched: false, contexts: 0 };
    try {
      const browser = await this.launching;
      return { launched: browser.isConnected(), contexts: browser.contexts().length };
    } catch { return { launched: false, contexts: 0 }; }
  }

  /** Closes the browser and every tab in it; later browser calls fail. Safe to call more than once. */
  async close(): Promise<void> {
    this.shutDown = true;
    const launching = this.launching;
    this.launching = null;
    if (!launching) return;
    try { await (await launching).close(); } catch { /* never started, or already gone */ }
  }
}

export interface PageEvents {
  /** Console errors and uncaught exceptions. */
  console: string[];
  /** Requests that failed or answered 4xx/5xx. */
  failed: string[];
  /** Navigations refused by the policy. */
  blocked: string[];
  /** Other things worth knowing (a tab the page tried to open, …). */
  notes: string[];
  dropped: number;
}
const emptyEvents = (): PageEvents => ({ console: [], failed: [], blocked: [], notes: [], dropped: 0 });

export type UnlockResult = 'none' | 'unlocked' | 'no-password' | 'refused';

/** One agent's tab: its own browser context with one page, created on first use. */
export class BrowserSession {
  events: PageEvents = emptyEvents();
  private creating: Promise<BrowserContext> | null = null;
  private current: Page | null = null;
  private opening: Promise<Page> | null = null;
  private closing: Promise<void> | null = null;
  private closed = false;
  private readonly inflight = new Map<Request, number>();

  constructor(readonly hub: BrowserHub, readonly label: string) {}

  get policy(): NavigationPolicy { return this.hub.policy; }

  /** This agent's page (opened in its own context on first use). */
  async page(): Promise<Page> {
    if (this.closed) throw new Error('this agent\'s browser tab is already closed');
    await this.policy.refresh();
    if (this.current && !this.current.isClosed()) return this.current;
    // Two parallel first calls (BrowserText + BrowserLogs) must share one page, not open two.
    this.opening ??= (async () => {
      const context = await this.context();
      const page = await context.newPage();
      page.setDefaultTimeout(ACTION_TIMEOUT_MS);
      page.setDefaultNavigationTimeout(NAV_TIMEOUT_MS);
      this.watch(page);
      this.current = page;
      return page;
    })().finally(() => { this.opening = null; });
    return this.opening;
  }

  private context(): Promise<BrowserContext> {
    if (!this.creating) {
      const creating = (async () => {
        const browser = await this.hub.browser();
        // Service workers are blocked so every request passes the navigation guard below.
        const context = await browser.newContext({ viewport: { ...DEFAULT_VIEWPORT }, serviceWorkers: 'block' });
        context.on('close', () => { if (this.creating === creating) { this.creating = null; this.current = null; } });
        await context.route('**/*', (route, request) => this.guard(route, request));
        if (this.closed) {
          await context.close().catch(() => {});
          throw new Error('this agent\'s browser tab is already closed');
        }
        return context;
      })();
      this.creating = creating;
      creating.catch(() => { if (this.creating === creating) this.creating = null; });
    }
    return this.creating;
  }

  /** Main-frame navigations (this tab, or a tab it opens) go only where the policy allows. */
  private async guard(route: Route, request: Request): Promise<void> {
    try {
      if (request.isNavigationRequest() && isMainFrame(request) && !this.policy.allows(request.url())) {
        this.record('blocked', request.url().slice(0, 300));
        await route.abort('blockedbyclient');
        return;
      }
      await route.continue();
    } catch { /* the page or the browser went away meanwhile */ }
  }

  private record(kind: 'console' | 'failed' | 'blocked' | 'notes', text: string) {
    const list = this.events[kind];
    if (list.length >= MAX_EVENTS) { this.events.dropped++; return; }
    list.push(text);
  }

  private watch(page: Page) {
    const short = (url: string) => (url.length > 200 ? `${url.slice(0, 200)}…` : url);
    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      // Chromium also logs every 4xx/5xx as "Failed to load resource": the failed-requests list has
      // those, with their URL.
      if (/^Failed to load resource:/.test(message.text())) return;
      const where = message.location();
      this.record('console', `${message.text().replace(/\s+/g, ' ').slice(0, 300)}${where?.url ? ` (${short(where.url)}${where.lineNumber ? `:${where.lineNumber}` : ''})` : ''}`);
    });
    page.on('pageerror', (error) => this.record('console', `Uncaught ${error.name}: ${error.message}`.replace(/\s+/g, ' ').slice(0, 300)));
    page.on('request', (request) => { this.inflight.set(request, Date.now()); });
    page.on('requestfinished', (request) => { this.inflight.delete(request); });
    page.on('requestfailed', (request) => {
      this.inflight.delete(request);
      const failure = request.failure()?.errorText ?? 'failed';
      // Refused navigations are listed as blocked; aborted ones are the browser cancelling its own
      // requests (a new page load, a media range request) and say nothing about the site.
      if (/ERR_BLOCKED_BY_CLIENT|ERR_ABORTED/i.test(failure)) return;
      this.record('failed', `${request.method()} ${short(request.url())} — ${failure}`);
    });
    page.on('response', (response) => {
      if (response.status() < 400) return;
      const request = response.request();
      this.record('failed', `HTTP ${response.status()} ${request.method()} ${short(response.url())} (${request.resourceType()})`);
    });
    page.on('popup', (popup) => {
      void (async () => {
        await popup.waitForLoadState('domcontentloaded', { timeout: 5000 }).catch(() => {});
        // Installed Chrome (the fallback when Playwright's Chromium is missing) reports the new tab's
        // first, empty document before its real address: wait a moment for the address.
        if (isInternal(popup.url())) await popup.waitForURL((next) => !isInternal(next.href), { timeout: 3000 }).catch(() => {});
        const url = popup.url();
        await popup.close().catch(() => {});
        this.record('notes', `The page opened a new tab${isInternal(url) ? '' : ` (${short(url)})`}; it was closed. Open allowed pages in this tab with BrowserNavigate.`);
      })();
    });
  }

  resetEvents() { this.events = emptyEvents(); }

  /** If a server redirect took the tab off the allowed hosts, clear it. Returns where it had gone. */
  async enforce(page: Page): Promise<string | null> {
    const url = page.url();
    if (isInternal(url) || this.policy.allows(url)) return null;
    await page.goto('about:blank').catch(() => {});
    return url;
  }

  /** A refused navigation leaves Chromium's error page behind: go back to where the tab was. */
  async recover(page: Page, before: string): Promise<void> {
    if (!page.url().startsWith('chrome-error:')) return;
    await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => null);
    if (page.url().startsWith('chrome-error:') && !isInternal(before) && this.policy.allows(before)) {
      await page.goto(before, { waitUntil: 'domcontentloaded' }).catch(() => null);
    }
  }

  /**
   * Shopify's storefront password page, on the store only (never on the React site): enters the
   * workspace's store password and submits it, as capture-lib.mjs handlePassword does. The password
   * never appears in a tool result.
   */
  async unlock(page: Page): Promise<UnlockResult> {
    if (!this.policy.isStore(page.url()) || !(await isPasswordPage(page))) return 'none';
    const password = this.policy.password();
    if (!password) return 'no-password';
    // Some themes keep the form in a closed <details> modal ("Enter using password").
    await page.evaluate((selector) => {
      const details = document.querySelector(selector)?.closest('details');
      if (details && !details.open) details.open = true;
    }, PASSWORD_INPUT).catch(() => {});
    const input = page.locator(PASSWORD_INPUT).first();
    try {
      await input.fill(password, { timeout: 5000 });
    } catch {
      await page.evaluate(({ selector, value }) => {
        const field = document.querySelector<HTMLInputElement>(selector);
        if (field) { field.value = value; field.dispatchEvent(new Event('input', { bubbles: true })); }
      }, { selector: PASSWORD_INPUT, value: password }).catch(() => {});
    }
    // The form posts and the store answers with a page: the home page (accepted) or the password page again.
    const answered = page.waitForEvent('framenavigated', { predicate: (frame) => frame === page.mainFrame(), timeout: 10_000 }).catch(() => null);
    const submit = page.locator('form[action*="/password"] [type="submit"], form[action*="/password"] button:not([type])').first();
    let submitted = false;
    if (await submit.count().catch(() => 0)) submitted = await submit.click({ timeout: 5000 }).then(() => true, () => false);
    if (!submitted) {
      submitted = await input.press('Enter', { timeout: 5000 }).then(() => true, () => false);
      if (!submitted) await page.evaluate((selector) => document.querySelector(selector)?.closest('form')?.requestSubmit(), PASSWORD_INPUT).catch(() => {});
    }
    await answered;
    await page.waitForLoadState('domcontentloaded').catch(() => {});
    return (await isPasswordPage(page)) ? 'refused' : 'unlocked';
  }

  /**
   * Waits until the page's network has been quiet for `quietMs` (requests open longer than 8s, such as
   * long polling, do not count) and its web fonts are ready — or until `timeoutMs` passes.
   */
  async idle(page: Page, timeoutMs: number, quietMs = 500): Promise<{ idle: boolean; ms: number; open: string[] }> {
    const started = Date.now();
    let quietSince = started;
    let open: Request[] = [];
    while (Date.now() - started < timeoutMs) {
      const now = Date.now();
      open = [...this.inflight.entries()].filter(([, at]) => now - at < LONG_REQUEST_MS).map(([request]) => request);
      if (open.length) quietSince = now;
      else if (now - quietSince >= quietMs) break;
      await sleep(100);
    }
    const idle = open.length === 0 && Date.now() - quietSince >= Math.min(quietMs, timeoutMs);
    const left = Math.max(500, timeoutMs - (Date.now() - started));
    await Promise.race([page.evaluate(() => document.fonts?.ready.then(() => true)).catch(() => false), sleep(Math.min(left, 3000))]);
    return { idle, ms: Date.now() - started, open: open.slice(0, 5).map((request) => request.url().slice(0, 160)) };
  }

  /** Closes this agent's tab (its context); every caller waits for the same close. The shared
   *  browser stays up for the other agents. */
  close(): Promise<void> {
    this.closing ??= (async () => {
      this.closed = true;
      const creating = this.creating;
      this.creating = null;
      this.current = null;
      this.inflight.clear();
      if (!creating) return;
      try { await (await creating).close(); } catch { /* never opened, or the browser is gone */ }
    })();
    return this.closing;
  }
}

async function isPasswordPage(page: Page): Promise<boolean> {
  return page.evaluate((selector) => /^\/password\/?$/.test(location.pathname) || Boolean(document.querySelector(selector)), PASSWORD_INPUT).catch(() => false);
}

// The browser tools (--chrome) against local sites only: the QA fixture sites (tests/fixtures/qa)
// plus a password-protected "store" served here. Chromium's resolver maps the test hostnames to this
// computer and every other name to NOTFOUND, so nothing can leave the machine even if a guard failed.
// No API calls: the agent tests use the scripted fake model.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { BetaMessageStreamParams } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startFixtureSites, type FixtureSites } from '../../tests/fixtures/qa/fixture-sites';
import { Session } from '../src/agent';
import { ScriptedModelClient, type ScriptHandler, type ScriptedTurn } from '../src/client';
import { CostMeter } from '../src/cost';
import { Emitter } from '../src/events';
import { DEFAULT_ALLOW, DEFAULT_DENY, permissionsFrom } from '../src/permissions';
import { commandEnv, findBash } from '../src/tools/bash';
import { COMMERCE_CLICK_DENYLIST } from '../src/tools/browser';
import { NavigationPolicy, parseTargetSiteInfo, readTargets } from '../src/tools/browser-policy';
import { BrowserHub, findPlaywright, type BrowserSession } from '../src/tools/browser-session';
import { ALL_TOOLS, BROWSER_TOOLS, runTool, toolsFor } from '../src/tools/index';
import type { ToolContext } from '../src/tools/types';

const PASSWORD = 'sesame-open-42';
const playwright = findPlaywright();

let tmp: string;
const text = (result: { content: unknown }) => (typeof result.content === 'string' ? result.content : JSON.stringify(result.content));
const pngSize = (buffer: Buffer) => ({ width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) });

beforeAll(async () => { tmp = await mkdtemp(path.join(tmpdir(), 'tb-engine-browser-')); });
afterAll(async () => { await rm(tmp, { recursive: true, force: true }); });

// ---- where pages may open ------------------------------------------------------------------------

describe('the navigation policy', () => {
  it('reads the React site, the store and the storefront password from TARGET_SITE_INFO.txt as the scaffolder writes it', () => {
    const scaffolded = parseTargetSiteInfo(`target site:\n\nhttps://wild.preview.example.app\n\nshopify store:\n\nhttps://wild-sacred.myshopify.com/\n\nstore pass:\n\n${PASSWORD}\n`);
    expect(scaffolded).toEqual({ reactUrls: ['https://wild.preview.example.app'], storeUrls: ['https://wild-sacred.myshopify.com/'], password: PASSWORD });
    expect(parseTargetSiteInfo('target site:\nhttps://r.example.com\nshopify store:\nhttps://s.myshopify.com\nstore pass:\n').password).toBeNull();
    expect(parseTargetSiteInfo('https://r.example.com\nhttps://s.myshopify.com\nstore pass: open sesame\n')).toEqual({ reactUrls: ['https://r.example.com'], storeUrls: ['https://s.myshopify.com'], password: 'open sesame' });
  });

  it('allows the React host and every store host (job.json, theme.json) — nothing else, not even other local ports', async () => {
    const workspace = path.join(tmp, 'policy');
    await mkdir(path.join(workspace, 'qa', 'state'), { recursive: true });
    await writeFile(path.join(workspace, 'TARGET_SITE_INFO.txt'), 'target site:\n\nhttps://wild.preview.example.app\n\nshopify store:\n\nhttps://wild-sacred.myshopify.com/\n\nstore pass:\n\n\n');
    await writeFile(path.join(workspace, 'job.json'), JSON.stringify({ react_url: 'https://wild.preview.example.app', store_url: 'https://wild-sacred.myshopify.com' }));
    await writeFile(path.join(workspace, 'qa', 'state', 'theme.json'), JSON.stringify({ host: 'wild-sacred-2.myshopify.com', dev_theme_id: 7, preview_base: 'https://wild-sacred-2.myshopify.com?preview_theme_id=7' }));
    const targets = await readTargets(workspace, { STORE_PASSWORD: 'from-env' });
    expect(targets.password).toBe('from-env');   // the runner's STORE_PASSWORD when the file has none
    const policy = new NavigationPolicy(workspace, {});
    await policy.refresh(true);
    for (const url of ['https://wild.preview.example.app/about', 'https://wild-sacred.myshopify.com/pages/about?preview_theme_id=7', 'https://wild-sacred-2.myshopify.com/']) expect(policy.allows(url), url).toBe(true);
    for (const url of ['http://localhost:5173/', 'http://127.0.0.1:9/x', 'http://127.0.0.1/', 'https://example.com/', 'https://evil.wild.preview.example.app/', 'https://myshopify.com/', 'https://admin.shopify.com/store/wild-sacred', 'file:///C:/Windows/win.ini', 'ftp://127.0.0.1/', 'http://[::1]:5173/', 'not a url']) expect(policy.allows(url), url).toBe(false);
    expect(policy.isStore('https://wild-sacred.myshopify.com/password')).toBe(true);
    expect(policy.isStore('https://wild.preview.example.app/password')).toBe(false);   // never type the store password on the React site
    expect(policy.password()).toBeNull();
  });

  it('allows a local reference (a build without a link) on its own port only', async () => {
    const workspace = path.join(tmp, 'local-reference');
    await mkdir(workspace, { recursive: true });
    await writeFile(path.join(workspace, 'TARGET_SITE_INFO.txt'), 'target site:\n\nhttp://local-reference.invalid\n\nshopify store:\n\nhttps://wild-sacred.myshopify.com/\n');
    await writeFile(path.join(workspace, 'job.json'), JSON.stringify({ react_url: 'http://127.0.0.1:41234', store_url: 'https://wild-sacred.myshopify.com' }));
    const policy = new NavigationPolicy(workspace, {});
    await policy.refresh(true);
    for (const url of ['http://127.0.0.1:41234/', 'http://127.0.0.1:41234/about', 'http://localhost:41234/']) expect(policy.allows(url), url).toBe(true);
    for (const url of ['http://127.0.0.1:41235/', 'http://127.0.0.1/', 'http://localhost:3000/api/factory/jobs']) expect(policy.allows(url), url).toBe(false);
    expect(policy.describe()).toBe('127.0.0.1:41234, wild-sacred.myshopify.com, local-reference.invalid');
  });

  it('tells two sites on one host apart by port', async () => {
    const workspace = path.join(tmp, 'ports');
    await mkdir(workspace, { recursive: true });
    await writeFile(path.join(workspace, 'TARGET_SITE_INFO.txt'), 'target site:\n\nhttp://127.0.0.1:5001/\n\nshopify store:\n\nhttp://127.0.0.1:5002/\n');
    const policy = new NavigationPolicy(workspace, {});
    await policy.refresh(true);
    expect(policy.isStore('http://127.0.0.1:5002/password')).toBe(true);
    expect(policy.isStore('http://127.0.0.1:5001/password')).toBe(false);
  });

  it('uses the QA capture\'s click safety net, unchanged', () => {
    const lib = readFileSync(path.resolve('templates/factory/qa-capture/capture-lib.mjs'), 'utf8');
    const source = /export const COMMERCE_CLICK_DENYLIST = \/(.+)\/i;/.exec(lib)?.[1];
    expect(source).toBe(COMMERCE_CLICK_DENYLIST.source);
  });

  it('finds Playwright the way the capture scripts do, and offers the browser tools only with a browser', () => {
    expect(playwright).toMatch(/node_modules[\\/]playwright[\\/]index\.m?js$/);
    expect(findPlaywright({ PW_ROOT: path.resolve('node_modules') }, tmp)).toBe(path.resolve('node_modules', 'playwright', 'index.mjs'));
    expect(findPlaywright({}, tmp)).toBeNull();   // nothing above a temp folder
    const allowed = new Set(ALL_TOOLS.map((tool) => tool.name));
    const names = BROWSER_TOOLS.map((tool) => tool.name);
    expect(names).toEqual(['BrowserNavigate', 'BrowserResize', 'BrowserScreenshot', 'BrowserClick', 'BrowserType', 'BrowserScroll', 'BrowserText', 'BrowserLogs', 'BrowserWait']);
    for (const kind of ['main', 'general-purpose', 'explore'] as const) {
      expect(toolsFor(allowed, kind).map((tool) => tool.name)).not.toContain('BrowserNavigate');
      expect(toolsFor(allowed, kind, { browser: true }).map((tool) => tool.name).slice(-names.length)).toEqual(names);
    }
  });
});

// ---- the tools, on local sites -------------------------------------------------------------------

/** A password-protected "store" (Shopify's /password flow) with pages that misbehave on purpose. */
function startStore(onElsewhere: () => void): Promise<{ store: Server; elsewhere: Server }> {
  const body = (request: IncomingMessage) => new Promise<string>((resolve) => { let data = ''; request.on('data', (chunk) => { data += chunk; }); request.on('end', () => resolve(data)); });
  const html = (title: string, content: string) => `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head><body style="margin:0;font-family:sans-serif">${content}</body></html>`;
  const passwordPage = (error = '') => html('Opening soon', `<h1>Opening soon</h1>${error}<form method="post" action="/password"><input type="password" name="password" id="Password"><button type="submit" name="commit">Enter</button></form>`);
  let elsewherePort = 0;
  const pages: Record<string, string> = {
    '/': html('Store home', '<h1>Store home</h1><p>Botanical rituals, made for today.</p>'),
    '/pages/about': html('About — store', '<h1>Our story</h1><p>Two sisters started blending teas in a converted barn in 2019.</p>'),
    '/broken': html('Broken', `<h1>Broken</h1><img src="/missing.png" alt=""><script>console.error('hero script failed'); fetch('/api/fail'); setTimeout(function () { throw new Error('carousel exploded'); }, 0);</script>`),
    '/wide': html('Wide', '<h1>Wide</h1><div class="hero__grid" style="width:600px;height:40px;background:#c33"></div>'),
    '/tall': html('Tall', '<div style="height:9000px;background:linear-gradient(#fde,#9cf)"></div>'),
    '/later': html('Later', '<p id="spinner">Loading…</p><script>setTimeout(function () { document.getElementById("spinner").remove(); var p = document.createElement("p"); p.id = "ready"; p.textContent = "Reviews loaded"; document.body.appendChild(p); }, 600);</script>'),
    '/forms': html('Forms', '<form action="/contact" method="post"><label>Email <input name="email" type="email" placeholder="you@example.com"></label><button>Send message</button></form><button type="button" id="menu" aria-expanded="false" aria-label="Open menu" onclick="this.setAttribute(\'aria-expanded\', this.getAttribute(\'aria-expanded\') === \'true\' ? \'false\' : \'true\'); document.getElementById(\'drawer\').hidden = !document.getElementById(\'drawer\').hidden">☰</button><nav id="drawer" hidden><a href="/pages/about">About</a></nav>'),
  };
  const store = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', 'http://store.local');
    const send = (status: number, content: string, headers: Record<string, string> = {}) => { response.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...headers }); response.end(content); };
    if (url.pathname === '/away') { send(302, '', { location: `http://elsewhere.test:${elsewherePort}/` }); return; }
    if (url.pathname === '/password' && request.method === 'POST') {
      const form = new URLSearchParams(await body(request));
      if (form.get('password') === PASSWORD) send(302, '', { location: '/', 'set-cookie': 'storefront_digest=ok; Path=/; HttpOnly' });
      else send(200, passwordPage('<p class="error">Wrong password</p>'));
      return;
    }
    if (url.pathname === '/password') { send(200, passwordPage()); return; }
    if (!(request.headers.cookie ?? '').includes('storefront_digest=ok')) { send(302, '', { location: '/password' }); return; }
    if (url.pathname === '/missing.png') { send(404, 'nope'); return; }
    if (url.pathname === '/api/fail') { send(500, '{"error":"boom"}', { 'content-type': 'application/json' }); return; }
    if (url.pathname === '/popups') { send(200, html('Popups', `<a href="http://elsewhere.test:${elsewherePort}/tab" target="_blank">Elsewhere in a tab</a> <a href="/pages/about" target="_blank">About in a tab</a>`)); return; }
    const page = pages[url.pathname];
    send(page ? 200 : 404, page ?? html('Not found', '<h1>404</h1>'));
  });
  const elsewhere = createServer((_request, response) => { onElsewhere(); response.writeHead(200, { 'content-type': 'text/html' }); response.end('<h1>Somewhere else</h1>'); });
  return new Promise((resolve) => store.listen(0, '127.0.0.1', () => elsewhere.listen(0, '127.0.0.1', () => {
    elsewherePort = (elsewhere.address() as AddressInfo).port;
    resolve({ store, elsewhere });
  })));
}

const closeServer = (server: Server) => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); });
const LOCAL_ONLY = ['--host-resolver-rules=MAP react.test 127.0.0.1, MAP demo-shop.myshopify.com 127.0.0.1, MAP elsewhere.test 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1', '--no-proxy-server'];

describe.runIf(Boolean(playwright))('the browser tools (local fixture sites, headless Chromium)', () => {
  let sites: FixtureSites;
  let servers: { store: Server; elsewhere: Server };
  let elsewhereHits = 0;
  let workspace: string;
  let hub: BrowserHub;
  let react: string;
  let shop: string;
  let session: BrowserSession;

  const context = (browser: BrowserSession, overrides: Partial<ToolContext> = {}): ToolContext => ({
    workspace, permissions: permissionsFrom(DEFAULT_ALLOW, DEFAULT_DENY), readState: new Map(), signal: new AbortController().signal,
    commandEnv: commandEnv(), bashPath: null, todos: [], browser, ...overrides,
  });
  const run = (name: string, input: Record<string, unknown> = {}, browser = session) => runTool(BROWSER_TOOLS, name, input, context(browser));

  beforeAll(async () => {
    sites = await startFixtureSites();
    servers = await startStore(() => { elsewhereHits++; });
    react = sites.reactBase.replace('127.0.0.1', 'react.test');
    shop = `http://demo-shop.myshopify.com:${(servers.store.address() as AddressInfo).port}`;
    workspace = path.join(tmp, 'ws');
    await mkdir(workspace, { recursive: true });
    await writeFile(path.join(workspace, 'TARGET_SITE_INFO.txt'), `target site:\n\n${react}\n\nshopify store:\n\n${shop}/\n\nstore pass:\n\n${PASSWORD}\n`);
    hub = new BrowserHub({ workspace, launchArgs: LOCAL_ONLY });
    session = hub.session('specialist 5');
  }, 60_000);
  afterAll(async () => {
    await hub?.close();
    await sites?.close();
    if (servers) { await closeServer(servers.store); await closeServer(servers.elsewhere); }
  });

  it('opens nothing until first used, then one browser for every tab', async () => {
    expect(await hub.stats()).toEqual({ launched: false, contexts: 0 });
    const opened = await run('BrowserNavigate', { url: `${react}/` });
    expect(opened.isError).toBeFalsy();
    expect(text(opened)).toMatch(/^Opened http:\/\/react\.test:\d+\/ — HTTP 200 — "Wild & Sacred"/);
    expect(text(opened)).toContain('Viewport 1440×900');
    expect(text(opened)).toContain('no horizontal overflow');
    expect(text(opened)).toContain('console errors: 0 · failed requests: 0');
    expect(await hub.stats()).toEqual({ launched: true, contexts: 1 });
  }, 60_000);

  it('reads the visible text, opens toggles and modals, and presses Escape', async () => {
    await run('BrowserNavigate', { url: `${react}/` });
    const page = text(await run('BrowserText'));
    expect(page).toContain('Handcrafted botanical rituals for modern life.');
    expect(page).not.toContain('Twelve photographs');   // the modal is hidden
    expect(page).not.toContain('Chamomile');             // and so is the ingredient list

    expect(text(await run('BrowserClick', { text: 'Show ingredients' }))).toMatch(/Clicked button "Show ingredients"\.\naria-expanded: false → true\./);
    expect(text(await run('BrowserText', { selector: '#hero' }))).toContain('Chamomile');
    expect(text(await run('BrowserClick', { text: 'open gallery' }))).toContain('Open dialogs: 0 → 1.');
    expect(text(await run('BrowserText'))).toContain('Twelve photographs of the studio');
    // This fixture's modal has no Escape handler: it stays open and covers the page, and a click
    // under it says what is in the way.
    expect(text(await run('BrowserType', { key: 'Escape' }))).toBe('Pressed Escape.');
    const covered = await run('BrowserClick', { selector: 'header a[href="/about"]' });
    expect(covered.isError).toBe(true);
    expect(text(covered)).toMatch(/^BrowserClick: Timeout 10000ms exceeded\. \(.*intercepts pointer events/);
    // "About" matches the nav link exactly ("About us" in the footer only as a part).
    await run('BrowserNavigate', { url: `${react}/` });
    expect(text(await run('BrowserClick', { text: 'About' }))).toMatch(/^Clicked a "About"\.\nThe tab is now on http:\/\/react\.test:\d+\/about\./);
  }, 60_000);

  it('never clicks cart / checkout / submit controls and never presses Enter in a form', async () => {
    await run('BrowserNavigate', { url: `${react}/` });
    const cart = await run('BrowserClick', { text: 'Add to cart' });
    expect(cart.isError).toBe(true);
    expect(text(cart)).toMatch(/^Not clicked: button "Add to cart" looks like a cart, checkout, order or sign-up control/);
    await run('BrowserNavigate', { url: `${shop}/forms` });
    expect(text(await run('BrowserClick', { text: 'Send message' }))).toMatch(/^Not clicked: button "Send message" submits a form/);
    expect(text(await run('BrowserType', { text: 'Email', value: 'qa@example.com' }))).toContain('Typed "qa@example.com" into the text "Email".');
    expect(text(await run('BrowserType', { text: 'Email', key: 'Enter' }))).toMatch(/^Not pressed: Enter inside a form would submit it/);
    // An icon button found by its aria-label; the menu opens.
    const menu = text(await run('BrowserClick', { text: 'Open menu' }));
    expect(menu).toContain('aria-expanded: false → true.');
    expect(text(await run('BrowserText'))).toContain('About');
  }, 60_000);

  it('refuses every other site: typed URLs, links, new tabs and server redirects', async () => {
    const typed = await run('BrowserNavigate', { url: 'https://example.com/' });
    expect(typed.isError).toBe(true);
    expect(text(typed)).toMatch(/^Refused: https:\/\/example\.com\/ is not a site this build may open\. Allowed hosts: demo-shop\.myshopify\.com, react\.test/);
    expect(text(await run('BrowserNavigate', { url: 'file:///C:/Windows/win.ini' }))).toMatch(/^Refused/);

    await run('BrowserNavigate', { url: `${react}/` });
    const link = await run('BrowserClick', { text: 'Instagram' });
    expect(link.isError).toBe(true);
    expect(text(link)).toMatch(/Refused: the click tried to open https:\/\/instagram\.com\/wildsacred, which is not a site this build may open\. The tab is on http:\/\/react\.test:\d+\/\./);
    expect(text(await run('BrowserText'))).toContain('Handcrafted botanical rituals');   // still on the page

    await run('BrowserNavigate', { url: `${shop}/popups` });
    const tab = await run('BrowserClick', { text: 'Elsewhere in a tab' });
    expect(text(tab)).toMatch(/Refused: the click tried to open http:\/\/elsewhere\.test:\d+\/tab/);
    expect(text(await run('BrowserClick', { text: 'About in a tab' }))).toMatch(/opened a new tab \(http:\/\/demo-shop\.myshopify\.com:\d+\/pages\/about\); it was closed/);
    expect(elsewhereHits).toBe(0);   // nothing so far reached the other site

    // A redirect is followed by the browser itself: it is caught on arrival and the tab is cleared.
    const redirected = await run('BrowserNavigate', { url: `${shop}/away` });
    expect(redirected.isError).toBe(true);
    expect(text(redirected)).toMatch(/^Refused: http:\/\/demo-shop\.myshopify\.com:\d+\/away redirected to http:\/\/elsewhere\.test:\d+\/, which is not a site this build may open; the tab was cleared\./);
    expect(text(await run('BrowserText'))).toMatch(/^about:blank/);

    const logs = text(await run('BrowserLogs'));
    expect(logs).not.toContain('ERR_BLOCKED_BY_CLIENT');
  }, 60_000);

  it('passes the store password page with the workspace password, then opens the page that was asked for', async () => {
    const fresh = hub.session('password check');
    try {
      const opened = await run('BrowserNavigate', { url: `${shop}/pages/about?preview_theme_id=7` }, fresh);
      expect(opened.isError).toBeFalsy();
      expect(text(opened)).toMatch(/^Opened http:\/\/demo-shop\.myshopify\.com:\d+\/pages\/about\?preview_theme_id=7 — HTTP 200 — "About — store"/);
      expect(text(opened)).toContain('the storefront password from TARGET_SITE_INFO.txt was entered');
      expect(text(opened)).not.toContain(PASSWORD);
      // The cookie stays with this tab: the next store page opens straight away.
      expect(text(await run('BrowserNavigate', { url: `${shop}/` }, fresh))).not.toContain('password');
    } finally {
      await fresh.close();
    }

    const wrong = path.join(tmp, 'wrong');
    await mkdir(wrong, { recursive: true });
    await writeFile(path.join(wrong, 'TARGET_SITE_INFO.txt'), `target site:\n\n${react}\n\nshopify store:\n\n${shop}/\n\nstore pass:\n\nnot-it\n`);
    const other = new BrowserHub({ workspace: wrong, launchArgs: LOCAL_ONLY });
    try {
      const refused = await runTool(BROWSER_TOOLS, 'BrowserNavigate', { url: `${shop}/` }, { ...context(other.session('x')), workspace: wrong });
      expect(refused.isError).toBe(true);
      expect(text(refused)).toContain('did not accept the password in TARGET_SITE_INFO.txt');
      expect(text(refused)).not.toContain('not-it');
    } finally {
      await other.close();
    }
  }, 90_000);

  it('collects console errors, uncaught exceptions and failed requests per page', async () => {
    const opened = text(await run('BrowserNavigate', { url: `${shop}/broken` }));
    expect(opened).toMatch(/console errors: 2 · failed requests: [23] \(BrowserLogs lists them\)/);
    const logs = text(await run('BrowserLogs', { clear: true }));
    expect(logs).toMatch(/Console errors \(2\):\n- hero script failed[^\n]*\n- Uncaught Error: carousel exploded/);
    expect(logs).toMatch(/HTTP 404 GET http:\/\/demo-shop\.myshopify\.com:\d+\/missing\.png \(image\)/);
    expect(logs).toMatch(/HTTP 500 GET http:\/\/demo-shop\.myshopify\.com:\d+\/api\/fail \(fetch\)/);
    expect(text(await run('BrowserLogs'))).toMatch(/^No console errors, failed requests or refused navigations on http:\/\/demo-shop/);
  }, 60_000);

  it('sets the viewport, reports horizontal overflow, and saves screenshots into the project (tall pages in parts)', async () => {
    await run('BrowserNavigate', { url: `${shop}/wide` });
    const mobile = text(await run('BrowserResize', { width: 375 }));
    expect(mobile).toContain('Viewport set to 375×812.');
    expect(mobile).toMatch(/HORIZONTAL OVERFLOW: the page is 600px wide in a 375px viewport — reaching past the right edge: div\.hero__grid \(right edge 600px\)/);
    const shot = await run('BrowserScreenshot', { path: 'qa/screenshots/about/shopify-mobile.png' });
    expect(text(shot)).toContain('- qa/screenshots/about/shopify-mobile.png (375×812)');
    expect(pngSize(await readFile(path.join(workspace, 'qa/screenshots/about/shopify-mobile.png')))).toEqual({ width: 375, height: 812 });
    expect(text(await run('BrowserResize', { width: 768 }))).toContain('Viewport set to 768×1024.');
    expect(text(await run('BrowserResize', { width: 1440 }))).toContain('no horizontal overflow');
    const element = text(await run('BrowserScreenshot', { selector: '.hero__grid' }));
    expect(element).toMatch(/^Saved the element "\.hero__grid":\n- qa\/screenshots\/browser\/specialist-5-\d+\.png \(600×40\)/);
    expect(pngSize(await readFile(path.join(workspace, /- (\S+\.png)/.exec(element)![1])))).toEqual({ width: 600, height: 40 });

    await run('BrowserNavigate', { url: `${shop}/tall` });
    const full = text(await run('BrowserScreenshot', { path: 'qa/screenshots/tall/full.png', full_page: true }));
    expect(full).toMatch(/^Saved the full page in 3 parts \(it is 9000px tall\):/);
    expect(full).toContain('qa/screenshots/tall/full-3.png (1440×1000, 8000–9000px)');
    for (const [file, height] of [['full.png', 4000], ['full-2.png', 4000], ['full-3.png', 1000]] as const) {
      expect(pngSize(await readFile(path.join(workspace, 'qa/screenshots/tall', file)))).toEqual({ width: 1440, height });
    }
    expect((await run('BrowserScreenshot', { path: '../outside.png' })).isError).toBe(true);
    expect(text(await run('BrowserScreenshot', { path: 'shot.gif' }))).toMatch(/\.png or \.jpg/);
    // Read shows it as an image.
    const image = await runTool(ALL_TOOLS, 'Read', { file_path: 'qa/screenshots/tall/full-3.png' }, context(session));
    expect(Array.isArray(image.content) && image.content[0]).toMatchObject({ type: 'image', source: { media_type: 'image/png' } });
  }, 90_000);

  it('scrolls and waits for idle, for an element, or for it to go away', async () => {
    await run('BrowserNavigate', { url: `${shop}/tall` });
    expect(text(await run('BrowserScroll', { to: 'bottom' }))).toMatch(/^Scrolled to 8100px of 9000px \(showing 8100–9000px\)\.$/);
    expect(text(await run('BrowserScroll', { y: 1000 }))).toMatch(/^Scrolled to 1000px/);
    expect(text(await run('BrowserScroll', { by: -400 }))).toMatch(/^Scrolled to 600px/);
    expect(text(await run('BrowserScroll', {}))).toMatch(/^Scrolled to 1410px/);

    await run('BrowserNavigate', { url: `${shop}/later` });
    expect(text(await run('BrowserWait', { text: 'Reviews loaded' }))).toMatch(/^the text "Reviews loaded" is visible/);
    expect(text(await run('BrowserWait', { selector: '#spinner', state: 'hidden' }))).toMatch(/is hidden/);
    expect(text(await run('BrowserWait', { selector: '#never', timeout_ms: 1000 }))).toMatch(/did not become visible within 1s/);
    expect(text(await run('BrowserWait'))).toMatch(/^The page is idle/);
    expect(text(await run('BrowserWait', { ms: 50 }))).toBe('Waited 50 ms.');
  }, 60_000);

  it('gives every agent its own tab: viewport, page and logs stay apart, and closing one leaves the others', async () => {
    const a = hub.session('agent a');
    const b = hub.session('agent b');
    try {
      await Promise.all([
        run('BrowserNavigate', { url: `${react}/` }, a).then(() => run('BrowserResize', { width: 375 }, a)),
        run('BrowserNavigate', { url: `${shop}/broken` }, b).then(() => run('BrowserResize', { width: 1440 }, b)),
      ]);
      expect(text(await run('BrowserText', {}, a))).toContain('Handcrafted botanical rituals');
      expect(text(await run('BrowserText', {}, b))).toContain('Broken');
      expect(text(await run('BrowserLogs', {}, a))).toMatch(/^No console errors/);
      expect(text(await run('BrowserLogs', {}, b))).toContain('carousel exploded');
      expect(pngSize(await readFile(path.join(workspace, (/- (\S+\.png)/.exec(text(await run('BrowserScreenshot', {}, a))) ?? [])[1] ?? 'missing')))).toEqual({ width: 375, height: 812 });
      const before = (await hub.stats()).contexts;
      await a.close();
      expect((await hub.stats()).contexts).toBe(before - 1);
      expect(text(await run('BrowserNavigate', { url: `${react}/` }, a))).toMatch(/already closed/);
      expect(text(await run('BrowserText', {}, b))).toContain('Broken');
    } finally {
      await a.close();
      await b.close();
    }
  }, 60_000);

  it('says so when there is no browser, and stops for good once the hub is closed', async () => {
    const none = await runTool(BROWSER_TOOLS, 'BrowserNavigate', { url: `${react}/` }, { ...context(session), browser: undefined });
    expect(text(none)).toMatch(/^There is no browser in this session/);
    const missing = new BrowserHub({ workspace, playwrightPath: null });
    expect(missing.available).toBe(false);
    expect(text(await run('BrowserNavigate', { url: `${react}/` }, missing.session('x')))).toMatch(/^The headless browser could not start: Playwright is not installed/);

    const shortLived = new BrowserHub({ workspace, launchArgs: LOCAL_ONLY });
    const tab = shortLived.session('x');
    expect(text(await run('BrowserNavigate', { url: `${react}/` }, tab))).toMatch(/^Opened/);
    await shortLived.close();
    expect(await shortLived.stats()).toEqual({ launched: false, contexts: 0 });
    expect(text(await run('BrowserNavigate', { url: `${react}/` }, shortLived.session('y')))).toMatch(/shut down/);
  }, 60_000);
});

// ---- sub-agents and the engine process -------------------------------------------------------------

const tool = (id: string, name: string, input: Record<string, unknown>) => ({ type: 'tool_use', id, name, input });
const say = (value: string) => ({ type: 'text', text: value });
const systemText = (params: BetaMessageStreamParams) => (Array.isArray(params.system) ? params.system.map((block) => block.text).join('') : String(params.system ?? ''));
const resultFor = (params: BetaMessageStreamParams, id: string): string => {
  for (const message of params.messages) {
    if (message.role !== 'user' || !Array.isArray(message.content)) continue;
    for (const block of message.content) if (block.type === 'tool_result' && block.tool_use_id === id) return typeof block.content === 'string' ? block.content : JSON.stringify(block.content);
  }
  return '';
};

describe.runIf(Boolean(playwright))('the browser in a session', () => {
  let sites: FixtureSites;
  let workspace: string;
  beforeAll(async () => {
    sites = await startFixtureSites();
    workspace = path.join(tmp, 'session-ws');
    await mkdir(workspace, { recursive: true });
    await writeFile(path.join(workspace, 'TARGET_SITE_INFO.txt'), `target site:\n\n${sites.reactBase}\n\nshopify store:\n\n${sites.shopifyBase}/\n\nstore pass:\n\n\n`);
  }, 30_000);
  afterAll(async () => { await sites?.close(); });

  it('gives the main agent and its sub-agent a tab each, and closes them as each one finishes', async () => {
    const hub = new BrowserHub({ workspace, launchArgs: LOCAL_ONLY });
    const script: ScriptHandler = (params) => {
      const sub = systemText(params).includes('sub-agent of Manasites Engine');
      const turn = params.messages.filter((message) => message.role === 'assistant').length;
      if (sub) {
        if (turn === 0) return { content: [tool('s1', 'BrowserNavigate', { url: `${sites.shopifyBase}/pages/about` }), tool('s2', 'BrowserScreenshot', { path: 'qa/sub.png' })] };
        return { content: [say('Clone checked.')] };
      }
      if (turn === 0) return { content: [tool('m1', 'BrowserNavigate', { url: `${sites.reactBase}/` }), tool('m2', 'BrowserResize', { width: 375 })] };
      if (turn === 1) return { content: [tool('m3', 'Agent', { description: 'Check the clone', prompt: 'Open the clone\'s about page and screenshot it.', model: 'haiku' })] };
      if (turn === 2) return { content: [tool('m4', 'BrowserText', {}), tool('m5', 'BrowserScreenshot', { path: 'qa/main.png' })] };
      return { content: [say('All checked.')] };
    };
    const client = new ScriptedModelClient(script);
    const session = new Session({
      client, workspace, tier: 'sonnet', meter: new CostMeter({ capUsd: null, ledgerPath: null, sessionId: 's' }), emitter: new Emitter(() => {}, 's'),
      permissions: permissionsFrom(DEFAULT_ALLOW, DEFAULT_DENY), bashPath: findBash(), commandEnv: commandEnv(), signal: new AbortController().signal, env: {}, date: '2026-10-14', browser: hub,
    });
    try {
      expect(session.mainToolNames()).toContain('BrowserScreenshot');
      const outcome = await session.run('Check both sites.');
      expect(outcome).toMatchObject({ status: 'done', text: 'All checked.' });
      const subRequest = client.requests.find((params) => systemText(params).includes('sub-agent of Manasites Engine'))!;
      expect(subRequest.model).toBe('claude-haiku-5-5');
      expect(subRequest.tools?.map((entry) => (entry as { name: string }).name)).toContain('BrowserNavigate');
      expect(systemText(client.requests[0])).toContain('- Browser: a headless Chromium through the Browser* tools');
      const last = client.requests.at(-1)!;
      // The main tab kept its own page and viewport while the sub-agent used its own.
      expect(resultFor(last, 'm4')).toContain('Handcrafted botanical rituals');
      expect(pngSize(await readFile(path.join(workspace, 'qa/main.png'))).width).toBe(375);
      expect(pngSize(await readFile(path.join(workspace, 'qa/sub.png'))).width).toBe(1440);
      expect(resultFor(last, 'm3')).toBe('Clone checked.');
      expect(await hub.stats()).toEqual({ launched: true, contexts: 0 });   // both tabs closed with their agents
    } finally {
      await hub.close();
    }
    expect(await hub.stats()).toEqual({ launched: false, contexts: 0 });
  }, 90_000);

  it('a stop ends a browser call that is still waiting, and the agent reports it was stopped', async () => {
    const hub = new BrowserHub({ workspace, launchArgs: LOCAL_ONLY });
    const controller = new AbortController();
    const script: ScriptHandler = (params) => {
      const turn = params.messages.filter((message) => message.role === 'assistant').length;
      if (turn === 0) return { content: [tool('w0', 'BrowserNavigate', { url: `${sites.reactBase}/` })] };
      if (turn === 1) { setTimeout(() => controller.abort(), 800); return { content: [tool('w1', 'BrowserWait', { ms: 30_000 })] }; }
      return { content: [say('should not get here')] };
    };
    const session = new Session({
      client: new ScriptedModelClient(script), workspace, tier: 'haiku', meter: new CostMeter({ capUsd: null, ledgerPath: null, sessionId: 's' }), emitter: new Emitter(() => {}, 's'),
      permissions: permissionsFrom(DEFAULT_ALLOW, DEFAULT_DENY), bashPath: null, commandEnv: commandEnv(), signal: controller.signal, env: {}, browser: hub,
    });
    try {
      const started = Date.now();
      expect(await session.run('Wait a while.')).toMatchObject({ status: 'aborted' });
      expect(Date.now() - started).toBeLessThan(15_000);
      expect((await hub.stats()).contexts).toBe(0);
    } finally {
      await hub.close();
    }
  }, 60_000);

  it('the engine process: --chrome adds the browser tools, and the browser is gone when it exits', async () => {
    const CLI = path.resolve('engine/src/cli.ts');
    const LOADER = pathToFileURL(path.resolve('node_modules/tsx/dist/loader.mjs')).href;
    const engine = async (args: string[], script: ScriptedTurn[]) => {
      const file = path.join(tmp, `script-${Math.random().toString(36).slice(2)}.json`);
      await writeFile(file, JSON.stringify(script));
      const env: NodeJS.ProcessEnv = { ...process.env, MANASITES_ENGINE_FAKE_SCRIPT: file };
      delete env.ANTHROPIC_API_KEY;
      return new Promise<{ code: number | null; lines: Array<Record<string, any>> }>((resolve) => {
        const child = spawn(process.execPath, ['--import', LOADER, CLI, ...args], { cwd: workspace, env, windowsHide: true });
        let out = '';
        child.stdout.on('data', (chunk: Buffer) => { out += chunk.toString('utf8'); });
        child.stdin.end('');
        child.on('close', (code) => resolve({ code, lines: out.split('\n').filter((line) => line.startsWith('{')).map((line) => JSON.parse(line)) }));
      });
    };
    const script: ScriptedTurn[] = [
      { content: [tool('t1', 'BrowserNavigate', { url: `${sites.reactBase}/about` })] },
      { content: [say('Looked.')] },
    ];
    const withChrome = await engine(['-p', 'Look at the about page.', '--model', 'haiku', '--chrome'], script);
    expect(withChrome.code).toBe(0);
    expect(withChrome.lines[0].tools).toEqual(expect.arrayContaining(['Read', 'Agent', 'BrowserNavigate', 'BrowserScreenshot', 'BrowserLogs']));
    expect(withChrome.lines.find((line) => line.subtype === 'manasites_progress')?.text).toMatch(/^Browser checks: a headless Chromium starts on the first browser tool call/);
    const result = withChrome.lines.find((line) => line.type === 'user')!.message.content[0];
    expect(result).toMatchObject({ tool_use_id: 't1', is_error: false, content: expect.stringMatching(/^Opened http:\/\/127\.0\.0\.1:\d+\/about — HTTP 200 — "About — Wild & Sacred"/) });
    expect(withChrome.lines.at(-1)).toMatchObject({ type: 'result', subtype: 'success', result: 'Looked.' });

    const without = await engine(['-p', 'Look.', '--model', 'haiku'], [{ content: [say('ok')] }]);
    expect(without.lines[0].tools).not.toContain('BrowserNavigate');
  }, 90_000);
});

// QA capture library — runs on the customer's PC and only COLLECTS evidence: raw layout dumps,
// click inventories, click effects, page health and screenshots. It contains no scoring rule:
// segmentation thresholds, matching, click planning, verdicts and scores live in Manasites Cloud
// (cloud/src/qa). It deliberately does not import templates/factory/qa/qa-shared.mjs.
//
// The browser helpers (Playwright loading, password wall, overlay dismissal, settle, SPA route
// fallback, route discovery, click recording) are the same as the local QA scripts', so the Cloud
// sees exactly what those scripts saw.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const ROOT = process.cwd();

// ---------- Playwright ----------

export async function loadPlaywright() {
  // FACTORY_PW_ROOT / PW_ROOT env first, then the app's own node_modules (walking up from here).
  const roots = [];
  for (const env of [process.env.FACTORY_PW_ROOT, process.env.PW_ROOT]) {
    if (env && env.trim()) roots.push(env.trim());
  }
  for (let dir = import.meta.dirname; ; ) {
    roots.push(path.join(dir, 'node_modules'));
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  const candidates = roots.flatMap((root) => [path.join(root, 'playwright', 'index.mjs'), path.join(root, 'playwright', 'index.js')]);
  for (const candidate of candidates) {
    if (existsSync(candidate)) return import(pathToFileURL(candidate).href);
  }
  throw new Error(`Playwright not found. Set FACTORY_PW_ROOT (or PW_ROOT) to a node_modules dir containing playwright. Tried: ${candidates.join(', ')}`);
}

// ---------- Page helpers ----------

/** True when the page shows Shopify's storefront password form (checked at once, no waiting). */
export async function onPasswordPage(page) {
  let gatePath = false;
  try { gatePath = /\/password\/?$/.test(new URL(page.url()).pathname); } catch { /* about:blank */ }
  if (gatePath) return true;
  return (await page.locator('form[action*="password"] input[type="password"], input#Password').count().catch(() => 0)) > 0;
}

/** Shopify storefront password wall. Safe no-op when absent: no 3-second wait for a missing field
 *  (that wait ran twice per click and slowed every click test). */
export async function handlePassword(page, password = process.env.STORE_PASSWORD) {
  if (!password) return false;
  if (!(await onPasswordPage(page))) return false;
  const input = page.locator('form[action*="password"] input[type="password"], input#Password, input[name="password"]').first();
  try { await input.waitFor({ state: 'visible', timeout: 3000 }); } catch { return false; }
  await input.fill(password);
  const submit = page.locator('form[action="/password"] button[type="submit"], form[action*="password"] [type="submit"]');
  if (await submit.count() > 0) await submit.first().click();
  else await input.press('Enter');
  await page.waitForURL((url) => !/\/password\/?$/.test(url.pathname), { timeout: 15_000 }).catch(() => {});
  await page.waitForLoadState('networkidle').catch(() => {});
  return true;
}

/** Shopify's theme-preview bar by its known ids and classes: the old iframe (#preview-bar-iframe), the
 *  2024+ bar (#PBarNextFrameWrapper) and the names of newer versions. */
export const PREVIEW_BAR_CSS = '#preview-bar-iframe, #PBarNextFrameWrapper, #PBarNextFrame, .preview-bar__container, iframe[src*="preview_bar" i], iframe[src*="preview-bar" i], iframe[id*="preview-bar" i], iframe[title*="preview bar" i], [id^="PBar"], [id*="preview-bar" i], [class*="preview-bar" i], shopify-preview-bar { display: none !important; }';

/**
 * Hides Shopify's theme-preview bar (it sits over the page in every draft-theme screenshot). The CSS
 * covers its known ids and classes. A script also hides a fixed or sticky element with little text
 * that reads like the bar: "Exit preview" or "Hide bar", or two of "Copy link", "Draft" and "Password
 * protected" (a theme's own header with "Draft" in it stays). It looks into open shadow roots and
 * same-origin frames too. Call it again just before each screenshot: the bar can come back late.
 * Keep this block the same in qa/qa-shared.mjs and qa-capture/capture-lib.mjs.
 */
export async function hidePreviewBar(page) {
  await page.addStyleTag({ content: PREVIEW_BAR_CSS }).catch(() => {});
  await page.evaluate(() => {
    const strong = [/exit\s+preview/i, /hide\s+bar/i];
    const weak = [/copy\s+link/i, /\bdraft\b/i, /password[\s-]+protected/i];
    const reads = (text) => {
      if (!text || text.length > 400) return false;
      return strong.some((pattern) => pattern.test(text)) || weak.filter((pattern) => pattern.test(text)).length >= 2;
    };
    const hide = (element) => element.style.setProperty('display', 'none', 'important');
    const textOf = (element) => `${element.innerText ?? element.textContent ?? ''} ${element.shadowRoot?.textContent ?? ''}`.replace(/\s+/g, ' ').trim();
    const visit = (root, depth) => {
      for (const element of root.querySelectorAll('*')) {
        if (element.tagName === 'IFRAME') {
          const names = `${element.id} ${element.getAttribute('src') ?? ''} ${element.title ?? ''} ${element.name ?? ''}`;
          let inner = '';
          try { inner = element.contentDocument?.body?.innerText ?? ''; } catch { /* another site's frame */ }
          if (/preview[\s_-]?bar|PBar/i.test(names) || (inner && reads(inner.replace(/\s+/g, ' ').trim()))) hide(element);
          continue;
        }
        if (element.shadowRoot && depth < 4) visit(element.shadowRoot, depth + 1);
        const position = getComputedStyle(element).position;
        if ((position === 'fixed' || position === 'sticky') && reads(textOf(element))) hide(element);
      }
    };
    visit(document, 0);
  }).catch(() => {});
}

/** Best-effort dismissal of consent/cookie overlays. */
export async function dismissOverlays(page) {
  const selectors = [
    '[id*="cookie" i] button', '[class*="cookie" i] button', '[id*="consent" i] button',
    '[class*="consent" i] button', '[aria-label*="accept" i]', 'button:has-text("Accept")',
    '[class*="gdpr" i] button',
  ];
  for (const selector of selectors) {
    try {
      const button = page.locator(selector).first();
      if (await button.isVisible({ timeout: 300 })) { await button.click({ timeout: 1000 }); await page.waitForTimeout(300); return true; }
    } catch { /* not present */ }
  }
  return false;
}

/** Settle: networkidle -> scroll-through (lazy load + reveals) -> quiet wait -> freeze animations. */
export async function settle(page, { quietMs = 1200 } = {}) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(async () => {
    const step = window.innerHeight;
    for (let y = 0; y < document.body.scrollHeight; y += step) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 80)); }
    window.scrollTo(0, 0);
  }).catch(() => {});
  await page.waitForTimeout(quietMs);
  await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}' }).catch(() => {});
}

/** True when the React source in this workspace routes by hash (HashRouter / createHashRouter /
 *  wouter's useHashLocation); null when there is no React source here to read. */
function sourceUsesHashRouter() {
  const src = path.join(ROOT, 'react_files', 'src');
  if (!existsSync(src)) return null;
  const pattern = /\b(?:HashRouter|createHashRouter|useHashLocation)\b/;
  const stack = [src];
  let seen = 0;
  while (stack.length && seen < 400) {
    const dir = stack.pop();
    let entries = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { if (entry.name !== 'node_modules') stack.push(full); continue; }
      if (!/\.(?:[jt]sx?|mjs)$/.test(entry.name)) continue;
      seen++;
      try { if (pattern.test(readFileSync(full, 'utf8'))) return true; } catch { /* unreadable: skip */ }
    }
  }
  return false;
}

/*
 * Hash-routed sites ("…/#/tables") answer "/tables" with HTTP 200 and their HOME page, so every page
 * was compared with the home page (2026-11-29, a kimi.page site: 0 of 7 sections matched on 9 of 10
 * pages). A site counts as hash-routed when its React source says so (React site only), or when a
 * page opened by its path shows the home page while its "#/" address shows another page.
 */
const hashRouting = new Map();   // site → true / false once known
const homeText = new Map();      // site → what its home page shows
const baseKey = (base) => base.replace(/\/$/, '');

/** "/tables" on a hash-routed site: "https://site/#/tables". */
export const hashRouteUrl = (base, route) => `${baseKey(base)}/#${route}`;

/*
 * Sites made of separate .html pages (a kimi.place site, Warrior Council, 2026-12-15): "/about" is a
 * 404 that shows the home page, and the page itself lives at "/pages/about.html". Every page was
 * compared with the home page: 45% after 8 checks, and the fix rounds chased home-page bands. The
 * inventory names each page's file; when the home page is an .html file, a page's address on the
 * React site is its file's path from the home page's folder ("app/pages/about.html" -> "/pages/about.html").
 * (Same rule in templates/factory/qa/qa-shared.mjs and templates/factory/qa-capture/capture-lib.mjs.)
 */
const HTML_FILE = /\.html?$/i;

/** route -> address on the React site, and address -> route, from an inventory ({ pages: [{ route, react_file }] }). */
export function parseReactAddresses(inventory) {
  const toAddress = new Map();
  const toRoute = new Map();
  const names = new Map();
  const pages = Array.isArray(inventory?.pages) ? inventory.pages : [];
  for (const page of pages) {
    if (typeof page?.route === 'string' && typeof page?.name === 'string' && page.name.trim()) names.set(page.route, page.name.trim());
  }
  const fileOf = (page) => String(page?.react_file ?? '').trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/^react_files\//, '');
  const homeFile = fileOf(pages.find((page) => page?.route === '/'));
  if (!HTML_FILE.test(homeFile)) return { toAddress, toRoute, names };
  const slash = homeFile.lastIndexOf('/');
  const prefix = slash < 0 ? '' : homeFile.slice(0, slash + 1);   // "app/"
  for (const page of pages) {
    const route = typeof page?.route === 'string' && page.route.startsWith('/') ? page.route : null;
    const file = fileOf(page);
    if (!route || route === '/' || !HTML_FILE.test(file) || !file.startsWith(prefix)) continue;
    const address = `/${file.slice(prefix.length).replace(/(^|\/)index\.html?$/i, '$1')}`;
    if (address === route || address === `${route}/` || toRoute.has(address)) continue;
    toAddress.set(route, address);
    toRoute.set(address, route);
  }
  return { toAddress, toRoute, names };
}

let reactAddressMap = null;
/** The addresses of this workspace's React site (qa/state/inventory.json); empty when it has none. */
export function reactAddresses() {
  if (!reactAddressMap) {
    let inventory = null;
    try { inventory = JSON.parse(readFileSync(path.join(ROOT, 'qa', 'state', 'inventory.json'), 'utf8')); } catch { /* no inventory: no addresses */ }
    reactAddressMap = parseReactAddresses(inventory);
    // Addresses an earlier check learned from the home page's links (checkRightPage).
    let learned = {};
    try { learned = JSON.parse(readFileSync(learnedAddressesFile(), 'utf8')) ?? {}; } catch { /* none yet */ }
    for (const [route, address] of Object.entries(learned)) {
      if (typeof address !== 'string' || !route.startsWith('/') || reactAddressMap.toAddress.has(route)) continue;
      reactAddressMap.toAddress.set(route, address);
      if (!reactAddressMap.toRoute.has(address)) reactAddressMap.toRoute.set(address, route);
    }
  }
  return reactAddressMap;
}

const learnedAddressesFile = () => path.join(ROOT, 'qa', 'state', 'react-addresses.json');

/** Keep an address learned from the home page's links, for this check and the next ones (a workspace only). */
function learnAddress(route, address) {
  const { toAddress, toRoute } = reactAddresses();
  toAddress.set(route, address);
  if (!toRoute.has(address)) toRoute.set(address, route);
  if (!existsSync(path.dirname(learnedAddressesFile()))) return;   // not a build workspace (tests)
  try {
    let saved = {};
    try { saved = JSON.parse(readFileSync(learnedAddressesFile(), 'utf8')) ?? {}; } catch { /* first one */ }
    writeFileSync(learnedAddressesFile(), JSON.stringify({ ...saved, [route]: address }, null, 2));
  } catch { /* the next check learns it again */ }
}

/** For tests: use these addresses instead of the workspace's (null: read the workspace again). */
export function setReactAddresses(inventory) {
  reactAddressMap = inventory === null ? null : parseReactAddresses(inventory);
}

/**
 * The route of a React link or address on an .html site (or one learned from the home page's links): "/pages/about.html", "pages/about.html" and
 * (from another page in /pages/) "about.html" are "/about"; "index.html" is "/". Null when unknown.
 */
export function routeOfReactAddress(href, addresses = reactAddresses()) {
  if (!addresses.toRoute.size || typeof href !== 'string') return null;
  const clean = href.split(/[?#]/)[0].replace(/^(?:\.\.?\/)+/, '').replace(/^\//, '');
  const learned = addresses.toRoute.get(`/${clean}`);
  if (learned) return learned;
  if (!HTML_FILE.test(clean)) return null;
  if (/^index\.html?$/i.test(clean)) return '/';
  const ends = [...addresses.toRoute].filter(([address]) => address.endsWith(`/${clean}`));
  return ends.length === 1 ? ends[0][1] : null;
}

const isReactBase = (base) => Boolean(process.env.REACT_BASE) && baseKey(base) === baseKey(process.env.REACT_BASE);

/*
 * Never score a page against the wrong page of the React site (Warrior Council, 2026-12-15). A page
 * that shows the home page (same title, same first heading, mostly the same text) IS the home page,
 * whatever its address answers. That site's scripts change some words on every load, so the old
 * "95% the same text" test missed it (87%; its real pages are 40% like the home page). Then the page
 * is looked for through the home page's own link to it (the link's address ends like the route, or
 * its text is the page's name). When there is none, the page is not compared ({ ok: false,
 * showsHome: true }): it is left out of the score, and a check that cannot read more than half of the
 * pages gives no score and runs no fix round.
 * (Same rule in templates/factory/qa/qa-shared.mjs and templates/factory/qa-capture/capture-lib.mjs.)
 */
export const SHOWS_HOME_REASON = 'the React site shows its home page for this route';
const sameWords = (text) => String(text ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** Word overlap of two texts, 0..1 (Dice over word sets). */
export function wordOverlap(textA, textB) {
  const words = (text) => new Set(String(text ?? '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  const a = words(textA);
  const b = words(textB);
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const word of a) if (b.has(word)) shared++;
  return (2 * shared) / (a.size + b.size);
}

/** True when a page ({ title, heading, text }) is the home page again. */
export function looksLikeHome(identity, home) {
  if (!identity || !home) return false;
  if (sameWords(identity.title) !== sameWords(home.title)) return false;
  const heading = sameWords(identity.heading);
  if (heading !== sameWords(home.heading)) return false;
  if (!heading && !sameWords(identity.title)) return false;   // nothing to tell them apart by: never guess
  return wordOverlap(identity.text, home.text) >= (heading ? 0.6 : 0.8);
}

/** The words of a page name or link text, for comparing: "06About" and "About" are "about". */
const nameWords = (text) => String(text ?? '').toLowerCase().replace(/^[\s\d.:-]+/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^the /, '');

/**
 * The home page's link to a route, as an address on the site ("/pages/about.html", "/#/about"), or
 * null. links: [{ href (absolute), text }]. A link whose address ends like the route ("about.html"
 * for "/about") wins over one whose text is the page's name.
 */
export function pickPageLink(links, { base, route, name }) {
  let site;
  try { site = new URL(base); } catch { return null; }
  const homePath = site.pathname.replace(/\/$/, '') || '/';
  const routePath = route.replace(/\/$/, '') || '/';
  const slug = (routePath.split('/').filter(Boolean).pop() ?? '').toLowerCase();
  const wanted = nameWords(name ?? slug.replace(/[-_]+/g, ' '));
  let best = null;
  for (const link of Array.isArray(links) ? links : []) {
    let url;
    try { url = new URL(link?.href); } catch { continue; }
    if (url.origin !== site.origin) continue;
    const hashRoute = url.hash.startsWith('#/') ? url.hash.slice(1).split('?')[0] : '';
    const pathOnly = url.pathname.replace(/\/$/, '') || '/';
    if (!hashRoute && (pathOnly === homePath || /\/index\.html?$/i.test(pathOnly) && pathOnly.replace(/\/index\.html?$/i, '') === homePath.replace(/\/$/, ''))) continue;
    if (!hashRoute && pathOnly === routePath) continue;   // the address that already showed the home page
    const last = ((hashRoute || url.pathname).split('/').filter(Boolean).pop() ?? '').toLowerCase().replace(/\.html?$/i, '');
    const score = (slug && last === slug ? 2 : 0) + (wanted && nameWords(link?.text) === wanted ? 1 : 0);
    if (score && (!best || score > best.score)) best = { score, target: hashRoute ? `/#${hashRoute}` : url.pathname };
  }
  return best?.target ?? null;
}

const homeInfo = new Map();     // site → { identity, links } of its home page
const routeVerdict = new Map(); // site|route → 'own' | 'home'

/** For tests: forget what was learned about sites and their pages. */
export function resetPageGuards() { homeInfo.clear(); routeVerdict.clear(); }

async function pageIdentity(page) {
  const read = () => page.evaluate(() => {
    const clean = (text) => (text ?? '').replace(/\s+/g, ' ').trim();
    const heading = document.querySelector('h1') || document.querySelector('h2');
    const root = document.querySelector('main') || document.body;
    return { title: clean(document.title).slice(0, 200), heading: clean(heading?.textContent).slice(0, 200), text: clean(root?.innerText).slice(0, 20000) };
  }).catch(() => null);
  await page.waitForTimeout(1200);   // let a single-page app draw
  const first = await read();
  if (first && (first.heading || first.text.length >= 200)) return first;
  await page.waitForTimeout(2500);   // still nearly empty: a slow app (else a home look-alike reads as "its own page")
  return read();
}

async function homeInfoOf(page, base) {
  const key = baseKey(base);
  if (!homeInfo.has(key)) {
    const home = await page.context().newPage();
    try {
      await home.goto(base, { waitUntil: 'domcontentloaded', timeout: 45_000 });
      const identity = await pageIdentity(home);
      const links = await home.evaluate(() => [...document.querySelectorAll('a[href]')].slice(0, 600)
        .map((a) => ({ href: a.href, text: (a.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) }))).catch(() => []);
      homeInfo.set(key, { identity, links });
    } catch { homeInfo.set(key, null); }
    finally { await home.close().catch(() => {}); }
  }
  return homeInfo.get(key);
}

/** After a React page was opened: is it really that page? Else its own link, else "not compared". */
async function checkRightPage(page, base, route, result) {
  const key = `${baseKey(base)}|${route}`;
  const verdict = routeVerdict.get(key);
  if (verdict === 'own') return result;
  if (verdict === 'home') return { ok: false, status: result.status, showsHome: true, reason: SHOWS_HOME_REASON };
  const home = await homeInfoOf(page, base);
  if (!home?.identity) return result;
  if (result.ok && !looksLikeHome(await pageIdentity(page), home.identity)) { routeVerdict.set(key, 'own'); return result; }
  const target = pickPageLink(home.links, { base, route, name: reactAddresses().names.get(route) });
  if (target) {
    const response = await page.goto(new URL(target, `${baseKey(base)}/`).href, { waitUntil: 'domcontentloaded', timeout: 45_000 }).catch(() => null);
    if (response && response.status() !== 404 && !looksLikeHome(await pageIdentity(page), home.identity)) {
      learnAddress(route, target);   // the next load opens it directly
      routeVerdict.set(key, 'own');
      console.warn(`[qa] ${route}: "${route}" on the React site shows its home page; using its own link ${target}`);
      return { ok: true, status: response.status() };
    }
  }
  if (!result.ok) return result;   // did not open, and no link to it: unreachable, as before
  routeVerdict.set(key, 'home');
  console.warn(`[qa] ${route}: not compared (${SHOWS_HOME_REASON})`);
  return { ok: false, status: result.status, showsHome: true, reason: SHOWS_HOME_REASON };
}

/** What a page shows, for "is this the home page again?": its headings and how many sections it has.
 *  (Not its running text: sliders and counters made the same page read differently.) */
async function pageText(page) {
  await page.waitForTimeout(1200);   // let the single-page app draw
  return page.evaluate(() => {
    const text = (el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
    return [text(document.querySelector('h1')), ...[...document.querySelectorAll('h2')].slice(0, 4).map(text), document.querySelectorAll('section').length].join('|');
  }).catch(() => '');
}

async function homeTextOf(page, base) {
  const key = baseKey(base);
  if (!homeText.has(key)) {
    const home = await page.context().newPage();
    try { await home.goto(base, { waitUntil: 'domcontentloaded', timeout: 45_000 }); homeText.set(key, await pageText(home)); }
    catch { homeText.set(key, null); }
    finally { await home.close().catch(() => {}); }
  }
  return homeText.get(key);
}

/** True / false when known for this site, else undefined. */
export function usesHashRouting(base) {
  const key = baseKey(base);
  if (!hashRouting.has(key) && process.env.REACT_BASE && key === baseKey(process.env.REACT_BASE)) {
    const fromSource = sourceUsesHashRouter();
    if (fromSource !== null) hashRouting.set(key, fromSource);
  }
  return hashRouting.get(key);
}

/** Navigate to a route; a non-home route that 404s (client-side routing) is reached by clicking its nav link. */
export async function gotoRoute(page, base, route, options = {}) {
  const result = await openRoute(page, base, route, options);
  if (route === '/' || !isReactBase(base)) return result;
  return checkRightPage(page, base, route, result);
}

async function openRoute(page, base, route, { password } = {}) {
  // An .html site: open the page's own file ("/pages/about.html"), not "/about" (see parseReactAddresses).
  const address = route !== '/' && isReactBase(base) ? reactAddresses().toAddress.get(route) : undefined;
  if (address) {
    const result = await gotoPath(page, base, address, { password });
    if (result.ok && result.status !== 404) return result;
  }
  if (route !== '/' && usesHashRouting(base) === true) {
    // A "#/" change is a same-document navigation: an open pop-up of the page before stays open.
    // Load a blank page first so every route starts fresh (as in templates/factory/qa/qa-shared.mjs).
    // Wait for the blank page, and try a cut-off load once more (see qa-shared.mjs gotoRoute).
    const open = async () => {
      await page.goto('about:blank', { waitUntil: 'load' }).catch(() => {});
      await page.waitForLoadState('load').catch(() => {});
      return page.goto(hashRouteUrl(base, route), { waitUntil: 'domcontentloaded', timeout: 45_000 });
    };
    let response;
    try { response = await open(); } catch (error) {
      if (!/interrupted by another navigation|timeout/i.test(String(error?.message))) throw error;
      await page.waitForTimeout(500);
      response = await open();
    }
    return { ok: true, status: response?.status() ?? 200 };
  }
  const result = await gotoPath(page, base, route, { password });
  // Not known yet: a page that shows the home page may live at its "#/" address instead.
  if (result.ok && route !== '/' && !password && usesHashRouting(base) === undefined) {
    const home = await homeTextOf(page, base);
    if (home && await pageText(page) === home) {
      const response = await page.goto(hashRouteUrl(base, route), { waitUntil: 'domcontentloaded', timeout: 45_000 }).catch(() => null);
      const viaHash = await pageText(page);
      if (viaHash && viaHash !== home) { hashRouting.set(baseKey(base), true); return { ok: true, status: response?.status() ?? 200 }; }
      hashRouting.set(baseKey(base), false);
      return gotoPath(page, base, route, { password });
    }
    if (home) hashRouting.set(baseKey(base), false);   // the path showed its own page: path routing
  }
  return result;
}

async function gotoPath(page, base, route, { password } = {}) {
  const url = base.replace(/\/$/, '') + route;
  let response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  // Shopify sends a locked store to /password and, after the password, to the HOME page — not to
  // the page we asked for. Open the page again, or every page gets compared with the home page
  // (found 2026-11-29: a whole check round scored 16 pages against the home page).
  if (await handlePassword(page, password)) response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  await hidePreviewBar(page);
  if (route !== '/' && (!response || response.status() === 404)) {
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await handlePassword(page, password);
    const link = page.locator(`a[href="${route}"], a[href="${route}/"]`).first();
    if (await link.count() === 0) {
      // A hash-routed site whose host answers 404 for paths: its links read "#/tables".
      if (!password && await page.locator(`a[href="#${route}"], a[href="/#${route}"]`).count() > 0) {
        hashRouting.set(baseKey(base), true);
        const viaHash = await page.goto(hashRouteUrl(base, route), { waitUntil: 'domcontentloaded', timeout: 45_000 }).catch(() => null);
        return { ok: true, status: viaHash?.status() ?? 200 };
      }
      return { ok: false, status: response?.status() ?? 0 };
    }
    await link.click({ timeout: 5000 });
    await page.waitForURL((current) => current.pathname.replace(/\/$/, '') === route.replace(/\/$/, ''), { timeout: 10_000 }).catch(() => {});
    await hidePreviewBar(page);
  }
  return { ok: true, status: response?.status() ?? 200 };
}

/**
 * Open a Shopify page (with the dev-theme preview). Never throws: a failed load comes back as
 * { status: null, navError }. When the password wall swallowed the request, the page is opened
 * again so the capture shows the requested route, not the page the password form redirected to.
 */
export async function gotoShopify(page, url, password = process.env.STORE_PASSWORD) {
  let response = null;
  let navError = null;
  try { response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 }); }
  catch (error) { navError = String(error?.message ?? error).split('\n')[0].slice(0, 200); }
  if (navError) return { status: null, navError };
  if (await handlePassword(page, password)) {
    const wanted = new URL(url).pathname.replace(/\/$/, '') || '/';
    const landed = new URL(page.url()).pathname.replace(/\/$/, '') || '/';
    if (landed !== wanted) {
      try { response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 }); }
      catch (error) { return { status: null, navError: String(error?.message ?? error).split('\n')[0].slice(0, 200) }; }
    }
  }
  // 2026-12-16: the draft theme's preview bar covered the Shopify pictures of the capture.
  await hidePreviewBar(page);
  return { status: response ? response.status() : null, navError: response ? null : 'no response' };
}

/** What the browser is showing — lets the Cloud tell "capture failed" from "clone is wrong". */
export async function pageHealth(page, { status = null, navError = null } = {}) {
  const probe = await page.evaluate(() => {
    const body = document.body;
    const visible = (el) => { const rect = el.getBoundingClientRect(); const style = getComputedStyle(el); return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden'; };
    const gate = [...document.querySelectorAll('form[action*="password"] input[type="password"], input#Password')].some(visible);
    return {
      finalPath: location.pathname,
      passwordGate: gate || location.pathname.replace(/\/$/, '') === '/password',
      textLength: body ? (body.innerText || '').trim().length : 0,
      elementCount: body ? body.querySelectorAll('*').length : 0,
      mediaCount: document.querySelectorAll('img,video,picture,canvas,svg').length,
      bodyHeight: body ? body.scrollHeight : 0,
      title: (document.title || '').slice(0, 200),
    };
  }).catch((error) => ({ finalPath: null, passwordGate: false, textLength: 0, elementCount: 0, mediaCount: 0, bodyHeight: 0, title: '', probeError: String(error?.message ?? error).slice(0, 200) }));
  return { status, navError, ...probe };
}

// ---------- Raw layout dump (segmentation happens in the Cloud) ----------

/**
 * The page body as content blocks: the children of main || body (minus header/footer/nav and
 * non-content tags), plus — while a level holds a single wrapper — that wrapper's children, up to
 * 3 levels. No size rule is applied here; every block carries its box, text, headings, media,
 * links and a structure fingerprint.
 */
export async function dumpLayout(page) {
  return page.evaluate(() => {
    const NON_CONTENT = ['HEADER', 'FOOTER', 'NAV', 'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'LINK'];
    const MAX_CHAIN = 3; // the Cloud's current rule reads one level; two more leave room for rule changes
    const main = document.querySelector('main');
    const root = main || document.body;
    // A wrapper with `display: contents` has no box of its own (a theme can set it on
    // `.shopify-section`): its children take its place, or every section measures 0 px tall.
    const content = (el) => [...el.children]
      .filter((child) => child instanceof HTMLElement && !NON_CONTENT.includes(child.tagName))
      .flatMap((child) => (getComputedStyle(child).display === 'contents' ? content(child) : [child]));
    const shapeOf = (el, depth) => {
      if (depth === 0 || !el.children.length) return el.tagName;
      return `${el.tagName}(${[...el.children].slice(0, 12).map((child) => shapeOf(child, depth - 1)).join(',')})`;
    };
    const hash = (text) => { let value = 5381; for (let index = 0; index < text.length; index++) value = ((value << 5) + value + text.charCodeAt(index)) >>> 0; return value.toString(36); };
    const blocks = [];
    const describe = (el, parent) => {
      const rect = el.getBoundingClientRect();
      const id = blocks.length;
      blocks.push({
        id, parent, tag: el.tagName,
        x: rect.left + window.scrollX, y: rect.top + window.scrollY, w: rect.width, h: rect.height,
        childCount: el.children.length,
        headings: [...el.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => h.textContent.trim().replace(/\s+/g, ' ')).filter(Boolean).slice(0, 10),
        text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 4000),
        imgCount: el.querySelectorAll('img,video,picture,svg[width]').length,
        imgAlts: [...el.querySelectorAll('img[alt]')].map((img) => img.getAttribute('alt')).filter(Boolean).slice(0, 10),
        linkCount: el.querySelectorAll('a[href]').length,
        shapeHash: hash(shapeOf(el, 3)),
      });
      return id;
    };
    let level = content(root).map((el) => ({ el, id: describe(el, -1) }));
    for (let depth = 0; depth < MAX_CHAIN && level.length === 1; depth++) {
      const wrapper = level[0];
      const kids = content(wrapper.el);
      if (!kids.length) break;
      level = kids.map((el) => ({ el, id: describe(el, wrapper.id) }));
    }
    return { viewportWidth: window.innerWidth, root: main ? 'main' : 'body', blocks };
  });
}

// ---------- Click inventory + click recording ----------

export async function inventory(page) {
  return page.evaluate(() => {
    const clickables = [...document.querySelectorAll('a[href], button, [role="button"], [onclick], summary, input[type="submit"], input[type="button"], [aria-haspopup], [aria-expanded], label[for]')];
    const name = (el) => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || el.getAttribute('alt') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    const seen = new Map();
    const items = [];
    for (const el of clickables) {
      if (!(el instanceof HTMLElement)) continue;
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const inHeader = Boolean(el.closest('header, nav'));
      const inFooter = Boolean(el.closest('footer'));
      const accessibleName = name(el);
      if (!accessibleName && el.tagName !== 'A') continue;
      const tag = el.tagName.toLowerCase();
      const isLink = tag === 'a' && el.getAttribute('href');
      const baseKey = `${tag}|${accessibleName.toLowerCase()}`;
      const ordinal = (seen.get(baseKey) ?? 0) + 1;
      seen.set(baseKey, ordinal);
      const type = (el.getAttribute('type') || '').toLowerCase();
      const inForm = Boolean(el.closest('form'));
      const isSubmit = inForm && ((tag === 'input' && type === 'submit') || (tag === 'button' && (type === 'submit' || type === '')));
      items.push({
        key: `${baseKey}|${ordinal}`,
        tag, name: accessibleName, ordinal,
        kind: isLink ? 'link' : 'action',
        href: isLink ? el.getAttribute('href') : null,
        visible: rect.width > 0 && rect.height > 0,
        region: inHeader ? 'header' : inFooter ? 'footer' : 'main',
        ariaExpanded: el.getAttribute('aria-expanded'),
        idClass: `${el.id || ''} ${typeof el.className === 'string' ? el.className : ''}`.trim().slice(0, 200),
        isSubmit,
      });
    }
    return items;
  });
}

/**
 * SAFETY NET (must stay on the PC): controls that would create real carts, checkouts, orders or
 * signups are never clicked, whatever the click plan says.
 */
export const COMMERCE_CLICK_DENYLIST = /add.?to.?cart|add.?to.?(bag|basket)|buy.?now|\bbuy\b|checkout|subscribe|sign.?up|newsletter|\bsubmit\b|place.?order|pay.?now|pre.?order/i;

export function isDenylistedClick(item) {
  if (!item) return false;
  if (item.isSubmit) return true;
  return COMMERCE_CLICK_DENYLIST.test(item.name || '') || COMMERCE_CLICK_DENYLIST.test(item.idClass || '');
}

const CLICK_SETTLE_MS = 800;

/** Fresh load, click one element, record what happened (navigation, overlay, aria toggle, DOM delta). */
export async function recordClickEffect(page, base, route, item, opts) {
  if (isDenylistedClick(item)) return { refused: true };
  const nav = await gotoRoute(page, base, route, opts);
  if (!nav.ok) return { error: 'route unreachable' };
  await handlePassword(page, opts.password);
  await dismissOverlays(page);
  await page.waitForLoadState('networkidle').catch(() => {});

  const consoleErrors = [];
  const networkCalls = [];
  const onConsole = (message) => { if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 160)); };
  const onRequest = (request) => { try { const url = new URL(request.url()); if (networkCalls.length < 10) networkCalls.push(`${request.method()} ${url.pathname}`); } catch { /* ignore */ } };
  page.on('console', onConsole);
  page.on('request', onRequest);

  const beforeUrl = page.url();
  const before = await page.evaluate(() => ({
    nodes: document.querySelectorAll('*').length,
    overlays: [...document.querySelectorAll('*')].filter((el) => { const style = getComputedStyle(el); const rect = el.getBoundingClientRect(); return (style.position === 'fixed' || style.position === 'absolute') && rect.width * rect.height > innerWidth * innerHeight * 0.3 && style.display !== 'none' && style.visibility !== 'hidden'; }).length,
  })).catch(() => ({ nodes: 0, overlays: 0 }));

  // Re-locate with the SAME accessible-name keying as the inventory (aria-label included).
  const handle = await page.evaluateHandle(({ tag, name, ordinal }) => {
    const accName = (el) => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || el.getAttribute('alt') || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const target = name.toLowerCase();
    const matches = [...document.querySelectorAll(tag)].filter((el) => accName(el) === target);
    return matches[ordinal - 1] || null;
  }, { tag: item.tag, name: item.name, ordinal: item.ordinal });
  const element = handle.asElement();
  const effect = { navigatedTo: null, overlayAppeared: false, domDelta: 0, ariaFlipped: false, consoleErrors: [], networkCalls: [], noop: false };
  const detach = () => { page.off('console', onConsole); page.off('request', onRequest); };
  if (!element) {
    effect.error = 'element not found on this load';
    effect.consoleErrors = consoleErrors.slice(0, 3);
    detach();
    return effect;
  }
  // Safety net on the live element too (the plan names it, the page decides what it really is).
  const live = await element.evaluate((el) => {
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute('type') || '').toLowerCase();
    const inForm = Boolean(el.closest('form'));
    return {
      name: (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || el.getAttribute('alt') || '').replace(/\s+/g, ' ').trim().slice(0, 80),
      idClass: `${el.id || ''} ${typeof el.className === 'string' ? el.className : ''}`.trim().slice(0, 200),
      isSubmit: inForm && ((tag === 'input' && type === 'submit') || (tag === 'button' && (type === 'submit' || type === ''))),
    };
  }).catch(() => null);
  if (live && isDenylistedClick(live)) { detach(); return { refused: true }; }
  try {
    const ariaBefore = await element.getAttribute('aria-expanded').catch(() => null);
    await element.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
    await element.click({ timeout: 4000, force: false });
    await page.waitForTimeout(CLICK_SETTLE_MS);
    const afterUrl = page.url();
    if (afterUrl !== beforeUrl) {
      effect.navigatedTo = afterUrl.replace(base.replace(/\/$/, ''), '').split('?')[0] || '/';
    } else {
      const after = await page.evaluate(() => ({
        nodes: document.querySelectorAll('*').length,
        overlays: [...document.querySelectorAll('*')].filter((el) => { const style = getComputedStyle(el); const rect = el.getBoundingClientRect(); return (style.position === 'fixed' || style.position === 'absolute') && rect.width * rect.height > innerWidth * innerHeight * 0.3 && style.display !== 'none' && style.visibility !== 'hidden'; }).length,
      })).catch(() => before);
      effect.domDelta = after.nodes - before.nodes;
      effect.overlayAppeared = after.overlays > before.overlays;
      const ariaAfter = await element.getAttribute('aria-expanded').catch(() => null);
      effect.ariaFlipped = ariaBefore != null && ariaAfter != null && ariaBefore !== ariaAfter;
      effect.noop = !effect.overlayAppeared && !effect.ariaFlipped && Math.abs(effect.domDelta) < 3;
    }
  } catch (error) {
    effect.error = error.message?.slice(0, 120);
  }
  effect.consoleErrors = consoleErrors.slice(0, 3);
  effect.networkCalls = networkCalls;
  detach();
  return effect;
}

// ---------- Routes ----------

/** React route -> Shopify path (needed to know which page to open; the Cloud has its own copy). */
export function computeShopifyPath(route, handles = {}) {
  route = routeOfReactAddress(route) ?? route;   // "/pages/about.html" on an .html site is "/about"
  if (handles[route]) return handles[route];
  if (route === '/') return '/';
  if (route === '/blog' || route === '/journal') return null;
  if (/^\/(products|collections|blogs)(\/|$)/.test(route)) return route;
  return `/pages/${route.replace(/^\//, '').replace(/\//g, '-')}`;
}

/** Tolerant parser for qa/state/handles.json. */
export function parseHandles(raw) {
  const map = {};
  if (!raw || typeof raw !== 'object') return map;
  const entries = Array.isArray(raw) ? raw : Object.entries(raw).map(([key, value]) => ({ key, value }));
  for (const entry of entries) {
    if (entry && typeof entry === 'object' && typeof entry.route === 'string') {
      const handle = entry.shopify_path || (entry.handle ? `/pages/${entry.handle}` : null);
      if (handle) map[entry.route] = handle.startsWith('/') ? handle : `/pages/${handle}`;
    } else if (entry && typeof entry.key === 'string' && typeof entry.value === 'string') {
      const route = entry.key.startsWith('/') ? entry.key : null;
      if (route) map[route] = entry.value.startsWith('/') ? entry.value : `/pages/${entry.value}`;
    }
  }
  return map;
}

export function loadHandles() {
  const handlesPath = path.join(ROOT, 'qa', 'state', 'handles.json');
  if (!existsSync(handlesPath)) {
    console.warn('[qa] WARNING: handles.json missing — falling back to heuristic route mapping; scores may be unreliable (expected at qa/state/handles.json)');
    return { handles: {}, missing: true };
  }
  try { return { handles: parseHandles(JSON.parse(readFileSync(handlesPath, 'utf8'))), missing: false }; }
  catch (error) {
    console.warn(`[qa] WARNING: handles.json unparseable (${error?.message ?? 'unknown error'}) — falling back to heuristic route mapping; scores may be unreliable`);
    return { handles: {}, missing: false };
  }
}

/** React routes: handles.json keys + same-origin nav links crawled from the home page. */
export async function discoverRoutes(page, reactBase, handles) {
  const routes = new Set(['/']);
  for (const route of Object.keys(handles)) routes.add(route);
  await page.goto(reactBase, { waitUntil: 'domcontentloaded', timeout: 45_000 }).catch(() => {});
  const links = await page.evaluate(() =>
    [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')).filter(Boolean),
  ).catch(() => []);
  for (const raw of links) {
    const href = raw.startsWith('#/') ? raw.slice(1) : raw;   // a hash-routed link: "#/tables"
    if (!href.startsWith('/') || href.startsWith('//')) continue;
    const clean = href.split(/[?#]/)[0].replace(/\/$/, '') || '/';
    const known = routeOfReactAddress(clean);   // an .html site's "/pages/about.html" is the route "/about"
    if (known) { routes.add(known); continue; }
    if (/\.(pdf|jpg|jpeg|png|webp|svg|zip|xml)$/i.test(clean)) continue;
    if (/^\/(cart|checkout|account|admin|cdn)/.test(clean)) continue;
    routes.add(clean);
  }
  return [...routes].sort();
}

// ---------- Files ----------

export function shopifyState() {
  const themePath = path.join(ROOT, 'qa', 'state', 'theme.json');
  if (!existsSync(themePath)) return { previewSuffix: '', host: null };
  try {
    const theme = JSON.parse(readFileSync(themePath, 'utf8'));
    return { previewSuffix: theme.dev_theme_id ? `preview_theme_id=${theme.dev_theme_id}` : '', host: theme.host ?? null };
  } catch { return { previewSuffix: '', host: null }; }
}

export function withPreview(base, routePath, previewSuffix) {
  const url = base.replace(/\/$/, '') + routePath;
  if (!previewSuffix) return url;
  return url + (url.includes('?') ? '&' : '?') + previewSuffix;
}

/** Same folders as the local QA scripts, so the Pictures tab and the fix agent find them. */
export function screenshotDir(iteration, route) {
  const safe = route === '/' ? '_home' : route.replace(/\//g, '_');
  const dir = path.join(ROOT, 'qa', 'screenshots', 'factory', String(iteration), safe);
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** qa/capture/factory/<iter>/ — raw evidence the desktop uploads to the Cloud. */
export function captureDir(iteration) {
  const dir = path.join(ROOT, 'qa', 'capture', 'factory', String(iteration));
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function writeCapture(iteration, name, data) {
  const target = path.join(captureDir(iteration), name);
  writeFileSync(target, JSON.stringify(data));
  return target;
}

export function readCapture(iteration, name) {
  return JSON.parse(readFileSync(path.join(captureDir(iteration), name), 'utf8'));
}

export const errorText = (error) => String(error?.message ?? error).split('\n')[0].slice(0, 200);

/**
 * Starts Chromium for the page check (2026-12-13). Playwright's own Chromium is a separate download;
 * when it is missing (a new PC, a cleaned disk) the check used to fail every step. Then the installed
 * Google Chrome is used, else Microsoft Edge. QA_BROWSER_CHANNEL still picks one by hand.
 */
const BROWSER_MISSING = /Executable doesn't exist|download new browsers|browserType\.launch:.*(ENOENT|not found)/i;
export const NO_BROWSER_TEXT = "No browser for the page check: Playwright's own Chromium is not installed, and neither Google Chrome nor Microsoft Edge was found on this computer. Install Google Chrome, then press Resume.";
export async function launchChromium(chromium, options = {}) {
  const channel = process.env.QA_BROWSER_CHANNEL?.trim();
  if (channel) return chromium.launch({ ...options, channel });
  try { return await chromium.launch(options); }
  catch (error) {
    if (!BROWSER_MISSING.test(String(error?.message ?? error))) throw error;
    for (const [fallback, name] of [['chrome', 'Google Chrome'], ['msedge', 'Microsoft Edge']]) {
      try {
        const browser = await chromium.launch({ ...options, channel: fallback });
        console.warn(`[qa] Playwright's own Chromium is not installed; the page check uses ${name} instead.`);
        return browser;
      } catch { /* try the next one */ }
    }
    throw new Error(NO_BROWSER_TEXT);
  }
}

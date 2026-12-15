// Shared QA library: Playwright loading, page settling, route discovery,
// section segmentation + fingerprinting, similarity + alignment, report writers.
// Pure functions (similarity, alignment, scoring) are exported for unit tests.
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync, renameSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const ROOT = process.cwd();

// ---------- Playwright ----------

export async function loadPlaywright() {
  // Resolution order (no hardcoded machine path):
  //   1. FACTORY_PW_ROOT env (explicit override).
  //   2. PW_ROOT env (passed by the factory runner from config.factory.playwrightRoot).
  //   3. the app's OWN installed Playwright — repo `node_modules/playwright`, discovered by
  //      walking up from this file so it resolves relative to the workspace/repo.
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
  const candidates = roots.flatMap((root) => [
    path.join(root, 'playwright', 'index.mjs'),
    path.join(root, 'playwright', 'index.js'),
  ]);
  for (const candidate of candidates) {
    if (existsSync(candidate)) return import(pathToFileURL(candidate).href);
  }
  throw new Error(`Playwright not found. Set FACTORY_PW_ROOT (or PW_ROOT) to a node_modules dir containing playwright, or install playwright in the app. Tried: ${candidates.join(', ')}`);
}

// ---------- Page interaction helpers ----------

/** True when the page shows Shopify's storefront password form (checked at once, no waiting). */
export async function onPasswordPage(page) {
  let gatePath = false;
  try { gatePath = /\/password\/?$/.test(new URL(page.url()).pathname); } catch { /* about:blank */ }
  if (gatePath) return true;
  return (await page.locator('form[action*="password"] input[type="password"], input#Password').count().catch(() => 0)) > 0;
}

/**
 * Shopify storefront password wall (lifted from gallactic). Safe no-op when absent. Checks for the
 * form at once: the old 3-second wait for a field that is not there ran twice per click (2026-11-29:
 * one reason the click test took about 1.7 minutes per page).
 */
export async function handlePassword(page, password = process.env.STORE_PASSWORD) {
  if (!password) return false;
  if (!(await onPasswordPage(page))) return false;
  const input = page.locator('form[action*="password"] input[type="password"], input#Password, input[name="password"]').first();
  try { await input.waitFor({ state: 'visible', timeout: 3000 }); } catch { return false; }
  await input.fill(password);
  const submit = page.locator('form[action*="password"] button[type="submit"], form[action*="password"] [type="submit"]');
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

/** Best-effort dismissal of consent/cookie overlays that would skew comparison. */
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

/**
 * Settle protocol: networkidle -> animations and smooth scroll off -> scroll-through (lazy load +
 * reveals) -> quiet wait -> animations off again (for styles added late) and every running animation
 * set to its end. Animations used to be turned off only after the scroll, so a section could be
 * measured half-way through its reveal (plan A3, 2026-12-02: the same theme scored 4 points apart).
 */
const STILL_CSS = '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}';
export async function settle(page, { quietMs = 1200 } = {}) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.addStyleTag({ content: STILL_CSS }).catch(() => {});
  await page.evaluate(async () => {
    const step = window.innerHeight;
    for (let y = 0; y < document.body.scrollHeight; y += step) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 80)); }
    window.scrollTo(0, 0);
  }).catch(() => {});
  await page.waitForTimeout(quietMs);
  await page.addStyleTag({ content: STILL_CSS }).catch(() => {});
  await page.evaluate(() => { for (const animation of document.getAnimations?.() ?? []) { try { animation.finish(); } catch { /* infinite: leave it */ } } }).catch(() => {});
}

/**
 * Open a Shopify page (with the draft-theme preview query). Shopify sends a locked store to
 * /password and, after the password, to the HOME page — not to the page we asked for. So the page is
 * opened again after the password, or every page gets compared with the home page (found
 * 2026-11-29: a whole check round scored 16 pages against the home page). Hides the preview bar.
 * Never throws: returns the response (null when the load failed).
 */
export async function openShopify(page, url, password = process.env.STORE_PASSWORD) {
  let response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 }).catch(() => null);
  if (await handlePassword(page, password)) response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 }).catch(() => null);
  await hidePreviewBar(page);
  return response;
}

/**
 * Navigate to a route with SPA fallback: if a non-home route serves the home shell
 * (client-side routing without SSR), navigate by clicking the matching nav link instead.
 */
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
 * (Same rule as templates/factory/qa-capture/capture-lib.mjs.)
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

/** What a page shows, for "is this the home page again?": its headings and how many sections it has. */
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
    // A "#/" change is a same-document navigation: an open pop-up or menu of the page before stays
    // open. Load a blank page first so every route starts fresh (2026-12-01: an open quick view
    // showed on 7 pages of 3d furniture).
    // The blank page must finish loading first, and a load that is cut off is tried once more: in
    // the click check a "#/" load was often "interrupted by another navigation to about:blank", and
    // 10 of 11 React pages of 3d furniture counted as unreachable (T7, checks 3 and 4).
    const open = async () => {
      await page.goto('about:blank', { waitUntil: 'load' }).catch(() => {});
      await page.waitForLoadState('load').catch(() => {});
      return page.goto(hashRouteUrl(base, route), { waitUntil: 'domcontentloaded', timeout: 45_000 });
    };
    // A slow load is tried once more too (2026-12-02: "/about" of 3d furniture timed out once after
    // 45 s while the other 10 pages opened).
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

/**
 * What a captured page really shows, for the capture-health guard: the visible text length of
 * main (or body), whether Shopify's password form is showing, the path the browser ended on, and
 * whether the page reads as a "not found" page.
 */
export async function readPageHealth(page) {
  return page.evaluate(() => {
    const root = document.querySelector('main') || document.body;
    const text = (root?.innerText || '').replace(/\s+/g, ' ').trim();
    const heading = (document.querySelector('h1')?.textContent || '').trim();
    return {
      textLength: text.length,
      passwordForm: Boolean(document.querySelector('form[action*="/password"], input[type="password"][name="password"]')),
      path: location.pathname,
      notFound: /\b(404|page not found|not found)\b/i.test(`${document.title} ${heading}`) && text.length < 1500,
    };
  }).catch(() => ({ textLength: 0, passwordForm: false, path: '', notFound: false }));
}

/**
 * Second way to open a React route: load the home page, then move to the route inside the app
 * (history.pushState + popstate, what a router link does). For hosts that answer a direct load of
 * a deep path with an error page (cinamtic flight /pathways/*, 2026-11-29).
 */
export async function clientSideNavigate(page, base, route) {
  await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  await page.evaluate((target) => { history.pushState({}, '', target); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }, route);
  await page.waitForTimeout(1500);
}

async function gotoPath(page, base, route, { password } = {}) {
  const url = base.replace(/\/$/, '') + route;
  let response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  // After the password Shopify lands on the home page: open the page again (see openShopify).
  if (await handlePassword(page, password)) response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  await hidePreviewBar(page);
  const routePath = route.split(/[?#]/)[0];
  if (routePath !== '/' && (!response || response.status() === 404)) {
    // try client-side navigation from home
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await handlePassword(page, password);
    const link = page.locator(`a[href="${routePath}"], a[href="${routePath}/"]`).first();
    if (await link.count() === 0) {
      // A hash-routed site whose host answers 404 for paths: its links read "#/tables".
      if (!password && await page.locator(`a[href="#${routePath}"], a[href="/#${routePath}"]`).count() > 0) {
        hashRouting.set(baseKey(base), true);
        const viaHash = await page.goto(hashRouteUrl(base, route), { waitUntil: 'domcontentloaded', timeout: 45_000 }).catch(() => null);
        return { ok: true, status: viaHash?.status() ?? 200 };
      }
      return { ok: false, status: response?.status() ?? 0 };
    }
    await link.click({ timeout: 5000 });
    await page.waitForURL((current) => current.pathname.replace(/\/$/, '') === routePath.replace(/\/$/, ''), { timeout: 10_000 }).catch(() => {});
    await hidePreviewBar(page);
  }
  return { ok: true, status: response?.status() ?? 200 };
}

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

/** Starts the browser for a check (headed with QA_HEADED=1). */
export async function launchBrowser(chromium) {
  return launchChromium(chromium, { headless: process.env.QA_HEADED !== '1' });
}

// ---------- Route discovery ----------

/** Map a React route to the Shopify storefront path (gallactic heuristics + handles.json overrides). */
export function computeShopifyPath(route, handles = {}) {
  route = routeOfReactAddress(route) ?? route;   // "/pages/about.html" on an .html site is "/about"
  if (handles[route]) return handles[route];
  if (route === '/') return '/';
  if (route === '/blog' || route === '/journal') return null; // blog base needs the blog handle — supplied via handles.json
  // Catalog + blog routes share the same path space on Shopify — map them 1:1, never to /pages/.
  // /products/<h> -> /products/<h>, /collections/<h> -> /collections/<h>, /blogs/<b>/<a> -> same.
  if (/^\/(products|collections|blogs)(\/|$)/.test(route)) return route;
  return `/pages/${route.replace(/^\//, '').replace(/\//g, '-')}`;
}

/**
 * True when a Shopify path lives in the catalog space (needs a seeded product/collection to
 * resolve). A 404 here means "catalog not seeded", not "clone forgot the page" — comparators
 * classify it as `catalog_unseeded` and exclude it from the presence denominator.
 */
export function isCatalogPath(shopifyPath) {
  return /^\/(products|collections)\//.test(shopifyPath || '');
}

/** Tolerant parser for qa/state/handles.json — accepts several shapes the clone run may write. */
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
    return {};
  }
  try { return parseHandles(JSON.parse(readFileSync(handlesPath, 'utf8'))); }
  catch (error) {
    console.warn(`[qa] WARNING: handles.json unparseable (${error?.message ?? 'unknown error'}) — falling back to heuristic route mapping; scores may be unreliable`);
    return {};
  }
}

/** Discover React routes: handles.json keys + same-origin nav links crawled from the home page. */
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

// ---------- Saved React side (plan I8/A5) ----------

/**
 * A stamp of the React side a check reads: the given parts (address, versions) plus the React source
 * files by content (large files by size only). A saved React side is reused only while the stamp is
 * the same. A copied folder gets new file times but the same stamp.
 */
export function reactSourceStamp(parts) {
  const hash = createHash('sha1').update(String(parts));
  const walk = (dir, depth = 0) => {
    if (!existsSync(dir) || depth > 8) return;
    for (const name of readdirSync(dir).sort()) {
      if (['node_modules', 'dist', 'build', '.git'].includes(name)) continue;
      const full = path.join(dir, name);
      const info = statSync(full);
      if (info.isDirectory()) walk(full, depth + 1);
      else hash.update(`${path.relative(ROOT, full)}:${info.size}:${info.size < 1_000_000 && /\.(tsx?|jsx?|css|scss|html|json|md)$/i.test(name) ? createHash('sha1').update(readFileSync(full)).digest('hex') : ''}`);
    }
  };
  walk(path.join(ROOT, 'react_files'));
  // A saved React side read before the .html addresses were known showed the home page for every page.
  const { toAddress } = reactAddresses();
  if (toAddress.size) hash.update(`html-addresses:${JSON.stringify([...toAddress])}`);
  // Saved before the wrong-page guard (2026-12-16): such a React side may hold the home page for a page.
  hash.update('wrong-page-guard:1');
  return hash.digest('hex').slice(0, 16);
}

/** A saved React-side file, or null when missing, stale (24 h), from another stamp, or switched off. */
export function loadReactCache(file, stamp) {
  if (process.env.QA_REACT_CACHE === '0' || !existsSync(file)) return null;
  try {
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    return saved.stamp === stamp && Date.now() - Date.parse(saved.savedAt) < 24 * 3600_000 ? saved : null;
  } catch { return null; }
}

// ---------- Section segmentation + fingerprints (runs in-page) ----------

export async function segmentSections(page) {
  return page.evaluate(() => {
    const chrome = ['HEADER', 'FOOTER', 'NAV'];
    // Header/footer wrappers are not page bands either: Shopify's section-group wrappers, and a
    // wrapper whose only child is a header/footer/nav (otherwise they count as "extra sections").
    const isSkippable = (el) => ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'LINK', 'IFRAME', ...chrome].includes(el.tagName)
      || el.matches('.shopify-section-group-header-group, .shopify-section-group-footer-group, [id$="__announcement-bar"], [id$="__header"], [id$="__footer"]')
      || (el.children.length === 1 && chrome.includes(el.children[0].tagName));
    const root = document.querySelector('main') || document.body;
    // A wrapper with `display: contents` has no box of its own (a theme can set it on
    // `.shopify-section` to put each section on the page grid): its children are the bands.
    // Measured as is, every section is 0 px tall and the page "has no sections" (2026-12-01).
    const flat = (els) => els.flatMap((el) => (getComputedStyle(el).display === 'contents'
      ? flat([...el.children].filter((child) => child instanceof HTMLElement && !isSkippable(child)))
      : [el]));
    let candidates = flat([...root.children].filter((el) => el instanceof HTMLElement && !isSkippable(el)));
    // unwrap single-child wrappers (page containers) up to 4 levels
    for (let depth = 0; depth < 4 && candidates.length === 1; depth++) {
      const only = candidates[0];
      const children = flat([...only.children].filter((el) => el instanceof HTMLElement && !isSkippable(el)));
      if (children.length <= 1) break;
      candidates = children;
    }
    const shapeOf = (el, depth) => {
      if (depth === 0 || !el.children.length) return el.tagName;
      return `${el.tagName}(${[...el.children].slice(0, 12).map((child) => shapeOf(child, depth - 1)).join(',')})`;
    };
    const hash = (text) => { let value = 5381; for (let index = 0; index < text.length; index++) value = ((value << 5) + value + text.charCodeAt(index)) >>> 0; return value.toString(36); };
    const sections = [];
    for (const el of candidates) {
      const rect = el.getBoundingClientRect();
      const top = rect.top + window.scrollY;
      if (rect.height < 120 || rect.width < window.innerWidth * 0.6) continue;
      const headings = [...el.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => h.textContent.trim().replace(/\s+/g, ' ')).filter(Boolean).slice(0, 10);
      const text = (el.innerText || '').replace(/\s+/g, ' ').trim();
      sections.push({
        headings,
        text: text.slice(0, 4000),
        imgCount: el.querySelectorAll('img,video,picture,svg[width]').length,
        imgAlts: [...el.querySelectorAll('img[alt]')].map((img) => img.getAttribute('alt')).filter(Boolean).slice(0, 10),
        linkCount: el.querySelectorAll('a[href]').length,
        shapeHash: hash(shapeOf(el, 3)),
        childCount: el.children.length,
        bbox: { y: Math.round(top), height: Math.round(rect.height) },
      });
    }
    return sections;
  });
}

/**
 * Where each Shopify section sits on the theme page (build chat, 2026-12-07): the page's width and
 * full height, and per top-level `shopify-section-*` wrapper its id, top, height and first heading.
 * A wrapper with `display: contents` has no box of its own: its children's boxes are joined. Hidden
 * sections (under 8 px) are left out. null when the page can't be read.
 */
export async function themeLayout(page) {
  return page.evaluate(() => {
    const boxOf = (el) => {
      if (getComputedStyle(el).display !== 'contents') return el.getBoundingClientRect();
      let top = Infinity; let bottom = -Infinity;
      for (const child of el.children) { const rect = child.getBoundingClientRect(); if (rect.height > 0) { top = Math.min(top, rect.top); bottom = Math.max(bottom, rect.bottom); } }
      return top === Infinity ? { top: 0, height: 0, width: 0 } : { top, height: bottom - top, width: innerWidth };
    };
    const sections = [];
    for (const el of document.querySelectorAll('[id^="shopify-section-"]')) {
      if (el.parentElement && el.parentElement.closest('[id^="shopify-section-"]')) continue;
      const box = boxOf(el);
      if (box.height < 8 || box.width < 40) continue;
      const heading = (el.querySelector('h1,h2,h3')?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80) || null;
      sections.push({ id: el.id.slice('shopify-section-'.length).slice(0, 160), top: Math.round(box.top + scrollY), height: Math.round(box.height), heading });
      if (sections.length >= 80) break;
    }
    return { width: innerWidth, height: Math.round(document.documentElement.scrollHeight), sections };
  }).catch(() => null);
}

// ---------- Similarity + alignment (pure — unit tested) ----------

// Prices: the build store's currency is not the source site's ("Tk 54.00" or "54.00 BDT" vs "$54").
// The theme cannot change that, so every price becomes its plain amount before text is compared.
const CURRENCY_SIGN = '[$€£¥₹৳₨]';
const CURRENCY_CODE = '(?:tk|bdt|usd|us\\$|eur|gbp|cad|aud|nzd|inr|rs|pkr|sgd|chf|sek|nok|dkk|jpy|cny|mxn|brl)';
const PRICE_BEFORE = new RegExp(`(?:${CURRENCY_SIGN}|\\b${CURRENCY_CODE}\\.?)\\s?(\\d[\\d,]*(?:\\.\\d{1,2})?)`, 'gi');
const PRICE_AFTER = new RegExp(`(\\d[\\d,]*(?:\\.\\d{1,2})?)\\s?(?:${CURRENCY_SIGN}|${CURRENCY_CODE}\\b)`, 'gi');

/** "Tk 54.00", "54.00 BDT", "$54" and "US$54" all become "54". */
export function normalizePrices(text) {
  const amount = (raw) => raw.replace(/,/g, '').replace(/\.0+$/, '');
  return String(text || '').replace(PRICE_BEFORE, (_, value) => amount(value)).replace(PRICE_AFTER, (_, value) => amount(value));
}

export function tokenize(text) {
  return normalizePrices(text).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((token) => token.length > 1);
}

/** Dice coefficient over token sets (order-insensitive, length-robust). */
export function diceSimilarity(textA, textB) {
  const tokensA = tokenize(textA); const tokensB = tokenize(textB);
  // Both empty (e.g. symbol-only names like "✕" / "+") — only equal if the raw strings match,
  // so a symbol-named control doesn't fuzzy-match every other symbol-named control.
  if (!tokensA.length && !tokensB.length) return (textA || '').trim().toLowerCase() === (textB || '').trim().toLowerCase() ? 1 : 0;
  if (!tokensA.length || !tokensB.length) return 0;
  const setA = new Set(tokensA); const setB = new Set(tokensB);
  let shared = 0;
  for (const token of setA) if (setB.has(token)) shared++;
  return (2 * shared) / (setA.size + setB.size);
}

export function headingsMatch(sectionA, sectionB) {
  const normalize = (heading) => heading.toLowerCase().replace(/\s+/g, ' ').trim();
  const headingsA = (sectionA.headings || []).map(normalize); const headingsB = (sectionB.headings || []).map(normalize);
  return headingsA.length > 0 && headingsB.length > 0 && headingsA.some((heading) => headingsB.includes(heading));
}

/**
 * "You may also like" and similar bands: Shopify picks and orders the recommended products itself,
 * so their text never matches the source site's list. Such bands are compared by heading only.
 */
export const RELATED_HEADING = /\b(you (may|might|will) also (like|love)|you'll also (like|love)|related products?|recommended( for you| products)?|customers also (bought|viewed|liked)|frequently bought together|complete the (look|set)|more to (love|explore))\b/i;
export function isRelatedSection(section) {
  return (section?.headings || []).some((heading) => RELATED_HEADING.test(heading)) || RELATED_HEADING.test((section?.text || '').slice(0, 60));
}

/** Text similarity of two (possibly joined) bands; related-product bands match on their heading. */
export function sectionTextScore(sectionA, sectionB) {
  if (isRelatedSection(sectionA) && isRelatedSection(sectionB)) return 1;
  return diceSimilarity(sectionA.text, sectionB.text);
}

export function pairScore(sectionA, sectionB) {
  const text = sectionTextScore(sectionA, sectionB);
  return headingsMatch(sectionA, sectionB) ? Math.max(text, 0.7) : text;
}

/**
 * Order-preserving alignment (LCS with similarity weights).
 * Returns { pairs: [{a, b, score}], missing: [indexA...], extra: [indexB...] }.
 */
export function alignSections(listA, listB, threshold = 0.55) {
  const rows = listA.length; const cols = listB.length;
  const table = Array.from({ length: rows + 1 }, () => new Array(cols + 1).fill(0));
  for (let i = rows - 1; i >= 0; i--) {
    for (let j = cols - 1; j >= 0; j--) {
      const score = pairScore(listA[i], listB[j]);
      const take = score >= threshold ? score + table[i + 1][j + 1] : -Infinity;
      table[i][j] = Math.max(take, table[i + 1][j], table[i][j + 1]);
    }
  }
  const pairs = []; const matchedA = new Set(); const matchedB = new Set();
  let i = 0; let j = 0;
  while (i < rows && j < cols) {
    const score = pairScore(listA[i], listB[j]);
    if (score >= threshold && table[i][j] === score + table[i + 1][j + 1]) {
      pairs.push({ a: i, b: j, score }); matchedA.add(i); matchedB.add(j); i++; j++;
    } else if (table[i + 1][j] >= table[i][j + 1]) i++;
    else j++;
  }
  return {
    pairs,
    missing: listA.map((_, index) => index).filter((index) => !matchedA.has(index)),
    extra: listB.map((_, index) => index).filter((index) => !matchedB.has(index)),
  };
}

/** First N visibly-different strings between two matched sections (for actionable reports). */
export function textDiffSamples(sectionA, sectionB, limit = 3) {
  const sentences = (text) => (text || '').split(/(?<=[.!?])\s+|\n+/).map((entry) => entry.trim()).filter((entry) => entry.length > 3);
  const key = (sentence) => normalizePrices(sentence).toLowerCase();
  const fromA = sentences(sectionA.text); const setB = new Set(sentences(sectionB.text).map(key));
  return fromA.filter((sentence) => !setB.has(key(sentence))).slice(0, limit);
}

export function sectionTitle(section) {
  return section.headings?.[0] || tokenize(section.text).slice(0, 8).join(' ') || '(unnamed section)';
}

/** One band made of several neighbouring bands (texts joined, headings and counts summed). */
export function mergeSections(list, indexes) {
  const parts = indexes.map((index) => list[index]);
  if (parts.length === 1) return parts[0];
  return {
    ...parts[0],
    headings: parts.flatMap((part) => part.headings || []).slice(0, 10),
    text: parts.map((part) => part.text || '').join(' '),
    imgCount: parts.reduce((sum, part) => sum + (part.imgCount || 0), 0),
    linkCount: parts.reduce((sum, part) => sum + (part.linkCount || 0), 0),
    bbox: { y: parts[0].bbox?.y ?? 0, height: parts.reduce((sum, part) => sum + (part.bbox?.height || 0), 0) },
  };
}

/**
 * After alignSections: join bands that one site split and the other did not. Example: the source
 * site shows a product (title, text, price, form) in one band; the theme shows the same in a media
 * band and an info band. Plain alignment pairs one of them, scores "10% match" and reports an
 * "extra section". Here a pair takes unpaired neighbours on either side while that raises its text
 * score, and an unpaired band is paired with a run of unpaired bands on the other side when their
 * joined text matches. Returns pairs with `as` / `bs` (the joined indexes) and `score` (text).
 */
export function joinSplitSections(listA, listB, alignment, { threshold = 0.55, goodEnough = 0.9 } = {}) {
  const free = { a: new Set(alignment.missing), b: new Set(alignment.extra) };
  const pairs = alignment.pairs.map((pair) => ({ a: [pair.a], b: [pair.b], score: sectionTextScore(listA[pair.a], listB[pair.b]) }));
  const scoreOf = (as, bs) => sectionTextScore(mergeSections(listA, as), mergeSections(listB, bs));
  const other = (side) => (side === 'a' ? 'b' : 'a');
  // The index range a pair may grow into on one side: up to the next pair's band on that side.
  const room = (pair, side) => {
    const own = pair[side];
    let low = -1; let high = Infinity;
    for (const next of pairs) {
      if (next === pair) continue;
      for (const index of next[side]) {
        if (index < own[0]) low = Math.max(low, index);
        if (index > own[own.length - 1]) high = Math.min(high, index);
      }
    }
    return { low, high };
  };
  const grow = (pair, side) => {
    for (let improved = true; improved && pair.score < goodEnough;) {
      improved = false;
      const own = pair[side];
      const { low, high } = room(pair, side);
      for (const candidate of [own[0] - 1, own[own.length - 1] + 1]) {
        if (candidate <= low || candidate >= high || !free[side].has(candidate)) continue;
        const next = [...own, candidate].sort((x, y) => x - y);
        const score = side === 'a' ? scoreOf(next, pair.b) : scoreOf(pair.a, next);
        if (score > pair.score + 0.01) { pair[side] = next; pair.score = score; free[side].delete(candidate); improved = true; break; }
      }
    }
  };
  // 1. Pairs that match badly take split neighbours (theme side first, then source side).
  for (const pair of [...pairs].sort((x, y) => x.a[0] - y.a[0])) { grow(pair, 'b'); grow(pair, 'a'); }
  // 2. An unpaired band whose text sits in one or more unpaired bands of the other side, between
  //    the same neighbouring pairs.
  for (const side of ['a', 'b']) {
    const them = other(side);
    for (const index of [...free[side]].sort((x, y) => x - y)) {
      let low = -1; let high = Infinity;
      for (const pair of pairs) {
        if (pair[side][pair[side].length - 1] < index) low = Math.max(low, pair[them][pair[them].length - 1]);
        if (pair[side][0] > index) high = Math.min(high, pair[them][0]);
      }
      let best = null;
      for (const seed of free[them]) {
        if (seed <= low || seed >= high) continue;
        const score = side === 'a' ? scoreOf([index], [seed]) : scoreOf([seed], [index]);
        if (score > 0 && (!best || score > best.score)) best = { seed, score };
      }
      if (!best) continue;
      const pair = { [side]: [index], [them]: [best.seed], score: best.score };
      free[them].delete(best.seed);
      pairs.push(pair);
      grow(pair, them);
      if (pair.score >= threshold) { free[side].delete(index); continue; }
      // Not a match after all: give the bands back.
      pairs.splice(pairs.indexOf(pair), 1);
      for (const back of pair[them]) free[them].add(back);
    }
  }
  // 3. A picture-only band (no words, so text cannot place it) next to a pair joins that pair when
  //    the other side shows those pictures inside the paired band (a product gallery split off).
  const lists = { a: listA, b: listB };
  const media = (side, indexes) => indexes.reduce((sum, index) => sum + (lists[side][index].imgCount || 0), 0);
  for (const side of ['a', 'b']) {
    const them = other(side);
    for (const index of [...free[side]].sort((x, y) => x - y)) {
      const band = lists[side][index];
      if (tokenize(band.text).length || !(band.imgCount > 0)) continue;
      const pair = pairs.find((entry) => entry[side].includes(index - 1) || entry[side].includes(index + 1));
      if (!pair || media(them, pair[them]) < media(side, pair[side]) + band.imgCount) continue;
      pair[side] = [...pair[side], index].sort((x, y) => x - y);
      free[side].delete(index);
    }
  }
  return {
    pairs: pairs.sort((x, y) => x.a[0] - y.a[0]).map((pair) => ({ a: pair.a[0], b: pair.b[0], as: pair.a, bs: pair.b, score: pair.score })),
    missing: [...free.a].sort((x, y) => x - y),
    extra: [...free.b].sort((x, y) => x - y),
  };
}

/**
 * Stable name of an issue across check rounds: kind + page + the title without numbers ("(42%
 * match)" and "(band 2 of 3)" change every round). "It's fine" marks are stored under this key.
 * MUST stay the same as issueKey() in server/factory/accepted-issues.ts (a test checks both agree).
 */
export function issueKey(issue) {
  const title = String(issue.title || '').toLowerCase()
    .replace(/\(\d+(?:\.\d+)?% match\)/g, '')
    .replace(/\(band \d+ of \d+\)/g, '')
    .replace(/\d+(?:\.\d+)?/g, '#')
    .replace(/\s+/g, ' ')
    .trim();
  return `${issue.kind}|${issue.page}|${title}`.slice(0, 400);
}

/** Title of one finding reported once for all pages of a shared template. */
export const templateTitle = (title, count, template) => `${title} — on ${count} ${template} pages`;

/** True when the customer marked this issue "It's fine": on its own page, or once for its whole
 *  template (the merged issue: the template's first page and the template title). */
export function isAcceptedIssue(issue, accepted, group = null) {
  if (!accepted?.size) return false;
  if (accepted.has(issueKey(issue))) return true;
  return Boolean(group?.template && group.size > 1 && accepted.has(issueKey({ kind: issue.kind, page: group.first, title: templateTitle(issue.title, group.size, group.template) })));
}

/**
 * Compare one page's bands (pure). Returns counts, per-section rows, the pair scores for the text
 * subscore and the issues (no ids yet). `accepted` holds issue keys the customer marked "It's
 * fine": those count as matched and come back in `accepted`, not in `issues`.
 */
/** [images, links, headings] of a band (stored per pair in the report, for later replays). */
export function countsOf(section) {
  return [section.imgCount || 0, section.linkCount || 0, (section.headings || []).length];
}

/** Two counts are "about the same": within 1, or within 25% of the larger one. */
const nearCount = (a, b) => Math.abs(a - b) <= Math.max(1, Math.round(0.25 * Math.max(a, b)));

/**
 * The structure part of a pair's score: both bands hold about the same number of images, links and
 * headings. (The old rule compared HTML tag fingerprints 3 levels deep; React and Liquid markup never
 * match there.) Scoring version 2.
 */
export function structureAlike(a, b) {
  const [ai, al, ah] = countsOf(a);
  const [bi, bl, bh] = countsOf(b);
  return nearCount(ai, bi) && nearCount(al, bl) && nearCount(ah, bh);
}

/** The scoring rules of this check (stored in every report, so rounds are only compared like for like). */
// Version 3 (2026-12-02): the layout-tree section finder (qa-visual.mjs) is the default. Scores of
// version 2 and 3 reports are not compared as like for like.
export const SCORING_VERSION = 3;

export function comparePageSections(route, reactSections, shopifySections, { driftThreshold = 0.9, accepted = new Set(), group = null } = {}) {
  const alignment = joinSplitSections(reactSections, shopifySections, alignSections(reactSections, shopifySections));
  const issues = []; const acceptedIssues = []; const sections = []; const pairScores = [];
  const add = (issue, onAccept) => {
    issue.key = issueKey(issue);
    if (isAcceptedIssue(issue, accepted, group)) { acceptedIssues.push(issue); onAccept?.(); } else issues.push(issue);
  };
  let matched = alignment.pairs.length;
  let missing = 0;
  for (const pair of alignment.pairs) {
    const reactSection = mergeSections(reactSections, pair.as);
    const shopifySection = mergeSections(shopifySections, pair.bs);
    const textScore = pair.score;
    const structureMatch = structureAlike(reactSection, shopifySection);
    const title = sectionTitle(reactSections[pair.a]);
    const row = { react: title, order: [pair.a, pair.b], textScore: Number(textScore.toFixed(3)), structureMatch, counts: { react: countsOf(reactSection), shopify: countsOf(shopifySection) } };
    if (pair.as.length > 1 || pair.bs.length > 1) row.joined = { react: pair.as, shopify: pair.bs };
    if (isRelatedSection(reactSections[pair.a])) row.related = true;
    sections.push(row);
    // Per-pair score folds in a modest structure component: 0.8*text + 0.2*(structure ? 1 : 0).
    // "Structure" = about the same number of images, links and headings (structureAlike). Until
    // 2026-12-01 it compared HTML tag fingerprints, which a React page and a Liquid page never share
    // (0 of 466 pairs): every pair lost 0.2, and a perfect theme scored about 94%.
    const scoreIndex = pairScores.push(0.8 * textScore + 0.2 * (structureMatch ? 1 : 0)) - 1;
    if (textScore < driftThreshold) {
      const samples = textDiffSamples(reactSection, shopifySection);
      add({
        kind: 'text_drift', page: route,
        title: `"${title}" text drifts from React (${Math.round(textScore * 100)}% match)`,
        detail: samples.length ? `React strings missing/different on Shopify:\n${samples.map((sample) => `> ${sample}`).join('\n')}` : 'Wording differs — compare the screenshots.',
      }, () => { pairScores[scoreIndex] = 1; });
    }
  }
  for (const index of alignment.missing) {
    const section = reactSections[index];
    const title = sectionTitle(section);
    missing += 1;
    add({
      kind: 'missing_section', page: route,
      title: `Missing section: "${title}" (band ${index + 1} of ${reactSections.length})`,
      detail: `React band at y=${section.bbox.y} (${section.bbox.height}px, ${section.imgCount} media, ${section.linkCount} links). Excerpt: ${section.text.slice(0, 200)}`,
    }, () => { matched += 1; missing -= 1; });
  }
  for (const index of alignment.extra) {
    const section = shopifySections[index];
    const title = sectionTitle(section);
    add({ kind: 'extra_section', page: route, title: `Extra Shopify section not in React: "${title}"`, detail: `Excerpt: ${section.text.slice(0, 160)}` });
  }
  return { matched, missing, extra: alignment.extra.length, sections, pairScores, issues, accepted: acceptedIssues };
}

// ---------- Pages that share one Shopify template ----------

/** The Shopify template a storefront path renders with, when many pages share it (else null). */
export function sharedTemplateOf(shopifyPath) {
  const clean = (shopifyPath || '').split(/[?#]/)[0];
  if (/^\/products\/[^/]+\/?$/.test(clean)) return 'product';
  if (/^\/collections\/[^/]+\/?$/.test(clean)) return 'collection';
  // The blog page and its tag pages ("/blogs/journal/tagged/rose-rituals") render with blog.json.
  if (/^\/blogs\/[^/]+(\/tagged\/[^/]+)?\/?$/.test(clean)) return 'blog';
  if (/^\/blogs\/[^/]+\/[^/]+\/?$/.test(clean)) return 'article';
  return null;
}

/**
 * Groups routes by shared template: route -> { template, size, first }. `first` is the route of the
 * group that gets the full click test. Pages with their own template get size 1 and template null.
 */
export function templateGroups(entries) {
  const byTemplate = new Map();
  for (const { route, shopifyPath } of entries) {
    const template = sharedTemplateOf(shopifyPath);
    if (!template) continue;
    if (!byTemplate.has(template)) byTemplate.set(template, []);
    byTemplate.get(template).push(route);
  }
  const groups = new Map();
  for (const { route } of entries) groups.set(route, { template: null, size: 1, first: route });
  for (const [template, routes] of byTemplate) {
    if (routes.length < 2) continue;
    for (const route of routes) groups.set(route, { template, size: routes.length, first: routes[0] });
  }
  return groups;
}

/**
 * One issue per template for the same finding on many pages of that template ("Missing section:
 * You may also like" on 10 product pages). Findings that differ per page (a product's own text)
 * stay one per page. The merged issue sits on the template's first page and lists its pages.
 */
export function mergeTemplateIssues(issues, groups) {
  const out = []; const seen = new Map();
  for (const issue of issues) {
    const group = groups.get(issue.page);
    if (!group?.template) { out.push(issue); continue; }
    const id = `${group.template}|${issueKey({ ...issue, page: '' })}`;
    const first = seen.get(id);
    if (!first) { const copy = { ...issue, pages: [issue.page] }; seen.set(id, copy); out.push(copy); continue; }
    first.pages.push(issue.page);
  }
  for (const issue of seen.values()) {
    if (issue.pages.length < 2) { delete issue.pages; continue; }
    const group = groups.get(issue.page);
    issue.page = group.first;
    issue.title = templateTitle(issue.title, issue.pages.length, group.template);
    issue.key = issueKey(issue);
  }
  return out;
}

// ---------- Check progress (read by the server for the build page) ----------

const progressStarted = new Map();
/** Writes qa/state/check-progress.json: the running stage, pages done of total, when it started. */
export function writeProgress(stage, done, total, extra = {}) {
  try {
    if (!progressStarted.has(stage)) progressStarted.set(stage, Date.now());
    const dir = path.join(ROOT, 'qa', 'state');
    mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'check-progress.json');
    writeFileSync(`${file}.tmp`, JSON.stringify({ stage, done, total, startedAt: progressStarted.get(stage), updatedAt: Date.now(), ...extra }));
    renameSync(`${file}.tmp`, file);
  } catch { /* progress is a help, never a reason to fail the check */ }
}

/** Issue keys the customer marked "It's fine" (the server writes them before each check). */
export function loadAcceptedKeys() {
  try {
    const raw = JSON.parse(readFileSync(path.join(ROOT, 'qa', 'state', 'accepted-keys.json'), 'utf8'));
    return new Set((Array.isArray(raw) ? raw : raw?.keys ?? []).filter((key) => typeof key === 'string'));
  } catch { return new Set(); }
}

// ---------- Interaction diff classification (pure — unit tested) ----------

export function effectSummary(effect) {
  if (!effect || effect.error) return `error: ${effect?.error ?? 'unknown'}`;
  if (effect.navigatedTo) return `navigates to ${effect.navigatedTo}`;
  if (effect.overlayAppeared) return 'opens overlay/modal';
  if (effect.ariaFlipped) return 'toggles expanded state';
  if (!effect.noop) return `mutates DOM (${effect.domDelta > 0 ? '+' : ''}${effect.domDelta} nodes)`;
  return 'no visible effect';
}

/**
 * Commerce/destructive controls that QA must NEVER actually click (real carts, real checkouts,
 * real newsletter signups). They are verified by presence/match only (`verified_static`).
 */
export const COMMERCE_CLICK_DENYLIST = /add.?to.?cart|add.?to.?(bag|basket)|buy.?now|\bbuy\b|checkout|subscribe|sign.?up|newsletter|\bsubmit\b|place.?order|pay.?now|pre.?order/i;

/** Denylist check over an inventory item: accessible name, id/class, or a form submit control. */
export function isDenylistedClick(item) {
  if (!item) return false;
  if (item.isSubmit) return true; // input[type=submit] / submit button inside a form
  return COMMERCE_CLICK_DENYLIST.test(item.name || '') || COMMERCE_CLICK_DENYLIST.test(item.idClass || '');
}

/**
 * Two click effects are equivalent when they produce the same class of outcome.
 * When BOTH navigate, the destinations must also match (route-mapped via handles, same
 * tolerance as linkTargetMatches) — "both went somewhere" is not equivalence.
 */
export function effectsEquivalent(reactEffect, shopifyEffect, handles = {}) {
  if (!reactEffect || !shopifyEffect || reactEffect.error || shopifyEffect.error) return false;
  if (reactEffect.navigatedTo && shopifyEffect.navigatedTo) {
    return linkTargetMatches(reactEffect.navigatedTo, shopifyEffect.navigatedTo, handles);
  }
  if (reactEffect.overlayAppeared && shopifyEffect.overlayAppeared) return true;
  if (reactEffect.ariaFlipped && shopifyEffect.ariaFlipped) return true;
  if (!reactEffect.noop && !shopifyEffect.noop) return true;
  return Boolean(reactEffect.noop && shopifyEffect.noop);
}

/** A React href matches a Shopify href when equal, or when Shopify carries the mapped path. */
export function linkTargetMatches(reactHref, shopifyHref, handles = {}) {
  if (!reactHref || !shopifyHref) return false;
  // "#/tables" and "/#/tables" are a hash-routed site's address of "/tables" (2026-11-29).
  const clean = (href) => href.replace(/^\/?#(?=\/)/, '').split(/[?#]/)[0].replace(/\/$/, '') || '/';
  const react = clean(reactHref);
  const shopify = clean(shopifyHref);
  if (/^https?:|^mailto:|^tel:/.test(react)) return react === shopify;
  if (react === shopify) return true;
  const expected = computeShopifyPath(react, handles);
  return expected != null && shopify === clean(expected);
}

// ---------- Report writers ----------

export function writeJsonReport(name, data) {
  const dir = path.join(ROOT, 'qa', 'reports', 'factory');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, name), JSON.stringify(data, null, 2));
}

export function writeMdReport(name, markdown) {
  const dir = path.join(ROOT, 'qa', 'reports', 'factory');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, name), markdown);
}

export function screenshotDir(iteration, route) {
  const safe = route === '/' ? '_home' : route.replace(/\//g, '_');
  const dir = path.join(ROOT, 'qa', 'screenshots', 'factory', String(iteration), safe);
  mkdirSync(dir, { recursive: true });
  return dir;
}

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

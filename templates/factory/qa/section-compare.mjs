// Section comparator: crawl the React app (source of truth) and the Shopify clone
// route by route, segment each page into visual sections, align them, and report
// what matches, what is missing, and what drifted. Deterministic — no LLM involved.
//
// Env: REACT_BASE, SHOPIFY_BASE, STORE_PASSWORD, ITER, PW_ROOT, QA_BROWSER_CHANNEL
//      QA_TAG + QA_ROUTES (build chat, 2026-12-07): a check of some pages only, after a chat change.
//      It writes qa/reports/chat/sections-<tag>.json and qa/screenshots/chat/<tag>/..., never the
//      build's own reports or progress file.
// Reads: qa/state/handles.json, qa/state/theme.json, qa/state/accepted-keys.json
// Writes: qa/reports/factory/sections-<iter>.{json,md}, qa/screenshots/factory/<iter>/...,
//         qa/state/check-progress.json
// Each checked page also gets `themeLayout`: where each Shopify section sits on the theme page, per
// screen size (the build chat's page picture uses it to point at a part).
import path from 'node:path';
import { existsSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import {
  loadPlaywright, launchBrowser, settle, gotoRoute, openShopify, dismissOverlays, segmentSections, hidePreviewBar,
  comparePageSections, templateGroups, mergeTemplateIssues, loadAcceptedKeys, writeProgress,
  discoverRoutes, computeShopifyPath, isCatalogPath, issueKey, isAcceptedIssue, loadHandles, shopifyState, withPreview,
  writeJsonReport, writeMdReport, screenshotDir, readPageHealth, clientSideNavigate, SCORING_VERSION, diceSimilarity, ROOT,
  reactSourceStamp, loadReactCache, themeLayout,
} from './qa-shared.mjs';
import { findSections, pixelCheck, FINDER_VERSION, LOOK_DRIFT } from './qa-visual.mjs';

// The layout-tree section finder (qa-visual.mjs, layer 1) is the default since 2026-12-02 (control:
// Hearth and Wick text 91.3% → 93.9% with the contact page read and the same 12 findings; 3d furniture
// level; the same theme twice within 0.2 points). QA_FINDER=v1 brings back the old one. QA_PIXELS=1:
// the pixel check of each matched pair (layer 3; reported, not scored yet), off by default.
const FINDER = process.env.QA_FINDER === 'v1' ? 'v1' : 'v2';
const PIXELS = process.env.QA_PIXELS === '1';
const segment = (page) => (FINDER === 'v2' ? findSections(page) : segmentSections(page));

const REACT_BASE = process.env.REACT_BASE;
const SHOPIFY_BASE = process.env.SHOPIFY_BASE;
// A build chat check: its own tag, its own report and picture folders, no progress file.
const TAG = /^chat-[a-z0-9]{4,40}$/.test(process.env.QA_TAG || '') ? process.env.QA_TAG : null;
const ITER = TAG ?? Number(process.env.ITER || '1');
const ONLY_ROUTES = (() => { try { const list = JSON.parse(process.env.QA_ROUTES || 'null'); return Array.isArray(list) ? new Set(list.filter((route) => typeof route === 'string')) : null; } catch { return null; } })();
const progress = TAG ? () => {} : writeProgress;
// A normal check saves under qa/screenshots/factory/<round>/. (2026-12-08: this line called itself, so
// every page of every full check failed with "Maximum call stack size exceeded"; tests/qa-scripts-static.test.ts.)
const shotDirFor = (route) => {
  if (!TAG) return screenshotDir(ITER, route);
  const dir = path.join(ROOT, 'qa', 'screenshots', 'chat', TAG, route === '/' ? '_home' : route.replace(/\//g, '_'));
  mkdirSync(dir, { recursive: true });
  return dir;
};
if (!REACT_BASE || !SHOPIFY_BASE) { console.error('REACT_BASE and SHOPIFY_BASE are required'); process.exit(1); }

const VIEWPORTS = [{ name: 'desktop', width: 1440, height: 900 }, { name: 'mobile', width: 375, height: 812 }];
const TEXT_DRIFT_THRESHOLD = 0.9;

// Speed (2026-12-08, Omari Rose: 34 pages at about 18 s each; 23 of them were journal pages on 2 layouts).
// QA_SAMPLE: pages of one shared layout (articles, blog and tag pages, products, collections) after
// the first QA_SAMPLE get a quick test only: does the page load on the store? A page that fails the
// quick test gets the full compare. Default 2; 0 = compare every page. A chat check compares all its pages.
const SAMPLE = (() => {
  if (TAG) return 0;
  const raw = (process.env.QA_SAMPLE ?? '').trim();
  if (raw === '') return 2;
  const count = Math.floor(Number(raw));
  return Number.isFinite(count) && count > 0 ? count : 0;
})();
// A page that takes longer than this is closed and counted as "could not open". A stuck page used to
// hold the whole check until the server's 30-minute limit.
const PAGE_LIMIT_MS = Math.max(30, Number(process.env.QA_PAGE_LIMIT_SEC) || 150) * 1000;
// When the first pages opened in full all fail, the others fail the same way: the check stops there.
const FAIL_FAST_AFTER = 3;

const { chromium } = await loadPlaywright();
const browser = await launchBrowser(chromium);
const handles = loadHandles();
const { previewSuffix } = shopifyState();
const accepted = loadAcceptedKeys();

// The React side does not change during a build (plan I8/A5, 2026-12-02): the first check saves each
// React page's bands, health and pictures, and later checks reuse them, so they open only the
// Shopify pages. The saved copy is tied to the React address, the source files, the finder and the
// scoring version, and lasts 24 hours. QA_REACT_CACHE=0 turns it off.
const CACHE_DIR = path.join(ROOT, 'qa', 'state', 'react-cache');
const cacheStamp = reactSourceStamp(`sections|${REACT_BASE}|${FINDER}|${FINDER_VERSION}|${SCORING_VERSION}`);
const cacheFile = path.join(CACHE_DIR, 'react-side.json');
const reactCache = loadReactCache(cacheFile, cacheStamp);
const freshCache = { stamp: cacheStamp, savedAt: new Date().toISOString(), routes: [], byRoute: {} };
const shotFile = (route, name) => path.join(CACHE_DIR, `${route.replace(/[^a-z0-9]+/gi, '_') || 'home'}-${name}.png`);

let routes;
if (reactCache?.routes?.length) {
  routes = reactCache.routes;
  console.log(`React side: reusing the copy saved ${reactCache.savedAt}`);
} else {
  const discovery = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  routes = await discoverRoutes(discovery, REACT_BASE, handles);
  await discovery.close();
}
freshCache.routes = routes;
// The saved React copy keeps the whole list; a chat check compares its own pages only.
if (ONLY_ROUTES) routes = routes.filter((route) => ONLY_ROUTES.has(route));
console.log(`comparing ${routes.length} route(s): ${routes.join(', ')}`);
// Pages that share one Shopify template (10 product pages) count as ONE page in the score, and the
// same finding on all of them is one issue (see mergeTemplateIssues).
const groups = templateGroups(routes.map((route) => ({ route, shopifyPath: computeShopifyPath(route, handles) })));
progress('sections', 0, routes.length);

// The quick-test pages: each page of a shared layout after its first SAMPLE pages.
const quickOnly = new Set();
if (SAMPLE > 0) {
  const taken = new Map();
  for (const route of routes) {
    const group = groups.get(route);
    if (!group?.template || group.size <= SAMPLE) continue;
    const count = taken.get(group.template) ?? 0;
    if (count < SAMPLE) taken.set(group.template, count + 1);
    else quickOnly.add(route);
  }
  if (quickOnly.size) console.log(`${quickOnly.size} page(s) share a layout with pages compared in full: quick test only (QA_SAMPLE=${SAMPLE})`);
}

// The storefront password is typed once per check: later pages start with its cookie (each page used
// to type it again).
const SHOPIFY_HOST = new URL(SHOPIFY_BASE).hostname;
let shopifyCookies = null;
const openContext = () => browser.newContext({ viewport: { width: 1440, height: 900 }, ...(shopifyCookies ? { storageState: { cookies: shopifyCookies, origins: [] } } : {}) });
async function keepShopifyCookies(context) {
  if (shopifyCookies || !process.env.STORE_PASSWORD) return;
  const cookies = (await context.cookies().catch(() => [])).filter((cookie) => SHOPIFY_HOST.endsWith(cookie.domain.replace(/^\./, '')));
  if (cookies.length) shopifyCookies = cookies;
}

// Quick test: the page's HTTP status on the store, without a browser page or pictures. null = not
// known (the password page or the home page came back, or the request failed): the page then gets
// the full compare.
let quickContext = null;
let quickHasCookies = false;
async function quickStatus(shopifyPath) {
  if (!quickContext || (shopifyCookies && !quickHasCookies)) {
    await quickContext?.close().catch(() => {});
    quickContext = await openContext();
    quickHasCookies = Boolean(shopifyCookies);
  }
  try {
    const response = await quickContext.request.get(withPreview(SHOPIFY_BASE, shopifyPath, previewSuffix), { timeout: 20_000, failOnStatusCode: false });
    const landed = new URL(response.url()).pathname.replace(/\/$/, '') || '/';
    const expected = shopifyPath.split(/[?#]/)[0].replace(/\/$/, '') || '/';
    if (/\/password$/.test(landed) || (expected !== '/' && landed === '/')) return null;
    return response.status();
  } catch { return null; }
}

let fullPages = 0;     // pages opened for the full compare
let fullErrors = 0;    // ... that ended in an error
let firstError = null;
let failedFast = null; // set when the first FAIL_FAST_AFTER full pages all failed

const pages = [];
let homeReactText = '';   // the React home page's text (routes are sorted, so "/" comes first)
const rawIssues = [];
const acceptedIssues = [];
const pairTextScores = []; // { score, weight }

for (const [routeIndex, route] of routes.entries()) {
  const shopifyPath = computeShopifyPath(route, handles);
  if (!shopifyPath) { pages.push({ route, status: 'skipped', reason: 'no shopify mapping (blog base?)' }); progress('sections', routeIndex + 1, routes.length); continue; }
  const group = groups.get(route);
  const pageResult = { route, shopifyPath, status: 'ok', reactSections: 0, matched: 0, missing: 0, extra: 0, textScore: null, ...(group.template ? { template: group.template } : {}) };

  if (quickOnly.has(route)) {
    const status = await quickStatus(shopifyPath);
    if (status != null && status >= 200 && status < 400) {
      pages.push({ route, shopifyPath, status: 'quick_checked', reason: `same layout as ${group.first}, which was compared in full; this page loads on the store (HTTP ${status})`, template: group.template });
      console.log(`  ${route}: quick test OK (HTTP ${status})`);
      progress('sections', routeIndex + 1, routes.length);
      continue;
    }
    console.log(`  ${route}: quick test gave ${status ?? 'no answer'}: full compare`);
  }

  if (!failedFast && fullPages >= FAIL_FAST_AFTER && fullErrors === fullPages) {
    failedFast = `not opened: the first ${fullPages} pages all failed (${firstError})`;
    console.log(`  stopping: the first ${fullPages} pages all failed`);
  }
  if (failedFast) {
    pages.push({ ...pageResult, status: 'unreachable', reason: failedFast.slice(0, 200) });
    progress('sections', routeIndex + 1, routes.length);
    continue;
  }
  fullPages++;

  // Closed after an error too: a context left open per failed page piled up until the browser
  // crashed, and every later page failed with "browser has been closed" (Omari Rose, 2026-12-08).
  let context = null;
  // The time limit closes the page; whatever the page found after that is dropped (marks).
  const marks = { pages: pages.length, issues: rawIssues.length, accepted: acceptedIssues.length, pairs: pairTextScores.length };
  let timedOut = false;
  const watchdog = setTimeout(() => { timedOut = true; void context?.close().catch(() => {}); }, PAGE_LIMIT_MS);
  try {
    context = await openContext();
    const savedEntry = reactCache?.byRoute?.[route] ?? null;
    // A saved React page without its pictures (a check that failed after reading the bands, Omari
    // Rose 2026-12-08: "Your website: not captured") is opened again.
    const cached = savedEntry && VIEWPORTS.every((viewport) => existsSync(shotFile(route, viewport.name))) ? savedEntry : null;
    // With a saved React side this page is not opened at all (only its saved bands and pictures).
    const reactPage = cached ? null : await context.newPage();
    const shopifyPage = await context.newPage();

    let reactSections;
    let reactHealth;
    if (cached) {
      reactSections = cached.sections;
      reactHealth = cached.health;
    } else {
      const reactNav = await gotoRoute(reactPage, REACT_BASE, route, {});
      // The React site shows its home page for this page and has no link to it (qa-shared.mjs
      // checkRightPage): not compared, never scored against the home page (Warrior Council, 2026-12-15).
      if (reactNav.showsHome) {
        pageResult.status = 'not_checked'; pageResult.reason = reactNav.reason; pageResult.unreadable = true;
        pages.push(pageResult); await context.close(); progress('sections', routeIndex + 1, routes.length);
        console.log(`  ${route}: not checked (${pageResult.reason})`);
        continue;
      }
      if (!reactNav.ok) { pageResult.status = 'unreachable'; pageResult.reason = `react route HTTP ${reactNav.status}`; pages.push(pageResult); await context.close(); progress('sections', routeIndex + 1, routes.length); continue; }
      await dismissOverlays(reactPage);
      await settle(reactPage);

      reactSections = await segment(reactPage);
      // Capture health, React side: a page with no bands, or a "not found" page, was not read. Try
      // once more through the app's own navigation, then leave the page out of the score (never
      // report its Shopify bands as "extra": cinamtic flight, 2026-11-29, 55 false findings).
      reactHealth = await readPageHealth(reactPage);
      if (route !== '/' && (!reactSections.length || reactHealth.notFound)) {
        await clientSideNavigate(reactPage, REACT_BASE, route).catch(() => {});
        await dismissOverlays(reactPage);
        await settle(reactPage);
        reactSections = await segment(reactPage);
        reactHealth = await readPageHealth(reactPage);
      }
    }
    freshCache.byRoute[route] = { sections: reactSections, health: reactHealth };
    // The new finder finds a band on almost any page. A React page with no pictures and under 300
    // characters in its bands (Hearth and Wick "/shop?cat=candles": heading and filters, no products,
    // 231 characters) is still "not checked", as before. Its contact page (254 characters, 3 pictures)
    // is checked.
    const nearlyEmpty = FINDER === 'v2' && reactSections.reduce((sum, section) => sum + (section.text || '').length, 0) < 300 && !reactSections.some((section) => section.imgCount > 0);
    if (nearlyEmpty) reactSections = [];
    pageResult.reactSections = reactSections.length;
    // A React route that shows the home page (3d furniture "/journal": 6 false "missing section"
    // findings, 2.8 points of the score; plan A4) was not read either.
    const reactText = reactSections.map((section) => section.text || '').join(' ');
    if (route === '/') homeReactText = reactText;
    const showsHome = route !== '/' && homeReactText && reactText.length > 200 && diceSimilarity(reactText, homeReactText) >= 0.95;
    if (showsHome) {
      pageResult.status = 'not_checked';
      pageResult.reason = 'the React site shows its home page for this route';
      pageResult.unreadable = true;
      pages.push(pageResult); await context.close(); progress('sections', routeIndex + 1, routes.length);
      console.log(`  ${route}: not checked (${pageResult.reason})`);
      continue;
    }
    if (!reactSections.length || reactHealth.notFound) {
      pageResult.status = 'not_checked';
      pageResult.reason = reactHealth.notFound ? 'the React site shows a "not found" page for this route' : 'the React page shows no content bands';
      // A page that renders (plenty of text) but has no bands the splitter can find still gets its
      // clicks checked; only a "not found" or almost empty React page is skipped by the click check.
      pageResult.unreadable = reactHealth.notFound || reactHealth.textLength < 300;
      pages.push(pageResult); await context.close(); progress('sections', routeIndex + 1, routes.length);
      console.log(`  ${route}: not checked (${pageResult.reason})`);
      continue;
    }

    // openShopify opens the page again after the password (Shopify lands on home after it).
    const shopifyUrl = withPreview(SHOPIFY_BASE, shopifyPath, previewSuffix);
    const shopifyNav = await openShopify(shopifyPage, shopifyUrl);
    if (!shopifyNav || shopifyNav.status() === 404) {
      if (isCatalogPath(shopifyPath)) {
        // Catalog route with no backing product/collection: the theme can't fix this — the
        // catalog was never seeded. Classified separately and EXCLUDED from the presence
        // denominator (like 'unreachable') so it's reported loudly instead of poisoning the score.
        pageResult.status = 'catalog_unseeded';
        pageResult.reason = `HTTP ${shopifyNav?.status() ?? 'n/a'} — product/collection not seeded`;
        rawIssues.push({ kind: 'catalog_unseeded', page: route, title: `Catalog route ${shopifyPath} does not exist on the store (HTTP ${shopifyNav?.status() ?? 'n/a'})`, detail: `The product/collection behind React route ${route} does not exist on the store — seed the catalog (productCreate/collectionCreate + publish to the Online Store channel) and record the mapping in qa/state/handles.json. This route is excluded from the presence score until seeded.` });
      } else {
        // Missing page: every React section on it counts as missing (penalizes presence) — unless
        // the customer marked it "It's fine": then the page is left out of the score.
        const issue = { kind: 'missing_page', page: route, title: `Shopify page ${shopifyPath} does not exist (HTTP ${shopifyNav?.status() ?? 'n/a'})`, detail: `React route ${route} (${reactSections.length} sections) has no working Shopify counterpart at ${shopifyPath}.` };
        if (isAcceptedIssue(issue, accepted, group)) { pageResult.status = 'accepted'; acceptedIssues.push({ ...issue, key: issueKey(issue) }); }
        else { pageResult.status = 'missing_page'; pageResult.missing = reactSections.length; rawIssues.push(issue); }
      }
      pages.push(pageResult); await context.close(); progress('sections', routeIndex + 1, routes.length); continue;
    }
    await keepShopifyCookies(context);
    await dismissOverlays(shopifyPage);
    await settle(shopifyPage);

    // Capture health, Shopify side: the password form, the home page in place of the route, or a
    // page full of text with no bands found (a theme with `display: contents` wrappers, 2026-12-01)
    // is a check that failed, not a theme with missing sections: no findings, not scored.
    const shopifyHealth = await readPageHealth(shopifyPage);
    const expectedPath = shopifyPath.split(/[?#]/)[0].replace(/\/$/, '') || '/';
    const landedPath = (shopifyHealth.path || '').replace(/\/$/, '') || '/';
    let captureProblem = null;
    if (shopifyHealth.passwordForm) captureProblem = 'the storefront password page showed instead of the theme';
    else if (expectedPath !== '/' && landedPath === '/') captureProblem = `Shopify showed the home page instead of ${expectedPath}`;
    const shopifySections = captureProblem ? [] : await segment(shopifyPage);
    if (!captureProblem && !shopifySections.length && shopifyHealth.textLength > 300) captureProblem = `the page has ${shopifyHealth.textLength} characters of text, but the check found no bands in it`;
    if (captureProblem) {
      pageResult.status = 'capture_failed';
      pageResult.reason = captureProblem;
      await hidePreviewBar(shopifyPage);
      await shopifyPage.screenshot({ path: path.join(shotDirFor(route), 'shopify-desktop.png'), fullPage: true }).catch(() => {});
      pages.push(pageResult); await context.close(); progress('sections', routeIndex + 1, routes.length);
      console.log(`  ${route}: capture failed (${captureProblem})`);
      continue;
    }
    const compared = comparePageSections(route, reactSections, shopifySections, { driftThreshold: TEXT_DRIFT_THRESHOLD, accepted, group });
    pageResult.matched = compared.matched;
    pageResult.missing = compared.missing;
    pageResult.extra = compared.extra;
    if (FINDER === 'v2') pageResult.finder = [...new Set([...reactSections, ...shopifySections].map((section) => section.finder))].join('+');

    // Layer 3: pixel check of each matched pair, at the desktop size (before the viewport loop).
    if (PIXELS && compared.sections.length) {
      const started = Date.now();
      const savedShots = cached && existsSync(shotFile(route, 'p1')) && existsSync(shotFile(route, 'p2'))
        ? { first: readFileSync(shotFile(route, 'p1')), second: readFileSync(shotFile(route, 'p2')) } : null;
      await hidePreviewBar(shopifyPage);
      const visual = await pixelCheck(reactPage, shopifyPage, compared.sections, reactSections, shopifySections, { shotDir: path.join(shotDirFor(route), 'pairs'), reactShots: savedShots });
      visual.results.forEach((result, index) => { if (result) compared.sections[index].visual = result; });
      pageResult.look = visual.look;
      pageResult.pixelMs = Date.now() - started;
      if (!cached && visual.reactShots) {
        mkdirSync(CACHE_DIR, { recursive: true });
        writeFileSync(shotFile(route, 'p1'), visual.reactShots.first);
        writeFileSync(shotFile(route, 'p2'), visual.reactShots.second);
      }
    }

    // Screenshots: full page per site per viewport (the React ones come from the saved copy when there is one).
    const shots = shotDirFor(route);
    for (const viewport of VIEWPORTS) {
      const reactShot = path.join(shots, `react-${viewport.name}.png`);
      if (cached) {
        if (existsSync(shotFile(route, viewport.name))) copyFileSync(shotFile(route, viewport.name), reactShot);
      } else {
        await reactPage.setViewportSize({ width: viewport.width, height: viewport.height });
        await reactPage.waitForTimeout(400);
        await reactPage.screenshot({ path: reactShot, fullPage: true }).catch(() => {});
        if (existsSync(reactShot)) { mkdirSync(CACHE_DIR, { recursive: true }); copyFileSync(reactShot, shotFile(route, viewport.name)); }
      }
      await shopifyPage.setViewportSize({ width: viewport.width, height: viewport.height });
      await shopifyPage.waitForTimeout(400);
      await hidePreviewBar(shopifyPage);
      await shopifyPage.screenshot({ path: path.join(shots, `shopify-${viewport.name}.png`), fullPage: true }).catch(() => {});
      const layout = await themeLayout(shopifyPage);
      if (layout) (pageResult.themeLayout ??= {})[viewport.name] = layout;
    }

    for (const score of compared.pairScores) pairTextScores.push({ score, route });
    rawIssues.push(...compared.issues);
    acceptedIssues.push(...compared.accepted);
    pageResult.sections = compared.sections;
    pageResult.textScore = compared.sections.length ? Number((compared.sections.reduce((sum, entry) => sum + entry.textScore, 0) / compared.sections.length).toFixed(3)) : null;
    pages.push(pageResult);
    await context.close();
    console.log(`  ${route}: ${pageResult.matched}/${pageResult.reactSections} matched, ${pageResult.missing} missing, ${pageResult.extra} extra`);
  } catch (error) {
    pageResult.status = 'unreachable';
    pageResult.reason = timedOut ? `the page took over ${PAGE_LIMIT_MS / 1000} s` : error.message?.slice(0, 200);
    pages.push(pageResult);
    console.log(`  ${route}: ERROR ${timedOut ? pageResult.reason : error.message}`);
    await context?.close().catch(() => {});
    delete freshCache.byRoute[route];
    fullErrors++;
    firstError ??= pageResult.reason;
  } finally {
    clearTimeout(watchdog);
    if (timedOut && pageResult.status !== 'unreachable') {
      pages.length = marks.pages; rawIssues.length = marks.issues; acceptedIssues.length = marks.accepted; pairTextScores.length = marks.pairs;
      Object.assign(pageResult, { status: 'unreachable', reason: `the page took over ${PAGE_LIMIT_MS / 1000} s` });
      pages.push(pageResult);
      console.log(`  ${route}: ERROR ${pageResult.reason}`);
      delete freshCache.byRoute[route];
      fullErrors++;
      firstError ??= pageResult.reason;
    }
  }
  progress('sections', routeIndex + 1, routes.length);
}

await quickContext?.close().catch(() => {});
// A browser that crashed can hang on close: wait 15 s at most.
await Promise.race([browser.close().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 15_000))]);

// Save the React side for the next checks of this build (only after a fresh capture).
// A chat check (some pages only) never saves the React copy: it would lack the other pages.
if (!TAG && !reactCache && process.env.QA_REACT_CACHE !== '0' && Object.keys(freshCache.byRoute).length) {
  try { mkdirSync(CACHE_DIR, { recursive: true }); writeFileSync(cacheFile, JSON.stringify(freshCache)); } catch { /* next check captures again */ }
}

// Score only over reachable routes (ok = compared, missing_page = counts as all-missing).
// 'unreachable'/'skipped'/'catalog_unseeded' routes are excluded from the denominator so a flaky
// React load or an unseeded catalog doesn't tank the score while the report lists them loudly.
// The scored pages of one shared template weigh 1/n each (n = its pages in the score), so the
// template counts as one page. With the quick test, n is the pages compared in full.
const scored = pages.filter((page) => page.status === 'ok' || page.status === 'missing_page');
const unseeded = pages.filter((page) => page.status === 'catalog_unseeded');
const scoredInTemplate = new Map();
for (const page of scored) {
  const template = groups.get(page.route)?.template;
  if (template) scoredInTemplate.set(template, (scoredInTemplate.get(template) ?? 0) + 1);
}
const weightOf = (page) => {
  const template = groups.get(page.route)?.template;
  return template ? 1 / (scoredInTemplate.get(template) || 1) : 1;
};
const totalReactSections = scored.reduce((sum, page) => sum + (page.reactSections || 0) * weightOf(page), 0);
const totalMatched = scored.reduce((sum, page) => sum + (page.matched || 0) * weightOf(page), 0);
const presence = totalReactSections ? totalMatched / totalReactSections : 0;
const textWeight = pairTextScores.reduce((sum, entry) => sum + weightOf(entry), 0);
const text = textWeight ? pairTextScores.reduce((sum, entry) => sum + entry.score * weightOf(entry), 0) / textWeight : 0;

let issueSeq = 0;
const issues = mergeTemplateIssues(rawIssues, groups).map((issue) => ({ id: `s${ITER}-${++issueSeq}`, ...issue, key: issue.key ?? issueKey(issue) }));
const acceptedList = acceptedIssues.map((issue) => ({ id: `s${ITER}-${++issueSeq}`, ...issue }));
const templates = [...new Set([...groups.values()].filter((group) => group.template).map((group) => `${group.template} (${group.size} pages)`))];

// Whole-check health: when the Shopify capture failed on more than 20% of the pages it could open,
// or the React site could not be read on more than half of them, the check has no score (the app
// stops the build instead of paying for a fix round against a misread page).
const notChecked = pages.filter((page) => page.status === 'not_checked').map((page) => ({ route: page.route, reason: page.reason }));
const captureProblems = pages.filter((page) => page.status === 'capture_failed').map((page) => ({ route: page.route, reason: page.reason }));
const readable = pages.filter((page) => ['ok', 'missing_page', 'capture_failed'].includes(page.status)).length;
// Quick-test pages were not opened: they count neither way.
const attempted = pages.filter((page) => page.status !== 'skipped' && page.status !== 'quick_checked').length;
// More than half of the pages could not be opened at all (errors, the time limit): no score either
// (2026-12-08: every page failed on a script error, and the check gave 0% instead of "check failed").
const lostPages = pages.filter((page) => page.status === 'unreachable');
const shopifyUnread = readable && captureProblems.length / readable > 0.2;
const pagesLost = attempted && lostPages.length / attempted > 0.5;
const reactUnread = attempted && notChecked.length / attempted > 0.5;
const captureFailed = shopifyUnread || pagesLost || reactUnread
  ? {
    shopifyPages: captureProblems.length, reactPages: notChecked.length, lostPages: lostPages.length, of: attempted,
    reason: shopifyUnread ? `the check could not read the draft theme on ${captureProblems.length} of ${readable} pages (${captureProblems[0]?.reason})`
      : pagesLost ? `the check could not open ${lostPages.length} of ${attempted} pages (${lostPages[0]?.reason})`
        : `the check could not read the React site on ${notChecked.length} of ${attempted} pages (${notChecked[0]?.reason})`,
  }
  : null;
const quickChecked = pages.filter((page) => page.status === 'quick_checked');

// Layer 3 summary (reported, not scored yet): the look score of every compared page, weighted like
// the text score (pages of one shared template count as one), and the pairs that look different.
const looked = pages.filter((page) => page.look != null);
const lookWeight = looked.reduce((sum, page) => sum + weightOf(page), 0);
const look = lookWeight ? looked.reduce((sum, page) => sum + page.look * weightOf(page), 0) / lookWeight : null;
const lookDrift = PIXELS ? pages.flatMap((page) => (page.sections || []).filter((row) => row.visual && !row.visual.error && row.visual.look < LOOK_DRIFT)
  .map((row) => ({ route: page.route, section: row.react, textScore: row.textScore, ...row.visual }))) : [];

const writeReport = TAG
  ? (name, data) => { const dir = path.join(ROOT, 'qa', 'reports', 'chat'); mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, name), JSON.stringify(data, null, 2)); }
  : writeJsonReport;
writeReport(`sections-${ITER}.json`, { scoringVersion: SCORING_VERSION, finder: FINDER, ...(FINDER === 'v2' ? { finderVersion: FINDER_VERSION } : {}), ...(PIXELS ? { look: look == null ? null : Number(look.toFixed(4)), lookDrift } : {}), presence: Number(presence.toFixed(4)), text: Number(text.toFixed(4)), catalogUnseeded: unseeded.map((page) => page.route), templates, notChecked, captureProblems, captureFailed, pages, issues, accepted: acceptedList });

const round = (value) => Number(value.toFixed(1));
const md = [
  `# Section comparison — iteration ${ITER}`,
  '',
  `React (truth): ${REACT_BASE}`, `Shopify (clone): ${SHOPIFY_BASE}`, '',
  `> Scoring note (version ${SCORING_VERSION}): the text subscore blends per-section text similarity with structure:`,
  `> pairScore = 0.8 x textScore + 0.2 x (structureMatch ? 1 : 0), where structureMatch = about the same number`,
  `> of images, links and headings. The per-section \`textScore\` column below stays pure text similarity.`,
  ...(captureFailed ? [`> **CHECK FAILED:** ${captureFailed.reason}. No score is given for this check.`, ''] : []),
  ...(notChecked.length ? [`> Not checked (left out of the score): ${notChecked.map((page) => `${page.route} (${page.reason})`).join('; ')}.`, ''] : []),
  ...(captureProblems.length ? [`> Could not read the draft theme (left out of the score): ${captureProblems.map((page) => `${page.route} (${page.reason})`).join('; ')}.`, ''] : []),
  `> Prices are compared without their currency; "You may also like" bands match on their heading.`, '',
  ...(templates.length ? [`> Shared templates: ${templates.join(', ')}. Each counts as one page in the score; the same finding on its pages is one issue.`, ''] : []),
  ...(quickChecked.length ? [`> Quick test only (${quickChecked.length} pages; same layout as pages compared in full, and each loads on the store): ${quickChecked.map((page) => page.route).join(', ')}.`, ''] : []),
  ...(unseeded.length ? [
    `> **WARNING — CATALOG NOT SEEDED:** ${unseeded.length} catalog route(s) 404 on Shopify and are`,
    `> EXCLUDED from the presence score: ${unseeded.map((page) => page.route).join(', ')}.`,
    `> Seed the products/collections (productCreate/collectionCreate + publish) and re-run QA.`, '',
  ] : []),
  `**Section presence: ${(presence * 100).toFixed(1)}%** (${round(totalMatched)}/${round(totalReactSections)}) · **Text match: ${(text * 100).toFixed(1)}%**${PIXELS && look != null ? ` · Look (pixels, not scored yet): ${(look * 100).toFixed(1)}%` : ''}`, '',
  ...(FINDER === 'v2' ? ['> Section finder: layout tree (version 2).', ''] : []),
  `| Route | Status | Sections (R) | Matched | Missing | Extra | Text |${PIXELS ? ' Look |' : ''}`,
  `|---|---|---|---|---|---|---|${PIXELS ? '---|' : ''}`,
  ...pages.map((page) => `| ${page.route} | ${page.status} | ${page.reactSections ?? '-'} | ${page.matched ?? '-'} | ${page.missing ?? '-'} | ${page.extra ?? '-'} | ${page.textScore != null ? `${Math.round(page.textScore * 100)}%` : '-'} |${PIXELS ? ` ${page.look != null ? `${Math.round(page.look * 100)}%` : '-'} |` : ''}`),
  '',
  ...(lookDrift.length ? [
    `## Looks different (pixel check, ${lookDrift.length}; not scored yet)`, '',
    ...lookDrift.map((entry) => `- \`${entry.route}\` "${entry.section}": ${Math.round(entry.diff * 100)}% of pixels differ${entry.shiftY ? ` after a ${Math.abs(entry.shiftY)}px shift (Shopify content ${entry.shiftY > 0 ? 'lower' : 'higher'})` : ''}; height React ${entry.reactHeight}px vs Shopify ${entry.shopifyHeight}px; colour ΔE ${entry.colorDeltaE}; text ${Math.round(entry.textScore * 100)}%${entry.files ? ` (pictures: \`pairs/${entry.files[2]}\`)` : ''}`),
    '',
  ] : []),
  `## Issues (${issues.length})`, '',
  ...issues.map((issue) => `- **[${issue.kind}]** \`${issue.page}\` ${issue.title}${issue.detail ? `\n  ${issue.detail.replace(/\n/g, '\n  ')}` : ''}`),
  '',
  ...(acceptedList.length ? [`## Marked "It's fine" by the customer (${acceptedList.length}, not scored)`, '', ...acceptedList.map((issue) => `- [${issue.kind}] \`${issue.page}\` ${issue.title}`), ''] : []),
  `Screenshots: \`qa/screenshots/factory/${ITER}/<route>/{react,shopify}-{desktop,mobile}.png\``, '',
].join('\n');
if (!TAG) writeMdReport(`sections-${ITER}.md`, md);
console.log(`presence=${presence.toFixed(3)} text=${text.toFixed(3)} issues=${issues.length}`);

// The report is written. A browser that did not shut down kept this process alive until the server's
// 30-minute limit, three tries in a row (Omari Rose, 2026-12-08). Leave now.
setTimeout(() => process.exit(0), 2000).unref();

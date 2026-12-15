// Interaction tester ("click verify"): enumerate every clickable element on both
// sites, exercise the interactive ones, record what each click does, and diff the
// behaviors. Links are verified statically (target mapping); buttons/toggles are
// clicked with state isolation. Deterministic — no LLM involved.
//
// Speed (2026-11-29: about 1.7 min per page before):
//   * Header and footer controls are the same on every page: each is clicked once per run, and
//     its result is reused on the other pages.
//   * Pages that share one Shopify template (10 product pages): the first is tested fully; the
//     others reuse its results for controls with the same name and click at most
//     LIGHT_CLICKS_PER_ROUTE controls of their own.
//   Fairness: a reused result counts exactly like a fresh click (same weight per control and page
//   as before), and a control left unclicked is "untested" and EXCLUDED from the score, never
//   counted as passed. A finding repeated on many pages is reported once.
//
// Env: REACT_BASE, SHOPIFY_BASE, STORE_PASSWORD, ITER, PW_ROOT, QA_BROWSER_CHANNEL
// Reads: qa/state/handles.json, qa/state/theme.json, qa/state/accepted-keys.json
// Writes: qa/reports/factory/interactions-<iter>.{json,md}, qa/state/check-progress.json
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import {
  ROOT, SCORING_VERSION,
  loadPlaywright, launchBrowser, settle, gotoRoute, openShopify, dismissOverlays, handlePassword,
  discoverRoutes, computeShopifyPath, isCatalogPath, loadHandles, shopifyState, withPreview,
  diceSimilarity, writeJsonReport, writeMdReport, writeProgress, loadAcceptedKeys, issueKey, isAcceptedIssue,
  templateGroups, mergeTemplateIssues,
  effectSummary, effectsEquivalent, isDenylistedClick, linkTargetMatches as linkTargetMatchesShared,
  reactSourceStamp, loadReactCache,
} from './qa-shared.mjs';

const REACT_BASE = process.env.REACT_BASE;
const SHOPIFY_BASE = process.env.SHOPIFY_BASE;
const ITER = Number(process.env.ITER || '1');
if (!REACT_BASE || !SHOPIFY_BASE) { console.error('REACT_BASE and SHOPIFY_BASE are required'); process.exit(1); }

const MAX_CLICKS_PER_ROUTE = 15; // interactive (non-link) elements actually clicked; overflow is reported, never silent
const LIGHT_CLICKS_PER_ROUTE = 3; // own clicks on a page whose template was already tested fully
const CLICK_SETTLE_MS = 800;

const { chromium } = await loadPlaywright();
const browser = await launchBrowser(chromium);
const handles = loadHandles();
const { previewSuffix } = shopifyState();
const accepted = loadAcceptedKeys();

// ---------- inventory (runs in-page) ----------

async function inventory(page) {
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
      // Names are compared without spaces: React gave "01The NileDawn departure" and the theme
      // "01 The Nile Dawn departure" for the same control (8 of 25 findings of cinamtic flight).
      const baseKey = `${tag}|${accessibleName.toLowerCase().replace(/\s+/g, '')}`;
      const ordinal = (seen.get(baseKey) ?? 0) + 1;
      seen.set(baseKey, ordinal);
      const type = (el.getAttribute('type') || '').toLowerCase();
      const inForm = Boolean(el.closest('form'));
      // Submit controls inside forms: input[type=submit], button[type=submit], or a typeless
      // <button> in a form (defaults to submit). These are never clicked by QA.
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

// ---------- click effect recording ----------

async function recordClickEffect(page, base, route, item, opts) {
  // Fresh load isolates state between clicks.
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

  // Re-locate using the SAME accessible-name keying as the inventory (aria-label included),
  // so icon-only controls (hamburger, cart, close — named via aria-label with no text) match
  // instead of timing out and producing false "behaves differently" findings.
  const handle = await page.evaluateHandle(({ tag, name, ordinal }) => {
    const accName = (el) => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || el.getAttribute('alt') || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const target = name.toLowerCase();
    const matches = [...document.querySelectorAll(tag)].filter((el) => accName(el) === target);
    return matches[ordinal - 1] || null;
  }, { tag: item.tag, name: item.name, ordinal: item.ordinal });
  const element = handle.asElement();
  const effect = { navigatedTo: null, overlayAppeared: false, domDelta: 0, ariaFlipped: false, consoleErrors: [], networkCalls: [], noop: false };
  if (!element) {
    effect.error = 'element not found on this load';
    effect.consoleErrors = consoleErrors.slice(0, 3);
    page.off('console', onConsole); page.off('request', onRequest);
    return effect;
  }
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
  page.off('console', onConsole);
  page.off('request', onRequest);
  return effect;
}

// Navigation destinations are compared with the same route-mapping tolerance as links.
const equivalent = (reactEffect, shopifyEffect) => effectsEquivalent(reactEffect, shopifyEffect, handles);
const linkTargetMatches = (reactHref, shopifyHref) => linkTargetMatchesShared(reactHref, shopifyHref, handles);
// The Shopify route with the draft-theme preview query: clicks must test the draft, not the live theme.
const previewRoute = (shopifyPath) => (previewSuffix ? `${shopifyPath}${shopifyPath.includes('?') ? '&' : '?'}${previewSuffix}` : shopifyPath);

// ---------- main ----------

// The React side of the click test is saved too (plan I8, 2026-12-02): each page's controls and the
// effect of each React click. Later checks of the build reuse them and click only on Shopify. A click
// whose React effect is missing (or errored) is clicked again. QA_REACT_CACHE=0 turns it off.
const CLICK_CACHE = path.join(ROOT, 'qa', 'state', 'react-cache', 'clicks.json');
const clickStamp = reactSourceStamp(`clicks|1|${REACT_BASE}|${SCORING_VERSION}`);
const clickCache = loadReactCache(CLICK_CACHE, clickStamp);
const freshClicks = { stamp: clickStamp, savedAt: clickCache?.savedAt ?? new Date().toISOString(), routes: [], byRoute: {} };
let routes;
if (clickCache?.routes?.length) {
  routes = clickCache.routes;
  console.log(`React side: reusing the clicks saved ${clickCache.savedAt}`);
} else {
  const discovery = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  routes = await discoverRoutes(discovery, REACT_BASE, handles);
  await discovery.close();
}
freshClicks.routes = routes;
console.log(`click-verifying ${routes.length} route(s)`);
const groups = templateGroups(routes.map((route) => ({ route, shopifyPath: computeShopifyPath(route, handles) })));
writeProgress('clicks', 0, routes.length);

const rawIssues = [];
const acceptedIssues = [];
// Pages the section check of this iteration could not read (it runs first and writes sections-N.json).
const unreadPages = (() => {
  try {
    const report = JSON.parse(readFileSync(path.join(ROOT, 'qa', 'reports', 'factory', `sections-${ITER}.json`), 'utf8'));
    // Skipped: the draft theme could not be read, or the React page is "not found" / almost empty. A
    // React page that renders but has no bands the splitter finds is still clicked. A quick-test page
    // (same layout as a page compared and clicked in full) is not clicked either.
    return new Map((report.pages || []).filter((page) => page.status === 'capture_failed' || page.status === 'quick_checked' || (page.status === 'not_checked' && page.unreadable !== false)).map((page) => [page.route, { status: page.status, reason: page.reason }]));
  } catch { return new Map(); }
})();

const pages = [];
let totalTested = 0;
let totalSame = 0;
let totalUntested = 0;
let totalReused = 0;

// Results of clicks already made: header/footer controls per run, main controls per template.
const sharedClicks = new Map();
// Header/footer findings are reported once (they are the same on every page), on the first page that
// showed them, but counted on every page: finding id -> that first page.
const chromeFirstPage = new Map();

const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const reactPage = await context.newPage();
const shopifyPage = await context.newPage();
const shopifyOpts = { password: process.env.STORE_PASSWORD };

for (const [routeIndex, route] of routes.entries()) {
  const shopifyPath = computeShopifyPath(route, handles);
  if (!shopifyPath) { writeProgress('clicks', routeIndex + 1, routes.length); continue; }
  const group = groups.get(route);
  const light = Boolean(group.template) && group.first !== route;
  const pageResult = { route, elements: 0, tested: 0, same: 0, different: 0, missing: 0, clicked: 0, reused: 0, verifiedStatic: 0, untested: 0, skippedClicks: 0, ...(group.template ? { template: group.template, mode: light ? 'light' : 'full' } : {}) };
  const started = Date.now();

  // Every finding passes here: "It's fine" ones count as passed; header/footer ones are listed once.
  const finding = (issue, item) => {
    const chromeId = item && item.region !== 'main' ? `${issue.kind}|${item.region}|${item.key}` : null;
    const firstSeen = chromeId ? chromeFirstPage.get(chromeId) : undefined;
    if (chromeId && !firstSeen) chromeFirstPage.set(chromeId, route);
    const chromeIssue = chromeId ? { ...issue, page: firstSeen ?? route, title: `${issue.title} — on every page` } : null;
    if (isAcceptedIssue(issue, accepted, group) || (chromeIssue && isAcceptedIssue(chromeIssue, accepted))) { acceptedIssues.push({ ...(chromeIssue ?? issue), key: issueKey(chromeIssue ?? issue) }); return 'accepted'; }
    if (chromeIssue) {
      if (firstSeen) return 'counted';
      rawIssues.push(chromeIssue);
      return 'counted';
    }
    rawIssues.push(issue);
    return 'counted';
  };
  const pass = () => { pageResult.same++; totalSame++; };

  // A page the section check could not read (React page not readable, or the draft theme showed the
  // password form / the home page / no bands) is not clicked either: no findings, not scored.
  const unread = unreadPages.get(route);
  if (unread) { pageResult.status = unread.status; pageResult.reason = unread.reason; pages.push(pageResult); writeProgress('clicks', routeIndex + 1, routes.length); continue; }

  try {
    const savedRoute = clickCache?.byRoute?.[route] ?? null;
    if (!savedRoute) {
      const reactNav = await gotoRoute(reactPage, REACT_BASE, route, {});
      if (reactNav.showsHome) { pageResult.status = 'not_checked'; pageResult.reason = reactNav.reason; pages.push(pageResult); writeProgress('clicks', routeIndex + 1, routes.length); continue; }
      if (!reactNav.ok) { pageResult.status = 'unreachable'; pages.push(pageResult); writeProgress('clicks', routeIndex + 1, routes.length); continue; }
      await dismissOverlays(reactPage);
      await settle(reactPage, { quietMs: 600 });
    }
    const shopifyUrl = withPreview(SHOPIFY_BASE, shopifyPath, previewSuffix);
    // openShopify opens the page again after the password (Shopify lands on home after it).
    const nav = await openShopify(shopifyPage, shopifyUrl, shopifyOpts.password);
    if (!nav || nav.status() === 404) { pageResult.status = isCatalogPath(shopifyPath) ? 'catalog_unseeded' : 'missing_page'; pages.push(pageResult); writeProgress('clicks', routeIndex + 1, routes.length); continue; } // section-compare already reports missing pages / unseeded catalog
    await dismissOverlays(shopifyPage);
    await settle(shopifyPage, { quietMs: 600 });

    const reactItems = savedRoute ? savedRoute.items : (await inventory(reactPage)).filter((item) => item.visible);
    const savedEffects = { ...(savedRoute?.effects ?? {}) };
    freshClicks.byRoute[route] = { items: reactItems, effects: savedEffects };
    const shopifyItems = (await inventory(shopifyPage)).filter((item) => item.visible);
    pageResult.elements = reactItems.length;
    const shopifyByKey = new Map(shopifyItems.map((item) => [item.key, item]));
    const fuzzyFind = (reactItem) => {
      const bestOf = (allowed) => {
        let best = null; let bestScore = 0;
        for (const candidate of shopifyItems) {
          if (!allowed(candidate)) continue;
          const score = diceSimilarity(reactItem.name, candidate.name);
          if (score > bestScore) { best = candidate; bestScore = score; }
        }
        return bestScore >= 0.8 ? best : null;
      };
      // Same kind first. Then a React button may be a Shopify link: a single-page app draws its menus
      // and cards as buttons, the theme as links (2026-11-29: 196 controls reported "missing").
      return bestOf((candidate) => candidate.kind === reactItem.kind) ?? (reactItem.kind === 'action' ? bestOf((candidate) => candidate.kind === 'link') : null);
    };

    // Links: static target verification. Commerce/destructive actions (add-to-cart, buy, checkout,
    // subscribe, form submits): NEVER clicked — presence/match verified statically. Remaining
    // actions: real clicks (capped). Overflow beyond the cap is NOT scored (coverage_gap only).
    // Where a click result already exists (header/footer, or the template's full page) it is reused.
    const sharedId = (item) => (item.region !== 'main' ? `chrome|${item.region}|${item.key}` : group.template ? `template|${group.template}|${item.key}` : null);
    const actionItems = reactItems.filter((item) => item.kind === 'action');
    const denied = new Set(actionItems.filter((item) => isDenylistedClick(item)));
    const toClick = actionItems.filter((item) => !denied.has(item) && !(sharedId(item) && sharedClicks.has(sharedId(item))));
    const clickBudget = new Set(toClick.slice(0, light ? LIGHT_CLICKS_PER_ROUTE : MAX_CLICKS_PER_ROUTE));
    pageResult.skippedClicks = toClick.length - clickBudget.size;
    if (pageResult.skippedClicks > 0) {
      rawIssues.push({ kind: 'coverage_gap', page: route, title: light
        ? `${pageResult.skippedClicks} control(s) not clicked: this page shares the ${group.template} template with ${group.first}, which was tested fully`
        : `${pageResult.skippedClicks} interactive element(s) beyond the ${MAX_CLICKS_PER_ROUTE}-click budget were not exercised`, detail: 'These elements are EXCLUDED from the interaction score (untested is not passed).' });
    }

    const reactUnclickable = [];
    for (const item of reactItems) {
      const match = shopifyByKey.get(item.key) ?? fuzzyFind(item);
      if (!match) {
        // Presence check is itself a static verification — a missing element is tested-and-failed.
        pageResult.tested++; totalTested++;
        const issue = { kind: 'missing_interaction', page: route, title: `Missing on Shopify: ${item.tag} "${item.name || item.href}" (${item.region})`, detail: item.kind === 'link' ? `React link -> ${item.href}` : 'Interactive element absent from the clone.' };
        if (finding(issue, item) === 'accepted') pass(); else pageResult.missing++;
        continue;
      }
      if (item.kind === 'link') {
        pageResult.tested++; totalTested++;
        if (linkTargetMatches(item.href, match.href)) { pass(); continue; }
        const issue = { kind: 'interaction_target', page: route, title: `Link "${item.name}" points to the wrong place`, detail: `React -> ${item.href} · Shopify -> ${match.href} (expected ${computeShopifyPath((item.href || '').split(/[?#]/)[0], handles) ?? item.href})` };
        if (finding(issue, item) === 'accepted') pass(); else pageResult.different++;
        continue;
      }
      if (denied.has(item)) {
        // verified_static: present + name-matched, deliberately not clicked (real commerce action).
        pageResult.tested++; totalTested++;
        pageResult.verifiedStatic++;
        pass();
        continue;
      }
      const id = sharedId(item);
      let result = id ? sharedClicks.get(id) : undefined;
      if (result) { pageResult.reused++; totalReused++; }
      else if (!clickBudget.has(item)) { pageResult.untested++; totalUntested++; continue; } // not clicked: NOT scored, flagged via coverage_gap
      else {
        pageResult.clicked++;
        let reactEffect = savedEffects[item.key] ?? null;
        if (!reactEffect) {
          reactEffect = await recordClickEffect(reactPage, REACT_BASE, route, item, {});
          if (!reactEffect?.error) savedEffects[item.key] = reactEffect;
        }
        const shopifyEffect = await recordClickEffect(shopifyPage, SHOPIFY_BASE, previewRoute(shopifyPath), match, shopifyOpts);
        result = { reactEffect, shopifyEffect, same: equivalent(reactEffect, shopifyEffect) };
        if (id) sharedClicks.set(id, result);
      }
      // The React original's own control could not be clicked (a timeout, something covering it):
      // nothing the clone can fix, so it is not scored; one note per page. (2026-11-29: 49 header and
      // card clicks timed out on a React site and counted against a theme whose links worked.)
      if (result.reactEffect?.error && !result.reactEffect?.refused) {
        pageResult.untested++; totalUntested++;
        reactUnclickable.push(item.name);
        continue;
      }
      pageResult.tested++; totalTested++;
      if (result.same) { pass(); continue; }
      const { reactEffect, shopifyEffect } = result;
      const kind = shopifyEffect?.noop && !reactEffect?.noop ? 'interaction_noop' : 'interaction_target';
      const issue = { kind, page: route, title: `"${item.name}" behaves differently`, detail: `React: ${effectSummary(reactEffect)} · Shopify: ${effectSummary(shopifyEffect)}${shopifyEffect?.consoleErrors?.length ? `\nShopify console errors: ${shopifyEffect.consoleErrors.join(' | ')}` : ''}` };
      if (finding(issue, item) === 'accepted') pass(); else pageResult.different++;
    }
    if (reactUnclickable.length) rawIssues.push({ kind: 'coverage_gap', page: route, title: `${reactUnclickable.length} control(s) could not be clicked on the React site`, detail: `Not scored (the original itself did not respond to the click): ${reactUnclickable.slice(0, 8).join(', ')}${reactUnclickable.length > 8 ? ', …' : ''}.` });
    for (const item of shopifyItems) {
      if (!reactItems.some((reactItem) => reactItem.key === item.key || diceSimilarity(reactItem.name, item.name) >= 0.8)) {
        const issue = { kind: 'extra_interaction', page: route, title: `Extra on Shopify: ${item.tag} "${item.name || item.href}"`, detail: 'Not present in the React original (informational).' };
        finding(issue, item);
      }
    }
    pageResult.seconds = Math.round((Date.now() - started) / 1000);
    pages.push(pageResult);
    console.log(`  ${route}: ${pageResult.same}/${pageResult.tested} tested-same, ${pageResult.missing} missing, ${pageResult.different} different (${pageResult.clicked} clicked, ${pageResult.reused} reused, ${pageResult.verifiedStatic} static, ${pageResult.untested} untested${light ? ', light' : ''}) ${pageResult.seconds}s`);
  } catch (error) {
    pageResult.status = 'error';
    pageResult.reason = error.message?.slice(0, 200);
    pages.push(pageResult);
    console.log(`  ${route}: ERROR ${error.message}`);
  }
  writeProgress('clicks', routeIndex + 1, routes.length);
}

// A browser that crashed can hang on close: wait 15 s at most.
await Promise.race([browser.close().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 15_000))]);

// Save the React side of the clicks for the next checks of this build.
if (process.env.QA_REACT_CACHE !== '0' && Object.keys(freshClicks.byRoute).length) {
  try { mkdirSync(path.dirname(CLICK_CACHE), { recursive: true }); writeFileSync(CLICK_CACHE, JSON.stringify(freshClicks)); } catch { /* next check clicks again */ }
}

// Score = tested-equivalent / tested-total. "Tested" means clicked, reused from an identical
// control (header/footer, same template) or statically verified (links, commerce-denylisted
// controls, presence checks). Untested controls are EXCLUDED from the score — never counted as passed.
const interaction = totalTested ? totalSame / totalTested : 0;
let issueSeq = 0;
const allIssues = mergeTemplateIssues(rawIssues, groups).map((issue) => ({ id: `i${ITER}-${++issueSeq}`, ...issue, key: issue.key ?? issueKey(issue) }));
const acceptedList = acceptedIssues.map((issue) => ({ id: `i${ITER}-${++issueSeq}`, ...issue }));
// extra_interaction and coverage_gap are informational: excluded from the fixer's FIX-THESE scoring issues
const scoringIssues = allIssues.filter((issue) => issue.kind !== 'extra_interaction' && issue.kind !== 'coverage_gap');
// Coverage guard (plan A2): when the click test could not open more than 20% of the pages it should
// have clicked, its score is not valid (T7: 10 of 11 pages lost, the theme "fell" 4 points). The app
// then gives the check no score and starts no paid fix round on it.
const clickable = pages.filter((page) => !['catalog_unseeded', 'missing_page', 'not_checked', 'capture_failed', 'skipped', 'quick_checked'].includes(page.status));
const lost = clickable.filter((page) => page.status === 'error' || page.status === 'unreachable');
const captureFailed = clickable.length && lost.length / clickable.length > 0.2
  ? { reason: `the click test could not open ${lost.length} of ${clickable.length} pages (${lost[0].route}: ${String(lost[0].reason || lost[0].status).slice(0, 80)})`, pages: lost.map((page) => page.route) }
  : null;
writeJsonReport(`interactions-${ITER}.json`, { scoringVersion: SCORING_VERSION, interaction: Number(interaction.toFixed(4)), tested: totalTested, same: totalSame, untested: totalUntested, reused: totalReused, captureFailed, issues: scoringIssues, informational: allIssues.filter((issue) => !scoringIssues.includes(issue)), accepted: acceptedList, pages });

const md = [
  `# Interaction verification — iteration ${ITER}`, '',
  `React (truth): ${REACT_BASE}`, `Shopify (clone): ${SHOPIFY_BASE}`, '',
  `> Scoring note: parity = tested-equivalent / tested-total. Commerce/destructive controls`,
  `> (add-to-cart, buy, checkout, subscribe, form submits) are never clicked — they are verified`,
  `> statically ("Static" column) and count as tested. Header/footer controls are clicked once and`,
  `> the result is reused on every page ("Reused"); pages that share a template reuse the first`,
  `> page's results and click at most ${LIGHT_CLICKS_PER_ROUTE} controls of their own. Controls not clicked are`,
  `> untested and EXCLUDED from the score (reported as coverage_gap).`, '',
  `**Interaction parity: ${(interaction * 100).toFixed(1)}%** (${totalSame}/${totalTested} tested elements behave the same${totalUntested ? `; ${totalUntested} untested, excluded` : ''})`, '',
  '| Route | Elements (R) | Tested | Same | Static | Missing | Different | Clicked | Reused | Untested | Seconds |',
  '|---|---|---|---|---|---|---|---|---|---|---|',
  ...pages.map((page) => `| ${page.route}${page.mode === 'light' ? ' (light)' : ''} | ${page.elements} | ${page.tested} | ${page.same} | ${page.verifiedStatic} | ${page.missing} | ${page.different} | ${page.clicked} | ${page.reused} | ${page.untested} | ${page.seconds ?? '-'} |`),
  '',
  `## Behavioral differences (${scoringIssues.length})`, '',
  ...scoringIssues.map((issue) => `- **[${issue.kind}]** \`${issue.page}\` ${issue.title}${issue.detail ? `\n  ${issue.detail.replace(/\n/g, '\n  ')}` : ''}`),
  '',
  ...(acceptedList.length ? [`## Marked "It's fine" by the customer (${acceptedList.length}, counted as passed)`, '', ...acceptedList.map((issue) => `- [${issue.kind}] \`${issue.page}\` ${issue.title}`), ''] : []),
].join('\n');
writeMdReport(`interactions-${ITER}.md`, md);
console.log(`interaction=${interaction.toFixed(3)} issues=${scoringIssues.length}`);

// The report is written: leave, even when a browser handle keeps the process alive (a hang like this
// held each failed Omari Rose check try until the server's 30-minute limit, 2026-12-08).
setTimeout(() => process.exit(0), 2000).unref();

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
import {
  loadPlaywright, launchBrowser, settle, gotoRoute, openShopify, dismissOverlays, handlePassword,
  discoverRoutes, computeShopifyPath, isCatalogPath, loadHandles, shopifyState, withPreview,
  diceSimilarity, writeJsonReport, writeMdReport, writeProgress, loadAcceptedKeys, issueKey, isAcceptedIssue,
  templateGroups, mergeTemplateIssues,
  effectSummary, effectsEquivalent, isDenylistedClick, linkTargetMatches as linkTargetMatchesShared,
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
      const baseKey = `${tag}|${accessibleName.toLowerCase()}`;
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

const discovery = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const routes = await discoverRoutes(discovery, REACT_BASE, handles);
await discovery.close();
console.log(`click-verifying ${routes.length} route(s)`);
const groups = templateGroups(routes.map((route) => ({ route, shopifyPath: computeShopifyPath(route, handles) })));
writeProgress('clicks', 0, routes.length);

const rawIssues = [];
const acceptedIssues = [];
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

  try {
    const reactNav = await gotoRoute(reactPage, REACT_BASE, route, {});
    if (!reactNav.ok) { pageResult.status = 'unreachable'; pages.push(pageResult); writeProgress('clicks', routeIndex + 1, routes.length); continue; }
    await dismissOverlays(reactPage);
    await settle(reactPage, { quietMs: 600 });
    const shopifyUrl = withPreview(SHOPIFY_BASE, shopifyPath, previewSuffix);
    // openShopify opens the page again after the password (Shopify lands on home after it).
    const nav = await openShopify(shopifyPage, shopifyUrl, shopifyOpts.password);
    if (!nav || nav.status() === 404) { pageResult.status = isCatalogPath(shopifyPath) ? 'catalog_unseeded' : 'missing_page'; pages.push(pageResult); writeProgress('clicks', routeIndex + 1, routes.length); continue; } // section-compare already reports missing pages / unseeded catalog
    await dismissOverlays(shopifyPage);
    await settle(shopifyPage, { quietMs: 600 });

    const reactItems = (await inventory(reactPage)).filter((item) => item.visible);
    const shopifyItems = (await inventory(shopifyPage)).filter((item) => item.visible);
    pageResult.elements = reactItems.length;
    const shopifyByKey = new Map(shopifyItems.map((item) => [item.key, item]));
    const fuzzyFind = (reactItem) => {
      let best = null; let bestScore = 0;
      for (const candidate of shopifyItems) {
        if (candidate.kind !== reactItem.kind) continue;
        const score = diceSimilarity(reactItem.name, candidate.name);
        if (score > bestScore) { best = candidate; bestScore = score; }
      }
      return bestScore >= 0.8 ? best : null;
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
        const reactEffect = await recordClickEffect(reactPage, REACT_BASE, route, item, {});
        const shopifyEffect = await recordClickEffect(shopifyPage, SHOPIFY_BASE, previewRoute(shopifyPath), match, shopifyOpts);
        result = { reactEffect, shopifyEffect, same: equivalent(reactEffect, shopifyEffect) };
        if (id) sharedClicks.set(id, result);
      }
      pageResult.tested++; totalTested++;
      if (result.same) { pass(); continue; }
      const { reactEffect, shopifyEffect } = result;
      const kind = shopifyEffect?.noop && !reactEffect?.noop ? 'interaction_noop' : 'interaction_target';
      const issue = { kind, page: route, title: `"${item.name}" behaves differently`, detail: `React: ${effectSummary(reactEffect)} · Shopify: ${effectSummary(shopifyEffect)}${shopifyEffect?.consoleErrors?.length ? `\nShopify console errors: ${shopifyEffect.consoleErrors.join(' | ')}` : ''}` };
      if (finding(issue, item) === 'accepted') pass(); else pageResult.different++;
    }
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

await browser.close();

// Score = tested-equivalent / tested-total. "Tested" means clicked, reused from an identical
// control (header/footer, same template) or statically verified (links, commerce-denylisted
// controls, presence checks). Untested controls are EXCLUDED from the score — never counted as passed.
const interaction = totalTested ? totalSame / totalTested : 0;
let issueSeq = 0;
const allIssues = mergeTemplateIssues(rawIssues, groups).map((issue) => ({ id: `i${ITER}-${++issueSeq}`, ...issue, key: issue.key ?? issueKey(issue) }));
const acceptedList = acceptedIssues.map((issue) => ({ id: `i${ITER}-${++issueSeq}`, ...issue }));
// extra_interaction and coverage_gap are informational: excluded from the fixer's FIX-THESE scoring issues
const scoringIssues = allIssues.filter((issue) => issue.kind !== 'extra_interaction' && issue.kind !== 'coverage_gap');
writeJsonReport(`interactions-${ITER}.json`, { interaction: Number(interaction.toFixed(4)), tested: totalTested, same: totalSame, untested: totalUntested, reused: totalReused, issues: scoringIssues, informational: allIssues.filter((issue) => !scoringIssues.includes(issue)), accepted: acceptedList, pages });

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

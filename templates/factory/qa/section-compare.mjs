// Section comparator: crawl the React app (source of truth) and the Shopify clone
// route by route, segment each page into visual sections, align them, and report
// what matches, what is missing, and what drifted. Deterministic — no LLM involved.
//
// Env: REACT_BASE, SHOPIFY_BASE, STORE_PASSWORD, ITER, PW_ROOT, QA_BROWSER_CHANNEL
// Reads: qa/state/handles.json, qa/state/theme.json, qa/state/accepted-keys.json
// Writes: qa/reports/factory/sections-<iter>.{json,md}, qa/screenshots/factory/<iter>/...,
//         qa/state/check-progress.json
import path from 'node:path';
import {
  loadPlaywright, launchBrowser, settle, gotoRoute, openShopify, dismissOverlays, segmentSections,
  comparePageSections, templateGroups, mergeTemplateIssues, loadAcceptedKeys, writeProgress,
  discoverRoutes, computeShopifyPath, isCatalogPath, issueKey, isAcceptedIssue, loadHandles, shopifyState, withPreview,
  writeJsonReport, writeMdReport, screenshotDir,
} from './qa-shared.mjs';

const REACT_BASE = process.env.REACT_BASE;
const SHOPIFY_BASE = process.env.SHOPIFY_BASE;
const ITER = Number(process.env.ITER || '1');
if (!REACT_BASE || !SHOPIFY_BASE) { console.error('REACT_BASE and SHOPIFY_BASE are required'); process.exit(1); }

const VIEWPORTS = [{ name: 'desktop', width: 1440, height: 900 }, { name: 'mobile', width: 375, height: 812 }];
const TEXT_DRIFT_THRESHOLD = 0.9;

const { chromium } = await loadPlaywright();
const browser = await launchBrowser(chromium);
const handles = loadHandles();
const { previewSuffix } = shopifyState();
const accepted = loadAcceptedKeys();

const discovery = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const routes = await discoverRoutes(discovery, REACT_BASE, handles);
await discovery.close();
console.log(`comparing ${routes.length} route(s): ${routes.join(', ')}`);
// Pages that share one Shopify template (10 product pages) count as ONE page in the score, and the
// same finding on all of them is one issue (see mergeTemplateIssues).
const groups = templateGroups(routes.map((route) => ({ route, shopifyPath: computeShopifyPath(route, handles) })));
writeProgress('sections', 0, routes.length);

const pages = [];
const rawIssues = [];
const acceptedIssues = [];
const pairTextScores = []; // { score, weight }

for (const [routeIndex, route] of routes.entries()) {
  const shopifyPath = computeShopifyPath(route, handles);
  if (!shopifyPath) { pages.push({ route, status: 'skipped', reason: 'no shopify mapping (blog base?)' }); writeProgress('sections', routeIndex + 1, routes.length); continue; }
  const group = groups.get(route);
  const pageResult = { route, shopifyPath, status: 'ok', reactSections: 0, matched: 0, missing: 0, extra: 0, textScore: null, ...(group.template ? { template: group.template } : {}) };

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const reactPage = await context.newPage();
    const shopifyPage = await context.newPage();

    const reactNav = await gotoRoute(reactPage, REACT_BASE, route, {});
    if (!reactNav.ok) { pageResult.status = 'unreachable'; pageResult.reason = `react route HTTP ${reactNav.status}`; pages.push(pageResult); await context.close(); writeProgress('sections', routeIndex + 1, routes.length); continue; }
    await dismissOverlays(reactPage);
    await settle(reactPage);

    const reactSections = await segmentSections(reactPage);
    pageResult.reactSections = reactSections.length;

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
      pages.push(pageResult); await context.close(); writeProgress('sections', routeIndex + 1, routes.length); continue;
    }
    await dismissOverlays(shopifyPage);
    await settle(shopifyPage);

    const shopifySections = await segmentSections(shopifyPage);
    const compared = comparePageSections(route, reactSections, shopifySections, { driftThreshold: TEXT_DRIFT_THRESHOLD, accepted, group });
    pageResult.matched = compared.matched;
    pageResult.missing = compared.missing;
    pageResult.extra = compared.extra;

    // Screenshots: full page per site per viewport.
    const shots = screenshotDir(ITER, route);
    for (const viewport of VIEWPORTS) {
      await reactPage.setViewportSize({ width: viewport.width, height: viewport.height });
      await shopifyPage.setViewportSize({ width: viewport.width, height: viewport.height });
      await reactPage.waitForTimeout(400);
      await shopifyPage.waitForTimeout(400);
      await reactPage.screenshot({ path: path.join(shots, `react-${viewport.name}.png`), fullPage: true }).catch(() => {});
      await shopifyPage.screenshot({ path: path.join(shots, `shopify-${viewport.name}.png`), fullPage: true }).catch(() => {});
    }

    for (const score of compared.pairScores) pairTextScores.push({ score, weight: 1 / group.size });
    rawIssues.push(...compared.issues);
    acceptedIssues.push(...compared.accepted);
    pageResult.sections = compared.sections;
    pageResult.textScore = compared.sections.length ? Number((compared.sections.reduce((sum, entry) => sum + entry.textScore, 0) / compared.sections.length).toFixed(3)) : null;
    pages.push(pageResult);
    await context.close();
    console.log(`  ${route}: ${pageResult.matched}/${pageResult.reactSections} matched, ${pageResult.missing} missing, ${pageResult.extra} extra`);
  } catch (error) {
    pageResult.status = 'unreachable';
    pageResult.reason = error.message?.slice(0, 200);
    pages.push(pageResult);
    console.log(`  ${route}: ERROR ${error.message}`);
  }
  writeProgress('sections', routeIndex + 1, routes.length);
}

await browser.close();

// Score only over reachable routes (ok = compared, missing_page = counts as all-missing).
// 'unreachable'/'skipped'/'catalog_unseeded' routes are excluded from the denominator so a flaky
// React load or an unseeded catalog doesn't tank the score while the report lists them loudly.
// Pages of one shared template weigh 1/size each, so the template counts as one page.
const scored = pages.filter((page) => page.status === 'ok' || page.status === 'missing_page');
const unseeded = pages.filter((page) => page.status === 'catalog_unseeded');
const weightOf = (page) => 1 / (groups.get(page.route)?.size ?? 1);
const totalReactSections = scored.reduce((sum, page) => sum + (page.reactSections || 0) * weightOf(page), 0);
const totalMatched = scored.reduce((sum, page) => sum + (page.matched || 0) * weightOf(page), 0);
const presence = totalReactSections ? totalMatched / totalReactSections : 0;
const textWeight = pairTextScores.reduce((sum, entry) => sum + entry.weight, 0);
const text = textWeight ? pairTextScores.reduce((sum, entry) => sum + entry.score * entry.weight, 0) / textWeight : 0;

let issueSeq = 0;
const issues = mergeTemplateIssues(rawIssues, groups).map((issue) => ({ id: `s${ITER}-${++issueSeq}`, ...issue, key: issue.key ?? issueKey(issue) }));
const acceptedList = acceptedIssues.map((issue) => ({ id: `s${ITER}-${++issueSeq}`, ...issue }));
const templates = [...new Set([...groups.values()].filter((group) => group.template).map((group) => `${group.template} (${group.size} pages)`))];

writeJsonReport(`sections-${ITER}.json`, { presence: Number(presence.toFixed(4)), text: Number(text.toFixed(4)), catalogUnseeded: unseeded.map((page) => page.route), templates, pages, issues, accepted: acceptedList });

const round = (value) => Number(value.toFixed(1));
const md = [
  `# Section comparison — iteration ${ITER}`,
  '',
  `React (truth): ${REACT_BASE}`, `Shopify (clone): ${SHOPIFY_BASE}`, '',
  `> Scoring note: the text subscore blends per-section text similarity with DOM structure:`,
  `> pairScore = 0.8 x textScore + 0.2 x (structureMatch ? 1 : 0). The per-section \`textScore\``,
  `> column below stays pure text similarity; \`structureMatch\` shows the structure signal.`,
  `> Prices are compared without their currency; "You may also like" bands match on their heading.`, '',
  ...(templates.length ? [`> Shared templates: ${templates.join(', ')}. Each counts as one page in the score; the same finding on its pages is one issue.`, ''] : []),
  ...(unseeded.length ? [
    `> **WARNING — CATALOG NOT SEEDED:** ${unseeded.length} catalog route(s) 404 on Shopify and are`,
    `> EXCLUDED from the presence score: ${unseeded.map((page) => page.route).join(', ')}.`,
    `> Seed the products/collections (productCreate/collectionCreate + publish) and re-run QA.`, '',
  ] : []),
  `**Section presence: ${(presence * 100).toFixed(1)}%** (${round(totalMatched)}/${round(totalReactSections)}) · **Text match: ${(text * 100).toFixed(1)}%**`, '',
  '| Route | Status | Sections (R) | Matched | Missing | Extra | Text |',
  '|---|---|---|---|---|---|---|',
  ...pages.map((page) => `| ${page.route} | ${page.status} | ${page.reactSections ?? '-'} | ${page.matched ?? '-'} | ${page.missing ?? '-'} | ${page.extra ?? '-'} | ${page.textScore != null ? `${Math.round(page.textScore * 100)}%` : '-'} |`),
  '',
  `## Issues (${issues.length})`, '',
  ...issues.map((issue) => `- **[${issue.kind}]** \`${issue.page}\` ${issue.title}${issue.detail ? `\n  ${issue.detail.replace(/\n/g, '\n  ')}` : ''}`),
  '',
  ...(acceptedList.length ? [`## Marked "It's fine" by the customer (${acceptedList.length}, not scored)`, '', ...acceptedList.map((issue) => `- [${issue.kind}] \`${issue.page}\` ${issue.title}`), ''] : []),
  `Screenshots: \`qa/screenshots/factory/${ITER}/<route>/{react,shopify}-{desktop,mobile}.png\``, '',
].join('\n');
writeMdReport(`sections-${ITER}.md`, md);
console.log(`presence=${presence.toFixed(3)} text=${text.toFixed(3)} issues=${issues.length}`);

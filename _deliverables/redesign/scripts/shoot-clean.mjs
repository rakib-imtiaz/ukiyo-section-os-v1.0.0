// Clean look (2026-12-07): pictures of the web app pages from the LOCAL demo only.
//   npm run hosted:dev    then    DEMO_LOG=<its log> node _deliverables/redesign/scripts/shoot-clean.mjs [account] [hashes]
// Output: _deliverables/redesign/2026-12-07-clean/<page>-<width>-<theme>.png
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HELPERS, launch, readCode, sleep } from './cdp-lite.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, '..', '2026-12-07-clean');
mkdirSync(OUT, { recursive: true });
const LOG = process.env.DEMO_LOG;
const APP = 'http://127.0.0.1:5187';
const email = process.argv[2] || 'docs-capture@themebot.test';
const pages = (process.argv[3] || 'builds').split(',');
const variants = (process.env.VARIANTS || 'light-1440,dark-1440,light-390,dark-390').split(',');

const { page, close } = await launch({ port: 9397 });
const js = page.js;
// MOCK=1: the screenshot browser adds sample builds to the build list (running, needs you, waiting,
// finished with a score) and answers their progress. Only this browser sees them; the demo's data is unchanged.
const MOCK = String.raw`(() => {
  const real = window.fetch.bind(window);
  const now = Date.now(); const ago = (min) => new Date(now - min * 60000).toISOString();
  const base = { slug: 'x', workspace_path: '/tmp/x', store_url: 'https://manasites-build-1.myshopify.com', prefix: 'x', dev_theme_name: 'x', autoswap: false, auto_qa: true, qa_mode: 'full', error: null, running: false, delivery: 'download', referenceLabel: null, score_history: [], started_at: null, finished_at: null, iteration: 0, max_iterations: 5, score_threshold: 0.92, last_score: null, status_detail: null };
  const jobs = [
    { ...base, id: 'mock-run', name: 'Hearth & Wick', react_url: 'https://hearthandwick.com', status: 'cloning', running: true, created_at: ago(14), updated_at: ago(0), started_at: ago(14), cost: { creditsUsd: 3.12, budgetUsd: 8, live: true } },
    { ...base, id: 'mock-ready', name: 'Linen Home', react_url: 'https://linenhome.co', status: 'converged', iteration: 2, last_score: 0.94, score_history: [{ iter: 1, score: 0.88, at: ago(70) }, { iter: 2, score: 0.94, at: ago(60) }], status_detail: 'Theme zip ready to download', created_at: ago(120), updated_at: ago(60), started_at: ago(110), finished_at: ago(60), cost: { creditsUsd: 6.4, budgetUsd: 8, live: false } },
    { ...base, id: 'mock-needs', name: 'Trailbound', react_url: 'https://trailbound.co', delivery: 'store', store_url: 'https://trailbound.myshopify.com', status: 'exhausted', iteration: 5, last_score: 0.87, score_history: [{ iter: 1, score: 0.8, at: ago(200) }, { iter: 2, score: 0.87, at: ago(180) }], status_detail: '3 pages are below the goal', created_at: ago(240), updated_at: ago(180), started_at: ago(230), finished_at: ago(180), cost: { creditsUsd: 7.85, budgetUsd: 8, live: false } },
    { ...base, id: 'mock-wait', name: 'Field Roast', react_url: 'https://fieldroast.coffee', status: 'queued', created_at: ago(20), updated_at: ago(20) },
  ];
  const progress = { step: { n: '3', label: 'Building the product page' }, planned: true,
    pages: Array.from({ length: 12 }, (_, i) => ({ route: '/p' + i, name: 'Page ' + i, planned: 3, built: i < 7 ? 3 : i === 7 ? 1 : 0, hasTemplate: i < 8 })),
    totals: { pagesPlanned: 12, pagesStarted: 8, pagesDone: 7, sectionsPlanned: 36, sectionsBuilt: 22, changedThisRun: 22 },
    files: { sections: 22, templates: 8, snippets: 4 }, startedAt: now - 14 * 60000, elapsedMs: 14 * 60000, etaMs: 6 * 60000,
    cost: { kind: 'credits', usd: 3.12, budgetUsd: 8, live: true } };
  const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (/\/api\/factory\/jobs\/mock-[a-z]+\/progress/.test(url)) return json(progress);
    if (/\/api\/factory\/jobs(\?|$)/.test(url) && (!init || !init.method || init.method === 'GET')) {
      const answer = await real(input, init); const data = await answer.json();
      return json({ ...data, jobs: [...jobs, ...(data.jobs || [])] });
    }
    return real(input, init);
  };
})();`;
if (process.env.MOCK) await page.send('Page.addScriptToEvaluateOnNewDocument', { source: MOCK });
try {
  await page.view(1440, 900, false);
  await page.goto(`${APP}/#builds`, 1200);
  const before = readFileSync(LOG, 'utf8').length;
  await js(`fetch('/api/hosted/auth/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ email: ${JSON.stringify(email)} }) }).then((r) => r.status)`);
  let code = null;
  for (let i = 0; i < 60 && !code; i += 1) { await sleep(250); code = readCode(LOG, email, before); }
  if (!code) throw new Error(`no sign-in code for ${email}`);
  await js(`fetch('/api/hosted/auth/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ email: ${JSON.stringify(email)}, code: '${code}', remember: true }) }).then((r) => r.status)`);
  for (const hash of pages) {
    for (const variant of variants) {
      const [theme, width] = variant.split('-');
      const w = Number(width); const mobile = w < 600;
      await page.view(w, mobile ? 844 : 900, mobile);
      await page.goto(`${APP}/?v=${Date.now()}#${hash}`, 600);
      await js(`localStorage.setItem('factory-theme', '${theme}'); true`);
      await page.goto(`${APP}/?v=${Date.now()}#${hash}`, 2600);
      await js(HELPERS);
      // Grow the window to the page height (the page scrolls inside .glass-main).
      const h = await js(`Math.ceil(Math.max(document.scrollingElement.scrollHeight, ...[...document.querySelectorAll('.glass-main')].map((el) => el.scrollHeight)))`);
      await page.view(w, Math.min(6000, Math.max(mobile ? 844 : 900, h)), mobile);
      await sleep(700);
      const file = `${hash.replace(/\W+/g, '-')}${process.env.MOCK ? '-sample' : ''}-${w}-${theme}.png`;
      await page.raw(path.join(OUT, file));
      console.log('  +', file, h);
    }
  }
} finally { await close(); }

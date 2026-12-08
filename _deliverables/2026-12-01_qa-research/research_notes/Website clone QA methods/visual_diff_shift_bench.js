// Local experiment: how pixel/SSIM diff scores react to small shifts vs real style changes.
// Uses Playwright's bundled pixelmatch and its experimental ssim-cie94 comparator.
const path = require('path');
const NM = 'C:/patrick_workspace/SHOPIFY_APP/themebot-desktop/node_modules/';
const { chromium } = require(NM + 'playwright-core');
const { utils } = require(NM + 'playwright-core/lib/coreBundle.js');
const { PNG } = require(NM + 'playwright-core/lib/utilsBundle.js');

const page = (o = {}) => `<!doctype html><html><head><style>
body{margin:0;font-family:Georgia,serif;color:#222;background:#faf7f2}
header{height:80px;display:flex;align-items:center;justify-content:space-between;padding:0 48px;border-bottom:1px solid #ddd}
nav a{margin-left:24px;color:#222;text-decoration:none;font:15px Arial}
.hero{padding:${o.heroPad ?? 96}px 48px 96px;text-align:center}
.hero h1{font-size:${o.h1 ?? 56}px;margin:0 0 16px;letter-spacing:${o.ls ?? 0}px}
.hero p{font:18px/1.6 Arial;max-width:640px;margin:0 auto 32px}
.btn{display:inline-block;padding:14px 32px;background:${o.btn ?? '#2f4f3a'};color:#fff;font:600 15px Arial;border-radius:${o.radius ?? 4}px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:${o.gap ?? 32}px;padding:64px 48px}
.card .img{height:280px;background:linear-gradient(135deg,#c9b79c,#6b8f71)}
.card h3{font:600 22px Arial;margin:16px 0 8px}.card p{font:15px/1.6 Arial;margin:0}
footer{padding:48px;background:#1d2b22;color:#eee;font:14px Arial}
</style></head><body>
<header><strong style="font-size:24px">Sherwood</strong><nav><a>Shop</a><a>About</a><a>Journal</a><a>Contact</a></nav></header>
<section class="hero"><h1>${o.title ?? 'Handmade goods for slow living'}</h1>
<p>Small-batch ceramics, linens and pantry staples made by independent makers across the valley.</p><span class="btn">Shop the collection</span></section>
<section class="grid">${[1, 2, 3].map(i => `<div class="card"><div class="img"></div><h3>Collection ${i}</h3><p>Thoughtful pieces for the table, the kitchen and the shelf. Made to last and to be used every day.</p></div>`).join('')}</section>
<footer>&copy; 2026 Sherwood Goods &middot; Free shipping over $75</footer></body></html>`;

const variants = {
  identical: {},
  shift_hero_4px: { heroPad: 100 },          // everything below hero moves down 4 px
  shift_hero_1px: { heroPad: 97 },
  h1_56_to_52px: { h1: 52 },                  // real typography change
  btn_colour: { btn: '#3a5f47' },             // subtle colour change
  btn_colour_big: { btn: '#b0413e' },         // obvious colour change
  grid_gap_32_to_24: { gap: 24 },             // spacing change, no height change
  letter_spacing: { ls: 1 },
};

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const shots = {};
  for (const [name, o] of Object.entries(variants)) {
    await p.setContent(page(o));
    const t = Date.now();
    shots[name] = { full: await p.screenshot({ fullPage: true }), grid: await p.locator('.grid').screenshot(), ms: Date.now() - t };
  }
  await browser.close();
  const base = shots.identical;
  const px = utils.getComparator('image/png');
  const rows = [];
  for (const [name, s] of Object.entries(shots)) {
    const r = {};
    for (const [label, comparator] of [['pixelmatch', 'pixelmatch'], ['ssim-cie94', 'ssim-cie94']]) {
      for (const part of ['full', 'grid']) {
        const t = process.hrtime.bigint();
        const res = px(s[part], base[part], { comparator, threshold: 0.2 });
        const ms = Number(process.hrtime.bigint() - t) / 1e6;
        const m = res && res.errorMessage && res.errorMessage.match(/(\d+) pixels \(ratio ([\d.]+)/);
        const dims = PNG.sync.read(s[part]);
        r[`${label}_${part}`] = res ? (m ? `${m[1]} px (${(100 * Number(m[1]) / (dims.width * dims.height)).toFixed(2)}%)` : res.errorMessage.slice(0, 60)) : '0 px';
        r[`${label}_${part}_ms`] = ms.toFixed(0);
      }
    }
    const d = PNG.sync.read(s.full);
    rows.push({ variant: name, size: `${d.width}x${d.height}`, shot_ms: s.ms, ...r });
  }
  console.log(JSON.stringify(rows, null, 1));
})();

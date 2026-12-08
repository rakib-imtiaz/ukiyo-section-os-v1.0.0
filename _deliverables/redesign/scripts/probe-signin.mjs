// Sign-in page alignment probe: boxes of the form parts + a picture.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp-lite.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, '..', '2026-12-07-clean', 'signin');
const tag = process.argv[2] || 'before';
const motion = process.argv[3] === 'motion';
const { page, close } = await launch({ port: 9398 });
try {
  if (motion) await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  for (const [w, h, theme] of [[1416, 1190, 'light'], [1416, 1190, 'dark'], [390, 844, 'light']]) {
    await page.view(w, h, w < 500);
    await page.goto('http://127.0.0.1:5187/#signin', 600);
    await page.js(`(() => { try { localStorage.setItem('factory-theme', '${theme}'); } catch {} return true; })()`);
    await page.goto('http://127.0.0.1:5187/?v=' + '${theme}'.length + Date.now() + '#signin', 2500);
    const info = await page.js(`(() => {
      const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), ta: cs.textAlign, lh: cs.lineHeight, fs: cs.fontSize, m: cs.margin, tf: cs.transform, anim: cs.animationName }; };
      return { ui: document.documentElement.dataset.ui, theme: document.documentElement.dataset.appTheme,
        home: r('.mm-home'), brand: r('.mm-home-brand'), lockup: r('.mm-home-brand .mm-lockup'), tabs: r('.su-tabs'), tab1: r('#su-tab-signin'), tab2: r('#su-tab-signup'),
        h2: r('.ob-panel h2'), p: r('.ob-panel h2 + p'), field: r('.ob-field input'), link: r('.ob-panel .ob-linkbtn'), btn: r('.ob-panel .ob-btn--accent'), sw: r('.su-switch'), hint: r('.ob-hint'), hintSpan: r('.ob-hint > span'), foot: r('.ob-foot'), main: r('.ob-main'), shell: r('.ob-shell'), read: r('.mma-read') };
    })()`);
    console.log(w, theme, JSON.stringify(info, null, 0));
    await sleep(200);
    await page.raw(path.join(out, `signin-${tag}-${w}-${theme}${motion ? '-motion' : ''}.png`), { clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
  }
} finally { await close(); }

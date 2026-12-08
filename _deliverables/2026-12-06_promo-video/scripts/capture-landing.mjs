// Landing page captures (npm run site:dev -> http://127.0.0.1:5199), headless Chrome over CDP.
// 1. The 3D hero and story as image sequences: the page's own review hooks (window.__mx.hero.seek,
//    window.__mx.storySeek) freeze the scene at a progress value, so every frame is exact.
// 2. Stills at 2x of the compare demo, the "what you get" kit and the draft-first themes card.
// Output: public/cap/landing/... (JPEG for sequences, PNG for stills).
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'cap', 'landing');
const SITE = 'http://127.0.0.1:5199';
const ONLY = (process.env.ONLY || 'hero,story,stills').split(',');
mkdirSync(OUT, { recursive: true });

const { page, close } = await launch({ port: 9381 });
const jpeg = async (file, clip, quality = 86) => {
  const r = await page.send('Page.captureScreenshot', { format: 'jpeg', quality, clip: { ...clip, scale: 1 }, captureBeyondViewport: false });
  const { writeFileSync } = await import('node:fs');
  writeFileSync(file, Buffer.from(r.result.data, 'base64'));
};
const frameWait = () => page.js('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');

try {
  // ---------- 1a. Hero: the site splits into its sections, then docks into the theme editor ----------
  if (ONLY.includes('hero')) {
    await page.viewport(1600, 1000, 1.5);
    await page.goto(`${SITE}/?frame=0`, { settle: 4500 });
    // Centre the scene in the frame and hide the page copy around it (capture only, the page is unchanged).
    await page.css('.nv,.hx__inner,.hx__foot,.hxs{opacity:0!important} .hx__stage{--cx:.5!important;--cy:.52!important;--aw:.92!important}');
    await page.js('window.__mx.hero.resize(); window.__mx.hero.seek(0); true');
    await sleep(500);
    const stage = await page.rect('.hx__stage');
    const clip = { x: 0, y: Math.round(stage.y), width: 1600, height: Math.round(stage.height) };
    const runs = [['explode', 0.0, 0.42, 48], ['dock', 0.44, 1.0, 48]];
    for (const [name, a, b, n] of runs) {
      const dir = path.join(OUT, `hero-${name}`);
      mkdirSync(dir, { recursive: true });
      for (let i = 0; i < n; i += 1) {
        const p = a + ((b - a) * i) / (n - 1);
        await page.js(`window.__mx.hero.seek(${p}); true`);
        await frameWait();
        await jpeg(path.join(dir, `${String(i).padStart(3, '0')}.jpg`), clip);
      }
      console.log(`hero ${name}: ${n} frames, clip ${clip.width}x${clip.height} css @1.5x`);
    }
  }

  // ---------- 1b. Story: Section (product grid + settings) and Rebuild (theme editor) ----------
  if (ONLY.includes('story')) {
    await page.viewport(1600, 1000, 1.5);
    await page.goto(`${SITE}/?frame=0.3`, { settle: 3000 });
    const how = await page.rect('#how');
    await page.js(`window.scrollTo(0, ${how.y}); true`);
    await sleep(2500);
    await page.css('.nv,.story__inner{opacity:0!important}');
    await page.waitFor('Boolean(window.__mx && window.__mx.storySeek)', 20000);
    const sy = await page.js('window.scrollY');
    const clip = { x: 560, y: sy + 150, width: 1040, height: 820 };
    const runs = [['measure', 0.02, 0.24, 24], ['section', 0.29, 0.48, 30], ['rebuild', 0.5, 0.74, 40]];
    for (const [name, a, b, n] of runs) {
      const dir = path.join(OUT, `story-${name}`);
      mkdirSync(dir, { recursive: true });
      for (let i = 0; i < n; i += 1) {
        const p = a + ((b - a) * i) / (n - 1);
        await page.js(`window.__mx.storySeek(${p}); true`);
        await frameWait();
        await sleep(60);
        await jpeg(path.join(dir, `${String(i).padStart(3, '0')}.jpg`), clip);
      }
      console.log(`story ${name}: ${n} frames`);
    }
  }

  // ---------- 2. Stills at 2x: compare (every view and round), kit, themes card ----------
  if (ONLY.includes('stills')) {
    await page.viewport(1440, 900, 2);
    await page.goto(`${SITE}/?motion=off`, { settle: 2500 });
    await page.css('.nv{opacity:0!important}');
    const cmp = '[data-compare]';
    const click = (sel) => page.js(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b) return false; b.click(); return true; })()`);
    const shotOf = async (sel, name, pad = 0) => {
      const r = await page.rect(sel);
      await page.js(`window.scrollTo(0, ${Math.max(0, r.y - 60)}); true`);
      await sleep(700);
      const r2 = await page.rect(sel);
      await page.shot(path.join(OUT, name), { x: r2.x - pad, y: r2.y - pad, width: r2.width + 2 * pad, height: r2.height + 2 * pad });
      console.log(name, Math.round(r2.width), 'x', Math.round(r2.height));
    };
    for (const [mode, round] of [['side', 1], ['side', 2], ['side', 3], ['overlay', 3], ['diff', 1], ['diff', 3]]) {
      await click(`[data-mode-btn="${mode}"]`);
      await click(`[data-round-btn="${round}"]`);
      await sleep(1600);
      await shotOf(cmp, `compare-${mode}-r${round}.png`);
    }
    await shotOf('#receive .kit', 'kit.png', 24);
    await shotOf('#draft .lib__card', 'lib.png', 0);
    await shotOf('#receive .lx__head', 'receive-head.png', 0);
  }
} finally {
  await close();
}

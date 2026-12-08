// Screenshots the clean HTML mock-up (html/home.html) in light and dark, desktop and phone.
//   node scripts/shoot-html.mjs  → html/_shots/<theme>-<width>.png
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch, sleep } from './cdp-lite.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(here, '..', 'html');
mkdirSync(path.join(html, '_shots'), { recursive: true });
const { page, close } = await launch({ port: 9396 });
try {
  for (const theme of ['light', 'dark']) {
    for (const [w, h, mobile] of [[1440, 900, false], [390, 844, true]]) {
      await page.view(w, h, mobile);
      await page.goto(pathToFileURL(path.join(html, 'home.html')).href + `?theme=${theme}`, 1200);
      await page.js('document.fonts.ready.then(() => true)');
      await sleep(400);
      const full = await page.js('Math.ceil(document.documentElement.scrollHeight)');
      await page.raw(path.join(html, '_shots', `${theme}-${w}.png`), { clip: { x: 0, y: 0, width: w, height: full, scale: 1 }, captureBeyondViewport: true });
      console.log(theme, w, 'x', full);
    }
  }
} finally { await close(); }

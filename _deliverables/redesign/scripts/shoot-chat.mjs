// Screenshots the "Changes" mock-up (html/chat.html): light and dark, desktop and phone (chat and page).
//   node scripts/shoot-chat.mjs  → html/_shots/chat-<theme>-<width>[-page|-applied].png
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch, sleep } from './cdp-lite.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(here, '..', 'html');
mkdirSync(path.join(html, '_shots'), { recursive: true });
const shots = [
  ['light', 1440, 900, false, ''], ['dark', 1440, 900, false, ''], ['light', 1440, 900, false, 'applied'],
  ['light', 390, 844, true, ''], ['dark', 390, 844, true, 'page'],
];
const { page, close } = await launch({ port: 9397 });
try {
  for (const [theme, w, h, mobile, extra] of shots) {
    await page.view(w, h, mobile);
    await page.goto(pathToFileURL(path.join(html, 'chat.html')).href + `?theme=${theme}${extra === 'page' ? '&view=page' : ''}`, 1200);
    await page.js('document.fonts.ready.then(() => true)');
    if (extra === 'applied') { await page.js("document.getElementById('apply').click(), true"); await sleep(2400); await page.js("document.getElementById('thread').scrollTop = 1e6, true"); }
    await sleep(400);
    const name = `chat-${theme}-${w}${extra ? `-${extra}` : ''}.png`;
    await page.raw(path.join(html, '_shots', name), { clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
    console.log(name);
  }
} finally { await close(); }

// v3 review stills: bundle src/v3/index.ts once, render frames and save JPGs for contact sheets.
// Usage: node scripts/stills-v3.mjs <outDir> [V3Main16x9,V3Main9x16HookB,V3Teaser9x16] [scale] [t1,t2,...]
import {bundle} from '@remotion/bundler';
import {renderStill, selectComposition, openBrowser} from '@remotion/renderer';
import {mkdirSync, rmSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2];
if (!OUT) throw new Error('usage: node scripts/stills-v3.mjs <outDir> [comps] [scale] [times]');
const BROWSER = 'C:/patrick_workspace/SHOPIFY_APP/themebot-desktop/video/setup-guide/node_modules/.remotion/chrome-headless-shell/win64/chrome-headless-shell-win64/chrome-headless-shell.exe';
const comps = (process.argv[3] || 'V3Main16x9,V3Main9x16HookB,V3Teaser9x16').split(',');
const scale = Number(process.argv[4] || 0.4);
const custom = process.argv[5] ? process.argv[5].split(',').map(Number) : null;
const MAIN = [0.5, 1.2, 2.0, 2.6, 3.8, 5.5, 7.4, 9.0, 9.8, 11.5, 13.0, 14.2, 15.4, 16.6, 18.0, 19.0, 20.0, 21.2, 23.0, 25.0, 27.0, 28.0, 29.0, 31.0, 32.5, 34.0, 35.0, 36.2, 37.2, 38.8, 40.0, 40.8, 41.3, 41.8, 42.8, 43.7, 44.2, 44.7, 45.2, 46.5, 48.5, 50.0];
const TIMES = {V3Main16x9: MAIN, V3Main9x16HookB: MAIN, V3Teaser9x16: [0.5, 2.0, 3.6, 5.0, 6.5, 7.2, 8.0, 8.8, 9.3, 9.8, 11.0, 13.0, 14.5]};

const serveUrl = await bundle({entryPoint: path.join(ROOT, 'src/v3/index.ts'), enableCaching: false});
const browser = await openBrowser('chrome', {browserExecutable: BROWSER});
try {
  for (const id of comps) {
    const composition = await selectComposition({serveUrl, id, puppeteerInstance: browser, browserExecutable: BROWSER});
    const dir = path.join(OUT, id);
    mkdirSync(dir, {recursive: true});
    for (const t of custom ?? TIMES[id]) {
      const frame = Math.min(composition.durationInFrames - 1, Math.round(t * 30));
      const output = path.join(dir, `t${t.toFixed(1).padStart(4, '0')}.jpg`);
      await renderStill({composition, serveUrl, frame, output, imageFormat: 'jpeg', jpegQuality: 85, scale, puppeteerInstance: browser, browserExecutable: BROWSER, overwrite: true});
    }
    console.log(id, 'done');
  }
} finally {
  await browser.close({silent: true});
  rmSync(serveUrl, {recursive: true, force: true});
}

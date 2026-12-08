// Review stills: bundle once, render frames of every scene (both formats) and tile them into contact
// sheets. Usage: node scripts/stills.mjs [Main16x9,Main9x16,Teaser9x16] [scale] [t1,t2,...]
// Output: C:/Users/USER/.claude/jobs/56a32334/tmp/stills/<comp>/t<sec>.jpg
import {bundle} from '@remotion/bundler';
import {renderStill, selectComposition, openBrowser} from '@remotion/renderer';
import {mkdirSync, rmSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = 'C:/Users/USER/.claude/jobs/56a32334/tmp/stills';
const BROWSER = 'C:/patrick_workspace/SHOPIFY_APP/themebot-desktop/video/setup-guide/node_modules/.remotion/chrome-headless-shell/win64/chrome-headless-shell-win64/chrome-headless-shell.exe';
const comps = (process.argv[2] || 'Main16x9,Main9x16,Teaser9x16').split(',');
const scale = Number(process.argv[3] || 0.5);
const custom = process.argv[4] ? process.argv[4].split(',').map(Number) : null;
const TIMES = {
  Main16x9: [1.4, 4.4, 7.5, 9.2, 10.9, 12.4, 14.0, 15.9, 18.4, 21.0, 22.9, 25.6, 27.3, 29.4, 32.8, 36.0, 38.1, 40.6, 43.2, 45.0, 46.9, 49.2, 50.6, 51.5, 53.0, 54.6, 57.6, 60.6],
  Main9x16: null,
  Teaser9x16: [1.4, 4.3, 7.3, 9.0, 10.8, 12.6, 15.2, 18.0],
};
TIMES.Main9x16 = TIMES.Main16x9;

const serveUrl = await bundle({entryPoint: path.join(ROOT, 'src/index.ts'), enableCaching: false});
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
      console.log(id, t, '->', path.basename(output));
    }
  }
} finally {
  await browser.close({silent: true});
  rmSync(serveUrl, {recursive: true, force: true});
}

// Step 1 redesign plan: two jobs with headless system Chrome over CDP (no downloads).
//   node render.mjs boards   → screenshots every [data-shot] element of wireframes/boards.html to wireframes/<name>.png
//   node render.mjs pdf      → prints report-build/plan.html to _deliverables/reports/<PDF name>
//   node render.mjs variations → prints report-build/variations.html (the ChatGPT pick-list)
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch, sleep } from './cdp-lite.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const redesign = path.resolve(here, '..');
const reports = path.resolve(redesign, '..', 'reports');
const job = process.argv[2] || 'boards';
const PDFS = {
  pdf: { html: 'plan.html', out: 'Manasites-Dashboard-Redesign-Plan-2026-12-06.pdf', footer: 'Manasites dashboard redesign plan · step 1 · 2026-12-06' },
  variations: { html: 'variations.html', out: 'Manasites-Dashboard-Home-Variations-2026-12-06.pdf', footer: 'Manasites dashboard · home screen variations · 2026-12-06' },
};

const { page, close } = await launch({ port: 9395 });
try {
  if (job === 'boards') {
    await page.view(1600, 1000, false);
    await page.goto(pathToFileURL(path.join(redesign, 'wireframes', 'boards.html')).href, 1500);
    await page.js('document.fonts.ready.then(() => true)');
    const shots = await page.js(`[...document.querySelectorAll('[data-shot]')].map((n) => { const r = n.getBoundingClientRect(); return { name: n.dataset.shot, x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; })`);
    const tall = Math.ceil(Math.max(...shots.map((s) => s.y + s.h))) + 40;
    await page.view(1600, Math.min(tall, 16000), false);
    await sleep(500);
    for (const s of shots) {
      await page.raw(path.join(redesign, 'wireframes', `${s.name}.png`), { clip: { x: s.x, y: s.y, width: s.w, height: s.h, scale: 2 }, captureBeyondViewport: true });
      console.log('  +', s.name, `${Math.round(s.w)}x${Math.round(s.h)}`);
    }
  } else if (PDFS[job]) {
    const spec = PDFS[job];
    await page.goto(pathToFileURL(path.join(redesign, 'report-build', spec.html)).href, 2500);
    await page.js('document.fonts.ready.then(() => true)');
    const fonts = await page.js(`[...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family + ' ' + f.weight)`);
    console.log('fonts loaded:', fonts.join(', '));
    const answer = await page.send('Page.printToPDF', { transferMode: 'ReturnAsStream', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate: '<div style="width:100%;font:8px Arial,sans-serif;color:#8A8F9C;padding:0 15mm;display:flex;justify-content:space-between"><span>' + spec.footer + '</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>' });
    if (!answer.result) throw new Error(JSON.stringify(answer.error));
    // ReturnAsStream: read the PDF in pieces (one huge message can stall the socket).
    const parts = [];
    for (;;) {
      const piece = await page.send('IO.read', { handle: answer.result.stream, size: 1 << 20 });
      if (!piece.result) throw new Error(JSON.stringify(piece.error));
      parts.push(Buffer.from(piece.result.data, piece.result.base64Encoded ? 'base64' : 'utf8'));
      if (piece.result.eof) break;
    }
    await page.send('IO.close', { handle: answer.result.stream });
    const out = path.join(reports, spec.out);
    writeFileSync(out, Buffer.concat(parts));
    console.log('wrote', out);
  }
} finally {
  await close();
}

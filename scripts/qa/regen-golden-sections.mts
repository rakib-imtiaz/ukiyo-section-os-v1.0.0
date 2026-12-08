// Re-writes tests/fixtures/qa/canned/golden-sections-1.{json,md} from the saved fixture capture with
// the current Cloud scorer. Run it ONLY after a deliberate change of the scoring rules (it makes the
// golden test agree with the new rules), and then prove the local scripts give the same report with
// tests/qa-cloud-parity.test.ts on a machine that has a Playwright browser.
//   npx tsx scripts/qa/regen-golden-sections.mts
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scoreSections } from '../../cloud/src/qa/sections';
import * as clean from '../../cloud/src/qa/sanitize';

const canned = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../tests/fixtures/qa/canned');
const capture = JSON.parse(readFileSync(path.join(canned, 'capture-sections.json'), 'utf8'));
const { report, markdown } = scoreSections({ iter: 1, reactBase: capture.reactBase, shopifyBase: capture.shopifyBase, routes: clean.sectionsRoutes(capture.routes) });
writeFileSync(path.join(canned, 'golden-sections-1.json'), JSON.stringify(report, null, 2));
writeFileSync(path.join(canned, 'golden-sections-1.md'), markdown);
console.log(JSON.stringify({ presence: report.presence, text: report.text, structure: report.pages.map((page) => page.sections?.map((section) => section.structureMatch)) }));

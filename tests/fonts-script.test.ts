// qa/fonts.mjs (decision I4): finds the site's hosted web-font stylesheets and reads their @font-face
// rules. The download itself needs the network and is tried on a real build.
import { describe, expect, it } from 'vitest';
// @ts-expect-error — plain-JS workspace script, imported directly for unit testing
import { findFontStylesheets, findLicensedFontLinks, parseFontFaces } from '../templates/factory/workspace/qa/fonts.mjs';

describe('the font copier', () => {
  it('finds hosted font stylesheets in index.html links and CSS imports, once each', () => {
    const html = '<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500&amp;family=Jost:wght@300;400&amp;display=swap" rel="stylesheet" />';
    const css = "@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap');";
    expect(findFontStylesheets([html, css, html])).toEqual([
      'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500&family=Jost:wght@300;400&display=swap',
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap',
    ]);
    expect(findLicensedFontLinks(['<link rel="stylesheet" href="https://use.typekit.net/abc1234.css">'])).toEqual(['https://use.typekit.net/abc1234.css']);
  });
  it('reads family, style, weight, subset and the woff2 file of each rule', () => {
    const css = `/* cyrillic */
@font-face { font-family: 'Jost'; font-style: normal; font-weight: 400; src: url(https://fonts.gstatic.com/s/jost/v1/cyr.woff2) format('woff2'); unicode-range: U+0301; }
/* latin */
@font-face { font-family: 'Jost'; font-style: normal; font-weight: 400; font-display: swap; src: url(https://fonts.gstatic.com/s/jost/v1/latin.woff2) format('woff2'); unicode-range: U+0000-00FF; }`;
    const faces = parseFontFaces(css);
    expect(faces).toHaveLength(2);
    expect(faces[1]).toMatchObject({ subset: 'latin', family: 'Jost', style: 'normal', weight: '400', src: 'https://fonts.gstatic.com/s/jost/v1/latin.woff2', unicodeRange: 'U+0000-00FF' });
  });
});

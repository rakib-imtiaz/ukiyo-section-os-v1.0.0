// Vibeport UI concepts: stand-in PICTURES of the customers' websites (content, not interface style).
// No image files are used. Each page is drawn from its list of sections, in the site's own colours.
import { issuesFor } from './core.js';

const H = { Header: 14, Hero: 78, Gallery: 56, Features: 40, Pricing: 60, 'Comparison table': 48, FAQ: 46, Reviews: 44, Team: 40, Contact: 56, Newsletter: 26, Footer: 28, 'Product grid': 62, Story: 50, Posts: 50, Map: 44, 'Featured collection': 46 };
const r = (x, y, w, h, fill, rx = 1.5, extra = '') => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(0, w).toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" rx="${rx}" fill="${fill}" ${extra}/>`;
const c = (x, y, rad, fill) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad}" fill="${fill}"/>`;

/** The ordered sections of one page, with their place on the page. draft=true gives the draft theme's version. */
export function layout(b, route = '/', { draft = false, round } = {}) {
  const page = b.pages.find((p) => p.route === route) || b.pages[0];
  const iss = draft ? issuesFor(b, round ?? b.history.length).filter((i) => i.page === page.route) : [];
  const missing = iss.filter((i) => i.kind === 'Missing section').map((i) => i.title.toLowerCase());
  let y = 0; const out = [];
  page.sections.forEach((name, i) => {
    const h = H[name] || 40;
    const gone = draft && (i >= page.built || missing.some((m) => m.includes(name.toLowerCase()) || name.toLowerCase().includes(m)));
    const drift = draft && iss.some((x) => x.kind === 'Text drift' && (x.title.toLowerCase().includes(name.toLowerCase()) || (name === 'Hero' && /headline|tagline/i.test(x.title))));
    const flaw = draft ? iss.find((x) => !x.info && (x.title.toLowerCase().includes(name.toLowerCase()) || (name === 'Hero' && /headline|tagline|hero/i.test(x.title)) || (name === 'Newsletter' && /newsletter/i.test(x.title)) || (name === 'FAQ' && /question/i.test(x.title)))) : null;
    out.push({ name, index: i, y, h, missing: gone, drift, flaw: flaw ? flaw.kind : null, written: i < page.built });
    if (!gone) y += h;
  });
  return { page, sections: out, height: y };
}

function drawSection(s, y, W, P, mobile, draft) {
  const { bg, ink, a, b } = P, soft = ink + '22', mid = ink + '55', m = mobile ? 6 : 14, w = W - m * 2, cols = (n) => (mobile ? Math.min(2, n) : n);
  const tiles = (n, top, th, fn) => { const k = cols(n), gap = 4, tw = (w - gap * (k - 1)) / k; let o = ''; for (let i = 0; i < k; i++) o += fn(m + i * (tw + gap), top, tw, th, i); return o; };
  let o = '';
  switch (s.name) {
    case 'Header': o += r(0, y, W, 14, bg) + c(m + 3, y + 7, 3, a) + r(m + 9, y + 5.5, 22, 3, ink) + (mobile ? r(W - m - 8, y + 5, 8, 4, mid) : [0, 1, 2, 3].map((i) => r(W - m - 20 - i * 22, y + 6, 14, 2, mid)).join('') + r(W - m - 12, y + 4, 12, 6, a, 3)); break;
    case 'Hero': o += r(0, y, W, 78, a + '2e', 0) + r(m, y + 14, 34, 2.5, b) + r(m, y + 22, (mobile ? w : w * 0.46) * (s.drift && draft ? 0.78 : 1), 7, ink) + r(m, y + 33, (mobile ? w * 0.7 : w * 0.34), 7, ink) + r(m, y + 46, mobile ? w : w * 0.4, 2.5, mid) + r(m, y + 51, mobile ? w * 0.8 : w * 0.32, 2.5, mid) + r(m, y + 60, 34, 9, a, 4.5) + (mobile ? '' : r(W * 0.56, y + 10, W * 0.44 - m, 58, b + '66', 3) + c(W * 0.78, y + 34, 11, bg + 'cc')); break;
    case 'Gallery': o += r(0, y, W, 56, bg, 0) + r(m, y + 6, 40, 4, ink) + tiles(4, y + 16, 34, (x, t, tw, th, i) => r(x, t, tw, th, [a + '88', b + '77', a + '55', b + 'aa'][i], 2)); break;
    case 'Features': o += r(0, y, W, 40, bg, 0) + tiles(3, y + 8, 26, (x, t, tw) => c(x + 5, t + 5, 4, a) + r(x + 13, t + 2, tw - 18, 3, ink) + r(x, t + 14, tw - 4, 2, mid) + r(x, t + 19, tw * 0.7, 2, mid)); break;
    case 'Pricing': o += r(0, y, W, 60, ink + '0d', 0) + r(W / 2 - 24, y + 6, 48, 4, ink) + tiles(3, y + 16, 38, (x, t, tw, th, i) => r(x, t, tw, th, i === 1 ? a + '33' : bg, 3, `stroke="${soft}" stroke-width=".6"`) + r(x + 5, t + 6, tw * 0.4, 3, mid) + r(x + 5, t + 13, tw * 0.5, 6, ink) + r(x + 5, t + 27, tw - 10, 6, i === 1 ? a : mid, 3)); break;
    case 'Comparison table': o += r(0, y, W, 48, bg, 0) + r(m, y + 6, w, 36, bg, 2, `stroke="${mid}" stroke-width=".6"`) + [0, 1, 2, 3].map((i) => r(m, y + 6 + i * 9, w, 0.6, mid, 0) + r(m + 5, y + 9 + i * 9, w * 0.3, 2.5, i ? mid : ink) + [0, 1, 2].map((k) => (i ? c(m + w * (0.5 + k * 0.18), y + 10.5 + i * 9, 1.8, (i + k) % 3 ? a : soft) : r(m + w * (0.45 + k * 0.18), y + 9, 16, 2.5, ink))).join('')).join(''); break;
    case 'FAQ': o += r(0, y, W, 46, bg, 0) + r(m, y + 5, 30, 4, ink) + [0, 1, 2, 3].map((i) => r(m, y + 14 + i * 7.5, w, 5.5, ink + '10', 1.5) + r(m + 4, y + 16 + i * 7.5, w * (0.5 - i * 0.07), 2, mid) + r(m + w - 8, y + 16 + i * 7.5, 4, 2, a)).join(''); break;
    case 'Reviews': o += r(0, y, W, 44, a + '1c', 0) + tiles(3, y + 8, 28, (x, t, tw, th) => r(x, t, tw, th, bg, 3) + [0, 1, 2, 3, 4].map((k) => c(x + 6 + k * 5, t + 6, 1.6, b)).join('') + r(x + 5, t + 12, tw - 10, 2, mid) + r(x + 5, t + 17, tw * 0.6, 2, mid) + r(x + 5, t + 23, tw * 0.3, 2, ink)); break;
    case 'Team': o += r(0, y, W, 40, bg, 0) + r(m, y + 5, 36, 4, ink) + tiles(4, y + 14, 22, (x, t, tw, th, i) => c(x + tw / 2, t + 7, 7, [a, b, a + '99', b + '99'][i]) + r(x + tw / 2 - 10, t + 17, 20, 2, mid)); break;
    case 'Contact': o += r(0, y, W, 56, bg, 0) + r(m, y + 6, 40, 4, ink) + r(m, y + 15, mobile ? w : w * 0.55, 7, ink + '10', 2, `stroke="${soft}" stroke-width=".6"`) + r(m, y + 25, mobile ? w : w * 0.55, 14, ink + '10', 2, `stroke="${soft}" stroke-width=".6"`) + r(m, y + 43, 30, 8, a, 4) + (mobile ? '' : r(m + w * 0.62, y + 15, w * 0.38, 2.5, mid) + r(m + w * 0.62, y + 21, w * 0.3, 2.5, mid) + r(m + w * 0.62, y + 27, w * 0.34, 2.5, mid)); break;
    case 'Newsletter': o += r(0, y, W, 26, b + '30', 0) + r(m, y + 8, w * 0.3, 4, ink) + r(m, y + 15, w * 0.24, 2.5, mid) + r(W - m - (mobile ? 60 : 96), y + 8, mobile ? 36 : 66, 10, bg, 5) + r(W - m - 26, y + 8, 26, 10, ink, 5); break;
    case 'Footer': o += r(0, y, W, 28, ink, 0) + tiles(4, y + 7, 14, (x, t, tw) => r(x, t, tw * 0.5, 2.5, bg + 'cc') + r(x, t + 6, tw * 0.7, 2, bg + '66') + r(x, t + 11, tw * 0.6, 2, bg + '66')); break;
    case 'Product grid': o += r(0, y, W, 62, bg, 0) + r(m, y + 5, 34, 4, ink) + tiles(4, y + 14, 42, (x, t, tw, th, i) => r(x, t, tw, 28, [b + '55', a + '55', b + '88', a + '77'][i], 2) + r(x, t + 32, tw * 0.7, 2.5, ink) + r(x, t + 38, tw * 0.3, 2.5, a)); break;
    case 'Featured collection': o += r(0, y, W, 46, a + '14', 0) + r(m, y + 5, 46, 4, ink) + tiles(3, y + 14, 26, (x, t, tw, th, i) => r(x, t, tw, th, [a + '66', b + '66', a + '99'][i], 2)); break;
    case 'Story': o += r(0, y, W, 50, bg, 0) + r(m, y + 8, mobile ? w : w * 0.42, 34, b + '66', 3) + (mobile ? '' : r(m + w * 0.5, y + 10, w * 0.3, 5, ink) + [0, 1, 2, 3].map((i) => r(m + w * 0.5, y + 21 + i * 5, w * (s.drift && draft && i > 1 ? 0 : 0.48 - i * 0.04), 2, mid)).join('')); break;
    case 'Posts': o += r(0, y, W, 50, bg, 0) + r(m, y + 5, 30, 4, ink) + tiles(3, y + 14, 30, (x, t, tw, th, i) => r(x, t, tw, 16, [a + '77', b + '77', a + '44'][i], 2) + r(x, t + 20, tw * 0.8, 2.5, ink) + r(x, t + 26, tw * 0.4, 2, mid)); break;
    case 'Map': o += r(0, y, W, 44, a + '22', 0) + `<path d="M0 ${y + 30} Q ${W * 0.3} ${y + 8} ${W * 0.6} ${y + 26} T ${W} ${y + 14}" stroke="${bg}" stroke-width="4" fill="none"/>` + c(W * 0.55, y + 20, 4, b) + c(W * 0.55, y + 20, 1.5, bg); break;
    default: o += r(0, y, W, s.h, bg, 0) + r(m, y + 6, 40, 4, ink) + r(m, y + 16, w * 0.6, 2.5, mid);
  }
  return o;
}

/**
 * A picture of one page. Returns { svg, w, h }.
 * opts: draft (the draft theme instead of the website), view ('desktop' | 'mobile'), crop (height to cut the picture at), round.
 */
export function pagePic(b, route = '/', { draft = false, view = 'desktop', crop = null, round } = {}) {
  const mobile = view === 'mobile', W = mobile ? 120 : 320, L = layout(b, route, { draft, round });
  let body = '', y = 0;
  for (const s of L.sections) { if (s.missing) continue; body += drawSection(s, y, W, b.palette, mobile, draft); y += s.h; }
  const h = crop ? Math.min(crop, Math.max(y, crop)) : Math.max(y, 40);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" preserveAspectRatio="xMidYMin slice" role="img" aria-label="${draft ? 'Draft theme' : 'Your website'}: ${L.page.name} page, ${view}">${r(0, 0, W, h, b.palette.bg, 0)}${body}</svg>`;
  return { svg, w: W, h };
}
/** The home-page thumbnail used on build and project cards. */
export const thumb = (b, opts = {}) => pagePic(b, '/', { crop: 200, ...opts }).svg;

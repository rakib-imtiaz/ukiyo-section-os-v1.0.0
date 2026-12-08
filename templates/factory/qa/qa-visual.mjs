// QA layers 1 and 3 from the research report
// (_deliverables/2026-12-01_qa-research/reports/Website clone QA methods.md).
//
// Layer 1, the section finder: it walks the layout tree (the boxes the browser drew), not the DOM.
//   - A wrapper without a box of its own (`display: contents`, or 0 x 0) is replaced by its children.
//   - A wrapper around one block that fills it is opened.
//   - The page root is split into its stacked blocks. A tall block is split only when its blocks look
//     like sections (two or more <section>/Shopify sections, two or more own backgrounds, or three or
//     more blocks that each have a heading).
//   - A band needs 60 px (the old finder needed 120 px, so a 114 px trust bar on one site and a
//     117 px one on the other gave a false "extra section").
//   - Fewer than 2 bands on a page with text: full-width blocks with their own background are used.
//     Still fewer: the whole page is one band, so the page is compared instead of "not checked".
// Layer 3, the pixel check: each matched pair of sections is captured at the same size, top aligned.
//   Pixels that change by themselves within 0.7 s (carousels, video, counters) are masked on both
//   sites. Result per pair: the share of changed pixels (YIQ colour distance, the formula pixelmatch
//   uses, threshold 0.1), the height of both bands, and the CIEDE2000 difference of their average
//   colours. No new packages: PNG decoding comes from Playwright (playwright-core/lib/utilsBundle).
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

export const FINDER_VERSION = 2;
export const MIN_BAND_HEIGHT = 60;
/** A pair's crops are at most this tall (a long product grid is compared on its top part). */
export const MAX_CROP_HEIGHT = 2400;
/** Pixel colour threshold (pixelmatch default). */
export const PIXEL_THRESHOLD = 0.1;
/** A pair looks different when under this look score (1 = same pixels and same height). */
export const LOOK_DRIFT = 0.85;

// ---------- Layer 1: the section finder (runs in the page) ----------

export async function findSections(page) {
  return joinTinyBands(await findBands(page));
}

/**
 * A small band with almost no text and no pictures (a page title alone, "Shop", 60 px) joins the band
 * below it: one site puts the title in its own block, the other puts it in the block with the
 * filters, and the title alone then counts as a "missing section".
 */
export function joinTinyBands(bands) {
  const out = [];
  let carry = null;
  for (const band of bands) {
    const tiny = (band.bbox?.height ?? 0) < 100 && (band.text || '').length < 30 && !band.imgCount;
    if (tiny) { carry = carry ? mergeTwo(carry, band) : band; continue; }
    out.push(carry ? mergeTwo(carry, band) : band);
    carry = null;
  }
  if (carry) out.length ? (out[out.length - 1] = mergeTwo(out[out.length - 1], carry)) : out.push(carry);
  return out;
}

function mergeTwo(a, b) {
  const top = Math.min(a.bbox.y, b.bbox.y);
  const bottom = Math.max(a.bbox.y + a.bbox.height, b.bbox.y + b.bbox.height);
  return {
    ...b,
    headings: [...(a.headings || []), ...(b.headings || [])].slice(0, 10),
    text: `${a.text || ''} ${b.text || ''}`.trim().slice(0, 4000),
    imgCount: (a.imgCount || 0) + (b.imgCount || 0),
    imgAlts: [...(a.imgAlts || []), ...(b.imgAlts || [])].slice(0, 10),
    imgKeys: [...(a.imgKeys || []), ...(b.imgKeys || [])].slice(0, 20),
    linkCount: (a.linkCount || 0) + (b.linkCount || 0),
    bbox: { ...b.bbox, y: top, height: bottom - top },
  };
}

async function findBands(page) {
  return page.evaluate(({ minHeight }) => {
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = window.innerHeight;
    const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'LINK', 'META', 'IFRAME', 'BR', 'HR', 'HEADER', 'FOOTER', 'NAV', 'DIALOG']);
    const CHROME = '.shopify-section-group-header-group, .shopify-section-group-footer-group, [id$="__announcement-bar"], [id$="__header"], [id$="__footer"], [role="banner"], [role="contentinfo"], [role="navigation"], [role="dialog"], [aria-modal="true"]';
    const isChrome = (el) => SKIP.has(el.tagName) || el.matches(CHROME)
      || (el.children.length === 1 && ['HEADER', 'FOOTER', 'NAV'].includes(el.children[0].tagName));
    const boxes = new Map();
    const box = (el) => {
      if (!boxes.has(el)) { const r = el.getBoundingClientRect(); boxes.set(el, { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height }); }
      return boxes.get(el);
    };
    const css = (el) => getComputedStyle(el);
    // The children that have a box of their own.
    const layoutChildren = (el, depth = 0) => [...el.children].flatMap((child) => {
      if (!(child instanceof HTMLElement) || isChrome(child)) return [];
      const style = css(child);
      if (style.display === 'none' || style.visibility === 'hidden' || style.position === 'fixed') return [];
      if (style.display === 'contents') return depth < 20 ? layoutChildren(child, depth + 1) : [];
      const b = box(child);
      if (b.w < 1 || b.h < 1) return child.children.length && depth < 20 ? layoutChildren(child, depth + 1) : [];
      return [child];
    });
    const wide = (el) => box(el).w >= vw * 0.6;
    const blockKids = (el) => layoutChildren(el).filter((kid) => wide(kid) && box(kid).h >= 24 && css(kid).position !== 'absolute');
    const transparent = (color) => color === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(color);
    const ownBackground = (el) => {
      const style = css(el);
      if (style.backgroundImage && style.backgroundImage !== 'none') return `image:${style.backgroundImage.slice(0, 80)}`;
      return transparent(style.backgroundColor) ? null : style.backgroundColor;
    };
    const className = (el) => (typeof el.className === 'string' ? el.className : '');
    const sectionLike = (el) => el.tagName === 'SECTION' || el.tagName === 'ARTICLE' || el.classList.contains('shopify-section') || /(^|[-_\s])section([-_\s]|$)/i.test(className(el));
    const looksLikeSections = (kids) => kids.filter(sectionLike).length >= 2
      || new Set(kids.map(ownBackground).filter(Boolean)).size >= 2
      || kids.filter((kid) => kid.querySelector('h1,h2,h3') && box(kid).h >= 120).length >= 3;
    // `page` stays true while the walk only opens wrappers below the root: the first level with
    // several blocks is the page's list of sections and is always split (as the old finder did;
    // without it, a React product page kept its product and "You may also like" in one band).
    const expand = (el, depth, page) => {
      const b = box(el);
      const kids = blockKids(el);
      if (depth > 12 || !kids.length) return [el];
      if (kids.length === 1) return box(kids[0]).h >= b.h * 0.8 ? expand(kids[0], depth + 1, page) : [el];
      const covered = kids.reduce((sum, kid) => sum + box(kid).h, 0) / Math.max(1, b.h);
      if (covered >= 0.6 && (page || (b.h > vh * 1.2 && looksLikeSections(kids)))) return kids.flatMap((kid) => expand(kid, depth + 1, false));
      return [el];
    };
    const hasContent = (el) => (el.innerText || '').trim().length > 0 || el.querySelector('img,video,picture,svg,canvas');
    const root = document.querySelector('main') || document.body;
    let bands = expand(root, 0, true).filter((el) => el !== root && wide(el) && box(el).h >= minHeight && hasContent(el));
    let finder = 'layout';
    const pageText = (root.innerText || '').trim().length;
    if (bands.length < 2 && pageText > 300) {
      // Fallback: full-width blocks with their own background, outermost first, the page itself left out.
      const rootHeight = box(root).h;
      const blocks = [...root.querySelectorAll('*')].filter((el) => el instanceof HTMLElement && !el.closest(CHROME) && !isChrome(el)
        && wide(el) && box(el).h >= minHeight && box(el).h < rootHeight * 0.9 && ownBackground(el) && hasContent(el));
      const outer = blocks.filter((el) => !blocks.some((other) => other !== el && other.contains(el)));
      if (outer.length >= 2) { bands = outer; finder = 'background'; }
    }
    if (!bands.length && pageText > 0) { bands = [root]; finder = 'page'; }
    bands.sort((a, b) => box(a).y - box(b).y);

    const shapeOf = (el, depth) => (depth === 0 || !el.children.length ? el.tagName : `${el.tagName}(${[...el.children].slice(0, 12).map((child) => shapeOf(child, depth - 1)).join(',')})`);
    const hash = (text) => { let value = 5381; for (let index = 0; index < text.length; index++) value = ((value << 5) + value + text.charCodeAt(index)) >>> 0; return value.toString(36); };
    const imageKey = (src) => {
      try {
        const name = new URL(src, location.href).pathname.split('/').pop() || '';
        return decodeURIComponent(name).toLowerCase().replace(/\.(jpe?g|png|webp|avif|gif|svg)$/, '').replace(/_(\d+x\d*|\d*x\d+|small|medium|large|grande|master)$/, '');
      } catch { return ''; }
    };
    return bands.map((el) => {
      const b = box(el);
      return {
        headings: [...el.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => h.textContent.trim().replace(/\s+/g, ' ')).filter(Boolean).slice(0, 10),
        text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 4000),
        imgCount: el.querySelectorAll('img,video,picture,svg[width]').length,
        imgAlts: [...el.querySelectorAll('img[alt]')].map((img) => img.getAttribute('alt')).filter(Boolean).slice(0, 10),
        imgKeys: [...el.querySelectorAll('img')].map((img) => imageKey(img.currentSrc || img.src)).filter(Boolean).slice(0, 20),
        linkCount: el.querySelectorAll('a[href]').length,
        shapeHash: hash(shapeOf(el, 3)),
        childCount: el.children.length,
        background: ownBackground(el),
        finder,
        bbox: { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.w), height: Math.round(b.h) },
      };
    });
  }, { minHeight: MIN_BAND_HEIGHT });
}

// ---------- Layer 3: the pixel check ----------

let pngCodec = null;
/** Playwright's own PNG codec (pngjs inside playwright-core); found the way loadPlaywright finds Playwright. */
export function loadPng() {
  if (pngCodec) return pngCodec;
  const roots = [process.env.FACTORY_PW_ROOT, process.env.PW_ROOT].filter((value) => value && value.trim()).map((value) => value.trim());
  for (let dir = import.meta.dirname; ; ) { roots.push(path.join(dir, 'node_modules')); const parent = path.dirname(dir); if (parent === dir) break; dir = parent; }
  for (const root of roots) {
    const entry = path.join(root, 'playwright-core', 'package.json');
    if (!existsSync(entry)) continue;
    try { pngCodec = createRequire(entry)('playwright-core/lib/utilsBundle').PNG; if (pngCodec) return pngCodec; } catch { /* try the next root */ }
  }
  throw new Error('PNG codec not found (playwright-core/lib/utilsBundle)');
}

/** The box around a pair's bands (a pair can join several neighbouring bands). */
export function unionBox(sections, indexes) {
  const boxes = indexes.map((index) => sections[index]?.bbox).filter(Boolean);
  if (!boxes.length) return null;
  const top = Math.min(...boxes.map((b) => b.y));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  return { y: top, height: bottom - top };
}

const rgb2y = (r, g, b) => r * 0.29889531 + g * 0.58662247 + b * 0.11448223;
const rgb2i = (r, g, b) => r * 0.59597799 - g * 0.2741761 - b * 0.32180189;
const rgb2q = (r, g, b) => r * 0.21147017 - g * 0.52261711 + b * 0.31114694;
const blend = (channel, alpha) => 255 + (channel - 255) * alpha;

/** Squared YIQ distance of two RGBA pixels (alpha blended on white), as in pixelmatch. */
export function colorDelta(data1, data2, k) {
  const a1 = data1[k + 3] / 255; const a2 = data2[k + 3] / 255;
  const r1 = blend(data1[k], a1); const g1 = blend(data1[k + 1], a1); const b1 = blend(data1[k + 2], a1);
  const r2 = blend(data2[k], a2); const g2 = blend(data2[k + 1], a2); const b2 = blend(data2[k + 2], a2);
  const y = rgb2y(r1, g1, b1) - rgb2y(r2, g2, b2);
  const i = rgb2i(r1, g1, b1) - rgb2i(r2, g2, b2);
  const q = rgb2q(r1, g1, b1) - rgb2q(r2, g2, b2);
  return 0.5053 * y * y + 0.299 * i * i + 0.1957 * q * q;
}

/** Pixels that differ between two same-size RGBA buffers (1 = differs). */
export function changedPixels(data1, data2, { threshold = PIXEL_THRESHOLD } = {}) {
  const limit = 35215 * threshold * threshold;
  const out = new Uint8Array(data1.length / 4);
  for (let p = 0, k = 0; p < out.length; p++, k += 4) if (colorDelta(data1, data2, k) > limit) out[p] = 1;
  return out;
}

/**
 * Compares two same-size RGBA buffers. `mask` (1 = ignore) holds pixels that move by themselves.
 * Returns { changed, compared, ratio, map } where map marks the changed pixels.
 */
export function diffImages(data1, data2, { threshold = PIXEL_THRESHOLD, mask = null } = {}) {
  const map = changedPixels(data1, data2, { threshold });
  let changed = 0; let compared = 0;
  for (let p = 0; p < map.length; p++) {
    if (mask && mask[p]) { map[p] = 0; continue; }
    compared++;
    if (map[p]) changed++;
  }
  return { changed, compared, ratio: compared ? changed / compared : 0, map };
}

/** Average colour of the pixels not masked. */
export function meanColor(data, mask = null) {
  let r = 0; let g = 0; let b = 0; let n = 0;
  for (let p = 0, k = 0; k < data.length; p++, k += 4) {
    if (mask && mask[p]) continue;
    const a = data[k + 3] / 255;
    r += blend(data[k], a); g += blend(data[k + 1], a); b += blend(data[k + 2], a); n++;
  }
  return n ? [r / n, g / n, b / n] : [255, 255, 255];
}

/** sRGB (0–255) to CIE Lab (D65). */
export function rgbToLab([r, g, b]) {
  const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const R = lin(r); const G = lin(g); const B = lin(b);
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = (R * 0.2126 + G * 0.7152 + B * 0.0722) / 1.0;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** CIEDE2000 colour difference (Sharma, Wu, Dalal 2005). About 2.3 = just noticeable. */
export function ciede2000([L1, a1, b1], [L2, a2, b2]) {
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1); const C2 = Math.hypot(a2, b2);
  const Cbar = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cbar ** 7 / (Cbar ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1; const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1); const C2p = Math.hypot(a2p, b2);
  const hue = (bp, ap) => { if (bp === 0 && ap === 0) return 0; const h = Math.atan2(bp, ap) / rad; return h >= 0 ? h : h + 360; };
  const h1p = hue(b1, a1p); const h2p = hue(b2, a2p);
  const dLp = L2 - L1; const dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) { dhp = h2p - h1p; if (dhp > 180) dhp -= 360; else if (dhp < -180) dhp += 360; }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * rad);
  const Lbarp = (L1 + L2) / 2; const Cbarp = (C1p + C2p) / 2;
  let hbarp = h1p + h2p;
  if (C1p * C2p !== 0) { if (Math.abs(h1p - h2p) > 180) hbarp = h1p + h2p < 360 ? (h1p + h2p + 360) / 2 : (h1p + h2p - 360) / 2; else hbarp = (h1p + h2p) / 2; }
  const T = 1 - 0.17 * Math.cos((hbarp - 30) * rad) + 0.24 * Math.cos(2 * hbarp * rad) + 0.32 * Math.cos((3 * hbarp + 6) * rad) - 0.2 * Math.cos((4 * hbarp - 63) * rad);
  const dTheta = 30 * Math.exp(-(((hbarp - 275) / 25) ** 2));
  const RC = 2 * Math.sqrt(Cbarp ** 7 / (Cbarp ** 7 + 25 ** 7));
  const SL = 1 + (0.015 * (Lbarp - 50) ** 2) / Math.sqrt(20 + (Lbarp - 50) ** 2);
  const SC = 1 + 0.045 * Cbarp; const SH = 1 + 0.015 * Cbarp * T;
  const RT = -Math.sin(2 * dTheta * rad) * RC;
  return Math.sqrt((dLp / SL) ** 2 + (dCp / SC) ** 2 + (dHp / SH) ** 2 + RT * (dCp / SC) * (dHp / SH));
}

/**
 * The vertical shift (px, + = the second picture's content sits lower) that makes two same-size
 * pictures match best. Samples every 4th row and 6th column for speed. A section whose content
 * starts 26 px lower otherwise counts nearly every pixel below as "different" (Hearth Bestsellers).
 */
export function bestShift(data1, data2, width, height, { maxShift = 48, step = 2, threshold = PIXEL_THRESHOLD } = {}) {
  const limit = 35215 * threshold * threshold;
  const rateAt = (shift, rowStep, columnStep) => {
    const rows = height - Math.abs(shift);
    let changed = 0; let seen = 0;
    for (let y = 0; y < rows; y += rowStep) {
      const y1 = shift > 0 ? y : y - shift; const y2 = shift > 0 ? y + shift : y;
      for (let x = 0; x < width; x += columnStep) {
        seen++;
        if (deltaAt(data1, (y1 * width + x) * 4, data2, (y2 * width + x) * 4) > limit) changed++;
      }
    }
    return seen ? changed / seen : 1;
  };
  const search = (from, to, by, rowStep, columnStep, start) => {
    let best = start;
    for (let shift = from; shift <= to; shift += by) {
      if (height - Math.abs(shift) < height * 0.5) continue;
      const rate = rateAt(shift, rowStep, columnStep);
      if (rate < best.rate - 1e-9 || (Math.abs(rate - best.rate) < 1e-9 && Math.abs(shift) < Math.abs(best.shift))) best = { shift, rate };
    }
    return best;
  };
  // Coarse pass on sampled rows, then every row and every shift near the best one.
  const coarse = search(-maxShift, maxShift, step, 4, 6, { shift: 0, rate: Infinity });
  const fine = search(coarse.shift - step - 1, coarse.shift + step + 1, 1, 2, 4, { shift: 0, rate: Infinity });
  return fine.shift;
}

/** colorDelta for two pixels at different offsets. */
function deltaAt(data1, k1, data2, k2) {
  const a1 = data1[k1 + 3] / 255; const a2 = data2[k2 + 3] / 255;
  const r1 = blend(data1[k1], a1); const g1 = blend(data1[k1 + 1], a1); const b1 = blend(data1[k1 + 2], a1);
  const r2 = blend(data2[k2], a2); const g2 = blend(data2[k2 + 1], a2); const b2 = blend(data2[k2 + 2], a2);
  const y = rgb2y(r1, g1, b1) - rgb2y(r2, g2, b2);
  const i = rgb2i(r1, g1, b1) - rgb2i(r2, g2, b2);
  const q = rgb2q(r1, g1, b1) - rgb2q(r2, g2, b2);
  return 0.5053 * y * y + 0.299 * i * i + 0.1957 * q * q;
}

/** The overlapping rows of two same-size pictures at a vertical shift (see bestShift). */
export function shiftedViews(data1, data2, mask1, mask2, width, height, shift) {
  const rows = height - Math.abs(shift);
  const start1 = shift > 0 ? 0 : -shift; const start2 = shift > 0 ? shift : 0;
  const view = (data, start) => data.subarray(start * width * 4, (start + rows) * width * 4);
  const mask = new Uint8Array(rows * width);
  for (let p = 0; p < mask.length; p++) mask[p] = (mask1[start1 * width + p] || mask2[start2 * width + p]) ? 1 : 0;
  return { a: view(data1, start1), b: view(data2, start2), mask, rows };
}

/** Look score of a pair: same pixels and the same height give 1. */
export function lookScore(diffRatio, heightA, heightB) {
  const size = Math.min(heightA, heightB) / Math.max(1, heightA, heightB);
  return Math.max(0, (1 - diffRatio) * size);
}

/** The diff picture: changed pixels red, masked pixels blue, the rest a faded copy of the reference. */
export function diffPicture(reference, map, mask) {
  const out = Buffer.alloc(reference.length);
  for (let p = 0, k = 0; k < reference.length; p++, k += 4) {
    if (map[p]) { out[k] = 230; out[k + 1] = 30; out[k + 2] = 30; }
    else if (mask && mask[p]) { out[k] = 60; out[k + 1] = 110; out[k + 2] = 230; }
    else { const grey = 255 - (255 - rgb2y(reference[k], reference[k + 1], reference[k + 2])) * 0.25; out[k] = grey; out[k + 1] = grey; out[k + 2] = grey; }
    out[k + 3] = 255;
  }
  return out;
}

/** Rows y..y+rows of a decoded picture, `width` px wide (from the left edge), as RGBA bytes. */
export function cropRows(picture, y, rows, width) {
  const out = Buffer.alloc(width * rows * 4);
  for (let row = 0; row < rows; row++) {
    const from = ((y + row) * picture.width) * 4;
    picture.data.copy(out, row * width * 4, from, from + width * 4);
  }
  return out;
}

/**
 * Layer 3 for one page: compares every matched pair of sections pixel by pixel. `rows` are the
 * section rows of comparePageSections (order + joined). Both pages must be at the same viewport.
 * Writes pair pictures for pairs that look different into `shotDir`. Returns one result per row
 * (null for rows it skipped) and the page's look score (area weighted).
 */
export async function pixelCheck(reactPage, shopifyPage, rows, reactSections, shopifySections, { shotDir = null, settleMs = 700, reactShots = null } = {}) {
  const PNG = loadPng();
  const results = [];
  let area = 0; let weighted = 0;
  // Two full-page pictures per site, 0.7 s apart (the second one finds what moves by itself), then
  // every pair is cut from them in memory: 4 pictures per page, not 4 per pair (2026-12-02: the
  // per-pair captures took 87 s on a 5,000 px home page). `reactShots` ({ first, second } PNG
  // buffers saved by an earlier check) replaces the two React pictures; the React page is then not open.
  let shots;
  let takenReact = null;
  try {
    const shot = (page) => page.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide' });
    const firstReactRaw = reactShots?.first ?? await shot(reactPage);
    const firstShopifyRaw = await shot(shopifyPage);
    await shopifyPage.waitForTimeout(settleMs);
    const secondReactRaw = reactShots?.second ?? await shot(reactPage);
    const secondShopifyRaw = await shot(shopifyPage);
    if (!reactShots) takenReact = { first: firstReactRaw, second: secondReactRaw };
    shots = { r1: PNG.sync.read(firstReactRaw), s1: PNG.sync.read(firstShopifyRaw), r2: PNG.sync.read(secondReactRaw), s2: PNG.sync.read(secondShopifyRaw) };
  } catch (error) {
    return { results: rows.map(() => ({ error: `page picture failed: ${String(error?.message || error).slice(0, 120)}` })), look: null, reactShots: null };
  }
  const width = Math.min(shots.r1.width, shots.s1.width, shots.r2.width, shots.s2.width, shopifyPage.viewportSize()?.width || 1440);
  for (const [index, row] of rows.entries()) {
    if (row.related) { results.push(null); continue; }
    const reactBox = unionBox(reactSections, row.joined?.react ?? [row.order[0]]);
    const shopifyBox = unionBox(shopifySections, row.joined?.shopify ?? [row.order[1]]);
    if (!reactBox || !shopifyBox) { results.push(null); continue; }
    const height = Math.min(reactBox.height, shopifyBox.height, MAX_CROP_HEIGHT,
      Math.min(shots.r1.height, shots.r2.height) - reactBox.y, Math.min(shots.s1.height, shots.s2.height) - shopifyBox.y);
    if (!(height > 8)) { results.push({ error: 'section outside the page picture' }); continue; }
    try {
      const r1 = { width, height, data: cropRows(shots.r1, reactBox.y, height, width) };
      const r2 = { width, height, data: cropRows(shots.r2, reactBox.y, height, width) };
      const s1 = { width, height, data: cropRows(shots.s1, shopifyBox.y, height, width) };
      const s2 = { width, height, data: cropRows(shots.s2, shopifyBox.y, height, width) };
      const movingReact = changedPixels(r1.data, r2.data);
      const movingShopify = changedPixels(s1.data, s2.data);
      const unshifted = diffImages(r1.data, s1.data, { mask: movingReact.map((value, p) => value | movingShopify[p]) });
      // Align for a vertical shift first: the shift is reported on its own, the rest is the diff.
      const shift = bestShift(r1.data, s1.data, r1.width, r1.height);
      const views = shiftedViews(r1.data, s1.data, movingReact, movingShopify, r1.width, r1.height, shift);
      const diff = diffImages(views.a, views.b, { mask: views.mask });
      const maskedCount = views.mask.reduce((sum, value) => sum + value, 0);
      const deltaE = ciede2000(rgbToLab(meanColor(views.a, views.mask)), rgbToLab(meanColor(views.b, views.mask)));
      const look = lookScore(diff.ratio, reactBox.height, shopifyBox.height);
      const result = {
        diff: Number(diff.ratio.toFixed(4)), diffUnshifted: Number(unshifted.ratio.toFixed(4)), shiftY: shift,
        masked: Number((maskedCount / Math.max(1, views.mask.length)).toFixed(4)),
        cropHeight: height, reactHeight: reactBox.height, shopifyHeight: shopifyBox.height,
        colorDeltaE: Number(deltaE.toFixed(2)), look: Number(look.toFixed(3)),
      };
      if (shotDir && (look < LOOK_DRIFT || deltaE > 2.3)) {
        mkdirSync(shotDir, { recursive: true });
        const base = `pair-${index + 1}`;
        writeFileSync(path.join(shotDir, `${base}-react.png`), PNG.sync.write(r1));
        writeFileSync(path.join(shotDir, `${base}-shopify.png`), PNG.sync.write(s1));
        writeFileSync(path.join(shotDir, `${base}-diff.png`), PNG.sync.write({ width: r1.width, height: views.rows, data: diffPicture(views.a, diff.map, views.mask) }));
        result.files = [`${base}-react.png`, `${base}-shopify.png`, `${base}-diff.png`];
      }
      results.push(result);
      const pairArea = Math.max(reactBox.height, shopifyBox.height) * width;
      area += pairArea; weighted += look * pairArea;
    } catch (error) {
      results.push({ error: String(error?.message || error).slice(0, 160) });
    }
  }
  return { results, look: area ? Number((weighted / area).toFixed(4)) : null, reactShots: takenReact };
}

// QA layers 1 and 3 (templates/factory/qa/qa-visual.mjs): the pure parts of the pixel check.
// The in-page section finder is tried on real sites by scripts/qa/finder-eval (needs a browser).
import { describe, expect, it } from 'vitest';
// @ts-expect-error — plain-JS workspace template, imported directly for unit testing
import { ciede2000, rgbToLab, diffImages, changedPixels, lookScore, unionBox, meanColor, loadPng, diffPicture, bestShift, shiftedViews, cropRows, joinTinyBands } from '../templates/factory/qa/qa-visual.mjs';

const solid = (pixels: number, [r, g, b]: number[]) => {
  const data = new Uint8Array(pixels * 4);
  for (let k = 0; k < data.length; k += 4) { data[k] = r; data[k + 1] = g; data[k + 2] = b; data[k + 3] = 255; }
  return data;
};

describe('colour difference', () => {
  it('matches the CIEDE2000 reference pair (Sharma et al. 2005, pair 1)', () => {
    expect(ciede2000([50, 2.6772, -79.7751], [50, 0, -82.7485])).toBeCloseTo(2.0425, 3);
    expect(ciede2000([50, 0, 0], [50, 0, 0])).toBe(0);
  });
  it('turns sRGB into Lab', () => {
    const [L, a, b] = rgbToLab([255, 255, 255]);
    expect(L).toBeCloseTo(100, 1); expect(Math.abs(a)).toBeLessThan(0.5); expect(Math.abs(b)).toBeLessThan(0.5);
    expect(rgbToLab([0, 0, 0])[0]).toBeCloseTo(0, 1);
  });
  it('averages only the pixels that are not masked', () => {
    const data = new Uint8Array([0, 0, 0, 255, 200, 200, 200, 255]);
    expect(meanColor(data, new Uint8Array([1, 0]))).toEqual([200, 200, 200]);
  });
});

describe('pixel diff', () => {
  it('finds no change between equal pictures and counts one changed pixel', () => {
    const a = solid(100, [240, 240, 240]);
    expect(diffImages(a, a.slice()).ratio).toBe(0);
    const b = a.slice(); b[0] = 0; b[1] = 0; b[2] = 0;
    const result = diffImages(a, b);
    expect(result.changed).toBe(1); expect(result.ratio).toBeCloseTo(0.01, 5);
  });
  it('ignores masked pixels (things that move by themselves)', () => {
    const a = solid(4, [255, 255, 255]); const b = a.slice(); b[0] = 0;
    expect(diffImages(a, b, { mask: new Uint8Array([1, 0, 0, 0]) })).toMatchObject({ changed: 0, compared: 3 });
  });
  it('treats a small shade change as the same colour (threshold 0.1)', () => {
    expect(changedPixels(solid(1, [200, 200, 200]), solid(1, [203, 203, 203]))[0]).toBe(0);
    expect(changedPixels(solid(1, [200, 200, 200]), solid(1, [40, 40, 40]))[0]).toBe(1);
  });
  it('look score falls with changed pixels and with a height difference', () => {
    expect(lookScore(0, 400, 400)).toBe(1);
    expect(lookScore(0.1, 400, 400)).toBeCloseTo(0.9, 5);
    expect(lookScore(0, 400, 200)).toBeCloseTo(0.5, 5);
  });
  it('finds a vertical shift and compares the overlapping rows', () => {
    // 6 x 40 picture with a dark stripe at rows 10–13; the second has it 6 rows lower.
    const picture = (stripeAt: number) => {
      const data = solid(6 * 40, [250, 250, 250]);
      for (let y = stripeAt; y < stripeAt + 4; y++) for (let x = 0; x < 6; x++) { const k = (y * 6 + x) * 4; data[k] = 20; data[k + 1] = 20; data[k + 2] = 20; }
      return data;
    };
    const a = picture(10); const b = picture(16);
    expect(bestShift(a, b, 6, 40, { maxShift: 10, step: 2 })).toBe(6);
    const none = new Uint8Array(6 * 40);
    const views = shiftedViews(a, b, none, none, 6, 40, 6);
    expect(views.rows).toBe(34);
    expect(diffImages(views.a, views.b, { mask: views.mask }).changed).toBe(0);
    expect(diffImages(a, b).changed).toBeGreaterThan(0);
  });
  it('joins a lone page title band to the band below it', () => {
    const band = (y: number, height: number, text: string, imgCount = 0) => ({ headings: [], text, imgCount, linkCount: 0, bbox: { x: 0, y, width: 1440, height } });
    const joined = joinTinyBands([band(0, 60, 'Shop'), band(60, 74, 'All Candles Diffusers Room Sprays Gift Sets Sort by'), band(134, 2000, 'Cedar & Smoke', 20)]);
    expect(joined).toHaveLength(2);
    expect(joined[0].text.startsWith('Shop All')).toBe(true);
    expect(joined[0].bbox).toMatchObject({ y: 0, height: 134 });
    expect(joinTinyBands([band(0, 500, 'Hero text', 1)])).toHaveLength(1);
  });
  it('cuts rows out of a wider page picture', () => {
    const picture = { width: 3, height: 3, data: Buffer.from([...Array(9).keys()].flatMap((n) => [n, n, n, 255])) };
    expect([...cropRows(picture, 1, 2, 2)].filter((_, i) => i % 4 === 0)).toEqual([3, 4, 6, 7]);
  });
  it('joins the boxes of a pair that joined several bands', () => {
    const sections = [{ bbox: { y: 100, height: 50 } }, { bbox: { y: 150, height: 200 } }];
    expect(unionBox(sections, [0, 1])).toEqual({ y: 100, height: 250 });
    expect(unionBox(sections, [5])).toBeNull();
  });
  it('reads and writes PNG with the codec inside Playwright (no new package)', () => {
    const PNG = loadPng();
    const data = Buffer.from(diffPicture(solid(4, [255, 255, 255]), new Uint8Array([1, 0, 0, 0]), null));
    const file = PNG.sync.write({ width: 2, height: 2, data });
    const back = PNG.sync.read(file);
    expect([back.width, back.height]).toEqual([2, 2]);
    expect([...back.data.slice(0, 3)]).toEqual([230, 30, 30]);
  });
});

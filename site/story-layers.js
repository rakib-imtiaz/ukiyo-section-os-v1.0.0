// Story steps 02-04 as HTML layers over the 3D stage: the section settings (02), the theme editor at work
// (03) and the original-vs-draft check over rounds (04). apply(p) sets everything from the scroll
// progress p (0..1). Nothing depends on time, so scrolling back and forth always shows the same state.
// All numbers in step 04 are an example (labelled "Example" in the page).
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const win = (p, a, b) => clamp01((p - a) / (b - a));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const snap = (t) => 1 - (1 - t) ** 4;
const lerp = (a, b, t) => a + (b - a) * t;

const OLD_HEADING = 'Bread worth getting up for';
const NEW_HEADING = 'Fresh bread, every morning';
const ROUND_AT = [0.8, 0.85, 0.915]; // where rounds 1, 2 and 3 start
const SCORES = [85, 91, 94];

export function createLayers(stage) {
  const view = stage.querySelector('[data-sx-view]');
  if (!view) return { apply() {}, measure() {} };
  const $ = (sel, el = view) => el.querySelector(sel);
  const $$ = (sel, el = view) => [...el.querySelectorAll(sel)];
  const L = { set: $('[data-layer="set"]'), ed: $('[data-layer="ed"]'), cmp: $('[data-layer="cmp"]') };
  const phone = matchMedia('(max-width: 767px)');

  // step 02
  const rows = $$('[data-row]', L.set);
  // step 03
  const headInput = $('[data-heading-input]', L.ed);
  const headPreview = $('[data-gc-heading]', L.ed);
  const headField = headInput.closest('.sx-field');
  const gcEd = $('[data-gc="ed"]', L.ed);
  const page = $('[data-page]', L.ed);
  const cols = $('[data-cols]', L.ed);
  const save = $('[data-save]', L.ed);
  const files = $('[data-files]', L.ed);
  // step 04
  const draft = $('[data-draft]', L.cmp);
  const gcDraft = $('[data-gc="draft"]', L.cmp);
  const slider = $('[data-slider]', L.cmp);
  const marks = $$('[data-mark]', L.cmp);
  const diffs = $$('[data-diff]', L.cmp);
  const scoreOut = $('[data-score]', L.cmp);
  const scoreState = $('[data-score-state]', L.cmp);
  const fill = $('[data-fill]', L.cmp);
  const ghosts = $$('[data-ghost]', L.cmp);
  const roundChips = $$('[data-round]', L.cmp);

  // Each layer is designed at a fixed size and scaled to fit the view, like a screenshot.
  const fit = {};
  let pageW = 1;
  function measure() {
    const vw = view.clientWidth, vh = view.clientHeight;
    for (const [k, el] of Object.entries(L)) {
      const w = el.offsetWidth || 1, h = el.offsetHeight || 1;
      fit[k] = { w, h, vw, vh, s: Math.min(vw / w, vh / h, k === 'set' ? 1 : 1.3) };
    }
    pageW = page.offsetWidth || 1;
    if (last !== null) apply(last);
  }

  function place(k, o, dy) {
    const el = L[k], f = fit[k];
    css(el, 'opacity', o.toFixed(3));
    const on = o > 0.002;
    if (el.dataset.on !== String(on)) { el.dataset.on = String(on); el.style.visibility = on ? 'visible' : 'hidden'; }
    if (!on || !f) return;
    let x = (f.vw - f.w * f.s) / 2, y = (f.vh - f.h * f.s) / 2;
    if (k === 'set') { y = f.vh - f.h * f.s; if (!phone.matches) x = f.vw - f.w * f.s; } // bottom (and right on desktop)
    css(el, 'transform', `translate3d(${x.toFixed(1)}px, ${(y + dy).toFixed(1)}px, 0) scale(${f.s.toFixed(4)})`);
    return on;
  }

  const text = (el, s) => { if (el.textContent !== s) el.textContent = s; };
  // write a style only when its value changes (this runs every frame while scrolling)
  const css = (el, prop, v) => { const c = el._sx || (el._sx = {}); if (c[prop] !== v) { c[prop] = v; el.style.setProperty(prop, v); } };
  const flag = (el, name, on) => { if (el.classList.contains(name) !== on) el.classList.toggle(name, on); };

  let last = null;
  function apply(p) {
    last = p;
    // ---------- 02 Section: settings of the X-rayed section ----------
    if (place('set', win(p, 0.335, 0.37) * (1 - win(p, 0.49, 0.515)), (1 - snap(win(p, 0.335, 0.38))) * 24)) {
      const hot = p < 0.36 ? -1 : Math.min(4, Math.floor((p - 0.36) / 0.018));
      rows.forEach((r, i) => { flag(r, 'is-on', i <= hot); flag(r, 'is-hot', i === hot); });
    }

    // ---------- 03 Rebuild: edit in the theme editor ----------
    if (place('ed', win(p, 0.505, 0.54) * (1 - win(p, 0.745, 0.775)), (1 - snap(win(p, 0.505, 0.555))) * 48)) {
    const cards = p >= 0.625;
    L.ed.dataset.phase = cards ? 'cards' : 'hero';
    // the heading is retyped: delete the old text, type the new one; the preview follows each letter
    let h;
    if (p < 0.575) h = OLD_HEADING.slice(0, Math.round(OLD_HEADING.length * (1 - win(p, 0.548, 0.572))));
    else h = NEW_HEADING.slice(0, Math.round(NEW_HEADING.length * win(p, 0.578, 0.606)));
    text(headInput, h);
    text(headPreview, h || ' ');
    flag(headField, 'is-typing', p > 0.54 && p < 0.612);
    // columns 3 -> 2: the control switches, then the cards move into 2 columns
    flag(cols, 'is-two', p >= 0.646);
    css(gcEd, '--c', ease(win(p, 0.648, 0.684)).toFixed(4));
    // the preview scrolls down to the product cards while they are selected
    const down = ease(win(p, 0.627, 0.65));
    css(page, 'transform', `translateY(${(-down * pageW * 0.375).toFixed(1)}px)`);
    flag(save, 'is-saved', p >= 0.7);
    css(files, 'opacity', win(p, 0.695, 0.72).toFixed(3));
    flag(files, 'is-on', p >= 0.7);
    }

    // ---------- 04 Match: original vs draft over 3 rounds ----------
    if (!place('cmp', win(p, 0.765, 0.8), (1 - snap(win(p, 0.765, 0.81))) * 48)) return;
    const round = p < ROUND_AT[1] ? 1 : p < ROUND_AT[2] ? 2 : 3;
    L.cmp.dataset.round = String(round);
    gcDraft.dataset.round = String(round);
    roundChips.forEach((c, i) => { flag(c, 'is-on', i + 1 === round && p >= ROUND_AT[0] - 0.01); flag(c, 'is-done', i + 1 < round); });
    let score;
    if (round === 1) score = SCORES[0] * snap(win(p, 0.785, 0.83));
    else if (round === 2) score = lerp(SCORES[0], SCORES[1], ease(win(p, ROUND_AT[1], ROUND_AT[1] + 0.022)));
    else score = lerp(SCORES[1], SCORES[2], ease(win(p, ROUND_AT[2], ROUND_AT[2] + 0.022)));
    css(fill, 'transform', `scaleX(${(score / 100).toFixed(4)})`);
    text(scoreOut, String(Math.round(score)));
    text(scoreState, score >= 92 ? 'Target reached' : `Round ${round}`);
    flag(L.cmp, 'is-hit', score >= 92);
    ghosts.forEach((g) => flag(g, 'is-on', round > (g.dataset.ghost === '85' ? 1 : 2)));
    // the overlay slider sweeps across the page once per round
    let x;
    if (round === 1) x = lerp(16, 84, ease(win(p, 0.79, 0.845)));
    else if (round === 2) x = lerp(84, 30, ease(win(p, 0.855, 0.908)));
    else x = lerp(30, 66, ease(win(p, 0.92, 0.975)));
    css(draft, 'clip-path', `inset(0 0 0 ${x.toFixed(2)}%)`);
    css(slider, 'left', `${x.toFixed(2)}%`);
    // differences: 1 missing section (fixed in round 2), 2 text drift (fixed in round 3),
    // 3 missing interaction (still open after round 3: why the example stops at 94%)
    const fixedIn = [2, 3, 0];
    marks.forEach((m, i) => {
      const o = snap(win(p, 0.805 + i * 0.012, 0.82 + i * 0.012));
      css(m, 'opacity', o.toFixed(3));
      flag(m, 'is-fixed', fixedIn[i] > 0 && round >= fixedIn[i]);
    });
    diffs.forEach((d, i) => {
      const fixed = fixedIn[i] > 0 && round >= fixedIn[i];
      flag(d, 'is-fixed', fixed);
      css(d, 'opacity', snap(win(p, 0.805 + i * 0.012, 0.82 + i * 0.012)).toFixed(3));
      text(d.querySelector('[data-status]'), fixed ? `Fixed · round ${fixedIn[i]}` : 'Open');
    });
  }

  // Warm-up: draw each layer once, almost invisible, and decode its pictures, so the first time it shows
  // while scrolling there is no stall (first layout, text painting, picture decoding).
  let realP = null;
  async function warm() {
    if (realP !== null && realP > 0.3) return; // the reader is already past the start: nothing to hide behind
    const imgs = [...view.querySelectorAll('img')];
    await Promise.all(imgs.map((img) => { img.loading = 'eager'; return img.decode ? img.decode().catch(() => {}) : null; }));
    for (const p of [0.45, 0.58, 0.67, 0.72, 0.82, 0.88, 0.97]) {
      if (realP !== null && realP > 0.3) break;
      apply(p);
      for (const el of Object.values(L)) { if (el.dataset.on === 'true') el.style.opacity = '0.001'; }
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    for (const el of Object.values(L)) { el._sx = {}; el.dataset.on = ''; }
    apply(realP === null ? 0 : realP);
  }
  const applyReal = (p) => { realP = p; apply(p); };

  measure();
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(view);
  document.fonts?.ready.then(measure);
  return { apply: applyReal, measure, warm };
}

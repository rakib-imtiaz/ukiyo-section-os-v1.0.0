// Manasites landing page: motion. Plan: _deliverables/2026-11-26_manasites-brand/MOTION-PLAN.md.
// Every motion is one of the product's four verbs: scan (measure), cut (section), place (rebuild),
// register (match). Timed sequences play once. CSS keyframes hold the timing (delays from --t); this file
// only starts them (IntersectionObserver), draws the hero's alignment lines, and runs the number readouts.
// Without html.motion (reduced motion, ?motion=off, or a late start) the page shows every end state at once.
(() => {
  const root = document.documentElement;
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const NS = 'http://www.w3.org/2000/svg';
  const api = window.Manasites || {};
  const hasIO = 'IntersectionObserver' in window;

  // Started more than ~3 s after navigation (slow network or CPU): the CSS failsafe has already shown
  // everything, so don't hide it again to replay it. Treat it as "motion off".
  if (root.classList.contains('motion') && (performance.now() > 2900 || !hasIO)) root.classList.remove('motion');
  const motion = root.classList.contains('motion');
  if (motion) root.classList.add('motion-ready');

  const once = (targets, options, run) => {
    if (!targets.length) return;
    if (!hasIO) { targets.forEach(run); return; }
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) { io.unobserve(entry.target); run(entry.target); }
    }, options);
    targets.forEach((target) => io.observe(target));
  };

  // ---------- Hero bench: alignment lines, pairing, calibration sequence ----------
  const bench = $('[data-bench]');
  if (bench) {
    const grid = $('[data-bench-grid]', bench);
    const page = $('[data-bench-page]', bench);
    const spine = $('.bench__spine', bench);
    const svg = $('[data-wires]', bench);
    const markers = $$('.bench__marker', bench);
    const rows = $$('.row', bench);
    let paths = [];

    // Position of an element inside the grid, from layout offsets (not affected by running transforms).
    const offset = (el) => { let x = 0; let y = 0; for (let n = el; n && n !== grid; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return { x, y }; };

    // Elbow lines (across, down or up, across) from each marker to its section row. Redrawn on resize;
    // existing paths keep their element so a running draw animation isn't restarted.
    const drawWires = () => {
      if (!svg || getComputedStyle(svg).display === 'none') return;
      svg.setAttribute('viewBox', `0 0 ${grid.offsetWidth} ${grid.offsetHeight}`);
      const sp = offset(spine);
      const x0 = sp.x + spine.offsetWidth;
      markers.forEach((marker, i) => {
        const row = rows[i];
        if (!row) return;
        const y0 = sp.y + marker.offsetTop;
        const r = offset(row);
        const x1 = r.x - 2;
        const y1 = r.y + 16;
        const xm = x0 + 5 + (i * Math.max(3, (x1 - x0 - 12) / 5));
        const d = `M${x0.toFixed(1)} ${y0.toFixed(1)}H${xm.toFixed(1)}V${y1.toFixed(1)}H${x1.toFixed(1)}`;
        let path = paths[i];
        if (!path) {
          path = document.createElementNS(NS, 'path');
          path.setAttribute('pathLength', '1');
          path.style.setProperty('--i', String(i));
          path.dataset.pair = String(i);
          svg.append(path);
          paths[i] = path;
        }
        path.setAttribute('d', d);
      });
    };
    drawWires();
    if ('ResizeObserver' in window) new ResizeObserver(drawWires).observe(grid);
    document.fonts?.ready.then(drawWires);
    $('img', page)?.addEventListener('load', drawWires);

    // Pairing: point at a part, a marker or a row and its partners light up. Tap toggles on touch.
    let hot = null;
    const setHot = (index) => {
      hot = index;
      for (const el of $$('[data-pair]', bench)) el.classList.toggle('is-hot', index != null && Number(el.dataset.pair) === index);
    };
    for (const el of $$('.bench__parts li, .bench__marker, .bench__strip span, .row', bench)) {
      const index = Number(el.dataset.pair);
      el.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') setHot(index); });
      el.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') setHot(null); });
      el.addEventListener('click', () => setHot(hot === index ? null : index));
    }

    if (motion) {
      const scan = $('[data-scan]', bench);
      const scanOut = $('[data-scan-y]', bench);
      const reading = $('.reading', bench);
      const ruler = $('.ruler--hero', bench);
      const replay = $('[data-replay]', bench);
      const value = Number(ruler?.dataset.value || 94);
      const resetRuler = () => { if (!ruler) return; ruler.style.setProperty('--v', '0'); ruler.classList.remove('is-hit'); const out = $(ruler.dataset.readout || '.x'); if (out) out.textContent = '0'; };
      resetRuler();

      // The scan line's readout shows its y position on the 1200 x 1180 px demo page.
      let scanning = 0;
      const readScan = () => {
        try {
          const y = new DOMMatrixReadOnly(getComputedStyle(scan).transform).m42;
          scanOut.textContent = `${Math.round(Math.max(0, Math.min(1, y / (scan.offsetHeight || 1))) * 1180)} px`;
        } catch { /* leave the last value */ }
        scanning = requestAnimationFrame(readScan);
      };
      scan?.addEventListener('animationstart', () => { cancelAnimationFrame(scanning); scanning = requestAnimationFrame(readScan); });
      scan?.addEventListener('animationend', () => { cancelAnimationFrame(scanning); scanning = 0; });

      // The ruler fills when the reading appears (its CSS animation starts at --t = 2700 ms).
      reading?.addEventListener('animationstart', () => api.setRuler?.(ruler, value, { from: 0, duration: 1200 }));
      // The draft tag is the last step; then the Replay button appears.
      $('.editor__bar .tag', bench)?.addEventListener('animationend', () => { if (replay) replay.hidden = false; });

      const start = () => { drawWires(); bench.classList.add('is-in'); };
      once([bench], { threshold: 0.4 }, () => setTimeout(start, 300));
      replay?.addEventListener('click', () => {
        replay.hidden = true;
        bench.classList.remove('is-in');
        resetRuler();
        void bench.offsetWidth;
        bench.classList.add('is-in');
      });
    }
  }

  if (!motion) return;

  // ---------- Section heads and cards: place once ----------
  once($$('[data-reveal]'), { rootMargin: '0px 0px -8% 0px', threshold: 0.06 }, (el) => el.classList.add('is-in'));

  // ---------- Section 04 panels: each plays its step once ----------
  once($$('.proc__panel'), { threshold: 0.35 }, (el) => el.classList.add('is-in'));

  // ---------- Rulers that fill on first view (section 04 Match, the compare score) ----------
  const autoRulers = $$('[data-ruler][data-auto="enter"]');
  for (const ruler of autoRulers) {
    ruler.style.setProperty('--v', '0');
    for (const out of [ruler.dataset.readout && $(ruler.dataset.readout), ...$$('[data-reading]', ruler)]) if (out) out.textContent = '0';
  }
  once(autoRulers, { threshold: 0.5 }, (ruler) => {
    if (ruler.dataset.done) return;
    api.setRuler?.(ruler, Number(ruler.dataset.value || 0), { from: 0, duration: 1200 });
  });

  // ---------- Number tickers: counts tick up once (final value stays in the HTML for readers) ----------
  const counts = $$('[data-count]');
  const tickers = counts.map((el) => {
    const final = Number(el.dataset.count);
    const shown = document.createElement('span');
    shown.setAttribute('aria-hidden', 'true');
    shown.textContent = '0';
    const real = document.createElement('span');
    real.className = 'sr';
    real.textContent = el.textContent;
    el.replaceChildren(shown, real);
    return { el, shown, final };
  });
  once(counts, { threshold: 0.5 }, (el) => {
    const t = tickers.find((item) => item.el === el);
    const duration = Math.max(600, Math.min(1400, 300 + 12 * t.final * 10));
    const t0 = performance.now();
    const frame = (now) => {
      const p = Math.min(1, (now - t0) / duration);
      t.shown.textContent = String(Math.round(t.final * (1 - (1 - p) ** 3)));
      if (p < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });

  // ---------- Final call to action: the big mark assembles once ----------
  once($$('[data-final]'), { threshold: 0.35 }, (el) => el.classList.add('is-in'));
})();

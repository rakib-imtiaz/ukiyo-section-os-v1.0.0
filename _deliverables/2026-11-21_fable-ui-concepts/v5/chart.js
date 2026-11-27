// v5 "Stringline": the build strings. Data model, colours, the sparkstring, the 2D stringline chart (SVG),
// and the HTML labels that sit over the 2D chart and over the 3D climb (scene.js).
import { S, D, build, isRunning, esc } from '../shared/core.js';
import { makeScene } from './scene.js';

const HUES = { light: ['#0B7A5B', '#D9531E', '#2B59C3', '#8A3FC0', '#B0125B', '#6B7A00'], dark: ['#3FCF9E', '#FF8A4C', '#7FA2FF', '#C08BFF', '#FF6FA8', '#C6D94A'] };
const PAPER = { light: { ground: '#EFECE4', field: '#FAF8F2', ink: '#1A1A1A' }, dark: { ground: '#101214', field: '#171A1E', ink: '#EDEDE8' } };
export const PARTS = ['Sections', 'Words', 'Buttons'];               // the three parts of a match: presence, text, interaction
const slots = new Map();
/** Each build keeps one colour everywhere. It is given out in the order the builds first appear. */
export const hueIx = (id) => { if (!slots.has(id)) slots.set(id, slots.size); return slots.get(id) % 6; };
export const bc = (id) => `--bc:var(--b${hueIx(id)})`;
const palette = () => { const k = S.dark ? 'dark' : 'light'; return { ...PAPER[k], hues: HUES[k], dark: S.dark }; };

/** One build as a string: a point per check, where it ends in time, and how it ended. */
export function seriesOf(b) {
  const h = b.history, last = h[h.length - 1], s = b.status;
  const state = isRunning(b) ? 'running' : s === 'converged' || (s === 'checked' && b.last_score >= b.score_threshold) ? 'done' : ['paused', 'blocked', 'queued', 'draft'].includes(s) ? 'paused' : 'stopped';
  return { id: b.id, name: b.name, hue: hueIx(b.id), state, goal: b.score_threshold * 100, endX: Math.max(b.totalMin || 0, last ? last.min : 0), pct: last ? Math.round(last.score * 100) + '%' : '—',
    pts: h.map((p) => ({ x: p.min, y: p.score * 100, r: p.iter, issues: p.issues, sub: p.sub.map((v) => v * 100) })) };
}
function modelOf(view) {
  let series = [];
  if (view.mode === 'one') {
    const b = build(view.id); if (!b) return null;
    const m = seriesOf(b), lastP = m.pts[m.pts.length - 1];
    // the match is the wide ribbon at the back; its three parts are thin strings in front, so none hides another
    series = [{ ...m, z: 0, w: 0.9 }, ...PARTS.map((name, k) => ({ id: `${m.id}.${k}`, name, hue: m.hue, part: k + 1, state: m.state, goal: m.goal, endX: m.endX, z: 0.9 + k * 0.46, w: 0.2,
      pct: lastP ? Math.round(lastP.sub[k]) + '%' : '—', pts: m.pts.map((p) => ({ x: p.x, y: p.sub[k], r: p.r })) }))];
  } else if (view.mode === 'all') series = S.builds.map((b, i) => ({ ...seriesOf(b), z: -i, w: 0.5 }));
  const n = series.length, maxX = Math.max(0, ...series.map((s) => s.endX)), low = Math.min(100, ...series.flatMap((s) => s.pts.map((p) => p.y)));
  const short = n > 0 && maxX <= 32;                                   // a young build: 5-minute lines; else 15-minute lines
  const xMax = !n ? 120 : short ? Math.max(15, Math.ceil((maxX * 1.25 + 1) / 5) * 5) : Math.ceil((maxX * (view.mode === 'one' ? 1.3 : 1.12) + 1) / 15) * 15;
  return { mode: view.mode, series, goal: n ? series[0].goal : 92, xMax, yMin: Math.min(40, Math.floor((low - 3) / 10) * 10), step: short ? 5 : 15,
    zFront: n ? Math.max(...series.map((s) => s.z + s.w / 2)) + 0.32 : 0.57, zBack: (n ? Math.min(...series.map((s) => s.z - s.w / 2)) : -3.25) - 0.32, lanes: view.mode === 'all' ? series.slice(1).map((s) => s.z + 0.5) : [] };
}

// ---------- 2D drawing ----------
const f1 = (n) => n.toFixed(1);
const glyph = (state) => (state === 'running' ? '<circle class="mk" r="5.5"/>'
  : state === 'done' ? '<circle class="mk" r="8"/><path class="mk-t" d="M-3.7 .3L-1.1 3L3.9 -2.8"/>'
  : state === 'stopped' ? '<rect class="mk" x="-6" y="-6" width="12" height="12"/>'
  : '<rect class="mk" x="-6.2" y="-7" width="4.6" height="14"/><rect class="mk" x="1.6" y="-7" width="4.6" height="14"/>');
/** One string: dashed along the bottom until the first check, solid between checks, and an end mark that tells the state. */
function string2d(s, at, yMin, k = 1) {
  const P = s.pts.map((p) => at(p.x, p.y)), o0 = at(0, yMin), lastP = P[P.length - 1], e = at(s.endX, s.pts.length ? s.pts[s.pts.length - 1].y : yMin);
  let o = `<g class="str${s.part ? ' thin' : ''}" style="color:var(--b${s.hue})">`;
  if (!s.part) o += `<path class="pre" d="M${f1(o0.x)} ${f1(o0.y)}H${f1(lastP ? P[0].x : e.x)}"/>`;
  if (lastP) {
    const grows = s.state === 'running' || s.part;
    if (!s.part) o += `<path class="rise" d="M${f1(P[0].x)} ${f1(o0.y)}V${f1(P[0].y)}"/>`;
    o += `<path class="line" d="M${P.map((p) => `${f1(p.x)} ${f1(p.y)}`).join('L')}${grows ? `L${f1(e.x)} ${f1(e.y)}` : ''}"/>`;
    if (!grows && e.x > lastP.x + 2) o += `<path class="tail" d="M${f1(lastP.x)} ${f1(e.y)}H${f1(e.x)}"/>`;
    if (!s.part) o += P.map((p) => `<circle class="pt" cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(3.4 * k)}"/>`).join('');
  }
  if (!s.part) o += `<g transform="translate(${f1(e.x)} ${f1(e.y)}) scale(${k})">${glyph(s.state)}</g>`;
  return o + '</g>';
}
/** The sparkstring: one string, no axes. Its own time scale; the fine line is the goal. */
export function spark(b, w = 120, h = 32) {
  const s = seriesOf(b), xM = Math.max(s.endX, 1), at = (m, p) => ({ x: 6 + (m / xM) * (w - 18), y: h - 6 - ((Math.min(100, Math.max(40, p)) - 40) / 60) * (h - 12) });
  const said = s.pts.length ? `Match by round: ${s.pts.map((p) => Math.round(p.y) + '%').join(', ')}` : 'Not checked yet';
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${said}"><path class="sg" d="M0 ${f1(at(0, s.goal).y)}H${w}"/>${string2d(s, at, 40, 0.62)}</svg>`;
}
function make2d(host, svg) {
  let M = null, w = 1, h = 1;
  const pad = { l: 52, r: 26, t: 26, b: 44 };
  const eng = {
    onDraw: null, setCam() {}, now() {}, theme() {},
    at: (min, pct) => ({ x: pad.l + (min / M.xMax) * (w - pad.l - pad.r), y: pad.t + (1 - (pct - M.yMin) / (100 - M.yMin)) * (h - pad.t - pad.b) }),
    setData(m) { M = m; draw(); },
  };
  function draw() {
    if (!M || !host.clientWidth) return;
    w = host.clientWidth; h = host.clientHeight;
    const { xMax, yMin, goal, step } = M, a = eng.at(0, yMin), b = eng.at(xMax, 100), yg = eng.at(0, goal).y;
    let o = `<defs><pattern id="hatch2d" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path class="hl" d="M.5 0V7"/></pattern></defs><rect x="${a.x}" y="${b.y}" width="${b.x - a.x}" height="${yg - b.y}" fill="url(#hatch2d)"/>`;
    for (let m = 0; m <= xMax; m += step) o += `<path class="g" d="M${f1(eng.at(m, yMin).x)} ${b.y}V${a.y + 5}"/>`;
    for (let p = yMin + 10; p <= 100; p += 10) o += `<path class="g" d="M${a.x - 5} ${f1(eng.at(0, p).y)}H${b.x}"/>`;
    o += `<path class="goal" d="M${a.x} ${f1(yg)}H${b.x}"/><path class="base" d="M${a.x} ${a.y}H${b.x}"/>`;
    for (const s of [...M.series].reverse()) o += string2d(s, eng.at, yMin);
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.innerHTML = o;
    if (eng.onDraw) eng.onDraw();
  }
  new ResizeObserver(draw).observe(host);
  return eng;
}

// ---------- the chart on screen: 3D when WebGL works, else 2D; labels in HTML over either ----------
// The chart never leaves the page: while no screen shows it, it rests in the "park" box. (shared/stage.js reads only the
// first entry of an IntersectionObserver batch, so a canvas that is taken out and put back can be left paused for good.)
export function makeClimb(park) {
  const host = document.createElement('div');
  host.className = 'climb';
  host.innerHTML = '<div class="climb-gl"></div><svg class="climb-2d" aria-hidden="true"></svg><div class="climb-ov"></div><div class="cl-tip" hidden></div><ul class="sr"></ul>';
  const [glBox, svg, ov, tip, said] = host.children;
  park.appendChild(host);
  const gl = new URLSearchParams(location.search).has('no3d') ? null : makeScene(glBox, palette), flat = make2d(host, svg);
  let view = null, key = '', M = null, sig = '', eng = null, items = [], cam = 'tilted';

  const table = (rows) => `<table><tr><th></th><th>Match</th><th>Differences</th>${PARTS.map((p) => `<th>${p}</th>`).join('')}</tr>${rows.map((p) => `<tr><th>Round ${p.r}</th><td>${Math.round(p.y)}%</td><td>${p.issues}</td>${p.sub.map((v) => `<td>${Math.round(v)}%</td>`).join('')}</tr>`).join('')}</table>`;
  function labels() {
    const held = ov.contains(document.activeElement) ? document.activeElement.dataset.fk : null;
    ov.textContent = ''; items = []; tip.hidden = true;
    const add = (tag, cls, html, x, y, z, o = {}) => {
      const el = document.createElement(tag); el.className = 'cl ' + cls; el.innerHTML = html;
      for (const [k, v] of Object.entries(o.attr || {})) el.setAttribute(k, v);
      ov.appendChild(el); const it = { el, x, y, z, ax: 0, ay: 0.5, dx: 0, dy: 0, w: 0, h: 0, ...o }; el._it = it; items.push(it); return it;
    };
    const { xMax, yMin, goal, step } = M;
    for (let p = yMin; p <= 100; p += 10) add('span', 'cl-ax', p === 100 ? '100%' : String(p), 0, p, 'back', { ax: 1, dx: -9 });
    for (let m = 0; m <= xMax; m += step) add('span', 'cl-ax', String(m), m, yMin, 'front', { ax: 0.5, ay: 0, dy: 8 });
    add('span', 'cl-ax cl-axt', 'min into the build', 0, yMin, 'front', { ax: 0, ay: 0, dx: -4, dy: 24 });
    add('span', 'cl-goal', `Goal ${Math.round(goal)}%`, 0, goal, 'back', { ax: 0, ay: 1, dx: 7, dy: -5 });
    const lines = [];
    for (const s of M.series) {
      const lastP = s.pts[s.pts.length - 1], ey = lastP ? lastP.y : yMin, b = build(s.id), style = `--bc:var(--b${s.hue})`;
      if (s.part) { add('span', 'cl-part', `${s.name} <b>${s.pct}</b>`, s.endX, ey, s.z, { dx: 10, flip: true, nudge: 1 }); continue; }
      const status = b ? D.STATUS[b.status].label : '', info = `<p><b>${esc(s.name)}</b> · ${esc(status)}</p>${s.pts.length ? table(s.pts) : '<p>Not checked yet</p>'}`;
      lines.push(`<li>${esc(s.name)}: ${esc(status)}. ${s.pts.length ? s.pts.map((p) => `Round ${p.r} at ${p.x} min: ${Math.round(p.y)}% match, ${p.issues} differences (${PARTS.map((n, k) => `${n.toLowerCase()} ${Math.round(p.sub[k])}%`).join(', ')}).`).join(' ') : 'Not checked yet.'} Goal ${Math.round(s.goal)}%.</li>`);
      if (s.state === 'running') add('span', 'cl-pulse', '<i></i>', s.endX, ey, s.z, { ax: 0.5, attr: { style } });
      const inner = `<i class="chip"></i><b>${M.mode === 'one' ? 'Match' : esc(s.name)}</b><span>${s.pct}</span>`;
      if (M.mode === 'all') add('button', 'cl-name', inner, s.endX, ey, s.z, { dx: 15, flip: true, nudge: 1, tip: info, attr: { type: 'button', 'data-act': 'open', 'data-arg': s.id, 'data-fk': 'cl-' + s.id, style, 'aria-label': `${s.name}, ${status}, ${s.pct} match. Open this build.` } });
      else add('span', 'cl-name', inner, s.endX, ey, s.z, { dx: 15, flip: true, nudge: 1, tip: info, attr: { style } });
      for (const p of s.pts) {
        add('span', 'cl-pt', '', p.x, p.y, s.z, { ax: 0.5, tip: table([p]) });
        if (M.mode === 'one') add('span', 'cl-r', `R${p.r} <b>${Math.round(p.y)}%</b>`, p.x, p.y, s.z, { ax: 0.5, ay: 1, dy: -11, nudge: 2 });
      }
    }
    items.sort((a, b) => (a.nudge || 0) - (b.nudge || 0));
    said.innerHTML = lines.join('');
    if (held) ov.querySelector(`[data-fk="${held}"]`)?.focus({ preventScroll: true });
  }
  function layout() {
    if (!M || !eng || !host.isConnected || !host.clientWidth) return;
    const W = host.clientWidth, placed = [];
    for (const it of items) {
      if (!it.w) { it.w = it.el.offsetWidth; it.h = it.el.offsetHeight; }
      const p = eng.at(it.x, it.y, it.z);
      let x = p.x + it.dx - it.ax * it.w, y = p.y + it.dy - it.ay * it.h;
      if (it.flip && x + it.w > W - 4) { x = p.x - it.dx - it.w; y -= it.h * 0.8; }          // no room on the right: sit up and to the left
      if (it.nudge) {                                                                        // labels never sit on top of each other
        x = Math.max(2, Math.min(W - it.w - 2, x));
        for (let n = 0; n < 8; n++) {
          const hit = placed.find((q) => x < q.x + q.w + 4 && x + it.w + 4 > q.x && y < q.y + q.h + 2 && y + it.h + 2 > q.y);
          if (!hit) break;
          y = y + it.h / 2 < hit.y + hit.h / 2 ? hit.y - it.h - 3 : hit.y + hit.h + 3;
        }
        placed.push({ x, y, w: it.w, h: it.h });
      }
      it.el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    }
  }
  // hover or focus on a string or a check shows its rounds
  const showTip = (e) => {
    const it = e.target.closest ? e.target.closest('.cl')?._it : null;
    if (!it || !it.tip) { tip.hidden = true; return; }
    tip.innerHTML = it.tip; tip.hidden = false;
    const r = it.el.getBoundingClientRect(), h0 = host.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    const x = Math.max(4, Math.min(h0.width - tw - 4, r.left - h0.left));                 // under the label, or over it when there is no room below
    let y = r.bottom - h0.top + 6; if (y + th > h0.height - 4) y = r.top - h0.top - th - 6;
    tip.style.transform = `translate(${Math.round(x)}px,${Math.round(Math.max(4, y))}px)`;
  };
  ov.addEventListener('pointerover', showTip); ov.addEventListener('focusin', showTip);
  ov.addEventListener('pointerout', () => (tip.hidden = true)); ov.addEventListener('focusout', () => (tip.hidden = true));
  if (document.fonts) document.fonts.ready.then(() => { items.forEach((it) => (it.w = 0)); layout(); });

  function sync(animate = true) {
    if (!view || host.parentNode === park) return;
    const m = modelOf(view); if (!m) return;
    const next = JSON.stringify([key, S.dark, m.xMax, m.yMin, m.series.map((s) => [s.id, s.state, s.endX, s.pct, s.pts.map((p) => [p.x, Math.round(p.y * 10)])])]);
    if (next === sig) return;
    sig = next; M = m;
    const want = gl && m.mode !== 'empty' ? gl : flat;
    if (want !== eng) { eng = want; eng.onDraw = layout; host.dataset.eng = eng === gl ? '3d' : '2d'; animate = false; }
    labels(); eng.setData(m, animate); layout();
  }
  return {
    host, has3d: !!gl, sync,
    park() { if (host.parentNode !== park) park.appendChild(host); },
    get cam() { return cam; },
    /** Show all builds ({mode:'all'}), one build ({mode:'one', id}) or the empty chart ({mode:'empty'}). */
    show(v, moved) {
      const k = `${v.mode}:${v.id || ''}`;
      if (k !== key) { view = v; key = k; sig = ''; sync(false); } else sync(true);
      if (moved && eng) eng.now();
    },
    theme() { if (gl) gl.theme(); sig = ''; sync(false); },
    setCam(name) { cam = name; if (gl) gl.setCam(name); },
  };
}

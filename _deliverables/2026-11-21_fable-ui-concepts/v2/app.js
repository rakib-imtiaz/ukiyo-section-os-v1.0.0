// V2 "Mainline": every build runs one line, drawn like a railway signalling panel.
import { S, D, on, start, build, isRunning, totals, esc, pct, host } from '../shared/core.js';
import * as VM from '../shared/vm.js';
import * as B from '../shared/blocks.js';
import { thumb } from '../shared/pics.js';
import '../shared/game.js';
import { makeYard, placeOf, signalOf } from './scene.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $('#app'), over = $('#over'), toastHost = $('#toasts');
const splashHost = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'splash' }));
const TONE = { progress: 'work', success: 'clear', ok: 'clear', warning: 'caution', danger: 'stop', info: 'work', neutral: 'off' };
const lamp = (sig, blink) => `<i class="lamp" data-sig="${sig}"${blink ? ' data-blink' : ''} aria-hidden="true"></i>`;
const state = (b, label) => `<span class="state" data-sig="${signalOf(b)}">${lamp(signalOf(b), isRunning(b))}${esc(label || D.STATUS[b.status].label)}</span>`;
const bound = (html, id) => html.replace('style="', `data-bind-var="--v=${id}.writtenF" style="`);

// ---------- the board: one lane per build (SVG) ----------
const FX = { web: 0.05, prep: 0.165, build: 0.28, l0: 0.385, l1: 0.685, done: 0.825, store: 0.95 };
const NAMES = [['web', 'Website'], ['prep', 'Prepare'], ['build', 'Build'], ['done', 'Done'], ['store', 'Store']];
const SZ = {
  mini: { h: 38, yM: 19, r: 10, tw: 3, ww: 6, wh: 7, wg: 1.5, lamp: 3.4, dot: 1.3, gap: 8, pad: 5, fs: 9 },
  row: { h: 72, yM: 41, r: 17, tw: 5, ww: 10, wh: 11, wg: 2, lamp: 5, dot: 2.1, gap: 11, pad: 9, fs: 10.5, plat: [26, 4], laps: 1 },
  big: { h: 172, yM: 98, r: 44, tw: 5, ww: 17, wh: 15, wg: 3, lamp: 7, dot: 2.5, gap: 13, pad: 12, fs: 11.5, plat: [58, 6], laps: 1, names: 1 },
};
const f1 = (n) => +n.toFixed(1);
/** Points one pixel apart along the route from the train's head to DONE. */
function routePts(place, hx, X, yT, yM, yB, r) {
  const P = [], PI = Math.PI;
  const line = (x1, y1, x2, y2) => { const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1))); for (let i = 1; i <= n; i++) P.push([x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n]); };
  const arc = (cx, a1, a2) => { const n = Math.max(2, Math.round(Math.abs(a2 - a1) * r)); for (let i = 1; i <= n; i++) { const a = a1 + ((a2 - a1) * i) / n; P.push([cx + Math.cos(a) * r, yM + Math.sin(a) * r]); } };
  if (place === 'check') line(hx, yT, X.l1 - r, yT);
  else {
    if (place === 'fix') { line(hx, yB, X.l0 + r, yB); arc(X.l0 + r, PI / 2, PI); } else line(hx, yM, X.l0, yM);
    arc(X.l0 + r, PI, 1.5 * PI); line(X.l0 + r, yT, X.l1 - r, yT);
  }
  arc(X.l1 - r, -PI / 2, 0); line(X.l1, yM, X.done, yM);
  return P;
}
/** One lane. `b` may be null: an empty line with only WEBSITE and STORE lit (first run). */
function laneSVG(b, w, size) {
  const z = SZ[size] || SZ.row, X = {}; for (const k in FX) X[k] = Math.round(FX[k] * w);
  const { yM, r, tw } = z, yT = yM - r, yB = yM + r, mid = (X.l0 + X.l1) / 2, big = size === 'big';
  const txt = (x, y, s, cls) => `<text x="${f1(x)}" y="${f1(y)}" class="${cls}" text-anchor="middle">${s}</text>`;
  let o = `<g class="trk" fill="none" stroke-width="${tw}"><path d="M${z.pad} ${yM}H${X.l0}M${X.l1} ${yM}H${w - z.pad}M${z.pad} ${yM - tw * 1.5}v${tw * 3}M${w - z.pad} ${yM - tw * 1.5}v${tw * 3}"/><rect x="${X.l0}" y="${yT}" width="${X.l1 - X.l0}" height="${2 * r}" rx="${r}"/></g>`;
  if (z.plat) {
    const [pw, ph] = z.plat, off = tw / 2 + 2, pl = (x, y) => `<rect class="plat" x="${f1(x - pw / 2)}" y="${f1(y)}" width="${pw}" height="${ph}"/>`;
    for (const [k, name] of NAMES) { o += pl(X[k], yM + off); if (z.names) o += txt(X[k], yM + off + ph + 17, name.toUpperCase(), 'stn'); }
    if (z.names) o += pl(mid, yT + off) + pl(mid, yB - off - ph) + txt(mid, yT + off + ph + 17, 'CHECK', 'stn') + txt(mid, yB - off - ph - 9, 'FIX', 'stn');
  } else for (const [k] of NAMES) o += `<path class="tick" d="M${X[k]} ${yM}v${tw + 3}"/>`;
  if (big) o += `<path class="arrow" d="M${X.l0 + r} ${yT + 12}l5 4l-5 4M${X.l1 - r} ${yB - 20}l-5 4l5 4"/>`;
  if (!b) return o + `<circle class="lamp" data-sig="clear" cx="${X.web}" cy="${yM - tw / 2 - z.lamp - 5}" r="${z.lamp}"/><circle class="lamp" data-sig="clear" cx="${X.store}" cy="${yM - tw / 2 - z.lamp - 5}" r="${z.lamp}"/>`;

  const place = placeOf(b), sig = signalOf(b), run = isRunning(b), n = b.pages.length;
  o += txt(mid, yM + z.fs * 0.36, size === 'mini' ? `${b.iteration}/${b.max_iterations}` : `${big ? 'ROUND ' : ''}${b.iteration} ${big ? 'OF' : 'of'} ${b.max_iterations}`, 'lapc');
  if (z.laps) {                                   // one tick per round on the CHECK branch, with its score
    const xs = X.l0 + r, len = X.l1 - X.l0 - 2 * r, m = Math.max(b.max_iterations, b.history.length), t0 = yT - tw / 2 - 3, wide = len / m > 58;
    for (let i = 0; i < m; i++) {
      const x = xs + ((i + 0.5) * len) / m, h = b.history[i];
      o += `<path class="lap${h ? '' : ' todo'}" d="M${f1(x)} ${t0}v-${h ? 6 : 4}"/>`;
      if (h) o += txt(x, t0 - 10, big ? (wide ? `R${h.iter} ${Math.round(h.score * 100)}%` : `${Math.round(h.score * 100)}%`) : Math.round(h.score * 100), 'lapn' + (h.score >= b.score_threshold ? ' ok' : ''));
    }
  }
  const pitch = z.ww + z.wg, len = n * pitch - z.wg;
  let [cx, cy, dir] = { web: [X.web, yM, 1], prep: [X.prep, yM, 1], build: [X.build, yM, 1], check: [mid, yT, 1], fix: [mid, yB, -1], exit: [(X.l1 + X.done) / 2, yM, 1], store: [X.store, yM, 1] }[place];
  cx = Math.max(z.pad + len / 2 + 3, Math.min(w - z.pad - len / 2 - 3, cx));
  const head = cx + (dir * len) / 2;
  if (run) { const P = routePts(place, head + dir * 3, X, yT, yM, yB, r); for (let i = z.gap; i < P.length - 2; i += z.gap) o += `<circle class="rl" cx="${f1(P[i][0])}" cy="${f1(P[i][1])}" r="${z.dot}"/>`; }
  o += `<rect class="berth" x="${f1(cx - len / 2 - 2)}" y="${f1(cy - z.wh / 2 - 1)}" width="${f1(len + 4)}" height="${z.wh + 2}"/>`;
  b.pages.forEach((p, i) => { const x = dir > 0 ? head - (i + 1) * pitch + z.wg : head + i * pitch; o += `<rect class="wg${p.built >= p.planned ? ' on' : ''}" x="${f1(x)}" y="${f1(cy - z.wh / 2)}" width="${z.ww}" height="${z.wh}" rx="1"/>`; });
  const side = place === 'check' ? 1 : -1, sx = Math.max(z.lamp + 2, Math.min(w - z.lamp - 2, head + dir * (z.lamp + 4))), sy = cy + side * (tw / 2 + z.lamp + 5);
  o += `<path class="post" d="M${f1(sx)} ${f1(cy + (side * tw) / 2)}V${f1(sy)}"/><circle class="lamp" data-sig="${sig}"${run ? ' data-blink' : ''} cx="${f1(sx)}" cy="${f1(sy)}" r="${z.lamp}"/>`;
  return o;
}
const laneLabel = (b) => `${b.name}: ${D.STATUS[b.status].label}, ${b.iteration ? `round ${b.iteration} of ${b.max_iterations}, match ${pct(b.last_score)}` : 'not checked yet'}`;
const laneSig = (b) => (b ? b.status + b.iteration + b.max_iterations + b.history.length + b.pages.map((p) => +(p.built >= p.planned)).join('') : '-');
function fillLanes(onlyChanged) {
  for (const el of $$('[data-lane]')) {
    const b = build(el.dataset.lane) || null, w = el.clientWidth, size = el.dataset.size || 'row', sig = w + laneSig(b);
    if (w < 60 || (onlyChanged && el.dataset.sig === sig)) continue;
    el.dataset.sig = sig;
    el.innerHTML = `<svg class="lane" data-size="${size}" width="${w}" height="${SZ[size].h}" viewBox="0 0 ${w} ${SZ[size].h}" role="img" aria-label="${esc(b ? laneLabel(b) : 'An empty line from your website to your Shopify store')}">${laneSVG(b, w, size)}</svg>`;
  }
}
const lanehold = (id, size) => `<div class="lanehold" data-lane="${id}" data-size="${size}"></div>`;
const stnHead = `<div class="stnh" aria-hidden="true">${[...NAMES.slice(0, 3), ['loop', 'Check<br>Fix'], ...NAMES.slice(3)].map(([k, n]) => `<span style="left:${((k === 'loop' ? (FX.l0 + FX.l1) / 2 : FX[k]) * 100).toFixed(1)}%">${n}</span>`).join('')}</div>`;
/** A small step chart of the match scores, round by round, with the goal line. */
function stepChart(hist, goal, w, h, nums) {
  if (!hist.length) return '';
  const lo = 0.4, bot = nums ? 17 : 4, y = (s) => f1(h - bot - ((Math.max(lo, s) - lo) / (1 - lo)) * (h - bot - 5)), dx = (w - 6) / hist.length;
  let d = '', t = '';
  hist.forEach((r, i) => { const x = 3 + i * dx; d += `${i ? 'V' + y(r.score) : `M${f1(x)} ${y(r.score)}`}H${f1(x + dx)}`; if (nums) t += `<text x="${f1(x + dx / 2)}" y="${y(r.score) + 14}" text-anchor="middle">${Math.round(r.score * 100)}</text>`; });
  return `<svg class="stepc" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Match by round: ${hist.map((r) => pct(r.score)).join(', ')}. Goal ${pct(goal)}."><path class="goal" d="M0 ${y(goal)}H${w}"/><path class="st" d="${d}"/>${t}</svg>`;
}

// ---------- the yard model (3D): one persistent canvas, moved into the screen that shows it ----------
let pinned = -1, lastOpen = null;
const yard = makeYard({ labels: VM.home().journey.labels, onPick: (i) => { if (i < 0 && pinned >= 0) yard.pick(pinned); readWagon(i); } });
function readWagon(i) {
  if (i < 0) i = pinned;
  const b = build(S.open), p = b && b.pages[i], out = $('#wread');
  $$('[data-wagon]').forEach((el) => el.classList.toggle('on', +el.dataset.wagon === i));
  if (out) out.textContent = p ? `${p.name} · ${p.route} · ${p.built} of ${p.planned} sections written${p.built < p.planned ? ` · next: ${p.sections[p.built]}` : ''}` : '';
}
function mountYard() {
  const slot = $('[data-yard]'); if (!slot) return yard.host.remove();
  if (!yard.ok) { slot.classList.add('nogl'); slot.innerHTML = lanehold(slot.dataset.yard, 'big'); return; }
  slot.appendChild(yard.host); yard.show(slot.dataset.yard, slot.dataset.mode); yard.pick(slot.dataset.mode === 'detail' ? pinned : -1);
}
const wagonOf = (e) => { const w = e.target.closest && e.target.closest('[data-wagon]'); return w ? +w.dataset.wagon : -1; };
for (const ev of ['pointerover', 'focusin']) document.addEventListener(ev, (e) => { const i = wagonOf(e); if (i >= 0) { yard.pick(i); readWagon(i); } });
for (const ev of ['pointerout', 'focusout']) document.addEventListener(ev, (e) => { if (wagonOf(e) >= 0 && !(e.relatedTarget && e.relatedTarget.closest('[data-wagon]'))) { yard.pick(pinned); readWagon(pinned); } });
document.addEventListener('click', (e) => { const i = wagonOf(e); if (i < 0) return; pinned = pinned === i ? -1 : i; $$('[data-wagon]').forEach((el) => el.setAttribute('aria-pressed', +el.dataset.wagon === pinned)); yard.pick(i); readWagon(i); });

// ---------- shell ----------
function shell(body, key) {
  const v = VM.shell();
  return `<header class="top"><a class="brand" href="#home"><svg width="34" height="18" viewBox="0 0 34 18" aria-hidden="true"><path d="M1 9h8m16 0h8"/><rect x="9" y="3" width="16" height="12" rx="6"/></svg>${v.brand}</a>
  <nav class="line" aria-label="Main"><ul>${v.nav.map((n) => `<li><a href="#${n.id}"${n.active ? ' aria-current="page"' : ''}${n.dev ? ' data-dev' : ''}${n.note ? ` title="${esc(n.note)}"` : ''}><i></i><span>${n.label}</span></a></li>`).join('')}</ul></nav>
  <div class="top-r"><span class="health" role="status" data-sig="${TONE[v.health.tone]}"${v.health.tip ? ` title="${esc(v.health.tip)}"` : ''}>${lamp(TONE[v.health.tone])}<span>${esc(v.health.text)}</span></span>
  <button type="button" class="engine" data-act="engine" aria-haspopup="dialog">${lamp(TONE[v.engine.tone])}<span><b>${v.engine.label}</b><small>${esc(v.engine.status)}</small></span></button>
  <a class="set" href="#${v.settings.route}"${v.settings.active ? ' aria-current="page"' : ''}>${v.settings.label}</a>
  <button type="button" class="darksw" role="switch" aria-checked="${v.dark.on}" data-act="dark"><span data-track aria-hidden="true"></span><span data-label>${v.dark.label}</span></button>${B.demoMenu()}</div></header>
  <div id="notice">${B.noticeBar()}</div><main id="main" data-keep="main-${key}">${body}</main>`;
}
const pageHead = (h, sub, right = '') => `<header class="ph"><div><h1>${h}</h1><p>${esc(sub)}</p></div>${right ? `<div class="ph-r">${right}</div>` : ''}</header>`;

// ---------- Home ----------
const storeName = (s) => { const i = s.indexOf('.'); return i < 0 ? esc(s) : `<span>${esc(s.slice(0, i))}</span><span>${esc(s.slice(i))}</span>`; };
function heldGlyph(b) {
  const n = b.pages.length, y = 24, x0 = 8, hx = x0 + n * 11 + 8;
  return `<svg class="heldg" width="${hx + 16}" height="38" viewBox="0 0 ${hx + 16} 38" aria-hidden="true"><path class="trk" d="M2 ${y}H${hx + 14}" stroke-width="4" fill="none"/><rect class="berth" x="${x0 - 2}" y="${y - 7}" width="${n * 11 + 2}" height="14"/>${b.pages.map((p, i) => `<rect class="wg${p.built >= p.planned ? ' on' : ''}" x="${x0 + (n - 1 - i) * 11}" y="${y - 6}" width="9" height="12" rx="1"/>`).join('')}<path class="post" d="M${hx} ${y - 2}V10"/><circle class="lamp" data-sig="${signalOf(b)}" cx="${hx}" cy="9" r="6"/></svg>`;
}
function liveBody(L) {
  if (S.look !== 'b') return `<div class="feedbox" data-feed="home" data-keep="feed-home">${B.feed(L.lines)}</div>`;
  const ls = [...L.lines].reverse(), n = ls[0]; if (!n) return B.feed([]);
  return `<div class="describer" data-lv="${n.lv}"><time>${n.t}</time><p>${esc(n.text)}</p></div>${B.feed(ls.slice(1, 5))}`;
}
function home() {
  const v = VM.home(), sh = VM.shell(), e = v.empty;
  const counts = v.state === 'ok' ? `<p class="counts">${sh.counts.needs ? `${lamp('stop')}${sh.nav[0].note}` : ''}${sh.counts.running ? `${lamp('work', true)}${sh.nav[1].note}` : ''}</p>` : '';
  const head = pageHead(v.heading, v.sub, counts);
  if (v.state === 'loading') return `<div class="wrap">${head}<section class="plate skel" role="status" aria-busy="true"><span class="sr">${v.loading}</span>${'<div class="skrow"><i></i><i></i><i class="sktrack"></i><i></i></div>'.repeat(4)}</section></div>`;
  if (v.state === 'error') return `<div class="wrap">${head}<div class="plate" data-b="alert" data-tone="danger" role="alert"><p><strong>${v.error.title}</strong> ${v.error.body}</p>${B.btn(v.error.button, 'demo.home', { arg: 'ok', v: 'primary' })}</div></div>`;
  if (v.state === 'empty') return `<div class="wrap">${head}<section class="plate first">${lanehold('', 'big')}<div class="first-g"><div><h2>${e.title}</h2><p>${e.body}</p><ol class="first-steps">${e.steps.map((s) => `<li>${s}</li>`).join('')}</ol><p class="tagline">${e.tagline[0]}<b data-words>${e.tagline[1][0]}</b>${e.tagline[2]}</p>${B.btn(e.button, 'new', { v: 'primary' })}</div>
    <button type="button" class="videocard" data-act="video"><span class="eyebrow">${e.video.eyebrow}</span><strong>${e.video.title}</strong><span>${e.video.body}</span><span class="mono len">▶ ${e.video.length}</span></button></div></section></div>`;
  const held = v.alerts.length ? `<section class="held" aria-labelledby="hd-t"><h2 id="hd-t" class="label">${v.alertsTitle} <span class="num">${v.alerts.length}</span></h2><ul>${v.alerts.map((a) => { const b = build(a.id); return `<li class="plate heldrow" data-sig="${signalOf(b)}">${heldGlyph(b)}<div><p><button type="button" class="name" data-act="open" data-arg="${a.id}">${esc(a.name)}</button>${state(b, a.label)}</p><p class="held-s">${esc(a.sentence)}</p></div>${B.btn(a.action, 'home', { arg: a.id, v: 'primary', aria: `${a.action}: ${a.name}` })}</li>`; }).join('')}</ul></section>` : '';
  const key = `<p class="key" aria-hidden="true">${lamp('work')}Working${lamp('clear')}Done${lamp('caution')}Needs a look${lamp('stop')}Needs you<span class="keyw"><i class="on"></i><i></i>1 wagon = 1 page</span></p>`;
  const board = `<section class="plate board" aria-labelledby="bd-t"><header class="plate-h"><h2 id="bd-t">${v.table.title}</h2>${key}</header><table><colgroup><col class="c-name"><col class="c-store"><col><col class="c-match"><col class="c-round"><col class="c-act"></colgroup>
  <thead><tr><th scope="col">Name</th><th scope="col">Store</th><th scope="col" class="stn-th"><span class="sr">Where it is on the line</span>${stnHead}</th><th scope="col">Match</th><th scope="col">Round</th><th scope="col"><span class="sr">Action</span></th></tr></thead>
  <tbody>${v.table.rows.map((r) => { const b = build(r.id); return `<tr><th scope="row"><button type="button" class="name" data-act="open" data-arg="${r.id}">${esc(r.name)}</button>${state(b, r.label)}</th><td class="mono store">${storeName(r.store)}</td><td class="lane-td">${lanehold(r.id, 'row')}</td><td><strong class="fig">${r.match}</strong><small>goal ${pct(r.goalF)}</small></td><td class="round">${r.round}</td><td class="act">${B.btn(r.action, 'home', { arg: r.id, aria: `${r.action}: ${r.name}` })}</td></tr>`; }).join('')}</tbody></table></section>`;
  const L = v.live, jb = build(v.journey.build) || S.builds.find((b) => b.status === 'converged') || S.builds[0];
  const live = `<section class="plate live" aria-labelledby="lv-t"><header class="plate-h"><h2 id="lv-t">${L.title}</h2>${B.pill(L.badge, L.isLive ? 'progress' : 'neutral', L.isLive)}<div data-b="seg" role="group" aria-label="Look">${B.btn('Log', 'look', { arg: 'a', pressed: S.look !== 'b' })}${B.btn('Describer', 'look', { arg: 'b', pressed: S.look === 'b' })}</div></header><p class="live-h">${esc(L.heading)}</p><div id="livebody">${liveBody(L)}</div></section>`;
  const T = totals(jb);
  const model = `<section class="plate yardbox" aria-labelledby="yd-t"><div class="yardslot" data-yard="${jb.id}" data-mode="home" role="img" aria-label="Model of the line of ${esc(jb.name)}: ${T.pages} wagons, one per page, carrying ${T.built} of ${T.planned} sections."></div>
  <h2 id="yd-t" class="yard-t">${esc(v.journey.caption)}</h2><p class="caption"><strong>${esc(jb.name)}</strong><span><b data-bind="${jb.id}.pages">${T.pagesDone}/${T.pages}</b> pages</span><span><b data-bind="${jb.id}.sections">${T.built}/${T.planned}</b> sections</span><span class="keyw"><i class="on"></i>1 wagon = 1 page, 1 crate = 1 section</span></p></section>`;
  return `<div class="wrap">${head}${held}${board}<div class="two home2">${live}${model}</div><footer class="foot" data-b="actions">${B.btn(v.footer.primary, 'new', { v: 'primary' })}${B.btn(v.footer.how, 'video')}${B.btn(v.footer.all, 'go', { arg: 'builds', v: 'ghost' })}</footer></div>`;
}

// ---------- Builds ----------
const TILE = { building: 'work', waiting: 'off', finished: 'clear', needs: 'stop' };
function card(c) {
  const b = build(c.id);
  return `<article class="plate bcard" tabindex="0" role="link" aria-label="Open ${esc(c.name)}" data-act="open" data-arg="${c.id}">${lanehold(c.id, 'mini')}<div class="pic">${thumb(b)}</div>
  <div class="cb"><div class="crow">${state(b)}<span class="kebab" data-menu><button type="button" data-v="ghost" data-act="menu" data-arg="${c.id}" aria-label="Actions for ${esc(c.name)}" aria-haspopup="menu" aria-expanded="${c.menuOpen}">⋮</button>${c.menuOpen ? B.menu(c.menu, `Actions for ${c.name}`) : ''}</span></div>
  <h3>${esc(c.name)}</h3><p class="sub">${esc(c.sub)}</p>
  <div class="prog"><div>${bound(B.bar(c.progress, 'Sections written'), c.id)}<span><b data-bind="${c.id}.written">${Math.round(c.progress * 100)}%</b> written</span></div>${stepChart(c.history, c.goalF, 84, 30)}</div>
  <p class="facts"><span>${c.position}</span><span>${c.matchText}</span><span data-bind="${c.id}.cardTime">${c.time}</span><span class="mono">${esc(c.store)}</span></p></div></article>`;
}
function builds() {
  const v = VM.builds();
  const head = pageHead(v.heading, v.sub, `${B.pill(v.pill, 'neutral')}${v.queueButton ? B.btn(v.queueButton, 'queue') : ''}${B.btn(v.newButton, 'new', { v: 'primary' })}`);
  if (v.state === 'loading') return `<div class="wrap">${head}<div class="tiles" aria-busy="true">${'<div class="tile sk"></div>'.repeat(4)}</div><div class="cards">${'<div class="plate bcard sk"><i></i><i></i><i></i></div>'.repeat(4)}</div></div>`;
  return `<div class="wrap">${head}${v.banner ? `<div class="plate" data-b="alert" data-tone="info"><p>${v.banner.text}</p>${B.btn(v.banner.button, 'queue')}</div>` : ''}
  <div class="tiles" role="group" aria-label="Filter builds">${v.tiles.map((t) => `<button type="button" class="tile" data-act="filter" data-arg="${t.id}" aria-pressed="${t.on}"><span class="tile-n">${String(t.count).padStart(2, '0')}</span><span class="tile-l">${t.label}</span>${lamp(t.count ? TILE[t.id] : 'off', t.id === 'building' && t.count > 0)}</button>`).join('')}</div>
  ${v.filterLine ? `<p class="filterline">${v.filterLine} ${B.btn(v.showAll, 'filter', { arg: 'all', v: 'link' })}</p>` : ''}
  ${v.draft ? `<section class="plate draft"><div><h2>${esc(v.draft.title)}</h2><p>${v.draft.body}</p></div><div data-b="actions">${B.btn(v.draft.resume, 'new', { v: 'primary' })}${B.btn(v.draft.discard, 'wiz.discard', { v: 'ghost' })}</div></section>` : ''}
  ${v.emptyFilter ? `<p data-b="empty">${v.emptyFilter}</p>` : ''}${v.empty ? `<section class="plate" data-b="empty"><h2>${v.empty.title}</h2><p>${v.empty.body}</p>${B.btn(v.empty.button, 'new', { v: 'primary' })}</section>` : ''}
  <div class="cards">${v.cards.map(card).join('')}</div></div>`;
}

// ---------- build detail ----------
function progressCard(v) {
  const p = v.progress, id = v.id;
  return `<section class="plate" data-b="card" data-kind="progress" aria-labelledby="pg-t"><header><h3 id="pg-t">${p.title}</h3><p data-sub>${esc(p.sub)}</p></header>
  <p data-b="figure" title="${esc(p.figureTip)}"><strong data-bind="${id}.written">${p.figure}</strong> <span>${p.figureLabel}</span></p>${bound(B.bar(p.figureF, 'Sections written'), id)}
  ${p.sentence ? `<p data-b="sentence" data-tone="${p.sentence.tone}"${p.sentence.tone === 'stuck' ? '' : ` data-bind="${id}.sentence"`}>${esc(p.sentence.text)}</p>` : ''}${p.notes.map((n) => B.note(n, 'info')).join('')}
  ${p.stuck ? `<div data-b="alert" data-tone="warning" role="alert"><p>${esc(p.stuck.text)}</p><div data-b="actions">${p.stuck.buttons.map((x, i) => B.btn(x.label, x.act, { v: i ? '' : 'primary' })).join('')}</div></div>` : ''}
  ${p.finish ? `<div data-b="alert" data-tone="info"><p>${esc(p.finish.text)}</p>${B.btn(p.finish.button, 'build.finish')}</div>` : ''}
  <dl data-b="stats">${p.stats.map((s) => `<div><dt>${s.l}</dt><dd><span data-bind="${id}.${s.k}">${esc(s.v)}</span>${s.extra ? ` <small data-bind="${id}.eta">${esc(s.extra)}</small>` : ''}</dd></div>`).join('')}</dl>
  ${p.cost ? `<p data-b="cost" data-bind="${id}.cost">${esc(p.cost)}</p>` : ''}
  ${p.running ? `<div data-b="disclosure">${B.btn(p.running.label, 'ui', { arg: 'running', expanded: p.running.open, v: 'link' })}${p.running.open ? `<ul data-b="jobs">${p.running.items.map((j) => `<li><strong>${esc(j.label)}</strong><span>${esc(j.last)}</span><time>${j.time}</time></li>`).join('')}</ul>` : ''}</div>` : ''}
  <div data-b="disclosure">${B.btn(p.steps.label, 'ui', { arg: 'steps', expanded: p.steps.open, v: 'link' })}${p.steps.open ? B.stepList(p.steps.list) : ''}</div>
  <div data-b="disclosure">${B.btn(p.pages.label, 'ui', { arg: 'pages', expanded: p.pages.open, v: 'link' })}${p.pages.open ? `<ul class="wrows">${v.pages.map((x) => `<li><span>${esc(x.name)}</span><span class="wrow" role="img" aria-label="${x.built} of ${x.planned} sections written">${x.sections.map((s, i) => `<i${i < x.built ? ' class="on"' : ''} title="${esc(s)}"></i>`).join('')}</span><span class="mono">${x.built}/${x.planned}</span></li>`).join('')}</ul>` : ''}</div></section>`;
}
function matchCard(v) {
  // kit workaround: B.matchControls throws while a build is Preparing or Building, so it is drawn only when it has a button
  const m = v.match, names = ['Presence', 'Text', 'Interaction'];
  return `<section class="plate" data-b="card" data-kind="match" aria-labelledby="mt-t"><header><h3 id="mt-t">${m.title}</h3></header>
  <div class="mtop"><p data-b="figure" data-big><strong>${m.pct == null ? '—' : m.pct + '%'}</strong> <span>goal ${m.goal}%</span></p>${stepChart(v.history, m.goalF, 230, 74, true)}</div>
  <div class="goalbar" style="--g:${m.goalF}">${B.bar(m.f || 0, 'Match')}</div><p data-b="sentence">${esc(m.status)}</p>
  ${m.subs ? `<dl class="subs">${m.subs.map((s, i) => `<div><dt>${names[i]}</dt><dd>${B.bar(s, names[i])}<span class="mono">${pct(s)}</span></dd></div>`).join('')}</dl>` : ''}
  ${m.running || m.check ? `<div data-b="actions">${B.matchControls(v)}</div>` : ''}<p data-b="sync">${esc(m.sync.text)}${m.sync.button ? B.btn(m.sync.button, 'build.upload', { v: 'link' }) : ''}</p>
  ${m.upload ? `<div data-b="alert" data-tone="warning" role="alert"><p>${esc(m.upload.text)}</p><div data-b="actions">${m.upload.buttons.map((x) => B.btn(x.label, x.act, { v: x.v, arg: x.arg })).join('')}</div></div>` : ''}</section>`;
}
function detail(b) {
  const v = VM.detail(b), T = v.totals;
  return `<div class="wrap"><div class="dh"><button type="button" class="back" data-v="ghost" data-act="close">← All builds</button><h1>${esc(v.name)}</h1>${state(b)}${v.score ? `<span class="mono score">${v.score}</span>` : ''}<span class="grow"></span>${B.actionBar(v)}</div>
  <div class="dl"><span class="mono">${esc(host(v.site))} → ${esc(v.store)}</span>${B.links(v)}</div>
  <section class="plate line3d" aria-label="The line of this build"><div class="yardslot" data-yard="${b.id}" data-mode="detail" role="img" aria-label="Model of the line of ${esc(b.name)}: ${T.pages} wagons, one per page, carrying ${T.built} of ${T.planned} sections."></div>
  <div class="wagons"><span class="label">Wagons</span>${v.pages.map((p, i) => `<button type="button" class="wbtn" data-wagon="${i}" data-fk="wagon${i}" aria-pressed="${pinned === i}">${esc(p.name)} <b class="mono">${p.built}/${p.planned}</b></button>`).join('')}<output id="wread" aria-live="polite"></output></div>
  ${lanehold(b.id, 'big')}</section>
  <div class="two">${progressCard(v)}${matchCard(v)}</div>${B.whatNow(v)}${B.detailTabs(v)}<div class="plate tabbody">${B.tabBody(b)}</div></div>`;
}

// ---------- the other screens (kit blocks on plates) ----------
const newBuild = () => `<div class="wrap narrow">${B.wizHead()}${B.wizStepper()}<div class="plate wiz">${B.wizBody()}${B.wizFooter()}</div></div>`;
function projects() {
  const v = VM.projects(), s = v.saved;
  return `<div class="wrap">${pageHead(v.heading, v.sub, B.btn(v.switchButton, 'workspace'))}
  <div class="tools"><div data-b="field" data-kind="text" class="search"><label for="pq">Search</label><div data-control><input id="pq" type="text" data-m="proj.q" data-rr="input" value="${esc(v.search.value)}" placeholder="${esc(v.search.placeholder)}" autocomplete="off" spellcheck="false">${v.search.value ? B.btn('Clear', 'proj.clear', { aria: 'Clear the search' }) : ''}</div></div>
  <div data-b="field" data-kind="select"><label for="ps">Sort</label><div data-control><select id="ps" data-m="proj.sort" data-rr>${v.sorts.map((o) => `<option value="${o.id}"${o.id === v.sort ? ' selected' : ''}>${o.label}</option>`).join('')}</select></div></div><p data-help>${v.sortHint}</p></div>
  <div data-b="chips" role="group" aria-label="Status">${v.statuses.map((t) => `<button type="button" data-chip aria-pressed="${t.on}" data-act="proj.status" data-arg="${t.id}">${esc(t.label)} <span data-count>${t.count}</span></button>`).join('')}${v.countLine ? `<span class="countline">${v.countLine}</span>` : ''}</div>
  ${v.noMatch ? `<section class="plate" data-b="empty"><h2>${esc(v.noMatch.title)}</h2><p>${v.noMatch.body}</p></section>` : `<div class="cards pcards">${v.cards.map((c) => { const b = build(c.id); return `<article class="plate pcard">${b ? `<div class="pic">${thumb(b)}</div>` : ''}<div class="cb"><div class="crow"><h3>${esc(c.name)}</h3>${b ? state(b) : B.pill(c.statusLabel || c.status, c.tone)}</div><p class="mono path">${esc(c.path)}</p><p class="sub">${esc(c.summary)}</p><div class="crow"><span class="when">${c.when}</span>${B.btn(c.button, 'proj.open', { arg: c.id, tip: c.tip, aria: `${c.button}: ${c.name}` })}</div></div></article>`; }).join('')}</div>`}
  <section class="saved" aria-labelledby="sv-t"><header class="plate-h"><h2 id="sv-t">${s.title} <span class="num">${s.count}</span></h2><div data-b="field" data-kind="text" class="search"><label for="pq2" class="sr">${s.title}</label><div data-control><input id="pq2" type="text" data-m="proj.q2" data-rr="input" value="${esc(s.search.value)}" placeholder="${esc(s.search.placeholder)}" autocomplete="off" spellcheck="false">${s.search.value ? B.btn('Clear', 'proj.clear2', { aria: 'Clear the search' }) : ''}</div></div></header>
  ${s.noMatch ? `<p data-b="empty">${esc(s.noMatch)}</p>` : `<ul class="plate srows">${s.cards.map((c) => `<li><span data-tag>${c.badge}</span><div><strong>${esc(c.name)}</strong> <code>${esc(c.handle)}</code><p>${esc(c.description)}</p></div><span class="when">${esc(c.footer)}</span>${B.btn(c.button, 'proj.open', { arg: c.id, aria: `${c.button}: ${c.name}` })}</li>`).join('')}</ul>`}</section></div>`;
}
const connections = () => { const v = VM.connections(); return `<div class="wrap">${pageHead(v.heading, v.sub)}<div class="cgrid">${v.cards.map(B.connectionCard).join('')}</div></div>`; };
const settings = () => `<div class="wrap narrow2">${pageHead('Settings', 'How Vibeport builds, checks, and keeps things safe.')}${B.settingsTabs()}<div class="plate">${B.settingsBody()}</div>${B.saveBar()}</div>`;
const SCREENS = { home, builds, new: newBuild, projects, settings: connections, preferences: settings, terminal: () => `<div class="wrap">${B.terminal()}</div>`, browser: () => `<div class="wrap">${B.browser()}</div>` };

// ---------- full-window states ----------
const stub = (sig) => `<svg class="stub" width="150" height="40" viewBox="0 0 150 40" aria-hidden="true"><path class="trk" d="M4 28H146M4 20v16M146 20v16" stroke-width="5" fill="none"/><path class="post" d="M75 25V12"/><circle class="lamp" data-sig="${sig}" cx="75" cy="11" r="7"/></svg>`;
function gate() {
  const G = D.GATE;
  return `<div class="gate"><div id="notice">${B.noticeBar()}</div><header class="gate-h"><p class="gbrand">VIBEPORT</p><p class="gtag">${G.tagline.map(esc).join('<br>')}</p></header><div class="gate-line">${B.gateSteps()}</div>
  <main id="main" class="plate gate-b">${B.gateBody()}</main><footer class="gate-f"><p>${esc(G.footer)}</p>${B.demoMenu()}</footer></div>`;
}
function overlays() {
  let o = '';
  if (S.engineOpen) o += `<div class="scrim" data-act="engine.close"></div><aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="en-t"><header><div><h2 id="en-t">AI engine</h2><p>Which AI builds your themes, and how much Vibeport has used.</p></div>${B.btn('Close', 'engine.close', { v: 'ghost' })}</header>${B.engineTabs()}<div class="drawer-b" data-keep="engine">${B.engineBody()}</div></aside>`;
  for (const [html, act] of [[B.usageDialog(), 'usage'], [B.videoModal(), 'video'], [B.gameBox(), 'game'], [B.keysPopup(), 'popup.close'], [B.confirm(), 'confirm.cancel']]) if (html) o += `<div class="scrim" data-act="${act}"></div><div class="center">${html}</div>`;
  return o;
}

// ---------- render ----------
function render() {
  let html;
  if (S.boot === 'loading') html = `<div class="boot" aria-busy="true">${stub('off')}</div>`;
  else if (S.boot === 'offline') html = `<div class="boot"><div class="plate bootbox">${stub('stop')}${B.bootOffline()}</div><div class="corner">${B.demoMenu()}</div></div>`;
  else if (S.gate) html = gate();
  else { const b = S.open && build(S.open); if (S.open !== lastOpen) { pinned = -1; lastOpen = S.open; } html = shell(b ? detail(b) : (SCREENS[S.route] || home)(), S.route + (b ? '-' + b.id : '')); }
  yard.host.remove();
  app.innerHTML = html; over.innerHTML = overlays();
  // kit workaround: B.btn writes a true `pressed` / `expanded` as an attribute with no value
  for (const a of ['aria-pressed', 'aria-expanded']) $$(`[${a}=""]`).forEach((el) => el.setAttribute(a, 'true'));
  $$('[data-b="seg"] button:not([aria-pressed])').forEach((el) => el.setAttribute('aria-pressed', 'false'));
  if (S.splash && !splashHost.firstChild) splashHost.innerHTML = `<div class="splash"><div class="sp-track" aria-hidden="true">${Array.from({ length: 40 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>${B.splash()}</div>`;
  else if (!S.splash) splashHost.innerHTML = '';
  mountYard(); fillLanes(); readWagon(pinned);
}
on('render', render);
on('tick', () => {
  fillLanes(true); yard.sync();
  const b = build(S.open); if (b) $$('[data-wagon]').forEach((el) => { const p = b.pages[+el.dataset.wagon], t = p && `${p.built}/${p.planned}`; if (t && el.lastElementChild.textContent !== t) el.lastElementChild.textContent = t; });
  const w = $('[data-words]'), words = D.WIZ.taglines; if (w && S.simT % 2 === 0 && document.body.dataset.motion !== 'off') w.textContent = words[(S.simT / 2) % words.length];
});
on('feed', () => { const el = $('#livebody'); if (el && S.look === 'b' && S.route === 'home') el.innerHTML = liveBody(VM.home().live); });
on('toasts', () => (toastHost.innerHTML = B.toasts()));
on('notice', () => { const n = $('#notice'); if (n) n.innerHTML = B.noticeBar(); });
on('theme', () => yard.theme());
let rz = 0; addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => fillLanes()); });
document.fonts && document.fonts.ready.then(() => fillLanes());
if (S.frozen) document.body.dataset.frozen = '';
start();

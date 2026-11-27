// V3 "Loom": a theme is woven from the website. Pages are the long threads, sections are the passes across.
// This file draws the interface from the shared state. The 3D loom is in scene.js.
import { S, D, on, start, act, build, isRunning, totals, issuesFor, motionOK, esc, pct } from '../shared/core.js';
import * as VM from '../shared/vm.js';
import * as B from '../shared/blocks.js';
import { thumb } from '../shared/pics.js';
import '../shared/game.js';
import { createLoom, cloth } from './scene.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = { app: $('#app'), selv: $('#selvedge'), main: $('#main'), detail: $('#detail'), beam: $('#beam'), over: $('#over'), game: $('#gamehost'), toasts: $('#toasts'), full: $('#full') };
// Check hooks: ?nogl=1 shows the 2D fallback of the loom; ?thaw=1 keeps the simulation live when a check script adds ?freeze=1.
const QS = new URLSearchParams(location.search), NOGL = QS.has('nogl');
if (QS.has('thaw')) S.frozen = false;
const KNOT = '<svg class="knot" viewBox="0 0 22 12" aria-hidden="true"><path d="M0 6h6m10 0h6"/><circle cx="11" cy="6" r="3.6"/></svg>';
const TH = 6; // warp threads drawn per page in the 2D drawdown
const btn = (label, a, arg, o = {}) => `<button type="button" data-act="${a}"${arg != null ? ` data-arg="${esc(arg)}"` : ''}${o.v ? ` data-v="${o.v}"` : ''}${o.fk ? ` data-fk="${o.fk}"` : ''}${o.aria ? ` aria-label="${esc(o.aria)}"` : ''}>${esc(label)}</button>`;
const head = (h, sub, right = '') => `<header class="ph"><div><h1>${esc(h)}</h1><p>${esc(sub)}</p></div>${right ? `<div class="ph-act">${right}</div>` : ''}</header>`;

// ---------- the drawdown: columns = pages, rows = section slots ----------
function swatch(b, w = 120, h = 44) {
  const C = cloth(b), n = C.length, rows = Math.max(1, ...C.map((p) => p.cells.length)), g = 2, cw = (w - g * (n - 1)) / n, rh = h / rows;
  let o = '', flaws = 0;
  C.forEach((p, c) => p.cells.forEach((s, r) => {
    const x = c * (cw + g), y = r * rh, col = `style="fill:var(--t${c % 6})"`;
    if (s.st === 'bare') { o += [0.2, 0.5, 0.8].map((f) => `<rect x="${(x + cw * f - 0.5).toFixed(1)}" y="${y.toFixed(1)}" width="1" height="${rh.toFixed(1)}" ${col}/>`).join(''); return; }
    o += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cw.toFixed(1)}" height="${(rh - 0.8).toFixed(1)}" ${col}/>`;
    if (s.st !== 'woven') { flaws++; o += `<rect class="sw-slit" x="${x.toFixed(1)}" y="${(y + rh / 2 - 1.5).toFixed(1)}" width="${cw.toFixed(1)}" height="2.2"/><circle class="sw-kn" cx="${(x + cw / 2).toFixed(1)}" cy="${(y + rh / 2 - 0.4).toFixed(1)}" r="1.9"/>`; }
  }));
  const T = totals(b);
  return `<svg class="sw" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(b.name)}: ${T.built} of ${T.planned} sections written${flaws ? `, ${flaws} differences on the cloth` : ''}">${o}</svg>`;
}
function drawdown(b, w) {
  const C = cloth(b), n = C.length, rows = Math.max(1, ...C.map((p) => p.cells.length));
  const gut = 20, cg = w < 600 ? 6 : 8, colW = Math.floor((w - gut - cg * (n - 1)) / n), ph = 6, ch = 42, pitch = 48, hH = 78, sp = colW / TH, H = hH + rows * pitch;
  const work = isRunning(b) ? C.findIndex((p) => p.built < p.planned) : -1, iss = issuesFor(b, b.history.length).filter((i) => !i.info);
  let defs = '', art = '', html = '';
  for (let r = 0; r < rows; r++) art += `<text class="dd-rn" x="${gut - 7}" y="${hH + r * pitch + ch / 2 + 4}">${r + 1}</text>`;
  C.forEach((p, c) => {
    const x = gut + c * (colW + cg), col = `var(--t${c % 6})`, pid = `wv-${b.id}-${c}-${w}`, yEnd = hH + p.cells.length * pitch - 6, k = iss.filter((i) => i.page === p.route).length;
    const weave = (y, h) => `<rect x="${x}" y="${y}" width="${colW}" height="${h}" fill="url(#${pid})"/>`;
    const float = (y) => `<path class="dd-fl" d="M${x - 4} ${y - 1}q${colW / 2 + 4} 6 ${colW + 8} 0"/><path class="dd-fl" d="M${x + colW - 9} ${y + 2}l5 6"/><circle class="dd-kn" cx="${x + colW - 9}" cy="${y + 1.5}" r="3.4"/>`;
    defs += `<pattern id="${pid}" patternUnits="userSpaceOnUse" x="${x}" y="${hH}" width="${(2 * sp).toFixed(2)}" height="${2 * ph}"><rect width="${(2 * sp).toFixed(2)}" height="${2 * ph}" style="fill:${col}"/>`
      + `<rect class="pw" x="${(0.1 * sp).toFixed(2)}" y="1" width="${(0.8 * sp).toFixed(2)}" height="${ph - 2}" rx="1.2"/><rect class="pw" x="${(1.1 * sp).toFixed(2)}" y="${ph + 1}" width="${(0.8 * sp).toFixed(2)}" height="${ph - 2}" rx="1.2"/>`
      + `<rect class="pk" x="${(1.5 * sp - 1).toFixed(2)}" y="0" width="2" height="${ph}"/><rect class="pk" x="${(0.5 * sp - 1).toFixed(2)}" y="${ph}" width="2" height="${ph}"/></pattern>`;
    art += `<g style="--c:${col}">`;
    for (let t = 0; t < TH; t++) { const tx = (x + sp * (t + 0.5)).toFixed(1); art += `<line class="dd-wp" x1="${tx}" y1="${hH - 13}" x2="${tx}" y2="${yEnd + 4}"/><circle class="dd-eye" cx="${tx}" cy="${hH - 15}" r="2.2"/>`; }
    art += `<line class="dd-wp" x1="${(x + sp * 0.5 - 2).toFixed(1)}" y1="${yEnd + 4}" x2="${(x + colW - sp * 0.5 + 2).toFixed(1)}" y2="${yEnd + 4}"/>`;
    p.cells.forEach((s, r) => {
      const y = hH + r * pitch, flawed = s.st === 'flaw' || s.st === 'hole';
      const label = `${p.name} · ${s.name} · ${s.st === 'bare' ? 'still to write' : flawed ? s.kind : 'written'}`;
      if (s.st === 'woven') art += weave(y, ch);
      else if (s.st === 'flaw') art += weave(y, 24) + weave(y + 36, 6) + float(y + 30);
      else if (s.st === 'hole') art += weave(y, 6) + weave(y + 36, 6) + float(y + 29);
      else art += `<rect class="dd-slot" x="${x + 0.5}" y="${y + 0.5}" width="${colW - 1}" height="${ch - 1}"/>`;
      html += `<button type="button" class="dd-c" tabindex="-1" data-st="${s.st}" data-c="${c}" data-r="${r}" data-fk="dd-${b.id}-${c}-${r}"${flawed ? ' data-flaw' : ''} style="left:${x}px;top:${y}px;width:${colW}px;--c:${col};--on:var(--on${c % 6})" aria-label="${esc(label)}"><span>${esc(s.name)}</span></button>`;
    });
    if (c === work) { const y = hH + p.built * pitch - 3; art += `<path class="dd-sh" d="M${x + colW / 2 - 19} ${y}q19 -6 38 0q-19 6 -38 0z"/>`; }
    art += '</g>';
    html += `<div class="dd-h" style="left:${x}px;width:${colW}px;--c:${col}"><strong>${esc(p.name)}</strong><code>${esc(p.route)}</code><span class="dd-k" aria-hidden="true">${p.built}/${p.planned}${k ? `<b>${KNOT}${k}</b>` : ''}</span><span class="sr">${p.built} of ${p.planned} sections written${k ? `, ${k} differences` : ''}</span></div>`;
  });
  return `<div class="dd" role="group" aria-label="${esc(b.name)}: every section of every page. Use the arrow keys to move." style="height:${H}px"><svg class="dd-art" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" aria-hidden="true"><defs>${defs}</defs>${art}</svg>${html}</div>`;
}
const ddLegend = () => `<p class="dd-read"><span class="dd-lg"><i data-k="woven"></i>written<i data-k="bare"></i>still to write<i data-k="flaw"></i>differs from your website</span><span class="dd-now" aria-live="polite"></span></p>`;
const ddSig = (b) => `${b.status}|${b.history.length}|${b.pages.map((p) => p.built).join()}`;
const ddFocus = {};
function fillOne(n, b) {
  const had = n.contains(document.activeElement) ? document.activeElement.dataset.fk : null, w = n.clientWidth || +n.dataset.w || 120, big = n.dataset.size === 'lg';
  n.innerHTML = big ? drawdown(b, w) : swatch(b, w, +n.dataset.h || 44);
  n._sig = ddSig(b) + w;
  if (!big) return;
  const cells = $$('.dd-c', n), keep = cells.find((c) => c.dataset.fk === (had || ddFocus[b.id])) || cells.find((c) => c.dataset.flaw != null) || cells[0];
  if (keep) { keep.tabIndex = 0; if (had) keep.focus({ preventScroll: true }); }
}
const fillDD = (force) => $$('[data-dd]').forEach((n) => { const b = build(n.dataset.dd); if (b && (force || n._sig !== ddSig(b) + (n.clientWidth || +n.dataset.w || 120))) fillOne(n, b); });

// ---------- small drawings ----------
const bundle = (n) => { const k = Math.min(n, 14), w = Math.max(18, k * 6 + 8); return `<svg class="bundle" width="${w}" height="40" viewBox="0 0 ${w} 40" aria-hidden="true">${Array.from({ length: k }, (_, i) => `<line x1="${7 + i * 6}" y1="1" x2="${7 + i * 6}" y2="39"/>`).join('')}<rect class="tie" x="1" y="9" width="${w - 2}" height="6" rx="1"/></svg>`; };
function stepChart(history, goal, max) {
  if (!history.length) return '';
  const w = 104, h = 30, n = Math.max(max, history.length), xs = (i) => 3 + (i / n) * (w - 6), ys = (s) => h - 3 - ((Math.max(0.4, s) - 0.4) / 0.6) * (h - 6);
  let d = '';
  history.forEach((x, i) => { d += `${i ? 'L' : 'M'}${xs(i).toFixed(1)} ${ys(x.score).toFixed(1)}L${xs(i + 1).toFixed(1)} ${ys(x.score).toFixed(1)}`; });
  return `<svg class="steps-chart" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Match by round: ${history.map((x) => pct(x.score)).join(', ')}. Goal ${pct(goal)}."><line class="goal" x1="0" x2="${w}" y1="${ys(goal).toFixed(1)}" y2="${ys(goal).toFixed(1)}"/><path d="${d}"/>${history.map((x, i) => `<circle cx="${xs(i + 1).toFixed(1)}" cy="${ys(x.score).toFixed(1)}" r="2.3"/>`).join('')}</svg>`;
}
const mini = (f, g) => `<span class="mini" style="--v:${f || 0};--g:${g}" aria-hidden="true"><i></i></span>`;

// ---------- shell ----------
const PLACE = { home: 'Home', builds: 'Builds', new: 'Builds', projects: 'Projects', settings: 'Connections', preferences: 'Settings', terminal: 'Terminal', browser: 'Browser' };
function selvedge(v) {
  const place = [PLACE[S.route] || 'Home'], b = S.open && build(S.open);
  if (b) place.push(b.name); else if (S.route === 'new') place.push('Build a new store');
  return `<p class="place">${place.map(esc).join('<i aria-hidden="true">›</i>')}</p><div id="notice">${B.noticeBar()}</div>
  <span data-b="pill" data-tone="${v.health.tone === 'ok' ? 'success' : v.health.tone}" role="status"${v.health.tip ? ` title="${esc(v.health.tip)}"` : ''}>${esc(v.health.text)}</span>`;
}
function beam(v) {
  return `<p class="brand"><span>${esc(v.brand)}</span></p>
  <nav aria-label="Main"><ul>${v.nav.map((n) => `<li><a class="nt" href="#${n.id}" data-fk="nav-${n.id}"${n.active ? ' aria-current="page"' : ''}${n.dev ? ' data-dev' : ''}><b>${n.label}</b>${n.note ? `<small>${esc(n.note)}</small>` : ''}</a></li>`).join('')}</ul></nav>
  <div class="beam-r"><button type="button" class="eng" data-act="engine" data-tone="${v.engine.tone}" aria-haspopup="dialog"><b>${v.engine.label}</b><small>${esc(v.engine.status)}</small></button>
  <a class="nt" href="#${v.settings.route}" data-fk="nav-set"${v.settings.active ? ' aria-current="page"' : ''}><b>${v.settings.label}</b></a>
  <button type="button" class="darksw" role="switch" aria-checked="${v.dark.on}" data-act="dark"><span data-track aria-hidden="true"></span><span>${v.dark.label}</span></button>${B.demoMenu()}</div>`;
}

// ---------- Home ----------
const threadLines = (lines) => [...lines].reverse().map((l, i) => `<li data-lv="${l.lv}"${i ? '' : ' data-new'}><time>${esc(l.t)}</time><span>${esc(l.text)}</span></li>`).join('');
function livePanel(l) {
  const thread = S.look !== 'b';
  return `<section class="live panel" aria-labelledby="lv-t" style="--thread:var(--t5)"><header><h2 id="lv-t" class="cap">${esc(l.title)}</h2>${B.pill(l.badge, l.isLive ? 'progress' : 'neutral', l.isLive)}
  <div data-b="seg" role="group" aria-label="Look">${B.btn('Thread', 'look', { arg: 'a', pressed: thread })}${B.btn('List', 'look', { arg: 'b', pressed: !thread })}</div></header>
  <p class="live-h">${esc(l.heading)}</p>
  ${thread ? `<ol class="thread" data-thread>${threadLines(l.lines)}</ol>` : `<div class="live-list" data-feed="home">${B.feed(l.lines)}</div>`}</section>`;
}
function loomBuild(v) {
  if (v.state === 'empty') return null;
  if (v.journey.build) return build(v.journey.build);
  const byTime = [...S.builds].sort((a, b) => a.updatedMin - b.updatedMin);
  return byTime.find((b) => b.status === 'converged') || byTime[0] || null;
}
function loomStrip(v) {
  const j = v.journey, b = loomBuild(v), f = v.footer, T = b && totals(b);
  return `<section class="strip panel" aria-label="${esc(j.labels.join(', then '))}" style="--thread:var(--t1)">
  <div class="strip-loom" data-slot="loom" data-mode="wide" data-build="${b ? b.id : ''}"></div>
  <div class="strip-side">${b ? `<p class="cap">${esc(b.name)}</p><p class="strip-fig"><strong data-bind="${b.id}.written">${Math.round(T.written * 100)}%</strong> written <span><span data-bind="${b.id}.sections">${T.built}/${T.planned}</span> sections</span></p>` : ''}
  <p class="strip-cap">${esc(j.caption)}</p>
  <div data-b="actions">${B.btn(f.primary, 'new', { v: 'primary' })}${B.btn(f.how, 'video')}${B.btn(f.all, 'go', { arg: 'builds', v: 'ghost' })}</div></div></section>`;
}
function home() {
  const v = VM.home(), h = head(v.heading, v.sub);
  if (v.state === 'loading') return `${h}<div class="skel-home" role="status"><p class="hint">${esc(v.loading)}</p><div class="skel" style="height:300px"></div><div class="skel" style="height:300px"></div><div class="skel wide" style="height:200px"></div></div>`;
  if (v.state === 'error') return `${h}<div data-b="alert" data-tone="danger" role="alert" class="bigalert">${KNOT}<div><strong>${esc(v.error.title)}</strong><p>${esc(v.error.body)}</p></div>${B.btn(v.error.button, 'demo.home', { arg: 'ok', v: 'primary' })}</div>`;
  if (v.state === 'empty') {
    const e = v.empty;
    return `${h}<div class="home-cols"><div class="home-l"><section class="first panel" aria-labelledby="fr-t" style="--thread:var(--t0)"><h2 id="fr-t">${esc(e.title)}</h2><p>${esc(e.body)}</p>
    <ol class="first-steps">${e.steps.map((s, i) => `<li><span data-n>${i + 1}</span>${esc(s)}</li>`).join('')}</ol>
    <p class="tagline">${esc(e.tagline[0])}<span class="roll" aria-hidden="true"><span>${e.tagline[1].map((t) => `<i>${esc(t)}</i>`).join('')}</span></span><span class="sr">${esc(e.tagline[1][0])}</span>${esc(e.tagline[2])}</p>
    ${B.btn(e.button, 'new', { v: 'primary' })}</section>
    <section class="vid panel" aria-labelledby="vd-c" style="--thread:var(--t2)"><button type="button" class="vid-play" data-act="video" aria-label="${esc(e.video.title)} (${e.video.length})"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l14 8-14 8z"/></svg><span>${e.video.length}</span></button><div><p class="cap">${esc(e.video.eyebrow)}</p><h3 id="vd-c">${esc(e.video.title)}</h3><p>${esc(e.video.body)}</p></div></section></div>${livePanel(v.live)}</div>${loomStrip(v)}`;
  }
  const alerts = v.alerts.length ? `<section aria-labelledby="ny-t"><h2 id="ny-t" class="cap">${v.alertsTitle} <span class="count">${v.alerts.length}</span></h2><ul class="tickets">${v.alerts.map((a) => `<li class="ticket" data-tone="${a.tone}">${KNOT}<div><p class="tk-h">${btn(a.name, 'open', a.id, { v: 'link', fk: 'tk-o-' + a.id })}${B.pill(a.label, a.tone)}</p><p class="tk-s">${esc(a.sentence)}</p></div>${btn(a.action, 'home', a.id, { v: 'primary', fk: 'tk-a-' + a.id, aria: `${a.action}: ${a.name}` })}</li>`).join('')}</ul></section>` : '';
  const t = v.table, bolts = `<section class="panel bolts-p" aria-labelledby="lb-t" style="--thread:var(--t0)"><h2 id="lb-t" class="cap">${t.title}</h2><table class="bolts"><thead><tr><th scope="col" colspan="2">${t.cols[0]} <span>· ${t.cols[1]}</span></th><th scope="col">${t.cols[2]}</th><th scope="col">${t.cols[3]}</th><th scope="col">${t.cols[4]}</th><th scope="col"><span class="sr">Action</span></th></tr></thead><tbody>
  ${t.rows.map((r) => `<tr><td class="b-sw"><span data-dd="${r.id}" data-size="sw" data-w="120" data-h="40"></span></td><td class="b-name">${btn(r.name, 'open', r.id, { v: 'link' })}<code>${esc(r.store)}</code></td><td>${B.pill(r.label, r.tone, r.running)}</td>
  <td class="b-match"><strong${r.running ? ` data-bind="${r.id}.match"` : ''}>${r.match}</strong>${mini(r.matchF, r.goalF)}</td><td class="b-round"${r.running ? ` data-bind="${r.id}.round"` : ''}>${r.round}</td><td class="b-act">${btn(r.action, 'home', r.id, { aria: `${r.action}: ${r.name}` })}</td></tr>`).join('')}</tbody></table></section>`;
  return `${h}<div class="home-cols"><div class="home-l">${alerts}${bolts}</div>${livePanel(v.live)}</div>${loomStrip(v)}`;
}

// ---------- Builds ----------
const TILE_C = { building: 't0', waiting: 't4', finished: 't3', needs: 't2' };
function buildCard(c) {
  const b = build(c.id);
  return `<article class="bcard panel" style="--thread:var(--${{ progress: 't0', success: 't3', warning: 't2', danger: 't1', info: 't5', neutral: 't4' }[c.tone]})">
  <div class="bc-open" tabindex="0" role="link" data-act="open" data-arg="${c.id}" aria-label="Open ${esc(c.name)}">
  <div class="bc-pic">${thumb(b)}<span class="bc-sw" data-dd="${c.id}" data-size="sw" data-h="34"></span></div>
  <div class="bc-body"><p class="bc-top">${B.pill(c.label, c.tone, c.running)}</p><h3>${esc(c.name)}</h3><p class="bc-sub">${esc(c.sub)}</p>
  <div class="bc-prog"><div>${B.bar(c.progress, 'Sections written').replace('style="', c.running ? `data-bind-var="--v=${c.id}.writtenF" style="` : 'style="')}<p><span${c.running ? ` data-bind="${c.id}.written"` : ''}>${Math.round(c.progress * 100)}%</span> written</p></div>${stepChart(c.history, c.goalF, b.max_iterations)}</div>
  <ul class="bc-facts"><li>${esc(c.position)}</li><li>${esc(c.matchText)}</li><li${c.running ? ` data-bind="${c.id}.cardTime"` : ''}>${esc(c.time)}</li></ul></div></div>
  <div class="bc-menu" data-menu><button type="button" data-act="menu" data-arg="${c.id}" data-v="ghost" aria-label="Actions for ${esc(c.name)}" aria-expanded="${c.menuOpen}" aria-haspopup="menu">⋮</button>${c.menuOpen ? B.menu(c.menu, `Actions for ${c.name}`) : ''}</div></article>`;
}
function builds() {
  const v = VM.builds(), n = S.builds.filter(isRunning).length;
  const h = head(v.heading, v.sub, `${B.pill(v.pill, n ? 'progress' : 'neutral', n > 0)}${v.queueButton ? B.btn(v.queueButton, 'queue') : ''}${B.btn(v.newButton, 'new', { v: 'primary' })}`);
  if (v.state === 'loading') return `${h}<div role="status"><p class="sr">Loading</p><div class="tiles">${'<div class="tile skel"></div>'.repeat(4)}</div><div class="bgrid">${'<div class="bcard skel" style="height:330px"></div>'.repeat(4)}</div></div>`;
  return `${h}${v.banner ? `<div data-b="alert" data-tone="warning" class="banner"><p>${esc(v.banner.text)}</p>${B.btn(v.banner.button, 'queue')}</div>` : ''}
  <div class="tiles" role="group" aria-label="Show builds by status">${v.tiles.map((t) => `<button type="button" class="tile" data-act="filter" data-arg="${t.id}" aria-pressed="${t.on}" style="--c:var(--${TILE_C[t.id]})"><span class="tile-n">${t.count}</span><span class="tile-l">${t.label}</span>${bundle(t.count)}</button>`).join('')}</div>
  ${v.filterLine ? `<p class="filterline">${esc(v.filterLine)} ${B.btn(v.showAll, 'filter', { arg: 'all', v: 'link' })}</p>` : ''}
  ${v.draft ? `<section class="draftcard" aria-label="Draft"><div><strong>${esc(v.draft.title)}</strong><p>${esc(v.draft.body)}</p></div>${B.btn(v.draft.resume, 'new', { v: 'primary' })}${B.btn(v.draft.discard, 'wiz.discard', { v: 'ghost' })}</section>` : ''}
  ${v.empty ? `<div data-b="empty" class="bigempty"><h2>${esc(v.empty.title)}</h2><p>${esc(v.empty.body)}</p>${B.btn(v.empty.button, 'new', { v: 'primary' })}</div>` : ''}
  ${v.emptyFilter ? `<p data-b="empty">${esc(v.emptyFilter)}</p>` : ''}
  <div class="bgrid">${v.cards.map(buildCard).join('')}</div>`;
}

// ---------- Build detail: the weaving draft ----------
function tieTable(b, v) {
  const W = [S.set.wPresence, S.set.wText, S.set.wInteraction], names = ['Sections', 'Words', 'Buttons'], H = b.history, checking = b.status === 'qa_running';
  // rounds that can still come: empty rows, so the reader sees how many are left
  const left = D.FINAL.includes(b.status) || b.status === 'checked' ? 0 : Math.max(0, b.max_iterations - H.length - (checking ? 1 : 0));
  return `<table class="tt"><caption>How the match is counted</caption>
  <thead><tr><th scope="col">Rounds</th>${names.map((nm, i) => `<th scope="col"><span>${nm}</span><b style="--v:${(W[i] / 100).toFixed(2)}">${W[i]}%</b></th>`).join('')}<th scope="col">Match</th></tr></thead>
  <tbody>${H.map((h, i) => `<tr${i === H.length - 1 ? ' class="now"' : ''}><th scope="row">Round ${h.iter}</th>${h.sub.map((x) => `<td class="tv"><i style="--v:${x.toFixed(3)}">${Math.round(x * 100)}</i></td>`).join('')}<td class="tm"><strong>${pct(h.score)}</strong><small>${h.issues} differences</small></td></tr>`).join('')}
  ${checking ? `<tr class="pend"><th scope="row">Round ${H.length + 1}</th><td colspan="4">${esc(v.match.status)}</td></tr>` : !H.length ? `<tr class="pend"><td colspan="5">${esc(v.match.status)}</td></tr>` : ''}
  ${Array.from({ length: left }, (_, i) => `<tr class="todo"><th scope="row">Round ${H.length + (checking ? 2 : 1) + i}</th>${'<td class="tv"><i></i></td>'.repeat(3)}<td class="tm">—</td></tr>`).join('')}</tbody></table>`;
}
function matchStrip(v) {
  const m = v.match;
  return `<div class="match"><div class="m-fig"><p class="cap">${m.title}</p><p class="m-num"><strong${v.running ? ` data-bind="${v.id}.match"` : ''}>${m.pct == null ? '—' : m.pct + '%'}</strong><span>goal ${m.goal}%</span></p></div>
  <div class="m-mid"><div class="m-scale" style="--v:${m.f || 0};--g:${m.goalF}" role="img" aria-label="Match ${m.pct == null ? 'not checked' : m.pct + '%'}, goal ${m.goal}%"><i></i><b></b></div><p class="m-status" role="status">${esc(m.status)}</p></div>
  <div class="m-ctl"><div data-b="actions">${B.matchControls(v)}</div><p data-b="sync">${esc(m.sync.text)}${m.sync.button ? B.btn(m.sync.button, 'build.upload', { v: 'link' }) : ''}</p></div>
  ${m.upload ? `<div data-b="alert" data-tone="warning" role="alert"><p>${esc(m.upload.text)}</p><div data-b="actions">${m.upload.buttons.map((x) => B.btn(x.label, x.act, { v: x.v, arg: x.arg })).join('')}</div></div>` : ''}</div>`;
}
function detail(b) {
  const v = VM.detail(b);
  const progress = B.progressCard(v).replace('</header>', `</header><div class="closeup" data-slot="loom" data-mode="close" data-build="${b.id}"></div>`);
  return `<div class="page d-in"><header class="dhead"><div class="dh-name"><h1 id="d-title" tabindex="-1">${esc(v.name)}</h1>${B.pill(v.label, v.tone, v.running)}${v.score ? `<span class="dh-score">${v.score}</span>` : ''}</div>
  <div class="dh-act">${B.actionBar(v)}${B.links(v)}${B.btn('Close', 'close', { v: 'ghost' })}</div></header>
  <div class="d-grid"><section class="draft panel" aria-label="${esc(v.match.title)}" style="--thread:var(--ink)">
  <div class="dd-wrap"><div data-dd="${b.id}" data-size="lg"></div>${ddLegend()}</div><div class="draft-r">${tieTable(b, v)}</div>${matchStrip(v)}</section>
  <div class="d-side">${B.whatNow(v)}${progress}</div></div>
  <div class="d-tabs panel" id="d-tabs" style="--thread:var(--t5)">${B.detailTabs(v)}${B.tabBody(b)}</div></div>`;
}

// ---------- the other screens ----------
const wizard = () => `<div class="wiz">${B.wizHead()}${B.wizStepper()}<div class="wiz-body panel" style="--thread:var(--t0)">${B.wizBody()}</div>${B.wizFooter()}</div>`;
function projects() {
  const v = VM.projects(), s = v.saved;
  const card = (c) => { const b = build(c.id); return `<article class="pcard panel" style="--thread:var(--t4)"><div class="bc-pic">${b ? `${thumb(b)}<span class="bc-sw" data-dd="${c.id}" data-size="sw" data-h="30"></span>` : ''}</div>
  <div class="pc-body"><p class="bc-top">${c.statusLabel ? B.pill(c.statusLabel, c.tone) : ''}<span class="hint">${esc(c.when)}</span></p><h3>${esc(c.name)}</h3><code>${esc(c.path)}</code><p>${esc(c.summary)}</p>${B.btn(c.button, 'proj.open', { arg: c.id, tip: c.tip, aria: `${c.button}: ${c.name}` })}</div></article>`; };
  return `${head(v.heading, v.sub, B.btn(v.switchButton, 'workspace'))}
  <div class="ptools"><div class="search"><input type="search" data-m="proj.q" data-rr="input" value="${esc(v.search.value)}" placeholder="${esc(v.search.placeholder)}" aria-label="Search projects">${v.search.value ? B.btn('Clear', 'proj.clear', { v: 'ghost' }) : ''}</div>
  <label data-b="select">Sort <select data-m="proj.sort" data-rr>${v.sorts.map((o) => `<option value="${o.id}"${o.id === v.sort ? ' selected' : ''}>${o.label}</option>`).join('')}</select></label><span class="hint">${esc(v.sortHint)}</span></div>
  <div class="pfilter"><div data-b="chips" role="group" aria-label="Status">${v.statuses.map((x) => `<button type="button" data-chip aria-pressed="${x.on}" data-act="proj.status" data-arg="${x.id}">${esc(x.label)} <span data-count>${x.count}</span></button>`).join('')}</div>${v.countLine ? `<span class="hint">${esc(v.countLine)}</span>` : ''}</div>
  ${v.noMatch ? `<div data-b="empty" class="bigempty"><h2>${esc(v.noMatch.title)}</h2><p>${esc(v.noMatch.body)}</p></div>` : `<div class="pgrid">${v.cards.map(card).join('')}</div>`}
  <section class="saved panel" aria-labelledby="sv-t" style="--thread:var(--t3)"><header><h2 id="sv-t">${s.title}</h2><span class="hint">${s.count}</span><div class="search"><input type="search" data-m="proj.q2" data-rr="input" value="${esc(s.search.value)}" placeholder="${esc(s.search.placeholder)}" aria-label="Search saved projects">${s.search.value ? B.btn('Clear', 'proj.clear2', { v: 'ghost' }) : ''}</div></header>
  ${s.noMatch ? `<p data-b="empty">${esc(s.noMatch)}</p>` : `<ul class="savedlist">${s.cards.map((c) => `<li><span data-tag>${esc(c.badge)}</span><div><strong>${esc(c.name)}</strong> <code>${esc(c.handle)}</code><p>${esc(c.description)}</p></div><span class="hint">${esc(c.footer)}</span>${btn(c.button, 'proj.open', c.id, { fk: 'sv-' + c.id, aria: `${c.button}: ${c.name}` })}</li>`).join('')}</ul>`}</section>`;
}
const connections = () => { const v = VM.connections(); return `${head(v.heading, v.sub)}<div class="cgrid">${v.cards.map(B.connectionCard).join('')}</div>`; };
const settings = () => `${head('Settings', 'How Vibeport builds, checks, and keeps things safe.')}<div class="settings panel" style="--thread:var(--t4)">${B.settingsTabs()}${B.settingsBody()}</div>${B.saveBar()}`;
const screen = () => ({ home, builds, new: wizard, projects, settings: connections, preferences: settings, terminal: B.terminal, browser: B.browser }[S.route] || home)();

function gateView() {
  const G = D.GATE;
  return `<div class="gate"><div class="gate-warp"><div class="gw" aria-hidden="true">${Array.from({ length: 36 }, (_, i) => `<i style="--c:var(--t${Math.floor(i / 6) % 6})"></i>`).join('')}</div><p class="gate-brand">VIBEPORT</p><p class="gate-tag">${esc(G.tagline[0])}<br>${esc(G.tagline[1])}</p></div>
  <div class="gate-main"><div class="gate-in">${B.gateSteps()}<div class="panel" style="--thread:var(--t0)">${B.gateBody()}</div><p class="gate-foot">${esc(G.footer)}</p></div><div class="gate-demo">${B.demoMenu()}</div></div></div>`;
}
const splashView = () => `<div class="splash"><div class="sp-warp" aria-hidden="true">${Array.from({ length: 36 }, (_, i) => `<i style="--i:${i};--c:var(--t${Math.floor(i / 6) % 6})"></i>`).join('')}</div>${B.splash()}</div>`;

// ---------- overlays ----------
const seen = {}; let gameWas = false;
const fresh = (key) => { const f = !seen[key]; seen[key] = true; return f ? ' data-enter' : ''; };
function overlays() {
  const open = { engine: S.engineOpen, usage: S.usageOpen, video: S.videoOpen, keys: S.popup === 'keys', confirm: !!S.confirm };
  for (const k in open) if (!open[k]) seen[k] = false;
  let h = '';
  if (S.engineOpen) h += `<div class="scrim" data-act="engine.close"></div><aside class="engine" role="dialog" aria-modal="true" aria-labelledby="en-t"${fresh('engine')}><header><div><h2 id="en-t">AI engine</h2><p>Which AI builds your themes, and how much Vibeport has used.</p></div>${B.btn('Close', 'engine.close', { v: 'ghost' })}</header>${B.engineTabs()}<div class="engine-body" data-keep="engine">${B.engineBody()}</div></aside>`;
  for (const [key, html, close] of [['usage', B.usageDialog(), 'usage'], ['video', B.videoModal(), 'video'], ['keys', B.keysPopup(), 'popup.close'], ['confirm', B.confirm(), 'confirm.cancel']]) if (html) h += `<div class="modal"${fresh(key)}><div class="scrim" data-act="${close}"></div>${html}</div>`;
  el.over.innerHTML = h;
  if (S.gameOpen !== gameWas) { gameWas = S.gameOpen; el.game.innerHTML = S.gameOpen ? `<div class="modal" data-enter><div class="scrim" data-act="game"></div>${B.gameBox()}</div>` : ''; }
}

// ---------- the 3D loom: one canvas, moved to the slot of the screen that is showing ----------
const loomHost = Object.assign(document.createElement('div'), { className: 'loomhost' });
let loom; // undefined = not tried yet, null = no WebGL
function placeLoom() {
  const slot = S.boot === 'ok' && !S.gate ? $('[data-slot="loom"]', S.open && build(S.open) ? el.detail : el.main) : null;
  if (!slot) return void loomHost.remove();
  if (loom === undefined) loom = NOGL ? null : createLoom(loomHost);
  const b = build(slot.dataset.build) || null, wide = slot.dataset.mode === 'wide';
  if (!loom) {
    if (!wide) return void (slot.hidden = true);
    slot.dataset.flat = ''; slot.innerHTML = b ? `<div class="dd-wrap"><div data-dd="${b.id}" data-size="lg"></div>${ddLegend()}</div>` : `<div class="barewarp" role="img" aria-label="Bare threads, ready for your first build"></div>`;
    return;
  }
  slot.appendChild(loomHost);
  loom.show(b, slot.dataset.mode, wide ? VM.home().journey.labels : null);
}

// ---------- render ----------
// Kit work-around: B.btn writes pressed/expanded = true as a bare attribute and leaves it out when false.
// Give the attributes real values, so assistive technology and the CSS can read them.
function fixAria() {
  $$('[aria-pressed=""]').forEach((n) => n.setAttribute('aria-pressed', 'true'));
  $$('[aria-expanded=""]').forEach((n) => n.setAttribute('aria-expanded', 'true'));
  $$('[data-b="seg"] button:not([aria-pressed])').forEach((n) => n.setAttribute('aria-pressed', 'false'));
  $$('[data-b="disclosure"] > button:not([aria-expanded]), [data-menu]:not([data-b="menu"]) > button:not([aria-expanded])').forEach((n) => n.setAttribute('aria-expanded', 'false'));
}
// Scroll the build detail to its tabs. A plain tween: the browser's own smooth scroll stops when the live code scrolls.
function revealTabs() {
  const tabs = $('#d-tabs'), box = el.detail; if (!tabs) return;
  const from = box.scrollTop, to = Math.max(0, from + tabs.getBoundingClientRect().top - box.getBoundingClientRect().top - 62), t0 = performance.now();
  if (!motionOK() || S.frozen) return void (box.scrollTop = to);
  (function step(now) { const p = Math.min(1, (now - t0) / 280); box.scrollTop = from + (to - from) * p * p * (3 - 2 * p); if (p < 1 && S.open) requestAnimationFrame(step); })(t0);
}
let lastRoute = '', lastOpen = null, lastTab = S.tab.detail;
function render() {
  const v = VM.shell(), gate = S.boot === 'ok' && S.gate;
  el.full.innerHTML = (S.boot === 'loading' ? `<div class="boot" aria-busy="true"><div class="boot-warp" aria-hidden="true">${'<i></i>'.repeat(6)}</div></div>`
    : S.boot === 'offline' ? `<div class="boot">${B.bootOffline()}<div class="gate-demo">${B.demoMenu()}</div></div>` : gate ? gateView() : '') + (S.splash ? splashView() : '');
  el.app.hidden = S.boot !== 'ok' || !!gate;
  if (el.app.hidden) el.selv.innerHTML = el.beam.innerHTML = el.main.innerHTML = el.detail.innerHTML = '';
  else {
    const b = S.open && build(S.open);
    el.selv.innerHTML = selvedge(v); el.beam.innerHTML = beam(v);
    el.main.innerHTML = `<div class="page" data-route="${S.route}">${screen()}</div>`; el.main.inert = !!b;
    el.detail.hidden = !b; el.detail.innerHTML = b ? detail(b) : '';
    if (S.route !== lastRoute) el.main.scrollTop = 0;
    if (b && lastOpen !== b.id) { el.detail.scrollTop = 0; queueMicrotask(() => $('#d-title')?.focus({ preventScroll: true })); }
    // a newly chosen tab is brought into view, so its content is not left below the fold
    if (b && S.tab.detail !== lastTab) setTimeout(revealTabs, 30);
    lastRoute = S.route; lastOpen = b ? b.id : null; lastTab = S.tab.detail;
  }
  overlays(); placeLoom(); fillDD(true); fixAria();
  document.title = `${v.brand} · ${S.open && build(S.open) ? build(S.open).name : PLACE[S.route] || 'Home'}`;
}

on('render', render);
on('tick', () => { if (loom) loom.tick(); fillDD(false); });
on('feed', () => { const t = $('[data-thread]'); if (t) t.innerHTML = threadLines(VM.home().live.lines); });
on('toasts', () => (el.toasts.innerHTML = B.toasts()));
on('notice', () => { const n = $('#notice'); if (n) n.innerHTML = B.noticeBar(); });
on('theme', () => { if (loom) loom.theme(); });

// the drawdown: one tab stop, arrow keys inside, a read-out line, and flawed cells open Differences
const readout = (c, show) => { const r = c.closest('.dd-wrap')?.querySelector('.dd-read'); if (!r) return; r.toggleAttribute('data-on', show); r.querySelector('.dd-now').textContent = show ? c.getAttribute('aria-label') : ''; };
const cellOf = (e) => (e.target.closest ? e.target.closest('.dd-c') : null);
document.addEventListener('mouseover', (e) => { const c = cellOf(e); if (c) readout(c, true); });
document.addEventListener('mouseout', (e) => { const c = cellOf(e); if (c && c !== document.activeElement) readout(c, false); });
document.addEventListener('focusin', (e) => {
  const c = cellOf(e); if (!c) return;
  $$('.dd-c', c.parentElement).forEach((x) => (x.tabIndex = x === c ? 0 : -1));
  ddFocus[c.closest('[data-dd]').dataset.dd] = c.dataset.fk; readout(c, true);
});
document.addEventListener('focusout', (e) => { const c = cellOf(e); if (c) readout(c, false); });
document.addEventListener('keydown', (e) => {
  const c = cellOf(e); if (!c || !e.key.startsWith('Arrow')) return;
  const dc = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, dr = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
  const col = $$('.dd-c', c.parentElement).filter((x) => +x.dataset.c === +c.dataset.c + dc), next = col.find((x) => +x.dataset.r === +c.dataset.r + dr) || (dc ? col[col.length - 1] : null);
  if (next) { e.preventDefault(); next.focus(); }
});
document.addEventListener('click', (e) => {
  const c = e.target.closest ? e.target.closest('.dd-c[data-flaw]') : null; if (!c) return;
  const id = c.closest('[data-dd]').dataset.dd;
  S.tab.detail = 'diff'; S.tab.diffGroup = 'page';
  lastTab = ''; // always bring Differences into view, also when that tab was open already
  if (S.open === id) act('tab', 'detail:diff'); else act('open', id);
});
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => fillDD(false), 120); });

start();

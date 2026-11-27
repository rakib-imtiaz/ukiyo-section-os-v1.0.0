// Vibeport concept v1 "Register".
// A build is done when the copy lines up with the original. Printers call that register. The match score has
// three parts (every section is there / same words / buttons and menus work the same), so every build is drawn
// as three plates. Where they line up the mark is sharp and dark. Where they do not, you see coloured fringes.
import { S, D, on, start, changed, build, isRunning, issuesFor, esc, pct } from '../shared/core.js';
import * as VM from '../shared/vm.js';
import * as B from '../shared/blocks.js';
import { thumb } from '../shared/pics.js';
import '../shared/game.js';
import { makeBed, pageReport } from './scene.js';

const $ = (s, r = document) => r.querySelector(s);
const DIR = [[0, -1], [0.866, 0.5], [-0.866, 0.5]];
const CHECKS = [['c', 'Every section is there'], ['m', 'Same words'], ['y', 'Buttons and menus work the same']];
const CROPS = '<i class="crop tl"></i><i class="crop tr"></i><i class="crop bl"></i><i class="crop br"></i>';
const ui = { view: 'tilt', page: {}, hover: null, open: null, engine: false, tab: '', rot: 0, info: '', roomy: true };
const noGL = new URLSearchParams(location.search).has('nogl');
let bed = null, bedTried = false;

const subsOf = (b) => (b && b.history.length ? b.history[b.history.length - 1].sub : null);
/** The page on the bed: the one the user picked, else the page a running build is fixing now, else the first page. */
function routeOf(b) {
  const has = (r) => b.pages.some((p) => p.route === r);
  if (has(ui.page[b.id])) return ui.page[b.id];
  const open = isRunning(b) && issuesFor(b, b.history.length).find((i) => !i.info);
  return open && has(open.page) ? open.page : b.pages[0].route;
}
const pageOf = (b) => b.pages.find((p) => p.route === routeOf(b));
const store = (s) => esc(s).replace('.myshopify.com', '<wbr>.myshopify.com');
const head = (h, sub, right = '') => `<header class="head"><div><h1>${h}</h1><p class="sub">${esc(sub)}</p></div>${right ? `<div class="head-act">${right}</div>` : ''}</header>`;

// ---------- the register mark ----------
const target = (ring, hair) => `<circle r="22" stroke-width="${ring}"/><path d="M-38 0H38M0-38V38" stroke-width="${hair}"/>`;
/** Three copies of one target, one per plate. Each sits off centre by (1 - its score). All at 100% = one sharp mark. */
function mark(subs, size, f) {
  const [ring, hair] = size < 40 ? [11, 5] : size < 90 ? [7.5, 2.8] : [6.5, 2];
  const label = subs ? `Match ${pct(f)}: sections ${pct(subs[0])}, words ${pct(subs[1])}, buttons ${pct(subs[2])}` : 'Not checked yet';
  const body = subs ? subs.map((s, i) => { const o = Math.min(24, (1 - s) * 34); return `<g class="pl p${i}" transform="translate(${(DIR[i][0] * o).toFixed(1)} ${(DIR[i][1] * o).toFixed(1)})">${target(ring, hair)}</g>`; }).join('') : `<circle r="22" class="none" stroke-width="${ring}" stroke-dasharray="${size < 40 ? '15 8' : '9 8'}"/>`;
  return `<svg class="mark" width="${size}" height="${size}" viewBox="-64 -64 128 128" role="img" aria-label="${label}">${body}</svg>`;
}
const logo = (size) => `<svg class="mark" width="${size}" height="${size}" viewBox="-46 -46 92 92" aria-hidden="true">${[0, 1, 2].map((i) => `<g class="pl p${i}">${target(9, 4)}</g>`).join('')}</svg>`;
const legend = (b) => { const subs = subsOf(b); return `<ul class="legend">${CHECKS.map(([k, name], i) => `<li><i class="ink ${k}"></i><span>${name}</span><b>${subs ? pct(subs[i]) : '—'}</b></li>`).join('')}</ul>`; };
/** The scores of each round as a small step chart, with the goal as a dashed line. */
function stepChart(scores, goalF, rounds) {
  const W = 108, H = 34, n = Math.max(rounds || 5, scores.length), x = (i) => (2 + (i * (W - 4)) / n).toFixed(1), y = (f) => (H - 3 - Math.max(0, (f - 0.4) / 0.6) * (H - 7)).toFixed(1);
  const goal = `<line class="goal" x1="2" x2="${W - 2}" y1="${y(goalF)}" y2="${y(goalF)}"/>`;
  if (!scores.length) return `<svg class="stepchart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="No checks yet. Goal ${pct(goalF)}.">${goal}</svg>`;
  const d = scores.map((f, i) => `${i ? 'L' : 'M'}${x(i)} ${y(f)}H${x(i + 1)}`).join('');
  return `<svg class="stepchart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Match by round: ${scores.map(pct).join(', ')}. Goal ${pct(goalF)}.">${goal}<path d="${d}"/><rect x="${x(scores.length) - 2.5}" y="${y(scores[scores.length - 1]) - 2.5}" width="5" height="5"/></svg>`;
}

// ---------- the proofing bed panel ----------
const bedHead = (b, where) => `${where === 'detail' ? `<span class="lab">Match, page by page</span><strong>${esc(pageOf(b).name)} page</strong>` : `<span class="lab">${isRunning(b) ? 'Building now' : 'Selected'}</span><strong>${esc(b.name)}</strong><span class="pg">${esc(pageOf(b).name)} page</span>`}${bed ? `<button type="button" data-v1="view" data-fk="bed-view" aria-pressed="${ui.view === 'top'}">${ui.view === 'top' ? 'Tilt' : 'Look straight down'}</button>` : ''}`;
function bedInfo(b, where) {
  const p = pageOf(b), f = b.last_score;
  const chips = `<div class="pagechips" role="group" aria-label="Pages of ${esc(b.name)}">${b.pages.map((x) => `<button type="button" data-v1="page" data-arg="${esc(x.route)}" data-fk="pg-${esc(x.route)}" aria-pressed="${x.route === p.route}">${esc(x.name)} <small>${x.built}/${x.planned}</small></button>`).join('')}</div>`;
  const cap = `<p class="bedcap">${subsOf(b) ? 'The closer the three plates line up, the closer the match.' : 'The three plates appear after the first check.'}</p>`;
  if (where === 'detail' && ui.roomy) return cap + chips;   // the large bed carries the section names and notes itself
  const R = pageReport(b, p.route), flagged = R.rows.filter((r) => r.note);   // the small bed has no labels: say it in words here
  const notes = !R.written ? `<li data-k="x"><b>${esc(p.name)} page</b> not written</li>` : flagged.slice(0, 3).map((r) => `<li data-k="${r.k}"><b>${esc(r.o.name)}</b> ${r.note}</li>`).join('') + (flagged.length > 3 ? `<li>and ${flagged.length - 3} more</li>` : '');
  if (where === 'detail') return `${cap}${chips}${notes ? `<ul class="bednotes">${notes}</ul>` : ''}`;
  return `${cap}${chips}${notes ? `<ul class="bednotes">${notes}</ul>` : ''}<div class="bed-sum"><p class="bigfig sm"><strong${f == null ? ' class="none"' : ''}>${f == null ? '—' : Math.round(f * 100)}</strong>${f == null ? '' : '<span>%</span>'}<small>${f == null ? 'not checked yet' : `match · goal ${pct(b.score_threshold)}`}</small></p>${legend(b)}</div>`;
}
const bedBox = (b, where) => `<section class="bedbox" data-where="${where}" aria-label="Proofing bed"><header id="bed-head">${bedHead(b, where)}</header><div class="bedview" data-bed="${b.id}"></div><div id="bed-info">${(ui.info = bedInfo(b, where))}</div></section>`;
function showBed() {
  const slot = $('[data-bed]'), b = slot && build(slot.dataset.bed); if (!b) return;
  if (!bedTried) { bedTried = true; bed = noGL ? null : makeBed(); if (bed) { bed.theme(S.dark); const h = $('#bed-head'); if (h) h.innerHTML = bedHead(b, slot.parentNode.dataset.where); } }
  const where = slot.parentNode.dataset.where, roomy = !!bed && where === 'detail' && slot.clientWidth >= 500;   // is there room for labels beside the bed?
  if (roomy !== ui.roomy) { ui.roomy = roomy; $('#bed-info').innerHTML = ui.info = bedInfo(b, where); }
  if (bed) { bed.mount(slot); bed.setLabels(roomy); bed.setView(ui.view); bed.show(b, routeOf(b)); }
  else slot.innerHTML = `<div class="bed-fallback">${mark(subsOf(b), 196, b.last_score)}<p>${esc(pageOf(b).name)} page · ${pageOf(b).built} of ${pageOf(b).planned} sections written</p></div>`;
}

// ---------- Home ----------
const homeBuild = (v) => build(ui.hover) || build(v.live.build) || build(v.table.rows[0]?.id);
function activityBody(v) {
  const lines = v.live.lines, li = (l) => `<li data-lv="${l.lv}"><time>${esc(l.t)}</time><span>${esc(l.text)}</span></li>`;
  if (S.look !== 'b') return `<ol data-b="feed">${lines.slice(-7).map(li).join('')}</ol>`;
  const last = lines[lines.length - 1];
  return `${last ? `<p class="headline" data-lv="${last.lv}"><time>${esc(last.t)}</time>${esc(last.text)}</p>` : ''}<ol data-b="feed" class="older">${lines.slice(-5, -1).reverse().map(li).join('')}</ol>`;
}
function journey(j) {
  return `<section class="journey" aria-labelledby="jr-t"><h2 id="jr-t">${esc(j.caption)}</h2><div class="jr" data-state="${j.state}">
  <figure><figcaption><span class="lab">1</span>${j.labels[0]}</figcaption><div class="jsheet">${j.sections.map((s) => `<span>${s.name}</span>`).join('')}</div></figure>
  <figure><figcaption><span class="lab">2</span>${j.labels[1]}</figcaption><div class="jplates" aria-hidden="true"><i class="p0"></i><i class="p1"></i><i class="p2"></i></div></figure>
  <figure><figcaption><span class="lab">3</span>${j.labels[2]}</figcaption><div class="jsheet reg">${j.sections.map((s) => `<code>${s.file}</code>`).join('')}</div></figure></div></section>`;
}
function screenHome() {
  const v = VM.home(), top = head(v.heading, v.sub);
  if (v.state === 'loading') return `${top}<div class="loading" role="status"><p class="lab">${v.loading}</p>${'<div class="skel"></div>'.repeat(5)}</div>`;
  if (v.state === 'error') return `${top}<div data-b="alert" data-tone="danger" role="alert"><div><strong>${v.error.title}</strong><p>${v.error.body}</p></div>${B.btn(v.error.button, 'demo.home', { arg: 'ok', v: 'primary' })}</div>`;
  if (v.state === 'empty') {
    const e = v.empty;
    return `${top}<div class="first"><div class="first-main"><h2>${e.title}</h2><p>${e.body}</p><ol class="first-steps">${e.steps.map((s, i) => `<li><span class="n p${i}">${i + 1}</span>${s}</li>`).join('')}</ol>
    <p class="first-tag">${e.tagline[0]}<b data-rot>${e.tagline[1][0]}</b>${e.tagline[2]}</p>${B.btn(e.button, 'new', { v: 'primary' })}</div>
    <button type="button" class="videocard" data-act="video"><span class="lab">${e.video.eyebrow}</span><strong>${e.video.title}</strong><span>${e.video.body}</span><span class="len">Play · ${e.video.length}</span></button></div>`;
  }
  const b = homeBuild(v), L = v.live;
  const slips = v.alerts.length ? `<section aria-labelledby="needs-t"><h2 class="sec" id="needs-t">${v.alertsTitle}<span class="count">${v.alerts.length}</span></h2><div class="slips">${v.alerts.map((a) => `<article class="slip" data-tone="${a.tone}"><div class="slip-h"><button type="button" class="name" data-act="open" data-arg="${a.id}" data-fk="slip-${a.id}">${esc(a.name)}</button>${B.pill(a.label, a.tone)}</div><p>${esc(a.sentence)}</p><button type="button" data-v="primary" data-act="home" data-arg="${a.id}" data-fk="slipact-${a.id}" aria-label="${esc(a.action)}: ${esc(a.name)}">${esc(a.action)}</button></article>`).join('')}</div></section>` : '';
  const rows = v.table.rows.map((r) => `<tr data-row="${r.id}"${b && b.id === r.id ? ' data-on' : ''}><td class="c-mark">${mark(subsOf(build(r.id)), 26, r.matchF)}</td>
    <th scope="row"><button type="button" class="name" data-act="open" data-arg="${r.id}" data-fk="row-${r.id}">${esc(r.name)}</button><span class="store-sub">${store(r.store)}</span></th>
    <td class="c-store">${store(r.store)}</td><td>${B.pill(r.label, r.tone, r.running)}</td><td class="num">${r.match}</td><td class="c-round">${r.round.replace(/^Round /, '')}</td>
    <td class="c-act"><button type="button" data-act="home" data-arg="${r.id}" data-fk="rowact-${r.id}" aria-label="${esc(r.action)}: ${esc(r.name)}">${esc(r.action)}</button></td></tr>`).join('');
  const table = `<section aria-labelledby="latest-t"><h2 class="sec" id="latest-t">${v.table.title}</h2><table class="tbl"><thead><tr><th><span class="sr">Register mark</span></th>${v.table.cols.map((c, i) => `<th${i === 1 ? ' class="c-store"' : ''}>${c || '<span class="sr">Action</span>'}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></section>`;
  const act = `<section class="act" aria-labelledby="act-t"><header><h2 class="sec" id="act-t">${L.title}</h2>${B.pill(L.badge, L.isLive ? 'progress' : 'neutral', L.isLive)}<div data-b="seg" role="group" aria-label="Look of the live activity">${B.btn('Slip', 'look', { arg: 'a', pressed: S.look !== 'b' })}${B.btn('Headline', 'look', { arg: 'b', pressed: S.look === 'b' })}</div></header><h3>${esc(L.heading)}</h3><div id="act-body" aria-live="polite">${activityBody(v)}</div></section>`;
  return `${top}<div class="home-cols"><div class="home-left">${slips}${table}<div class="foot-act">${B.btn(v.footer.primary, 'new', { v: 'primary' })}${B.btn(v.footer.how, 'video')}${B.btn(v.footer.all, 'go', { arg: 'builds', v: 'ghost' })}</div>${journey(v.journey)}</div>
  <div class="home-right">${b ? bedBox(b, 'home') : ''}${act}</div></div>`;
}
function refreshBed() {   // another row was hovered or focused: change the bed without re-drawing the screen
  const v = VM.home(), b = homeBuild(v), slot = $('[data-bed]'); if (!b || !slot) return;
  slot.dataset.bed = b.id; $('#bed-head').innerHTML = bedHead(b, 'home'); $('#bed-info').innerHTML = ui.info = bedInfo(b, 'home');
  document.querySelectorAll('[data-row]').forEach((tr) => tr.toggleAttribute('data-on', tr.dataset.row === b.id));
  showBed();
}

// ---------- Builds ----------
function proofCard(c) {
  const b = build(c.id);
  return `<article class="proof" data-act="open" data-arg="${c.id}" data-fk="card-${c.id}" tabindex="0" role="link" aria-label="Open ${esc(c.name)}">
  <div class="proof-pic">${CROPS}${thumb(b)}<span class="proof-mark">${mark(c.subs, 56, c.matchF)}</span></div>
  <div class="proof-top">${B.pill(c.label, c.tone, c.running)}<span data-menu class="kebab"><button type="button" data-act="menu" data-arg="${c.id}" aria-label="Actions for ${esc(c.name)}" aria-haspopup="menu" aria-expanded="${c.menuOpen}">⋮</button>${c.menuOpen ? B.menu(c.menu, `Actions for ${c.name}`) : ''}</span></div>
  <h3>${esc(c.name)}</h3><p class="proof-sub">${esc(c.sub)}</p>
  <div class="proof-meter"><div><span class="lab"><span data-bind="${c.id}.written">${pct(c.progress)}</span> written</span>${B.bar(c.progress, 'Sections written').replace('style="', `data-bind-var="--v=${c.id}.writtenF" style="`)}</div><div><span class="lab">Match by round</span>${stepChart(c.spark, c.goalF, b.max_iterations)}</div></div>
  <p class="facts"><span>${c.position}</span><span>${c.matchText}</span><span data-bind="${c.id}.cardTime">${c.time}</span></p><p class="proof-store">${esc(c.store)}</p></article>`;
}
function screenBuilds() {
  const v = VM.builds(), busy = !v.pill.startsWith('Nothing');
  let h = head(v.heading, v.sub, `${B.pill(v.pill, busy ? 'progress' : 'neutral', busy)}${v.queueButton ? B.btn(v.queueButton, 'queue') : ''}${B.btn(v.newButton, 'new', { v: 'primary' })}`);
  if (v.state === 'loading') return `${h}<div class="tiles" role="status" aria-label="Loading builds">${'<div class="tile skel"></div>'.repeat(4)}</div><div class="grid3">${'<div class="proof skel"></div>'.repeat(4)}</div>`;
  if (v.banner) h += `<div data-b="alert" data-tone="warning"><p>${v.banner.text}</p>${B.btn(v.banner.button, 'queue')}</div>`;
  h += `<div class="tiles" role="group" aria-label="Filter builds">${v.tiles.map((t) => `<button type="button" class="tile" data-tile="${t.id}" data-act="filter" data-arg="${t.id}" aria-pressed="${t.on}"><span class="num">${t.count}</span><span class="tl-l">${t.label}</span></button>`).join('')}</div>`;
  if (v.filterLine) h += `<p class="filterline">${v.filterLine} ${B.btn(v.showAll, 'filter', { arg: 'all', v: 'link' })}</p>`;
  if (v.draft) h += `<section class="draft" aria-label="Draft"><div><h3>${esc(v.draft.title)}</h3><p>${v.draft.body}</p></div><div data-b="actions">${B.btn(v.draft.resume, 'new', { v: 'primary' })}${B.btn(v.draft.discard, 'wiz.discard', { v: 'ghost' })}</div></section>`;
  if (v.empty) return `${h}<div data-b="empty"><h3>${v.empty.title}</h3><p>${v.empty.body}</p>${B.btn(v.empty.button, 'new', { v: 'primary' })}</div>`;
  if (v.emptyFilter) return `${h}<p data-b="empty">${v.emptyFilter}</p>`;
  return `${h}<div class="grid3">${v.cards.map(proofCard).join('')}</div>`;
}

// ---------- Build detail ----------
const wedge = (b) => b.pages.map((p) => `<span class="wp" title="${esc(p.name)}: ${p.built} of ${p.planned} sections written"><span class="cells">${p.sections.map((_, i) => `<i${i < p.built ? ' class="on"' : ''}></i>`).join('')}</span><small>${esc(p.name)}</small></span>`).join('');
function progress(v, b) {
  const p = v.progress, id = v.id;
  return `<section data-b="card" data-kind="progress" aria-labelledby="pg-t"><header><h3 class="sec" id="pg-t">${p.title}</h3><p data-sub>${esc(p.sub)}</p></header>
  <div class="pg-row"><p class="bigfig sm" title="${esc(p.figureTip)}"><strong data-bind="${id}.written">${p.figure}</strong><small>${p.figureLabel}</small></p>${p.sentence ? `<p data-b="sentence" data-tone="${p.sentence.tone}"${p.sentence.tone === 'stuck' ? '' : ` data-bind="${id}.sentence"`}>${esc(p.sentence.text)}</p>` : ''}</div>
  <div class="wedge" data-wedge="${id}" role="img" aria-label="Sections written on each page">${wedge(b)}</div>
  ${p.stuck ? `<div data-b="alert" data-tone="warning" role="alert"><p>${esc(p.stuck.text)}</p><div data-b="actions">${p.stuck.buttons.map((x, i) => B.btn(x.label, x.act, { v: i ? '' : 'primary' })).join('')}</div></div>` : ''}
  ${p.finish ? `<div data-b="alert" data-tone="info"><p>${esc(p.finish.text)}</p>${B.btn(p.finish.button, 'build.finish')}</div>` : ''}
  <dl data-b="stats">${p.stats.map((s) => `<div><dt>${s.l}</dt><dd><span data-bind="${id}.${s.k}">${esc(s.v)}</span>${s.extra ? ` <small data-bind="${id}.eta">${esc(s.extra)}</small>` : ''}</dd></div>`).join('')}</dl>
  ${p.cost ? `<p data-b="cost" data-bind="${id}.cost">${esc(p.cost)}</p>` : ''}${p.notes.map((n) => B.note(n, 'info')).join('')}
  ${p.running ? `<div data-b="disclosure">${B.btn(p.running.label, 'ui', { arg: 'running', expanded: p.running.open, v: 'link' })}${p.running.open ? `<ul data-b="jobs">${p.running.items.map((j) => `<li><strong>${esc(j.label)}</strong><span>${esc(j.last)}</span><time>${j.time}</time></li>`).join('')}</ul>` : ''}</div>` : ''}
  <div data-b="disclosure">${B.btn(p.steps.label, 'ui', { arg: 'steps', expanded: p.steps.open, v: 'link' })}${p.steps.open ? B.stepList(p.steps.list) : ''}</div>
  <div data-b="disclosure">${B.btn(p.pages.label, 'ui', { arg: 'pages', expanded: p.pages.open, v: 'link' })}${p.pages.open ? `<ul data-b="pages">${p.pages.list.map((x) => `<li><span>${esc(x.name)}</span>${B.bar(x.planned ? x.built / x.planned : 0)}<span>${x.built}/${x.planned}</span></li>`).join('')}</ul>` : ''}</div></section>`;
}
function matchBlock(v, b) {
  const m = v.match;
  return `<section class="match" aria-labelledby="mt-t"><h3 class="sec" id="mt-t">${m.title}</h3>
  <div class="match-row">${mark(m.subs, 132, m.f)}<div class="match-fig"><p class="bigfig"><strong${m.pct == null ? ' class="none"' : ''}>${m.pct == null ? '—' : m.pct}</strong>${m.pct == null ? '' : '<span>%</span>'}</p>
  <div class="scale" style="--v:${m.f || 0};--g:${m.goalF}" role="img" aria-label="Match ${m.pct == null ? 'not checked' : m.pct + '%'}, goal ${m.goal}%"><i></i><b></b></div><p class="goal">goal ${m.goal}%</p></div>${legend(b)}</div>
  <p class="match-status"${m.running ? ' data-live' : ''}>${esc(m.status)}</p>
  <div class="match-act">${m.running || m.check ? `<div data-b="actions">${B.matchControls(v)}</div>` : '' /* kit: matchControls has no buttons for a build that is still preparing or writing, and throws */}<p data-b="sync">${esc(m.sync.text)}${m.sync.button ? B.btn(m.sync.button, 'build.upload', { v: 'link' }) : ''}</p></div>
  ${m.upload ? `<div data-b="alert" data-tone="warning" role="alert"><p>${esc(m.upload.text)}</p><div data-b="actions">${m.upload.buttons.map((x) => B.btn(x.label, x.act, { v: x.v, arg: x.arg })).join('')}</div></div>` : ''}</section>`;
}
function detail(b) {
  const v = VM.detail(b);
  return `<div class="over${S.open !== ui.open ? ' enter' : ''}"><div class="over-scrim" data-act="close"></div><div class="wrap detail">${CROPS}<section class="sheet" data-keep="s-detail" aria-label="Build: ${esc(v.name)}">
  <div class="d-top"><div class="d-title"><h2>${esc(v.name)}</h2>${B.pill(v.label, v.tone, v.running)}${v.score ? `<span class="d-score"><span class="lab">Match</span><b data-bind="${v.id}.match1">${v.score}</b></span>` : ''}</div>${B.btn('Close', 'close', { v: 'ghost', aria: 'Close the build details' })}</div>
  <div class="d-bar">${B.actionBar(v)}${B.links(v)}</div>
  <div class="d-cols"><div class="d-left">${bedBox(b, 'detail')}${matchBlock(v, b)}</div><div class="d-right">${progress(v, b)}${B.whatNow(v)}</div></div>
  <div class="d-tabs">${B.detailTabs(v)}</div>${B.tabBody(b)}</section></div></div>`;
}

// ---------- the other screens ----------
const screenNew = () => `<div class="wiz">${B.wizHead()}<div class="wiz-cols"><aside class="wiz-side">${B.wizStepper()}</aside><div class="wiz-body">${B.wizBody()}${B.wizFooter()}</div></div></div>`;
function screenProjects() {
  const v = VM.projects(), s = v.saved;
  const card = (c) => { const b = build(c.id); return `<article class="proj"><div class="proof-pic">${CROPS}${b ? thumb(b) : '<div class="nopic"></div>'}</div><div class="proj-h"><h3>${esc(c.name)}</h3>${c.statusLabel ? B.pill(c.statusLabel, c.tone) : ''}</div><p class="path">${esc(c.path)}</p><p class="proj-sum">${esc(c.summary)}</p><div class="proj-f"><span class="hint">${esc(c.when)}</span><button type="button" data-act="proj.open" data-arg="${c.id}" data-fk="proj-${c.id}" title="${esc(c.tip)}">${c.button}</button></div></article>`; };
  return `${head(v.heading, v.sub, B.btn(v.switchButton, 'workspace'))}
  <div class="toolbar"><div class="search"><input type="search" data-m="proj.q" data-rr="input" value="${esc(v.search.value)}" placeholder="${esc(v.search.placeholder)}" aria-label="Search projects">${v.search.value ? B.btn('Clear', 'proj.clear', { v: 'ghost' }) : ''}</div>
  <label data-b="select">Sort <select data-m="proj.sort" data-rr>${v.sorts.map((o) => `<option value="${o.id}"${o.id === v.sort ? ' selected' : ''}>${o.label}</option>`).join('')}</select></label><span class="hint">${esc(v.sortHint)}</span></div>
  <div data-b="chips" role="group" aria-label="Filter by status">${v.statuses.map((x) => `<button type="button" data-chip data-act="proj.status" data-arg="${x.id}" aria-pressed="${x.on}">${esc(D.STATUS[x.id]?.label || x.label)} <span data-count>${x.count}</span></button>`).join('')}${v.countLine ? `<span class="hint">${v.countLine}</span>` : ''}</div>
  ${v.noMatch ? `<div data-b="empty"><h3>${esc(v.noMatch.title)}</h3><p>${v.noMatch.body}</p></div>` : `<div class="grid3">${v.cards.map(card).join('')}</div>`}
  <section class="saved" aria-labelledby="sv-t"><h2 class="sec" id="sv-t">${s.title}<span class="count">${s.count}</span></h2>
  <div class="toolbar"><div class="search"><input type="search" data-m="proj.q2" data-rr="input" value="${esc(s.search.value)}" placeholder="${esc(s.search.placeholder)}" aria-label="Search saved projects">${s.search.value ? B.btn('Clear', 'proj.clear2', { v: 'ghost' }) : ''}</div></div>
  ${s.noMatch ? `<p data-b="empty">${esc(s.noMatch)}</p>` : `<ul class="savedlist">${s.cards.map((c) => `<li><span data-tag>${c.badge}</span><div><strong>${esc(c.name)}</strong> <code>${esc(c.handle)}</code><p>${esc(c.description)}</p></div><span class="hint">${esc(c.footer)}</span><button type="button" data-act="proj.open" data-arg="${c.id}" data-fk="saved-${c.id}" aria-label="Open ${esc(c.name)}">${c.button}</button></li>`).join('')}</ul>`}</section>`;
}
const screenConnections = () => { const v = VM.connections(); return `${head(v.heading, v.sub)}<div class="conns">${v.cards.map(B.connectionCard).join('')}</div>`; };
const screenSettings = () => `${head('Settings', 'How Vibeport builds, checks, and keeps things safe.')}${B.settingsTabs()}<div class="measure">${B.settingsBody()}</div>${B.saveBar()}`;
const SCREENS = { home: screenHome, builds: screenBuilds, new: screenNew, projects: screenProjects, settings: screenConnections, preferences: screenSettings, terminal: () => B.terminal(), browser: () => B.browser() };
const NAMES = { home: 'Home', builds: 'Builds', new: 'New build', projects: 'Projects', settings: 'Connections', preferences: 'Settings', terminal: 'Terminal', browser: 'Browser' };

// ---------- shell, overlays, full-window states ----------
function shell(inner, over) {
  const v = VM.shell(), tone = (n) => (n.id === 'home' && v.counts.needs ? 'warning' : n.id === 'builds' && v.counts.running ? 'progress' : '');
  const item = (id, label, active, note, t, dev) => `<a class="nav" href="#${id}"${active ? ' aria-current="page"' : ''}><i class="patch" data-tone="${t}"></i><span class="nl"><span>${label}${dev ? ' <span data-tag>dev</span>' : ''}</span>${note ? `<small>${esc(note)}</small>` : ''}</span><i class="reach"></i></a>`;
  const b = S.open && build(S.open), date = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  return `<div class="app"><aside class="rail"><a class="brand" href="#home" aria-label="${v.brand}: Home">${logo(26)}<span>${v.brand}</span></a>
  <nav aria-label="Main">${v.nav.map((n) => item(n.id, n.label, n.active, n.note, tone(n), n.dev)).join('')}</nav>
  <div class="rail-foot"><button type="button" class="enginecard" data-act="engine" aria-haspopup="dialog"><span class="lab">${v.engine.label}</span><span class="st" data-tone="${v.engine.tone}">${v.engine.status}</span></button>
  ${item(v.settings.route, v.settings.label, v.settings.active, '', '')}
  <button type="button" class="darksw" role="switch" aria-checked="${v.dark.on}" data-act="dark"><span>${v.dark.label}</span><i></i></button>${B.demoMenu()}</div></aside>
  <main class="main"${b ? ' data-over' : ''}><div class="slug"><span>${v.brand} · ${NAMES[S.route] || ''}${b ? ' · ' + esc(b.name) : ''} · ${date}</span><span data-b="pill" data-tone="${v.health.tone === 'ok' ? 'success' : v.health.tone}" role="status"${v.health.tip ? ` title="${esc(v.health.tip)}"` : ''}>${esc(v.health.text)}</span></div>
  <div class="wrap">${CROPS}<section class="sheet" data-keep="s-${S.route}" data-route="${S.route}" aria-label="${NAMES[S.route] || ''}">${inner}</section></div>${over}</main></div>`;
}
const scrim = (html, cls = '') => (html ? `<div class="scrim ${cls}">${html}</div>` : '');
function overlays() {
  const engine = S.engineOpen ? `<div class="scrim side${ui.engine ? '' : ' enter'}"><div class="scrim-bg" data-act="engine.close"></div><aside class="wrap engine" role="dialog" aria-modal="true" aria-labelledby="en-t">${CROPS}<div class="sheet" data-keep="engine"><header class="en-head"><div><h2 id="en-t">AI engine</h2><p class="sub">Which AI builds your themes, and how much Vibeport has used.</p></div>${B.btn('Close', 'engine.close', { v: 'ghost' })}</header>${B.engineTabs()}${B.engineBody()}</div></aside></div>` : '';
  return engine + scrim(B.usageDialog(), 'wide') + scrim(B.videoModal()) + scrim(B.keysPopup()) + scrim(B.gameBox()) + scrim(B.confirm());
}
function gate() {
  const G = D.GATE;
  return `<div class="gate"><div class="gate-bed"><p class="brand">${logo(30)}<span>VIBEPORT</span></p><div class="gate-tag">${logo(168)}<h1>${esc(G.tagline[0])}</h1><p>${esc(G.tagline[1])}</p></div><div class="gate-foot"><p>${esc(G.footer)}</p>${B.demoMenu()}</div></div>
  <div class="wrap gate-sheet">${CROPS}<main class="sheet" data-keep="gate">${B.gateSteps()}${B.gateBody()}</main></div></div>${scrim(B.confirm())}`;
}
const boot = () => (S.boot === 'offline' ? `<div class="full"><div class="wrap mini">${CROPS}<main class="sheet">${B.bootOffline()}</main></div><div class="full-demo">${B.demoMenu()}</div></div>` : '<div class="full" role="status" aria-label="Loading"><svg class="mark" width="72" height="72" viewBox="-64 -64 128 128" aria-hidden="true"><circle r="22" class="none" stroke-width="7" stroke-dasharray="9 8"/></svg></div>');
const splash = () => `<div class="splash" data-b="splash" role="dialog" aria-label="${D.SPLASH.brand}"><p class="sp-word" data-brand>${CROPS}<span class="base">${D.SPLASH.brand}</span>${[0, 1, 2].map((i) => `<span class="pl p${i}" aria-hidden="true">${D.SPLASH.brand}</span>`).join('')}</p><p data-tagline>${D.SPLASH.tagline}</p>${B.btn(D.SPLASH.skip, 'splash', { v: 'ghost' })}</div>`;

// ---------- render ----------
function render() {
  const sp = $('#splash');
  if (S.splash) { if (!sp.firstChild) sp.innerHTML = splash(); } else if (sp.firstChild) sp.innerHTML = '';
  if (S.route !== 'home') ui.hover = null;
  const b = S.open ? build(S.open) : null;
  $('#app').innerHTML = S.boot !== 'ok' ? boot() : S.gate ? gate() : shell((SCREENS[S.route] || screenHome)(), b ? detail(b) : '') + overlays();
  showBed();
  // a tab was picked (or the build was opened on a tab): bring the tab's content into view
  const reveal = b && S.tab.detail !== 'activity' && (S.open !== ui.open || S.tab.detail !== ui.tab);
  Object.assign(ui, { open: S.open, engine: S.engineOpen, tab: S.tab.detail });
  if (reveal) requestAnimationFrame(() => { const sh = $('.detail .sheet'), tabs = $('.d-tabs'), top = $('.d-top'); if (sh && tabs) sh.scrollTop += tabs.getBoundingClientRect().top - sh.getBoundingClientRect().top - top.offsetHeight - 6; });
}
/** Once a second: the small live things that need no full re-draw. */
function live() {
  const slot = $('[data-bed]'), b = slot && build(slot.dataset.bed);
  if (b) {
    if (bed) bed.show(b, routeOf(b));
    const el = $('#bed-info'), h = bedInfo(b, slot.parentNode.dataset.where);
    if (h !== ui.info) { const fk = el.contains(document.activeElement) && document.activeElement.dataset.fk; el.innerHTML = ui.info = h; if (fk) el.querySelector(`[data-fk="${fk}"]`)?.focus(); }
  }
  document.querySelectorAll('[data-wedge]').forEach((el) => { const x = build(el.dataset.wedge), h = x && wedge(x); if (h && el.dataset.h !== String(h.length + x.files)) { el.innerHTML = h; el.dataset.h = h.length + x.files; } });
}

on('render', render);
on('tick', live);
on('feed', () => { const el = $('#act-body'); if (el) el.innerHTML = activityBody(VM.home()); });
on('toasts', () => ($('#toasts').innerHTML = B.toasts()));
on('notice', () => ($('#notice').innerHTML = B.noticeBar()));
on('theme', () => bed && bed.theme(S.dark));

// this variant's own controls: the bed's view, the page chips, and "the row you point at goes on the bed"
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-v1]'); if (!el) return;
  if (el.dataset.v1 === 'view') ui.view = ui.view === 'top' ? 'tilt' : 'top';
  if (el.dataset.v1 === 'page') { const slot = $('[data-bed]'); if (slot) ui.page[slot.dataset.bed] = el.dataset.arg; }
  changed();
});
const point = (e) => { const tr = e.target.closest && e.target.closest('[data-row]'); if (tr && tr.dataset.row !== (ui.hover || $('[data-bed]')?.dataset.bed)) { ui.hover = tr.dataset.row; refreshBed(); } };
document.addEventListener('pointerover', point);
document.addEventListener('focusin', point);
let resizing = 0;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(changed, 150); });
setInterval(() => { const el = $('[data-rot]'), w = D.WIZ.taglines; if (el && !S.frozen && document.body.dataset.motion !== 'off') el.textContent = w[(ui.rot = (ui.rot + 1) % w.length)]; }, 2600);

start();

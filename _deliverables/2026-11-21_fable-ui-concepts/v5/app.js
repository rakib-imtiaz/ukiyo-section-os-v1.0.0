// v5 "Stringline": the render code. Time runs left to right, and every build is a string that climbs to its goal line.
// The page is a few fixed regions. Each one is re-written only when its HTML changes, so the 3D canvas,
// the scroll positions and the open panels stay in place between re-draws.
import { S, D, on, start, build, isRunning, totals, esc, clock } from '../shared/core.js';
import * as VM from '../shared/vm.js';
import * as B from '../shared/blocks.js';
import { thumb } from '../shared/pics.js';
import '../shared/game.js';
import { makeClimb, bc, hueIx, spark, PARTS } from './chart.js';

const $ = (id) => document.getElementById(id), app = $('app');
const R = Object.fromEntries(['main', 'sheet', 'rail', 'engine', 'veil', 'cover', 'splash', 'toasts'].map((k) => [k, $(k)]));
const climb = makeClimb($('park'));
const chip = '<i class="chip" aria-hidden="true"></i>';
const lab = (title, extra = '', tag = 'h2', id = '') => `<header class="lab"><${tag}${id ? ` id="${id}"` : ''}>${esc(title)}</${tag}>${extra}</header>`;
const notice = () => `<div class="notice" data-notice>${B.noticeBar()}</div>`;
const h1 = (t) => `<h1>${esc(t)}</h1>`;
const camSeg = () => (climb.has3d ? `<div data-b="seg" role="group" aria-label="Camera">${[['flat', 'Flat'], ['tilted', 'Tilted']].map(([c, l]) => `<button type="button" data-cam="${c}" data-fk="cam-${c}" aria-pressed="${climb.cam === c}">${l}</button>`).join('')}</div>` : '');
const sparkBox = (id, w = 120, h = 32) => `<span class="sparkbox" data-spark="${id}" data-w="${w}" data-h="${h}">${spark(build(id), w, h)}</span>`;

function put(el, html) {
  if (el._h === html) return;
  if (el.contains(climb.host)) climb.park();
  el.innerHTML = html; el._h = html; el.toggleAttribute('data-on', !!html);
}
function head(title, sub, extra = '') {
  const h = VM.shell().health;
  return `<header class="top"><div class="top-t">${title}${sub ? `<p>${esc(sub)}</p>` : ''}</div><div class="top-r">${extra}<span data-b="pill" data-tone="${h.tone === 'ok' ? 'success' : h.tone}" role="status"${h.tip ? ` title="${esc(h.tip)}"` : ''}>${esc(h.text)}</span></div></header>${notice()}`;
}

// ---------- rail (right edge: "now" is on the right of the chart, and so is the rail) ----------
const LOGO = '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M2 9.5h24" stroke="currentColor" stroke-width="1.5"/><path d="M3 22h6l7-9 8-7" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function railView() {
  const v = VM.shell();
  return `<div class="rail-a"><a class="brand" href="#home" aria-label="${v.brand}: Home">${LOGO}<span>${v.brand}</span></a>
    <nav aria-label="Main">${v.nav.map((n) => `<a class="nav" href="#${n.id}"${n.active ? ' aria-current="page"' : ''}${n.dev ? ' data-dev' : ''}><b>${esc(n.label)}</b><small>${esc(n.note || (n.dev ? 'developer' : ''))}</small></a>`).join('')}</nav></div>
  <div class="rail-b"><button type="button" class="eng" data-act="engine" data-tone="${v.engine.tone}" aria-haspopup="dialog"><b>${v.engine.label}</b><small>${esc(v.engine.status)}</small></button>
    <a class="nav" href="#${v.settings.route}"${v.settings.active ? ' aria-current="page"' : ''}><b>${v.settings.label}</b></a>
    <button type="button" class="dark" role="switch" aria-checked="${v.dark.on}" data-act="dark"><span>${v.dark.label}</span><i data-track aria-hidden="true"></i></button>
    ${B.demoMenu()}</div>`;
}

// ---------- Home ----------
function liveBody(lv) {
  if (S.look !== 'b') return `<div class="feedbox" data-feed="home" data-keep="feed-home">${B.feed(lv.lines)}</div>`;
  // "Tape": the lines sit on a time ruler, newest at the right. The newest line is written out under it.
  const sec = (t) => t.split(':').reduce((n, x) => n * 60 + +x, 0), now = sec(clock());
  const L = lv.lines.map((l) => ({ ...l, ago: (now - sec(l.t) + 86400) % 86400 })).filter((l) => l.ago < 43200), newest = L[L.length - 1];
  const span = Math.max(300, Math.ceil((Math.max(0, ...L.map((l) => l.ago)) + 20) / 300) * 300), n = span / 300;
  let prev = 999, bump = 0;
  const ticks = [...L].reverse().map((l, i) => {
    const x = (1 - l.ago / span) * 100; bump = prev - x < 1.5 ? bump + 1 : 0; prev = x;
    return `<button type="button" class="tk" data-lv="${l.lv}"${i ? '' : ' data-new data-on'} data-t="${esc(l.t)}" data-x="${esc(l.text)}" style="left:calc(${x.toFixed(2)}% - ${bump * 9}px)" aria-label="${esc(`${l.t} ${l.text}`)}"></button>`;
  }).reverse().join('');
  const marks = Array.from({ length: n + 1 }, (_, i) => `<span style="left:${(i / n) * 100}%">${i === n ? 'now' : `−${(n - i) * 5} min`}</span>`).join('');
  return `<div class="tape"><div class="tape-r">${ticks}</div><div class="tape-s" aria-hidden="true">${marks}</div></div>${newest ? `<p class="tape-now"><time>${esc(newest.t)}</time><span>${esc(newest.text)}</span></p>` : ''}`;
}
function journey(j) {
  const b = j.build && build(j.build), v = b ? totals(b).written : j.state === 'done' ? 1 : 0;
  const beads = (k) => j.sections.map((s, i) => `<li style="--i:${i}"><span>${esc(s[k])}</span></li>`).join('');
  return `<section class="journey" data-state="${j.state}"${b ? ` style="${bc(b.id)}"` : ''} aria-label="${esc(j.labels.join(' to '))}"><header class="lab"><p>${esc(j.caption)}</p></header>
    <div class="jr" style="--n:${j.sections.length};--v:${v.toFixed(3)}"${b ? ` data-bind-var="--v=${b.id}.writtenF"` : ''}><b>${esc(j.labels[0])}</b><ol class="jr-a">${beads('name')}</ol><b class="jr-mid">${esc(j.labels[1])}</b><ol class="jr-b">${beads('file')}</ol><b>${esc(j.labels[2])}</b></div></section>`;
}
function homeOk(v) {
  const lv = v.live, c = v.table.cols;
  return `<div class="row1">
    <section class="climb-sec" aria-labelledby="cl-t">${lab('The climb', `<span class="lab-n">match % by minutes into the build</span>${camSeg()}`, 'h2', 'cl-t')}<div class="climb-slot" data-climb="all"></div></section>
    <div class="col2">
      ${v.alerts.length ? `<section class="needs" aria-labelledby="nd-t">${lab(v.alertsTitle, `<span class="lab-n">${v.alerts.length}</span>`, 'h2', 'nd-t')}${v.alerts.map((a) => `<article class="need" style="${bc(a.id)}">${chip}<div class="need-h"><button type="button" class="name" data-act="open" data-arg="${a.id}" data-fk="need-${a.id}">${esc(a.name)}</button>${B.pill(a.label, a.tone)}</div><p>${esc(a.sentence)}</p><button type="button" data-act="home" data-arg="${a.id}" data-fk="needb-${a.id}" aria-label="${esc(`${a.action}: ${a.name}`)}">${esc(a.action)}</button></article>`).join('')}</section>` : ''}
      <section class="live" aria-labelledby="lv-t"${lv.build ? ` style="${bc(lv.build)}"` : ''}>${lab(lv.title, `${B.pill(lv.badge, lv.isLive ? 'progress' : 'neutral', lv.isLive)}<div data-b="seg" role="group" aria-label="Look">${B.btn('List', 'look', { arg: 'a', pressed: S.look !== 'b' })}${B.btn('Tape', 'look', { arg: 'b', pressed: S.look === 'b' })}</div>`, 'h2', 'lv-t')}
        <p class="live-h">${lv.build ? chip : ''}${esc(lv.heading)}</p><div id="live-body" class="live-body">${liveBody(lv)}</div></section>
    </div></div>
  <section class="latest" aria-labelledby="lt-t">${lab(v.table.title, '', 'h2', 'lt-t')}
    <table class="ruled"><thead><tr><th scope="col">${c[0]}</th><th scope="col">${c[1]}</th><th scope="col">${c[2]}</th><th scope="col">Climb</th><th scope="col" class="n">${c[3]}</th><th scope="col">${c[4]}</th><th scope="col"><span class="sr">Action</span></th></tr></thead>
    <tbody>${v.table.rows.map((r) => `<tr style="${bc(r.id)}"><th scope="row"><span class="cellname">${chip}<button type="button" class="name" data-act="open" data-arg="${r.id}" data-fk="row-${r.id}">${esc(r.name)}</button></span></th><td class="store">${esc(r.store)}</td><td>${B.pill(r.label, r.tone, r.running)}</td><td>${sparkBox(r.id)}</td><td class="n fig">${r.match}</td><td class="mono">${r.round}</td><td class="act"><button type="button" data-act="home" data-arg="${r.id}" data-fk="rowb-${r.id}" aria-label="${esc(`${r.action}: ${r.name}`)}">${esc(r.action)}</button></td></tr>`).join('')}</tbody></table></section>
  <div class="foot" data-b="actions">${B.btn(v.footer.primary, 'new', { v: 'primary' })}${B.btn(v.footer.how, 'video')}${B.btn(v.footer.all, 'go', { arg: 'builds', v: 'ghost' })}</div>
  ${journey(v.journey)}`;
}
function homeEmpty(v) {
  const e = v.empty;
  return `<div class="row1">
    <section class="climb-sec" aria-labelledby="cl-t">${lab('The climb', '<span class="lab-n">match % by minutes into the build</span>', 'h2', 'cl-t')}<div class="climb-slot" data-climb="empty"></div></section>
    <section class="first" aria-labelledby="fr-t"><h2 id="fr-t">${esc(e.title)}</h2>
      <p class="first-tag">${esc(e.tagline[0])}<b data-rot>${esc(e.tagline[1][0])}</b>${esc(e.tagline[2])}</p><p>${esc(e.body)}</p>
      <ol data-b="plan">${e.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
      <div data-b="actions">${B.btn(e.button, 'new', { v: 'primary' })}</div>
      <button type="button" class="vid" data-act="video"><span class="vid-e">${esc(e.video.eyebrow)} · ${esc(e.video.length)}</span><strong>${esc(e.video.title)}</strong><span>${esc(e.video.body)}</span></button>
    </section></div>${journey(v.journey)}`;
}
function homeView() {
  const v = VM.home();
  const body = v.state === 'loading' ? `<div class="loading" role="status"><p>${esc(v.loading)}</p>${'<i class="sk"></i>'.repeat(5)}</div>`
    : v.state === 'error' ? `<div data-b="alert" data-tone="danger" role="alert"><strong>${esc(v.error.title)}</strong><p>${esc(v.error.body)}</p><div data-b="actions">${B.btn(v.error.button, 'demo.home', { arg: 'ok', v: 'primary' })}</div></div>`
    : v.state === 'empty' ? homeEmpty(v) : homeOk(v);
  return head(h1(v.heading), v.sub) + `<div class="page home">${body}</div>`;
}

// ---------- Builds ----------
function cardView(c) {
  const b = build(c.id);
  return `<article class="card" style="${bc(c.id)}" data-act="open" data-arg="${c.id}" data-fk="card-${c.id}" tabindex="0" role="link" aria-label="${esc(`${c.name}: ${c.label}`)}">
    <div class="card-pic">${thumb(b)}</div>
    <div class="card-h"><h3>${chip}${esc(c.name)}</h3><span class="card-m" data-menu><button type="button" class="dots" data-act="menu" data-arg="${c.id}" aria-label="Actions for ${esc(c.name)}" aria-haspopup="menu" aria-expanded="${c.menuOpen}">⋮</button>${c.menuOpen ? B.menu(c.menu, `Actions for ${c.name}`) : ''}</span></div>
    <div class="card-s">${B.pill(c.label, c.tone, c.running)}${sparkBox(c.id, 132, 34)}</div>
    <p class="card-sub">${esc(c.sub)}</p>
    ${B.bar(c.progress, 'Sections written').replace('style="', `data-bind-var="--v=${c.id}.writtenF" style="`)}
    <p class="card-f"><span>${esc(c.position)}</span><span>${esc(c.matchText)}</span><span data-bind="${c.id}.cardTime">${esc(c.time)}</span></p></article>`;
}
function buildsView() {
  const v = VM.builds(), wait = v.state === 'loading', busy = S.builds.some(isRunning);
  return head(h1(v.heading), v.sub) + `<div class="page builds"${wait ? ' aria-busy="true"' : ''}>
    <div class="bar">${B.pill(v.pill, busy ? 'progress' : 'neutral', busy && !S.queuePaused)}<span class="bar-r">${v.queueButton ? B.btn(v.queueButton, 'queue') : ''}${B.btn(v.newButton, 'new', { v: 'primary' })}</span></div>
    ${v.banner ? `<div data-b="alert" data-tone="warning" data-row><p>${esc(v.banner.text)}</p>${B.btn(v.banner.button, 'queue')}</div>` : ''}
    <div class="counters" role="group" aria-label="Show builds by state">${wait ? '<i class="sk"></i>'.repeat(4) : v.tiles.map((t) => `<button type="button" class="ctr" data-act="filter" data-arg="${t.id}" aria-pressed="${t.on}"><span class="ctr-n">${t.count}</span><span class="ctr-l">${esc(t.label)}</span></button>`).join('')}</div>
    ${v.filterLine ? `<p class="filter-line">${esc(v.filterLine)} ${B.btn(v.showAll, 'filter', { arg: 'all', v: 'link' })}</p>` : ''}
    ${v.draft && !wait ? `<section data-b="alert" data-tone="info" data-row><div><strong>${esc(v.draft.title)}</strong><p>${esc(v.draft.body)}</p></div><div data-b="actions">${B.btn(v.draft.resume, 'new', { v: 'primary' })}${B.btn(v.draft.discard, 'wiz.discard')}</div></section>` : ''}
    ${v.emptyFilter ? `<p data-b="empty">${esc(v.emptyFilter)}</p>` : ''}
    ${v.empty ? `<div data-b="empty"><h2>${esc(v.empty.title)}</h2><p>${esc(v.empty.body)}</p>${B.btn(v.empty.button, 'new', { v: 'primary' })}</div>` : ''}
    <div class="cards">${wait ? '<i class="sk"></i>'.repeat(4) : v.cards.map(cardView).join('')}</div></div>`;
}

// ---------- build detail: a sheet that slides in from the left over the content ----------
const ticks = (b) => b.pages.map((p) => `<span title="${esc(`${p.name} ${p.built}/${p.planned}`)}"><b>${p.sections.map((_, i) => `<i${i < p.built ? ' data-on' : ''}></i>`).join('')}</b><small>${esc(p.route)}</small></span>`).join('');
function progressView(v, b) {
  const p = v.progress, id = v.id;
  return `<section class="prog" aria-labelledby="pg-t">${lab(p.title, '', 'h3', 'pg-t')}
    <p class="prog-sub">${esc(p.sub)}</p>
    <div class="prog-fig" title="${esc(p.figureTip)}"><p><strong data-bind="${id}.written">${p.figure}</strong> <span>${p.figureLabel}</span></p><div class="ticks" data-ticks="${id}" role="img" aria-label="Sections written, page by page">${ticks(b)}</div></div>
    ${p.sentence ? `<p data-b="sentence" data-tone="${p.sentence.tone}"${p.sentence.tone === 'stuck' ? '' : ` data-bind="${id}.sentence"`}>${esc(p.sentence.text)}</p>` : ''}
    ${p.notes.map((n) => B.note(n, 'info')).join('')}
    ${p.stuck ? `<div data-b="alert" data-tone="warning" role="alert"><p>${esc(p.stuck.text)}</p><div data-b="actions">${p.stuck.buttons.map((x, i) => B.btn(x.label, x.act, { v: i ? '' : 'primary' })).join('')}</div></div>` : ''}
    ${p.running ? `<div data-b="disclosure">${B.btn(p.running.label, 'ui', { arg: 'running', expanded: p.running.open, v: 'link' })}${p.running.open ? `<ul data-b="jobs">${p.running.items.map((j) => `<li><strong>${esc(j.label)}</strong><span>${esc(j.last)}</span><time>${j.time}</time></li>`).join('')}</ul>` : ''}</div>` : ''}
    ${p.finish ? `<div data-b="alert" data-tone="info"><p>${esc(p.finish.text)}</p><div data-b="actions">${B.btn(p.finish.button, 'build.finish')}</div></div>` : ''}
    ${p.cost ? `<p data-b="cost" data-bind="${id}.cost">${esc(p.cost)}</p>` : ''}
    <dl data-b="stats">${p.stats.map((s) => `<div><dt>${s.l}</dt><dd><span data-bind="${id}.${s.k}">${esc(s.v)}</span>${s.extra ? ` <small data-bind="${id}.eta">${esc(s.extra)}</small>` : ''}</dd></div>`).join('')}</dl>
    <div data-b="disclosure">${B.btn(p.steps.label, 'ui', { arg: 'steps', expanded: p.steps.open, v: 'link' })}${p.steps.open ? B.stepList(p.steps.list) : ''}</div>
    <div data-b="disclosure">${B.btn(p.pages.label, 'ui', { arg: 'pages', expanded: p.pages.open, v: 'link' })}${p.pages.open ? `<ul data-b="pages">${p.pages.list.map((x) => `<li><span>${esc(x.name)}</span>${B.bar(x.planned ? x.built / x.planned : 0)}<span>${x.built}/${x.planned}</span></li>`).join('')}</ul>` : ''}</div></section>`;
}
function sheetView(b) {
  const v = VM.detail(b), m = v.match, low = m.subs ? m.subs.indexOf(Math.min(...m.subs)) : -1;
  return `<button type="button" class="scrim" data-act="close" tabindex="-1" aria-label="Close ${esc(v.name)}"></button>
  <section class="sheet-in" role="dialog" aria-labelledby="sh-t" style="${bc(b.id)}" data-keep="sheet-${b.id}">
    <header class="sheet-h"><div class="sheet-t">${chip}<h2 id="sh-t">${esc(v.name)}</h2>${B.pill(v.label, v.tone, v.running)}${v.score ? `<span class="score" title="Match">${v.score}</span>` : ''}</div>
      <div class="sheet-a">${B.actionBar(v)}${B.btn('Close', 'close', { focus: true })}</div>${B.links(v)}</header>${notice()}
    <div class="sheet-cols">
      <section class="match" aria-labelledby="mt-t">${lab(m.title, camSeg(), 'h3', 'mt-t')}
        <div class="climb-slot one" data-climb="one:${b.id}"></div>
        <div class="mfig"><p class="mfig-n"><strong>${m.pct == null ? '—' : m.pct}</strong>${m.pct == null ? '' : '<span>%</span>'}</p>
          <div class="mfig-t"><p class="goal">goal ${m.goal}%</p><p class="mstat">${esc(m.status)}</p></div>
          ${m.subs ? `<dl class="parts">${m.subs.map((s, k) => `<div${k === low ? ' data-low' : ''}><dt>${PARTS[k]}${k === low ? ' · lowest' : ''}</dt><dd>${Math.round(s * 100)}%</dd></div>`).join('')}</dl>` : ''}</div>
        <div data-b="actions">${B.matchControls(v)}</div>
        <p data-b="sync">${esc(m.sync.text)}${m.sync.button ? B.btn(m.sync.button, 'build.upload', { v: 'link' }) : ''}</p>
        ${m.upload ? `<div data-b="alert" data-tone="warning" role="alert"><p>${esc(m.upload.text)}</p><div data-b="actions">${m.upload.buttons.map((x) => B.btn(x.label, x.act, { v: x.v, arg: x.arg })).join('')}</div></div>` : ''}
      </section>
      <div class="sheet-side">${progressView(v, b)}${B.whatNow(v)}</div>
    </div>
    <div class="sheet-tabs">${B.detailTabs(v)}${B.tabBody(b)}</div></section>`;
}

// ---------- the other screens ----------
const newView = () => head(B.wizHead(), '') + `<div class="page wiz"><div class="wiz-col">${B.wizStepper()}${B.wizBody()}${B.wizFooter()}</div></div>`;
function projectsView() {
  const v = VM.projects(), s = v.saved;
  return head(h1(v.heading), v.sub, B.btn(v.switchButton, 'workspace')) + `<div class="page projects">
    <div class="pbar"><div data-b="field" data-kind="search"><label class="sr" for="pq">Search projects</label><div data-control><input id="pq" type="search" data-m="proj.q" data-rr="input" value="${esc(v.search.value)}" placeholder="${esc(v.search.placeholder)}" autocomplete="off" spellcheck="false">${v.search.value ? B.btn('Clear', 'proj.clear', { v: 'ghost' }) : ''}</div></div>
      <label data-b="select">Sort <select data-m="proj.sort" data-rr>${v.sorts.map((o) => `<option value="${o.id}"${o.id === v.sort ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label><span class="hint">${esc(v.sortHint)}</span></div>
    <div data-b="chips" role="group" aria-label="Status">${v.statuses.map((x) => `<button type="button" data-chip data-act="proj.status" data-arg="${x.id}" aria-pressed="${x.on}">${esc(x.label)} <span data-count>${x.count}</span></button>`).join('')}${v.countLine ? `<span class="hint">${esc(v.countLine)}</span>` : ''}</div>
    ${v.noMatch ? `<div data-b="empty"><h2>${esc(v.noMatch.title)}</h2><p>${esc(v.noMatch.body)}</p></div>` : `<ul class="plist">${v.cards.map((c) => `<li style="${build(c.id) ? bc(c.id) : ''}"><div class="p-pic">${build(c.id) ? thumb(build(c.id)) : ''}</div><div class="p-t"><h3>${chip}${esc(c.name)}</h3><code>${esc(c.path)}</code><p>${esc(c.summary)}</p></div><div class="p-s">${c.statusLabel ? B.pill(c.statusLabel, c.tone) : ''}<span class="hint">${esc(c.when)}</span></div><button type="button" data-act="proj.open" data-arg="${c.id}" data-fk="proj-${c.id}" title="${esc(c.tip)}">${esc(c.button)}</button></li>`).join('')}</ul>`}
    <section class="saved" aria-labelledby="sv-t">${lab(s.title, `<span class="lab-n">${esc(s.count)}</span>`, 'h2', 'sv-t')}
      <div data-b="field" data-kind="search"><label class="sr" for="pq2">Search saved projects</label><div data-control><input id="pq2" type="search" data-m="proj.q2" data-rr="input" value="${esc(s.search.value)}" placeholder="${esc(s.search.placeholder)}" autocomplete="off" spellcheck="false">${s.search.value ? B.btn('Clear', 'proj.clear2', { v: 'ghost' }) : ''}</div></div>
      ${s.noMatch ? `<p data-b="empty">${esc(s.noMatch)}</p>` : `<ul class="slist">${s.cards.map((c) => `<li style="${build(c.id) ? bc(c.id) : ''}"><span data-tag>${esc(c.badge)}</span><div><h3>${chip}${esc(c.name)} <code>${esc(c.handle)}</code></h3><p>${esc(c.description)}</p></div><span class="hint">${esc(c.footer)}</span><button type="button" data-act="proj.open" data-arg="${c.id}" data-fk="saved-${c.id}" aria-label="${esc(`${c.button} ${c.name}`)}">${esc(c.button)}</button></li>`).join('')}</ul>`}</section></div>`;
}
const connectionsView = () => { const v = VM.connections(); return head(h1(v.heading), v.sub) + `<div class="page conn">${v.cards.map(B.connectionCard).join('')}</div>`; };
const settingsView = () => head(h1('Settings'), 'How Vibeport builds, checks, and keeps things safe.') + `<div class="page prefs">${B.settingsTabs()}${B.settingsBody()}${B.saveBar()}</div>`;
const engineView = () => `<button type="button" class="scrim" data-act="engine.close" tabindex="-1" aria-label="Close the AI engine panel"></button>
  <section class="side-in" role="dialog" aria-modal="true" aria-labelledby="en-t"><header class="side-h"><div><h2 id="en-t">AI engine</h2><p>Which AI builds your themes, and how much Vibeport has used.</p></div>${B.btn('Close', 'engine.close')}</header>${notice()}
    ${B.engineTabs()}<div class="side-body" data-keep="engine">${B.engineBody()}</div></section>`;
function mainView() {
  const r = S.route;
  return r === 'home' ? homeView() : r === 'builds' ? buildsView() : r === 'new' ? newView() : r === 'projects' ? projectsView() : r === 'settings' ? connectionsView() : r === 'preferences' ? settingsView()
    : head(h1(r === 'terminal' ? 'Terminal' : 'Browser'), '') + `<div class="page dev">${r === 'terminal' ? B.terminal() : B.browser()}</div>`;
}

// ---------- first run, intro, boot ----------
function gateView() {
  const G = D.GATE, st = S.gate.step, P = [[40, 492], [150, 492], [262, 400], [392, 292], [522, 176]], f = (a) => a.map((p) => p.join(' ')).join('L');
  return `<div class="gate"><section class="gate-l"><p class="gate-brand">VIBEPORT</p><h1>${esc(G.tagline[0])}<span>${esc(G.tagline[1])}</span></h1>
    <svg class="gate-g" viewBox="0 0 600 520" preserveAspectRatio="xMinYMax meet" role="img" aria-label="Step ${st} of 3"><defs><pattern id="hatch-g" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path class="hl" d="M.5 0V7"/></pattern></defs>
      <rect x="0" y="136" width="600" height="76" fill="url(#hatch-g)"/><path class="goal" d="M0 212H600"/><path class="base" d="M0 492H600"/>
      <g class="str" style="color:var(--b0)"><path class="pre" d="M${f(P.slice(0, 2))}"/><path class="line" d="M${f(P.slice(1, st + 2))}"/>${st < 3 ? `<path class="tail" d="M${f(P.slice(st + 1))}"/>` : ''}
      ${G.steps.map((l, i) => `<circle class="${i + 1 < st ? 'mk' : i + 1 === st ? 'mk now' : 'pt'}" cx="${P[i + 2][0]}" cy="${P[i + 2][1]}" r="${i + 1 === st ? 8 : 5.5}"/><text x="${P[i + 2][0] + 18}" y="${P[i + 2][1] + 24}"${i === 2 ? ' text-anchor="end" dx="-34" dy="-40"' : ''}>${i + 1} · ${esc(l)}</text>`).join('')}</g></svg></section>
    <section class="gate-r">${B.gateSteps()}${notice()}${B.gateBody()}<p class="gate-f">${esc(G.footer)}</p></section></div>`;
}
const splashView = () => `<svg class="splash-g" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><pattern id="hatch-s" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path class="hl" d="M.5 0V9"/></pattern></defs>
    <rect x="0" y="212" width="1440" height="88" fill="url(#hatch-s)"/><path class="goal" d="M0 300H1440"/><path class="base" d="M0 800H1440"/>
    <g class="str" style="color:var(--b0)"><path class="pre" d="M0 800H330"/><path class="line" pathLength="1" d="M330 800L520 650L760 540L980 420L1160 330L1290 236"/><g class="end" transform="translate(1290 236) scale(2.1)"><circle class="mk" r="8"/><path class="mk-t" d="M-3.7 .3L-1.1 3L3.9 -2.8"/></g></g></svg>${B.splash()}`;
const bootView = () => (S.boot === 'offline' ? `<div class="boot">${B.bootOffline()}</div>` : '<div class="boot" role="status" aria-label="Loading"><i class="boot-s"></i></div>');

// ---------- render ----------
let lastKey = '';
function render() {
  S.builds.forEach((b) => hueIx(b.id));
  const cover = S.boot !== 'ok' ? bootView() : S.gate ? gateView() : '', shell = !cover, open = shell && S.open && build(S.open);
  app.dataset.mode = cover ? 'cover' : 'app';
  put(R.cover, cover);
  put(R.splash, S.splash ? splashView() : '');
  put(R.rail, shell ? railView() : '');
  put(R.main, shell ? mainView() : '');
  put(R.sheet, open ? sheetView(open) : '');
  put(R.engine, shell && S.engineOpen ? engineView() : '');
  put(R.veil, [B.usageDialog(), B.videoModal(), B.keysPopup(), B.gameBox(), B.confirm()].filter(Boolean).map((d) => `<div class="veil-in">${d}</div>`).join(''));
  put(R.toasts, B.toasts());
  R.main.inert = !!open;
  const key = `${S.route}/${S.route === 'new' ? S.wiz.step : ''}`;
  if (key !== lastKey) { lastKey = key; R.main.scrollTop = 0; }
  // the one 3D chart moves to the place that shows it now
  const slot = (open ? R.sheet : R.main).querySelector('[data-climb]');
  if (!slot) climb.park();
  else { const moved = climb.host.parentNode !== slot; if (moved) slot.appendChild(climb.host); const [mode, id] = slot.dataset.climb.split(':'); climb.show({ mode, id }, moved); }
  document.querySelectorAll('.feedbox, [data-feed]').forEach((n) => { if (!n._down) { n._down = true; n.scrollTop = n.scrollHeight; } });
}
function live() {
  climb.sync();
  document.querySelectorAll('[data-spark]').forEach((n) => { const b = build(n.dataset.spark); if (!b) return; const s = spark(b, +n.dataset.w, +n.dataset.h); if (n._s !== s) { n._s = s; n.innerHTML = s; } });
  document.querySelectorAll('[data-ticks]').forEach((n) => { const b = build(n.dataset.ticks); if (!b) return; const s = ticks(b); if (n._s !== s) { n._s = s; n.innerHTML = s; } });
}

// Flat / Tilted camera switch
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-cam]'); if (!b) return;
  climb.setCam(b.dataset.cam);
  document.querySelectorAll('[data-cam]').forEach((n) => n.setAttribute('aria-pressed', n.dataset.cam === climb.cam));
});
// "Tape" look: hover or focus on a tick writes that line out; otherwise the newest line shows
function tapeLine(e) {
  const out = R.main.querySelector('.tape-now'); if (!out) return;
  const t = e.target.closest ? e.target.closest('.tk') : null, src = t && e.type !== 'pointerout' && e.type !== 'focusout' ? t : R.main.querySelector('.tk[data-new]');
  if (!src) return;
  R.main.querySelectorAll('.tk[data-on]').forEach((n) => n.removeAttribute('data-on')); src.setAttribute('data-on', '');
  out.firstElementChild.textContent = src.dataset.t; out.lastElementChild.textContent = src.dataset.x;
}
for (const type of ['pointerover', 'pointerout', 'focusin', 'focusout']) R.main.addEventListener(type, tapeLine);
// the first-run tagline changes its middle word
setInterval(() => {
  const el = document.querySelector('[data-rot]'), w = D.WIZ.taglines;
  if (el && !S.frozen && document.body.dataset.motion !== 'off') el.textContent = w[(w.indexOf(el.textContent) + 1) % w.length];
}, 2400);

on('render', render);
on('tick', live);
on('feed', () => { const el = $('live-body'); if (el && S.look === 'b') el.innerHTML = liveBody(VM.home().live); });
on('toasts', () => put(R.toasts, B.toasts()));
on('notice', () => document.querySelectorAll('[data-notice]').forEach((n) => (n.innerHTML = B.noticeBar())));
on('theme', () => climb.theme());
start();

// V4 "Fold": the whole app is one folded strip of card. This file draws the strip and every screen on it.
import { S, D, on, start, changed, build, esc, pct } from '../shared/core.js';
import * as VM from '../shared/vm.js';
import * as B from '../shared/blocks.js';
import { thumb } from '../shared/pics.js';
import '../shared/game.js';
import { createPopup, pagesOf, journeyOf, flat2D, tipText } from './scene.js';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls) => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
const setHTML = (n, html) => { if (n._html !== html) { n.innerHTML = html; n._html = html; } };
const desk = $('#desk'), strip = $('#strip'), full = $('#full'), scrim = $('#scrim'), insert = $('#insert'), modal = $('#modal'), toastHost = $('#toasts'), splashHost = $('#splash');
const tabsEl = el('div', 'tabs'), noticeEl = el('div', 'notice-host'), glHost = el('div', 'gl');
const popup = new URLSearchParams(location.search).has('nogl') ? null : createPopup(glHost);
const U = { build: null, page: null };          // this variant's own state: the page picked in the pop-up
const leaves = new Map();
let order = '', active = '', lastKey = '', lastTab = '';

const LOGO = '<svg class="logo" viewBox="0 0 22 14" width="22" height="14" aria-hidden="true"><path d="M1 13V4l6-3v9z"/><path d="M8 10V1l6 3v9z"/><path d="M15 13V4l6-3v9z"/></svg>';

// ---------- the strip: one leaf per area; the active leaf lies flat, the others stand as spines ----------
function syncStrip(sh) {
  const nav = [...sh.nav, { id: sh.settings.route, label: sh.settings.label, note: S.dirty ? 'Unsaved changes' : '' }];
  const ids = nav.map((n) => n.id).join();
  if (ids !== order) {
    order = ids;
    for (const [id, l] of leaves) if (!nav.some((n) => n.id === id)) { l.el.remove(); leaves.delete(id); }
    for (const n of nav) {
      let l = leaves.get(n.id);
      if (!l) {
        l = { el: el('section', 'leaf'), spine: el('button', 'spine'), sheet: el('div', 'sheet'), page: el('div', 'page') };
        l.el.dataset.area = n.id; l.spine.type = 'button'; l.spine.dataset.act = 'go'; l.spine.dataset.arg = n.id;
        l.spine.innerHTML = '<span class="sp-mark" aria-hidden="true"></span><span class="sp-label"></span><span class="sp-note"></span>';
        l.sheet.append(l.page); l.el.append(l.spine, l.sheet); leaves.set(n.id, l);
      }
      strip.append(l.el);
    }
  }
  const a = S.route === 'new' ? 'builds' : S.route, ai = Math.max(0, nav.findIndex((n) => n.id === a));
  nav.forEach((n, i) => {
    const l = leaves.get(n.id), k = Math.abs(i - ai);
    l.el.classList.toggle('on', i === ai);
    if (i !== ai) l.el.dataset.fold = (i < ai) === (k % 2 === 1) ? 'b' : 'a';     // alternate, so the row is a zig-zag
    l.spine.setAttribute('aria-label', n.note ? `${n.label}: ${n.note}` : n.label);
    if (l.spine.children[1].textContent !== n.label) l.spine.children[1].textContent = n.label;
    if (l.spine.children[2].textContent !== n.note) l.spine.children[2].textContent = n.note;
    l.spine.dataset.flag = n.id === 'home' && sh.counts.needs ? 'needs' : n.id === 'builds' && sh.counts.running ? 'run' : '';
  });
  document.body.dataset.area = nav[ai].id;
  document.body.style.setProperty('--n', nav.length - 1); document.body.style.setProperty('--nr', nav.length - 1 - ai);
  if (active !== nav[ai].id) { leaves.get(active)?.page.replaceChildren(); active = nav[ai].id; leaves.get(active).sheet.before(tabsEl, noticeEl); }
  return leaves.get(active);
}
// index tabs on the top edge of the active leaf: the brand at the left, the utilities at the right
function tabsHTML(sh) {
  const e = sh.engine;
  return `<a class="itab brand" href="#home" data-fk="brand">${LOGO}<span>${esc(sh.brand)}</span></a><div class="itabs">
  <button type="button" class="itab engine" data-act="engine" aria-haspopup="dialog" aria-expanded="${S.engineOpen}"><span class="itab-k">${esc(e.label)}</span><span class="itab-s" data-tone="${e.tone}">${esc(e.status)}</span></button>
  <a class="itab" href="#${sh.settings.route}" data-fk="tab-settings"${sh.settings.active ? ' aria-current="page"' : ''}>${esc(sh.settings.label)}</a>
  <button type="button" class="itab dark" role="switch" aria-checked="${sh.dark.on}" data-act="dark"><span class="sw" aria-hidden="true"></span>${esc(sh.dark.label)}</button>
  ${B.demoMenu()}</div>`;
}
const health = (sh) => `<span data-b="pill" data-tone="${sh.health.tone === 'ok' ? 'success' : sh.health.tone}" role="status"${sh.health.tip ? ` title="${esc(sh.health.tip)}"` : ''}>${esc(sh.health.text)}</span>`;
const head = (sh, title, sub, extra = '') => `<header class="hd"><div class="hd-t"><h1>${esc(title)}</h1><p>${esc(sub)}</p></div><div class="hd-r">${extra}${health(sh)}</div></header>`;
const nameBtn = (id, name, fk) => `<button type="button" class="namelink" data-act="open" data-arg="${id}" data-fk="${fk}-${id}">${esc(name)}</button>`;

// ---------- Home ----------
function liveBody(v) {
  const lines = v.lines;
  if (S.look !== 'b' || !lines.length) return `<div class="slip">${B.feed(lines.slice(-7))}</div>`;
  const last = lines[lines.length - 1], rest = lines.slice(0, -1).slice(-4).reverse();
  return `<div class="ticket-w"><div class="ticket" data-lv="${last.lv}"><time>${esc(last.t)}</time><p>${esc(last.text)}</p></div></div>${rest.length ? B.feed(rest) : ''}`;
}
function homeHTML(sh) {
  const v = VM.home(), hd = head(sh, v.heading, v.sub);
  if (v.state === 'loading') return `${hd}<div class="skel" role="status" aria-label="${esc(v.loading)}">${'<i></i>'.repeat(6)}</div>`;
  if (v.state === 'error') return `${hd}<div data-b="alert" data-tone="danger" role="alert"><div><strong>${esc(v.error.title)}</strong><p>${esc(v.error.body)}</p></div>${B.btn(v.error.button, 'demo.home', { arg: 'ok', v: 'primary' })}</div>`;
  const L = v.live, j = v.journey;
  const empty = v.state === 'empty';      // nothing built yet: the pop-up lies flat and closed
  const side = `<aside class="home-r">${empty && L.isLive ? '' : `<section class="live" aria-labelledby="live-t"><header><h2 id="live-t">${esc(L.title)}</h2><div data-b="seg" role="group" aria-label="Look">${B.btn('Slip', 'look', { arg: 'a', pressed: S.look !== 'b' })}${B.btn('Ticket', 'look', { arg: 'b', pressed: S.look === 'b' })}</div></header>
    <p class="live-sub"><span>${esc(L.heading)}</span>${B.pill(L.badge, L.isLive ? 'progress' : 'neutral', L.isLive)}</p>
    <div id="live-body" class="live-body">${liveBody(L)}</div></section>`}
    <section class="journey"${empty ? ' data-flat' : ''} aria-label="${esc(j.labels.join(', '))}"><div class="pop-slot" data-slot="popup" data-mode="journey"${empty ? ' data-flat="1"' : ''}></div><ol class="j-labels">${j.labels.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>${empty && j.state !== 'idle' ? '' : `<p class="j-cap">${esc(j.caption)}</p>`}</section></aside>`;
  if (empty) {
    const e = v.empty;
    return `${hd}<div class="home-grid"><div class="home-l"><section class="first"><h2>${esc(e.title)}</h2><p>${esc(e.body)}</p><ol class="first-steps">${e.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
      <p class="first-tag">${esc(e.tagline[0])}<strong data-rot>${esc(e.tagline[1][0])}</strong>${esc(e.tagline[2])}</p>${B.btn(e.button, 'new', { v: 'primary' })}</section>
      <button type="button" class="vcard" data-act="video"><span class="vcard-play" aria-hidden="true"></span><span class="vcard-t"><small>${esc(e.video.eyebrow)}</small><strong>${esc(e.video.title)}</strong><span>${esc(e.video.body)}</span></span><span class="vcard-len">${esc(e.video.length)}</span></button></div>${side}</div>`;
  }
  const t = v.table;
  return `${hd}<div class="home-grid"><div class="home-l">
  ${v.alerts.length ? `<section class="needs" aria-labelledby="needs-t"><h2 id="needs-t">${esc(v.alertsTitle)}</h2><ul class="pulls">${v.alerts.map((a) => `<li class="pull" data-tone="${a.tone}"><span class="pull-tab" aria-hidden="true"></span>
    <div class="pull-main"><p class="pull-h">${nameBtn(a.id, a.name, 'pull')}${B.pill(a.label, a.tone)}</p><p class="pull-s">${esc(a.sentence)}</p></div>${B.btn(a.action, 'home', { arg: a.id, v: 'primary', aria: `${a.action}: ${a.name}` })}</li>`).join('')}</ul></section>` : ''}
  <section class="latest" aria-labelledby="latest-t"><h2 id="latest-t">${esc(t.title)}</h2><table class="ruled"><thead><tr><th scope="col">${t.cols[0]} · ${t.cols[1]}</th><th scope="col">${t.cols[2]}</th><th scope="col">${t.cols[3]}</th><th scope="col">${t.cols[4]}</th><th scope="col"><span class="vh">Action</span></th></tr></thead>
  <tbody>${t.rows.map((r) => `<tr><th scope="row">${nameBtn(r.id, r.name, 'row')}<code>${esc(r.store)}</code></th><td>${B.pill(r.label, r.tone, r.running)}</td>
    <td class="num"><b${r.running ? ` data-bind="${r.id}.match"` : ''}>${esc(r.match)}</b>${r.matchF == null ? '' : `<span class="mini" style="--v:${r.matchF.toFixed(3)};--g:${r.goalF}"><i></i></span>`}</td>
    <td${r.running ? ` data-bind="${r.id}.round"` : ''}>${esc(r.round)}</td><td class="act">${B.btn(r.action, 'home', { arg: r.id, aria: `${r.action}: ${r.name}` })}</td></tr>`).join('')}</tbody></table></section>
  <div data-b="actions" class="home-foot">${B.btn(v.footer.primary, 'new', { v: 'primary' })}${B.btn(v.footer.how, 'video')}${B.btn(v.footer.all, 'go', { arg: 'builds', v: 'ghost' })}</div></div>${side}</div>`;
}

// ---------- Builds ----------
function stepChart(scores, goal) {
  if (!scores.length) return '';
  const w = 92, h = 30, sw = w / Math.max(scores.length, 4), gy = (h - goal * h).toFixed(1);
  return `<svg class="stepchart" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Match after each round: ${scores.map(pct).join(', ')}">${scores.map((s, i) => `<rect x="${(i * sw).toFixed(1)}" y="${(h - s * h).toFixed(1)}" width="${(sw - 2).toFixed(1)}" height="${(s * h).toFixed(1)}"/>`).join('')}<line x1="0" x2="${w}" y1="${gy}" y2="${gy}"/></svg>`;
}
function cardHTML(c) {
  const bind = c.running ? ` data-bind-var="--v=${c.id}.writtenF"` : '';
  return `<li class="bcell"><article class="bcard" data-tone="${c.tone}" tabindex="0" role="link" data-act="open" data-arg="${c.id}" aria-label="${esc(c.name)}: ${esc(c.label)}">
  <div class="bcard-pic">${thumb(build(c.id))}</div><div class="bcard-body"><p class="bcard-top">${B.pill(c.label, c.tone, c.running)}</p><h3>${esc(c.name)}</h3><p class="bcard-sub">${esc(c.sub)}</p>
  <div class="bcard-meter"><div class="bcard-bar"><span><b${c.running ? ` data-bind="${c.id}.written"` : ''}>${pct(c.progress)}</b> written</span>${B.bar(c.progress, 'Sections written').replace('style="', `${bind} style="`)}</div>${stepChart(c.spark, c.goalF)}</div>
  <ul class="bcard-facts"><li>${esc(c.position)}</li><li>${esc(c.matchText)}</li><li${c.running ? ` data-bind="${c.id}.cardTime"` : ''}>${esc(c.time)}</li></ul></div></article>
  <span class="bmenu" data-menu><button type="button" class="kebab" data-act="menu" data-arg="${c.id}" aria-haspopup="menu" aria-expanded="${c.menuOpen}" aria-label="Actions for ${esc(c.name)}">⋮</button>${c.menuOpen ? B.menu(c.menu, `Actions for ${c.name}`) : ''}</span></li>`;
}
function buildsHTML(sh) {
  const v = VM.builds(), run = sh.counts.running;
  const hd = head(sh, v.heading, v.sub, `${B.pill(v.pill, run ? 'progress' : 'neutral', !!run)}${v.queueButton ? B.btn(v.queueButton, 'queue') : ''}${B.btn(v.newButton, 'new', { v: 'primary' })}`);
  if (v.state === 'loading') return `${hd}<div class="tiles" aria-hidden="true">${'<span class="tile sk"></span>'.repeat(4)}</div><ul class="bgrid" role="status" aria-label="Loading">${'<li class="bcell"><div class="bcard sk"></div></li>'.repeat(4)}</ul>`;
  return `${hd}${v.banner ? `<div data-b="alert" data-tone="info"><p>${esc(v.banner.text)}</p>${B.btn(v.banner.button, 'queue')}</div>` : ''}
  <div class="tiles" role="group" aria-label="Filter">${v.tiles.map((t) => `<button type="button" class="tile" data-tile="${t.id}" data-act="filter" data-arg="${t.id}" aria-pressed="${t.on}"><b>${t.count}</b><span>${esc(t.label)}</span></button>`).join('')}</div>
  ${v.filterLine ? `<p class="filterline">${esc(v.filterLine)} ${B.btn(v.showAll, 'filter', { arg: 'all', v: 'link' })}</p>` : ''}
  ${v.draft ? `<section class="draft"><div><h3>${esc(v.draft.title)}</h3><p>${esc(v.draft.body)}</p></div><div data-b="actions">${B.btn(v.draft.resume, 'new', { v: 'primary' })}${B.btn(v.draft.discard, 'wiz.discard', { v: 'ghost' })}</div></section>` : ''}
  ${v.empty ? `<div data-b="empty"><h3>${esc(v.empty.title)}</h3><p>${esc(v.empty.body)}</p>${B.btn(v.empty.button, 'new', { v: 'primary' })}</div>` : v.emptyFilter ? `<p data-b="empty">${esc(v.emptyFilter)}</p>` : `<ul class="bgrid">${v.cards.map(cardHTML).join('')}</ul>`}`;
}

// ---------- build detail: "the spread" ----------
function matchCard(v) {
  const m = v.match, subs = m.subs;
  return `<section data-b="card" data-kind="match" aria-labelledby="mt-t"><header><h3 id="mt-t">${m.title}</h3></header>
  <div class="match-fig"><p class="match-num"><strong>${m.pct == null ? '—' : m.pct}</strong>${m.pct == null ? '' : '<span>%</span>'}</p>
  <div class="match-rule" role="img" aria-label="Match ${m.pct == null ? 'not checked' : m.pct + '%'}, goal ${m.goal}%" style="--v:${(m.f || 0).toFixed(3)};--g:${m.goalF}"><i></i><b>goal ${m.goal}%</b></div></div>
  <ul class="pbars">${['Sections', 'Words', 'Buttons'].map((n, i) => `<li><span>${n}</span><div class="pbar" style="--v:${subs ? subs[i].toFixed(3) : 0}"><i></i></div><b>${subs ? pct(subs[i]) : '—'}</b></li>`).join('')}</ul>
  <p data-b="sentence">${esc(m.status)}</p><div data-b="actions">${B.matchControls(v)}</div>
  <p data-b="sync">${esc(m.sync.text)}${m.sync.button ? B.btn(m.sync.button, 'build.upload', { v: 'link' }) : ''}</p>
  ${m.upload ? `<div data-b="alert" data-tone="warning" role="alert"><p>${esc(m.upload.text)}</p><div data-b="actions">${m.upload.buttons.map((b) => B.btn(b.label, b.act, { v: b.v, arg: b.arg })).join('')}</div></div>` : ''}</section>`;
}
function readout(b) {
  const pg = U.page && pagesOf(b).find((p) => p.route === U.page);
  if (!pg) return '<p class="pop-key"><span><i data-k="band"></i>Section written</span><span><i data-k="win"></i>Not written yet</span><span><i data-k="flag"></i>Difference found</span></p>';
  return `<p class="pop-read"><strong>${esc(pg.name)}</strong>${pg.sections.map((s) => `<span data-s="${s.on ? 'on' : 'off'}"${s.flag ? ` data-flag="${s.flag}"` : ''} title="${esc(tipText(pg, s))}">${esc(s.name)}</span>`).join('')}</p>`;
}
function detailHTML(b, sh) {
  const v = VM.detail(b);
  if (U.build !== b.id) { U.build = b.id; U.page = null; popup?.select(null); }
  return `<header class="dhd"><div class="dhd-top"><h1>${esc(v.name)}</h1>${B.pill(v.label, v.tone, v.running)}${v.score ? `<span class="dscore" title="${esc(v.match.title)}">${v.score}</span>` : ''}<span class="grow"></span>${health(sh)}${B.btn('Close', 'close', { aria: `Close ${v.name}` })}</div>
  <div class="dhd-bar">${B.actionBar(v)}${B.links(v)}</div></header>
  <div class="spread"><section class="pop" aria-label="${esc(v.progress.title)}: ${esc(v.name)}"><div class="pop-view"><div class="pop-slot" data-slot="popup" data-mode="build" data-build="${b.id}"></div>${popup ? '<button type="button" data-u="turn" data-arg="-1" data-fk="turn-l">Turn left</button><button type="button" data-u="turn" data-arg="1" data-fk="turn-r">Turn right</button>' : ''}</div>
    <div class="pop-bar">${readout(b)}</div>
    <ul class="pagechips" data-b="chips" aria-label="${esc(v.progress.pages.label)}">${v.progress.pages.list.map((p) => `<li><button type="button" data-chip data-u="page" data-arg="${esc(p.route)}" data-fk="pg-${esc(p.route)}" aria-pressed="${U.page === p.route}">${esc(p.name)} <span data-count data-chip-n="${esc(p.route)}">${p.built}/${p.planned}</span></button></li>`).join('')}</ul></section>
  <div class="side">${matchCard(v)}${B.progressCard(v)}${B.whatNow(v)}</div></div>
  <div class="dbody"><div class="dtabs">${B.detailTabs(v)}</div>${B.tabBody(b)}</div>`;
}

// ---------- Projects ----------
function projectsHTML(sh) {
  const v = VM.projects(), s = v.saved;
  const search = (id, path, o, clear) => `<div data-b="field" data-kind="search"><label class="vh" for="${id}">${esc(o.placeholder)}</label><div data-control><input id="${id}" type="search" data-m="${path}" data-rr="input" value="${esc(o.value)}" placeholder="${esc(o.placeholder)}" autocomplete="off" spellcheck="false">${o.value ? B.btn('Clear', clear, { v: 'ghost' }) : ''}</div></div>`;
  return `${head(sh, v.heading, v.sub, B.btn(v.switchButton, 'workspace'))}
  <div class="ptools">${search('pq', 'proj.q', v.search, 'proj.clear')}<label data-b="select">Sort <select data-m="proj.sort" data-rr>${v.sorts.map((o) => `<option value="${o.id}"${o.id === v.sort ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label></div>
  <div class="pfilter"><div data-b="chips" role="group" aria-label="Status">${v.statuses.map((x) => `<button type="button" data-chip aria-pressed="${x.on}" data-act="proj.status" data-arg="${x.id}">${esc(x.label)} <span data-count>${x.count}</span></button>`).join('')}</div><p class="hint">${esc(v.countLine || v.sortHint)}</p></div>
  ${v.noMatch ? `<div data-b="empty"><h3>${esc(v.noMatch.title)}</h3><p>${esc(v.noMatch.body)}</p></div>` : `<ul class="pgrid">${v.cards.map((c) => `<li class="pcard"><div class="pcard-pic">${build(c.id) ? thumb(build(c.id)) : ''}</div><div class="pcard-body"><p class="pcard-top"><strong>${esc(c.name)}</strong>${c.statusLabel ? B.pill(c.statusLabel, c.tone) : ''}</p><code>${esc(c.path)}</code><p class="pcard-sum">${esc(c.summary)}</p>
    <p class="pcard-foot"><span>${esc(c.when)}</span>${B.btn(c.button, 'proj.open', { arg: c.id, tip: c.tip, aria: `${c.button}: ${c.name}` })}</p></div></li>`).join('')}</ul>`}
  <section class="saved" aria-labelledby="sv-t"><header><h2 id="sv-t">${esc(s.title)} <span data-count>${esc(s.count)}</span></h2>${search('pq2', 'proj.q2', s.search, 'proj.clear2')}</header>
  ${s.noMatch ? `<p data-b="empty">${esc(s.noMatch)}</p>` : `<ul class="sgrid">${s.cards.map((c) => `<li class="scard"><span data-tag>${esc(c.badge)}</span><strong>${esc(c.name)}</strong><code>${esc(c.handle)}</code><p>${esc(c.description)}</p><p class="pcard-foot"><span>${esc(c.footer)}</span>${B.btn(c.button, 'proj.open', { arg: c.id, aria: `${c.button} ${c.name}` })}</p></li>`).join('')}</ul>`}</section>`;
}

// ---------- which screen lies on the active leaf ----------
function screen(sh) {
  const b = S.route === 'builds' && S.open && build(S.open);
  if (b) return [`detail-${b.id}`, detailHTML(b, sh)];
  switch (S.route) {
    case 'builds': return ['builds', buildsHTML(sh)];
    case 'new': return [`new-${S.wiz.step}`, `<div class="wiz">${B.wizHead()}${B.wizStepper()}<div class="wiz-col">${B.wizBody()}${B.wizFooter()}</div></div>`];
    case 'projects': return ['projects', projectsHTML(sh)];
    case 'settings': { const v = VM.connections(); return ['connections', `${head(sh, v.heading, v.sub)}<div class="cgrid">${v.cards.map(B.connectionCard).join('')}</div>`]; }
    case 'preferences': return [`settings-${S.tab.settings}`, `${head(sh, 'Settings', 'How Vibeport builds, checks, and keeps things safe.')}<div class="set">${B.settingsTabs()}${B.settingsBody()}${B.saveBar()}</div>`];
    case 'terminal': return ['terminal', B.terminal()];
    case 'browser': return ['browser', B.browser()];
    default: return ['home', homeHTML(sh)];
  }
}

// ---------- start screen, intro, loading ----------
function gateHTML() {
  const g = S.gate, G = D.GATE;
  return `<div class="gate"><header class="gate-top"><p class="gate-brand">${LOGO}VIBEPORT</p><p class="gate-tag">${G.tagline.map(esc).join(' ')}</p></header><div class="vh">${B.gateSteps()}</div>
  <div class="gstrip">${G.steps.map((label, i) => { const n = i + 1, k = Math.abs(n - g.step);
    return n === g.step ? `<section class="gleaf on" data-g="${n}"><p class="gleaf-n"><b>${n}</b>Step ${n} of 3</p>${B.gateBody()}</section>`
      : `<div class="gleaf" data-g="${n}" data-fold="${(n < g.step) === (k % 2 === 1) ? 'b' : 'a'}" aria-hidden="true"><span class="gface"><b>${n < g.step ? '✓' : n}</b><span>${esc(label)}</span></span></div>`; }).join('')}</div>
  <p class="gate-foot">${esc(G.footer)}</p></div>`;
}
const splashHTML = () => `<div class="splash"><div class="splash-strip" aria-hidden="true">${['home', 'builds', 'projects', 'settings', 'preferences'].map((a, i) => `<i data-area="${a}" data-fold="${i % 2 ? 'b' : 'a'}"><b></b></i>`).join('')}</div>${B.splash()}</div>`;
const bootHTML = () => `<div class="lone" role="status" aria-label="${esc(D.BRAND)}"><div class="closed" aria-hidden="true"><i data-area="home"></i><i data-area="builds"></i><i data-area="projects"></i></div></div>`;

// ---------- the pop-up: one WebGL canvas that moves to wherever the screen wants it ----------
const popData = (slot) => { if (slot.dataset.mode !== 'build') return journeyOf(VM.home().journey, !!slot.dataset.flat); const b = build(slot.dataset.build); return b && { id: b.id, palette: b.palette, pages: pagesOf(b) }; };
function mountPopup(root) {
  const slot = root && $('[data-slot="popup"]', root);
  if (!slot) return glHost.remove();
  const d = popData(slot); if (!d) return;
  if (!popup) return setHTML(slot, flat2D(slot.dataset.mode, d));
  slot.append(glHost); popup.show(slot.dataset.mode, d);
}

// ---------- render ----------
function render() {
  const sh = VM.shell();
  if (S.splash && !splashHost.firstChild) splashHost.innerHTML = splashHTML(); else if (!S.splash && splashHost.firstChild) splashHost.replaceChildren();
  const kind = S.boot === 'loading' ? 'loading' : S.boot === 'offline' ? 'offline' : S.gate ? 'gate' : '';
  full.hidden = !kind; desk.hidden = !!kind; full.dataset.kind = kind;
  setHTML(full, kind === 'loading' ? bootHTML() : kind === 'offline' ? `<div class="lone">${B.bootOffline()}</div>` : kind === 'gate' ? gateHTML() : '');
  if (kind) mountPopup(null);
  else {
    const leaf = syncStrip(sh), [key, html] = screen(sh), tab = `${S.open}:${S.tab.detail}`;
    tabsEl.innerHTML = tabsHTML(sh);
    leaf.page.innerHTML = html; leaf.sheet.dataset.keep = `sheet-${key}`;
    if (key !== lastKey) {
      // a new screen starts at its top. If focus was on something that is gone now (a spine that folded away,
      // a card that was opened), it lands on the new heading.
      if (lastKey) queueMicrotask(() => { const a = document.activeElement, h = $('h1', leaf.page); if (h && (!a || a === document.body || a.classList.contains('spine'))) { h.tabIndex = -1; h.focus({ preventScroll: true }); } });
      lastKey = key; leaf.sheet.scrollTop = 0;
    } else if (S.open && tab !== lastTab) queueMicrotask(() => { const t = $('.dbody', leaf.page); if (t) leaf.sheet.scrollTop = t.offsetTop - 10; });   // a new tab of the same build: bring the tab row to the top
    lastTab = tab;
    mountPopup(leaf.page);
  }
  const eng = S.engineOpen && !kind;
  scrim.hidden = insert.hidden = !eng;
  setHTML(insert, eng ? `<div class="insert-card" role="dialog" aria-modal="true" aria-labelledby="eng-t"><header><div><h2 id="eng-t">AI engine</h2><p>Which AI builds your themes, and how much Vibeport has used.</p></div>${B.btn('Close', 'engine.close', { v: 'ghost' })}</header>${B.engineTabs()}<div class="insert-body" data-keep="engine">${B.engineBody()}</div></div>` : '');
  const dialogs = B.usageDialog() + B.videoModal() + B.keysPopup() + B.gameBox() + B.confirm();
  modal.hidden = !dialogs; setHTML(modal, dialogs);
}

// once a second while the simulation runs: the pop-up, the page chips and the rotating word follow the data
function live() {
  const slot = $('[data-slot="popup"]', strip);
  const d = slot && popData(slot);
  if (d) { if (popup) popup.show(slot.dataset.mode, d); else setHTML(slot, flat2D(slot.dataset.mode, d)); }
  const b = S.open && build(S.open);
  if (b) for (const p of b.pages) { const n = $(`[data-chip-n="${p.route}"]`, strip), t = `${p.built}/${p.planned}`; if (n && n.textContent !== t) n.textContent = t; }
  const bar = b && U.page && $('.pop-bar', strip); if (bar) setHTML(bar, readout(b));
  const rot = $('[data-rot]', strip); if (rot) rot.textContent = D.WIZ.taglines[Math.floor(S.simT / 3) % D.WIZ.taglines.length];
}

// this variant's own two controls: turn the pop-up, pick a page
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-u]'); if (!t) return;
  if (t.dataset.u === 'turn') popup?.turn(+t.dataset.arg);
  if (t.dataset.u === 'page') { U.page = U.page === t.dataset.arg ? null : t.dataset.arg; popup?.select(U.page); changed(); }
});

on('render', render);
on('tick', live);
on('feed', () => { const n = $('#live-body'); if (n) n.innerHTML = liveBody(VM.home().live); });
on('toasts', () => (toastHost.innerHTML = B.toasts()));
on('notice', () => (noticeEl.innerHTML = B.noticeBar()));
on('theme', () => popup?.theme());
start();

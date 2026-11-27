// Vibeport UI concepts: CONTENT BLOCKS. Plain semantic HTML for the long forms and secondary screens.
// No classes, no CSS, no layout: only data-b / data-* hooks. Every variant styles and places these its own way.
import { S, D, on, esc, ago, build, isRunning, issuesFor, pct, previewStage, wizStepNo, getPath } from './core.js';
import * as VM from './vm.js';
import { pagePic } from './pics.js';

// ---------- atoms ----------
const at = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== false && v !== '').map(([k, v]) => (v === true ? ` ${k}` : ` ${k}="${esc(v)}"`)).join('');
export const btn = (label, act, o = {}) => `<button type="button"${at({ 'data-act': act, 'data-arg': o.arg, 'data-v': o.v, title: o.tip, disabled: o.disabled, 'aria-expanded': o.expanded === undefined ? undefined : String(!!o.expanded), 'aria-pressed': o.pressed === undefined ? undefined : String(!!o.pressed), 'aria-label': o.aria, 'data-autofocus': o.focus })}>${esc(label)}${o.tag ? ` <span data-tag>${esc(o.tag)}</span>` : ''}</button>`;
export const pill = (label, tone = 'neutral', live) => `<span data-b="pill" data-tone="${tone}"${live ? ' data-live' : ''}>${esc(label)}</span>`;
export const note = (text, tone = 'info') => `<p data-b="note" data-tone="${tone}">${esc(text)}</p>`;
export const bar = (f, label) => `<div data-b="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round((f || 0) * 100)}"${label ? ` aria-label="${esc(label)}"` : ''} style="--v:${(f || 0).toFixed(3)}"><i></i></div>`;
export const feed = (lines, empty = '') => (lines.length ? `<ol data-b="feed">${lines.map((l) => `<li data-lv="${l.lv || l.kind || 'info'}"><time>${esc(l.t)}</time><span>${esc(l.text)}</span></li>`).join('')}</ol>` : `<p data-b="empty">${esc(empty)}</p>`);
export const stepList = (list) => `<ol data-b="steps">${list.map((s) => `<li data-state="${s.state}"><span data-step-label>${esc(s.label)}</span>${s.word ? ` <span data-step-word>${esc(s.word)}</span>` : ''}${s.detail ? `<span data-step-detail>${esc(s.detail)}</span>` : ''}</li>`).join('')}</ol>`;
export const menu = (items, label = 'Actions') => `<div data-b="menu" data-menu role="menu" aria-label="${esc(label)}">${items.map((i) => `<button type="button" role="menuitem"${at({ 'data-act': i.act, 'data-arg': i.arg, disabled: i.disabled, title: i.tip, 'data-v': i.danger ? 'danger' : undefined })}>${esc(i.label)}</button>`).join('')}</div>`;
const tabsRow = (group, items, label) => `<div data-b="tabs" role="tablist" aria-label="${esc(label)}">${items.map((t) => `<button type="button" role="tab" aria-selected="${t.on}" data-act="tab" data-arg="${group}:${t.id}"${t.dev ? ' data-dev' : ''}${t.live ? ' data-live' : ''}>${esc(t.label)}${t.count != null ? ` <span data-count>${t.count}</span>` : ''}</button>`).join('')}</div>`;
const text = (path, label, o = {}) => {
  const id = 'f-' + path.replace(/\W/g, '-'), err = o.err;
  return `<div data-b="field" data-kind="${o.kind || 'text'}"${err ? ' data-invalid' : ''}><label for="${id}">${esc(label)}</label>
  <div data-control><input id="${id}" type="${o.type || 'text'}" data-m="${path}" value="${esc(getPath(path) ?? '')}"${at({ placeholder: o.placeholder, 'aria-invalid': err ? 'true' : undefined, 'aria-describedby': o.help || err ? id + '-h' : undefined, autocomplete: 'off', spellcheck: 'false', 'data-enter': o.enter })}>${o.after || ''}</div>
  ${err ? `<p data-err id="${id}-h" role="alert">${esc(err)}</p>` : o.help ? `<p data-help id="${id}-h">${esc(o.help)}</p>` : ''}${o.ok ? `<p data-ok>${esc(o.ok)}</p>` : ''}</div>`;
};
const sw = (path, label, help, o = {}) => `<div data-b="field" data-kind="switch"><label data-b="switch"><input type="checkbox" role="switch" data-m="${path}"${getPath(path) ? ' checked' : ''}${o.rr ? ' data-rr' : ''}${o.act ? ` data-act-change="${o.act}"` : ''}><span data-track aria-hidden="true"></span><span data-label>${esc(label)}</span></label>${help ? `<p data-help>${esc(help)}</p>` : ''}</div>`;
const check = (path, label, sub, o = {}) => `<label data-b="check"><input type="checkbox" data-m="${path}"${getPath(path) ? ' checked' : ''}${o.rr === false ? '' : ' data-rr'}><span data-box aria-hidden="true"></span><span><span data-label>${esc(label)}</span>${sub ? `<span data-sub>${esc(sub)}</span>` : ''}</span></label>`;
const choice = (path, legend, options, o = {}) => `<fieldset data-b="choice"${o.big ? ' data-big' : ''}><legend>${esc(legend)}</legend>${options.map(([value, title, sub, tag, bullets]) => `<label data-opt><input type="radio" name="${path}" data-m="${path}" value="${esc(value)}"${String(getPath(path)) === String(value) ? ' checked' : ''}${o.rr === false ? '' : ' data-rr'}><span data-opt-body><strong>${esc(title)}</strong>${tag ? ` <span data-tag>${esc(tag)}</span>` : ''}${sub ? `<span data-sub>${esc(sub)}</span>` : ''}${bullets ? `<ul>${bullets.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</span></label>`).join('')}${o.help ? `<p data-help>${esc(o.help)}</p>` : ''}</fieldset>`;
const range = (path, f) => { const v = getPath(path), id = 'f-' + path.replace(/\W/g, '-'); return `<div data-b="field" data-kind="range"><label for="${id}">${esc(f.label)}</label><div data-control><input id="${id}" type="range" data-m="${path}" min="${f.min}" max="${f.max}" step="${f.step || 1}" value="${v}" style="--v:${((v - f.min) / (f.max - f.min)).toFixed(3)}"><output data-out="${path}"${f.unit === '$' ? ' data-pre="$"' : ` data-unit="${f.unit || ''}"`}>${f.unit === '$' ? '$' + v : v + (f.unit || '')}</output></div>${f.help ? `<p data-help>${esc(f.help)}</p>` : ''}</div>`; };

// ---------- global pieces ----------
export const toasts = () => `<div data-b="toasts" role="region" aria-label="Notifications" aria-live="polite">${S.toasts.map((t) => `<div data-b="toast" data-v="${t.v}" role="status"><strong>${esc(t.title)}</strong>${t.detail ? `<span>${esc(t.detail)}</span>` : ''}<button type="button" data-act="toast" data-arg="${t.id}" aria-label="Dismiss">×</button></div>`).join('')}</div>`;
export const noticeBar = () => (S.notice ? `<div data-b="notice" role="status"><span>${esc(S.notice)}</span><button type="button" data-act="notice.close" aria-label="Dismiss">×</button></div>` : '');
export function confirm() {
  const c = S.confirm; if (!c) return '';
  const run = c.running >= 0;
  return `<div data-b="dialog" data-kind="confirm" role="dialog" aria-modal="true" aria-labelledby="cf-t"><h2 id="cf-t">${esc(c.title)}</h2>${c.body ? `<p>${esc(c.body)}</p>` : ''}
  ${c.check && !run ? `<label data-b="check"><input type="checkbox" data-act-change="confirm.check"${c.checked ? ' checked' : ''}><span data-box aria-hidden="true"></span><span data-label>${esc(c.check)}</span></label>` : ''}
  ${run ? stepList(c.stepList.map((label, i) => ({ label, state: i < c.running ? 'done' : i === c.running ? 'active' : 'pending' }))) : ''}
  <div data-b="actions">${btn('Cancel', 'confirm.cancel', { disabled: run, focus: !c.danger })}${btn(c.confirm, 'confirm.ok', { v: c.danger ? 'danger' : 'primary', disabled: run, focus: !!c.danger })}</div></div>`;
}
export const bootOffline = () => `<div data-b="boot" role="alert"><h1>Can't reach the server</h1><p>Check your internet connection. Trying again automatically (attempt ${S.bootTry})…</p>${btn('Retry now', 'boot.retry', { v: 'primary' })}</div>`;
export const splash = () => `<div data-b="splash" role="dialog" aria-label="Vibeport"><p data-brand>${esc(D.SPLASH.brand)}</p><p data-tagline>${esc(D.SPLASH.tagline)}</p>${btn(D.SPLASH.skip, 'splash', { v: 'ghost' })}</div>`;
export const videoModal = () => (S.videoOpen ? `<div data-b="dialog" data-kind="video" role="dialog" aria-modal="true" aria-labelledby="vd-t"><header><h2 id="vd-t">${esc(D.VIDEO.title)}</h2><p>${esc(D.VIDEO.sub)}</p>${btn('Close', 'video', { v: 'ghost' })}</header><div data-b="video"><span data-length>${D.VIDEO.length}</span><p>${esc(D.VIDEO.missing)}</p></div></div>` : '');
export const keysPopup = () => (S.popup === 'keys' ? `<div data-b="dialog" data-kind="confirm" role="dialog" aria-modal="true" aria-labelledby="kp-t"><h2 id="kp-t">Keys collected! 🎉</h2><p>The bot fetched the Client ID and Client Secret and filled them in for you. Test the connection, then carry on.</p><div data-b="actions">${btn('Show me the keys', 'popup.close', { v: 'primary', focus: true })}</div></div>` : '');
export const gameBox = () => (S.gameOpen ? `<div data-b="dialog" data-kind="game" role="dialog" aria-modal="true" aria-label="Play while you wait"><header><h2>Play while you wait</h2><p data-game-score>Catch the boxes, dodge the bugs</p>${btn('Exit', 'game', { v: 'ghost' })}</header><canvas data-game width="560" height="340" tabindex="0" aria-label="Catch game. Use the left and right arrow keys."></canvas><p data-help>Move with the mouse or the ← → keys.</p></div>` : '');
/** Prototype-only switch for states that need special conditions (first run, offline, start screen…). */
export function demoMenu() {
  const items = [['Replay the intro', 'demo.splash'], ['Start screen (first run)', 'demo.gate'], ['Start screen: AI engine not found', 'demo.gate', 'missing'], ['Server unreachable', 'demo.offline'],
    ['Home: no builds yet', 'demo.home', 'empty'], ['Home: loading', 'demo.home', 'loading'], ['Home: could not load', 'demo.home', 'error'], ['Home: normal', 'demo.home', 'ok'],
    ['Builds: loading', 'demo.builds', 'loading'], ['Builds: normal', 'demo.builds', 'ok'], ['Build looks stuck', 'demo.stuck'], ['Show the four toasts', 'demo.toasts'], ['Show a notice', 'demo.notice'],
    ['Status: could not reach Vibeport', 'demo.health', 'offline'], ['Status: checking', 'demo.health', 'checking'], ['Status: all normal', 'demo.health', 'online'], ['Fill the new-build form', 'wiz.demo', 'site']];
  return `<div data-b="demo" data-menu>${btn('Demo states', 'demo', { expanded: S.demoOpen, v: 'ghost', tip: 'Prototype only: show states that need special conditions' })}${S.demoOpen ? menu(items.map(([label, act, arg]) => ({ label, act, arg })), 'Demo states') : ''}</div>`;
}

// ---------- build detail ----------
export const actionBar = (v) => `<div data-b="actionbar">${v.actions.map((a) => btn(a.label, a.act, { v: a.v, tip: a.tip })).join('')}<span data-menu data-b="more">${btn('More actions', 'ui', { arg: 'more', expanded: v.moreOpen, v: 'ghost' })}${v.moreOpen ? menu(v.more, 'More actions') : ''}</span></div>`;
export const links = (v) => `<nav data-b="links" aria-label="Store links">${v.links.map((l) => `<a href="#" data-act="ext" data-arg="${esc(l.arg)}"><span data-k>${esc(l.k)}</span> <span>${esc(l.label)}</span></a>`).join('')}</nav>`;
export function progressCard(v) {
  const p = v.progress, id = v.id;
  return `<section data-b="card" data-kind="progress" aria-labelledby="pg-t"><header><h3 id="pg-t">${p.title}</h3><p data-sub>${esc(p.sub)}</p></header>
  <p data-b="figure" title="${esc(p.figureTip)}"><strong data-bind="${id}.written">${p.figure}</strong> <span>${p.figureLabel}</span></p>${bar(p.figureF, 'Sections written').replace('style="', `data-bind-var="--v=${id}.writtenF" style="`)}
  ${p.sentence ? `<p data-b="sentence" data-tone="${p.sentence.tone}"${p.sentence.tone === 'stuck' ? '' : ` data-bind="${id}.sentence"`}>${esc(p.sentence.text)}</p>` : ''}
  ${p.notes.map((n) => note(n, 'info')).join('')}
  ${p.stuck ? `<div data-b="alert" data-tone="warning" role="alert"><p>${esc(p.stuck.text)}</p><div data-b="actions">${p.stuck.buttons.map((b, i) => btn(b.label, b.act, { v: i ? '' : 'primary' })).join('')}</div></div>` : ''}
  ${p.running ? `<div data-b="disclosure">${btn(p.running.label, 'ui', { arg: 'running', expanded: p.running.open, v: 'link' })}${p.running.open ? `<ul data-b="jobs">${p.running.items.map((j) => `<li><strong>${esc(j.label)}</strong><span>${esc(j.last)}</span><time>${j.time}</time></li>`).join('')}</ul>` : ''}</div>` : ''}
  ${p.finish ? `<div data-b="alert" data-tone="info"><p>${esc(p.finish.text)}</p>${btn(p.finish.button, 'build.finish')}</div>` : ''}
  ${p.cost ? `<p data-b="cost" data-bind="${id}.cost">${esc(p.cost)}</p>` : ''}
  <dl data-b="stats">${p.stats.map((s) => `<div><dt>${s.l}</dt><dd><span data-bind="${id}.${s.k}">${esc(s.v)}</span>${s.extra ? ` <small data-bind="${id}.eta">${esc(s.extra)}</small>` : ''}</dd></div>`).join('')}</dl>
  <div data-b="disclosure">${btn(p.steps.label, 'ui', { arg: 'steps', expanded: p.steps.open, v: 'link' })}${p.steps.open ? stepList(p.steps.list) : ''}</div>
  <div data-b="disclosure">${btn(p.pages.label, 'ui', { arg: 'pages', expanded: p.pages.open, v: 'link' })}${p.pages.open ? `<ul data-b="pages">${p.pages.list.map((x) => `<li><span>${esc(x.name)}</span>${bar(x.planned ? x.built / x.planned : 0)}<span>${x.built}/${x.planned}</span></li>`).join('')}</ul>` : ''}</div></section>`;
}
export function matchControls(v) {
  const m = v.match;
  if (!m.running && !m.check) return ''; // first build still running: nothing to check or fix yet
  return `${m.running ? btn(m.running.label, m.running.act, { v: 'danger' }) : `${btn(m.check.label, m.check.act, { tag: m.check.tag, tip: m.check.tip, v: 'primary' })}<span data-menu data-b="more">${btn(m.fix.label, 'ui', { arg: 'fixMenu', expanded: m.fix.open, disabled: m.fix.disabled })}${m.fix.open ? menu(m.fix.options.map((o) => ({ label: o.label, act: 'build.fix', arg: o.arg })), 'Fix differences') : ''}</span>${m.fix.note ? `<p data-help>${esc(m.fix.note)}</p>` : ''}`}`;
}
export function matchCard(v) {
  const m = v.match;
  return `<section data-b="card" data-kind="match" aria-labelledby="mt-t"><header><h3 id="mt-t">${m.title}</h3></header>
  <p data-b="figure"><strong>${m.pct == null ? '—' : m.pct + '%'}</strong> <span>goal ${m.goal}%</span></p>${bar(m.f || 0, 'Match')}
  <p data-b="sentence">${esc(m.status)}</p><div data-b="actions">${matchControls(v)}</div>
  <p data-b="sync">${esc(m.sync.text)}${m.sync.button ? btn(m.sync.button, 'build.upload', { v: 'link' }) : ''}</p>
  ${m.upload ? `<div data-b="alert" data-tone="warning" role="alert"><p>${esc(m.upload.text)}</p><div data-b="actions">${m.upload.buttons.map((b) => btn(b.label, b.act, { v: b.v, arg: b.arg })).join('')}</div></div>` : ''}</section>`;
}
export function whatNow(v) {
  const w = v.whatNow; if (!w) return '';
  return `<section data-b="card" data-kind="whatnow" data-tone="${w.kind === 'fix' ? 'warning' : 'success'}" aria-labelledby="wn-t"><h3 id="wn-t">${w.heading}</h3>${w.kind === 'fix' ? `<p><strong>${esc(w.reason)}</strong></p><p>${esc(w.hint)}</p>` : `<p><strong>${esc(w.lead)}</strong></p><ol>${w.steps.map((s) => `<li>${esc(s.text)} <a href="#" data-act="${s.act}" data-arg="${esc(s.arg)}">${esc(s.link)}</a></li>`).join('')}</ol>`}</section>`;
}
export const detailTabs = (v) => tabsRow('detail', v.tabs, 'Build details');
const roundPick = (b, m) => `<label data-b="select">Round <select data-act-change="round" data-fk="round">${m.rounds.map((r) => `<option value="${b.id}:${r}"${r === m.round ? ' selected' : ''}>Round ${r}</option>`).join('')}</select></label>`;
export function timeline(b) {
  const rows = VM.timeline(b);
  return rows.length ? `<ol data-b="timeline">${rows.map((r) => `<li${r.running ? ' data-live' : ''}><time>${r.time}</time><span data-kind>${esc(r.kind)}</span> <span data-round>round ${r.round}</span>${r.score ? ` <span data-b="score"${r.down ? ' data-down' : ''}>${r.score}${r.down ? ' ↓' : ''}</span>` : ''}<span data-status>${esc(r.status)}</span>${r.issues ? `<span data-issues>${r.issues}</span>` : ''}${r.sub ? `<span data-subs>${r.sub.map(([k, val]) => `<span>${k} ${val}</span>`).join('')}</span>` : ''}</li>`).join('')}</ol>` : `<p data-b="empty">Nothing has happened yet.</p>`;
}
export function issueList(m) {
  return m.groups.map((g) => `<section data-b="issues"><h4>${esc(g.title)} <span data-count>${g.items.length}</span></h4><ul>${g.items.map((i) => `<li data-b="issue"${i.info ? ' data-info' : ''}><span data-kind>${esc(i.kind)}</span>${i.info ? '<span data-tag>informational</span>' : ''}<code>${esc(i.page)}</code><strong>${esc(i.title)}</strong>${i.detail ? `<p>${esc(i.detail)}</p>` : ''}</li>`).join('')}</ul></section>`).join('');
}
// the theme files a build wrote (sample list made from its written sections when none is given)
const filesOf = (b) => D.FILES[b.id] || (D.FILES[b.id] = [...new Set(b.pages.flatMap((p) => p.sections.slice(0, p.built)))].slice(0, 9).map((n, i) => [`sections/${b.prefix}-${n.toLowerCase().replace(/[^a-z]+/g, "-")}.liquid`, b.updatedMin * 60 + i * 45 + 20]));
export function tabBody(b) {
  const t = S.tab.detail, run = isRunning(b);
  if (t === 'code') {
    const files = filesOf(b), cur = S.ui.pin || (files[0] && files[0][0]);
    if (!files.length) return `<div data-b="tab" data-tab="code"><h4>Live code</h4><p data-b="empty">${run ? 'The AI is studying your website before it writes the theme' : 'No theme files yet.'}</p></div>`;
    const src = D.CODE[cur] || D.CODE['sections/lc-hero.liquid'];
    return `<div data-b="tab" data-tab="code"><header><h4>Live code</h4><p>${run ? 'Every theme file the AI writes, typed out as it happens.' : 'The theme files this build wrote. Start the build to watch it write live.'}</p></header>
    <ul data-b="files">${files.slice(0, 9).map(([f, sec], i) => `<li><button type="button" data-act="pin" data-arg="${esc(f)}" aria-pressed="${cur === f}"><code>${esc(f)}</code><small>written ${sec < 60 ? Math.max(1, sec) + 's ago' : ago(sec / 60)}</small></button></li>`).join('')}</ul>
    <div data-b="code"><header>${S.ui.pin ? `<span>Reading <code>${esc(cur)}</code>.</span> ${btn('Back to live', 'pin', { v: 'link' })}` : `<code>${esc(cur)}</code>${run ? ' <span data-writing>writing</span>' : ''}`}${run && !S.ui.pin ? btn(S.ui.replay ? 'Pause replay' : 'Resume replay', 'ui', { arg: 'replay', v: 'ghost' }) : ''}</header><pre data-keep="code" tabindex="0"${run && !S.ui.pin ? ` data-typer="${esc(cur)}"` : ''}><code>${esc(run && !S.ui.pin ? src.slice(0, Math.max(S.typed, S.frozen ? 620 : 0)) : src)}</code></pre></div></div>`;
  }
  if (t === 'diff') {
    const m = VM.differences(b);
    if (m.empty) return `<div data-b="tab" data-tab="diff"><p data-b="empty">${m.empty}</p></div>`;
    return `<div data-b="tab" data-tab="diff"><header>${roundPick(b, m)}<div data-b="seg" role="group" aria-label="Group by">${btn('By kind', 'tab', { arg: 'diffGroup:kind', pressed: m.groupBy === 'kind' })}${btn('By page', 'tab', { arg: 'diffGroup:page', pressed: m.groupBy === 'page' })}</div><p data-summary>${m.summary}</p></header>
    <div data-b="chips">${m.kinds.map((k) => `<button type="button" data-chip aria-pressed="${k.on}" data-act="tab" data-arg="diffKind:${k.on ? '' : esc(k.kind)}">${esc(k.kind)} <span data-count>${k.count}</span></button>`).join('')}</div>
    ${m.none ? `<p data-b="empty">${m.none}</p>` : issueList(m)}</div>`;
  }
  if (t === 'pics') {
    const m = VM.pictures(b);
    if (m.empty) return `<div data-b="tab" data-tab="pics"><p data-b="empty">${m.empty}</p></div>`;
    const fig = (cap, svg) => `<figure data-b="pic"><figcaption>${cap}</figcaption>${svg}</figure>`;
    return `<div data-b="tab" data-tab="pics"><header>${roundPick(b, m)}<p>${m.intro}</p></header>
    ${m.pairs.map((p) => `<section data-b="pair" data-view="${p.view}"><h4><code>${esc(p.route)}</code> <span data-tag>${p.view}</span></h4><div>${fig('Your website', pagePic(b, p.route, { view: p.view }).svg)}${p.missing ? `<figure data-b="pic" data-missing><figcaption>Draft theme</figcaption><p>${p.missing}</p></figure>` : fig('Draft theme', pagePic(b, p.route, { view: p.view, draft: true, round: m.round }).svg)}</div></section>`).join('')}
    <section data-b="others"><h4>Other captures</h4><div>${m.others.map((o) => fig(esc(o.label), pagePic(b, o.route, { view: 'mobile', draft: true, crop: 150 }).svg)).join('')}</div></section></div>`;
  }
  if (t === 'log') {
    const opts = b.history.flatMap((h) => [`qa — iteration ${h.iter}`, `fix — iteration ${h.iter}`]).concat(['clone — iteration 1']).reverse();
    return `<div data-b="tab" data-tab="log"><header><label data-b="select">Run <select data-fk="logsel">${opts.map((o) => `<option>${o}</option>`).join('')}</select></label>${check('ui.follow', 'auto-follow')}</header>${b.feed.length ? `<pre data-b="log" tabindex="0">${b.feed.map((l) => `${l.t}  ${esc(l.text)}`).join('\n')}</pre>` : '<p data-b="empty">No log yet for this run.</p>'}</div>`;
  }
  if (t === 'reports') {
    const files = b.history.flatMap((h) => [`qa-sections-r${h.iter}.json`, `qa-interactions-r${h.iter}.json`]);
    return `<div data-b="tab" data-tab="reports">${files.length ? `<div data-b="chips">${files.map((f, i) => `<button type="button" data-chip aria-pressed="${i === S.ui.report}" data-act="uiset" data-arg="report=${i}">${f}</button>`).join('')}</div><pre data-b="log" tabindex="0">${esc(JSON.stringify({ report: files[S.ui.report] || files[0], presence: b.history[0].sub[0], text: b.history[0].sub[1], issues: b.history[0].issues }, null, 2))}</pre>` : '<p data-b="empty">No reports yet — they appear as the clone and QA runs progress.</p>'}</div>`;
  }
  return `<div data-b="tab" data-tab="activity"><section data-b="live"><header><label data-b="switch"><input type="checkbox" role="switch" data-m="ui.activity" data-rr${S.ui.activity ? ' checked' : ''}><span data-track aria-hidden="true"></span><span data-label>Live activity</span></label><p>${S.ui.activity ? 'Every file the build writes and every step it takes, as it happens.' : 'Turned off — switch it on to watch the build work.'}</p></header>
  ${S.ui.activity ? `<h4>What the build is doing</h4><div data-feed="${b.id}" data-keep="feed-${b.id}">${feed(b.feed.slice(-12), run ? 'Waiting for the build to write its first files…' : 'No activity recorded for this build.')}</div>` : ''}</section><section data-b="rounds"><h4>Rounds</h4>${timeline(b)}</section></div>`;
}

// ---------- settings ----------
export const settingsTabs = () => tabsRow('settings', D.SETTINGS.map((t) => ({ id: t.id, label: t.label, on: S.tab.settings === t.id })), 'Settings');
export const saveBar = () => `<div data-b="savebar" data-savebar role="status"${S.dirty ? '' : ' hidden'}><span>Unsaved changes</span>${btn('Save settings', 'set.save', { v: 'primary' })}</div>`;
function settingField(f) {
  const p = 'set.' + f.id;
  if (f.kind === 'range') return range(p, f);
  if (f.kind === 'switch') return sw(p, f.label, f.help, { rr: f.id === 'animations' }) + (f.id === 'animations' && matchMedia('(prefers-reduced-motion: reduce)').matches ? note(f.note, 'info') : '');
  if (f.kind === 'choice') return choice(p, f.label, f.options, { help: f.help, rr: false });
  if (f.kind === 'note') return note(f.text, f.tone);
  if (f.kind === 'textarea') return `<div data-b="field" data-kind="textarea"><label for="f-${f.id}">${esc(f.label)}</label><div data-control><textarea id="f-${f.id}" data-m="${p}" rows="3" placeholder="Bash(python:*)" spellcheck="false">${esc(S.set[f.id] || '')}</textarea></div><p data-help>${esc(f.help)}</p></div>`;
  if (f.kind === 'rows') return `<ul data-b="rows">${f.rows.map(([label, help, button, act], i) => `<li><div><strong>${esc(label)}</strong><p data-help>${esc(i === 4 && S.ui.signedOut ? 'Nothing is signed in yet.' : help)}</p></div>${btn(button, act, { v: i === 4 ? 'danger' : '', disabled: i === 4 && S.ui.signedOut, aria: `${button}: ${label}` })}</li>`).join('')}</ul>`;
  if (f.kind === 'paths') return `<ul data-b="rows" data-kind="paths">${f.rows.map(([label, path]) => `<li><div><strong>${esc(label)}</strong><code>${esc(path)}</code></div>${btn('Check', 'notice', { arg: `${label}: found.`, aria: `Check ${label}` })}</li>`).join('')}</ul>`;
  if (f.kind === 'install') return `<ul data-b="rows"><li><div><strong>${esc(f.label)}</strong><p data-help>${S.qaBrowser ? f.ok : f.missing}</p></div>${btn(S.qaBrowser ? 'Re-check' : 'Install', 'qa.install')}</li></ul>`;
  if (f.kind === 'selftest') return `<ul data-b="rows"><li><div><strong>${esc(f.label)}</strong><p data-help>${esc(f.help)}</p>${S.selftest === 'ok' ? `<p data-ok>${esc(f.ok)}</p><div data-b="chips">${f.chips.map((c) => `<span data-chip>${c}</span>`).join('')}</div>${btn(S.ui.testLog ? 'Hide log' : 'Show log', 'ui', { arg: 'testLog', v: 'link' })}${S.ui.testLog ? `<pre data-b="log">fixture: known-good store\nplaywright: ok\nsegmentation: 14 sections\nalignment: 14 of 14\nscore: 0.96</pre>` : ''}` : ''}</div>${btn(S.selftest === 'running' ? 'Running…' : 'Run QA self-test', 'selftest', { disabled: S.selftest === 'running' })}</li></ul>`;
  if (f.kind === 'danger') { const n = S.builds.filter(isRunning).length, q = S.builds.filter((b) => b.status === 'queued').length; return `<div data-b="actions">${btn(`Stop all builds (${n})`, 'set.stopAll', { v: 'danger', disabled: !n })}${btn(`Cancel waiting builds (${q})`, 'set.cancelWaiting', { v: 'danger', disabled: !q })}${btn('Reset settings to defaults', 'set.reset', { v: 'danger' })}</div>`; }
  return '';
}
export function settingsBody() {
  const tab = D.SETTINGS.find((t) => t.id === S.tab.settings) || D.SETTINGS[0], busy = S.wiz.setup && S.wiz.setup.phase === 'running';
  return `<div data-b="settings" role="tabpanel"><p data-intro>${esc(tab.intro)}</p>${tab.groups.filter((g) => !g.dev || S.dev).map((g) => `<section data-b="group"${g.danger ? ' data-danger' : ''}><header><h3>${esc(g.title)}</h3>${g.help ? `<p data-help>${esc(g.help)}</p>` : ''}</header>${g.warn && busy ? note(g.warn, 'warn') : ''}${g.fields.map(settingField).join('')}</section>`).join('')}</div>`;
}

// ---------- AI engine panel ----------
export const engineTabs = () => tabsRow('engine', [['engines', 'Engines'], ['accounts', 'Accounts'], ['keys', 'API keys', D.API_KEYS.filter((k) => k.key).length], ['usage', 'Usage']].map(([id, label, count]) => ({ id, label, count, on: S.tab.engine === id })), 'AI engine');
const usageBars = (days, labels) => `<div data-b="chart" role="img" aria-label="Tokens per day">${days.map((d, i) => { const v = Array.isArray(d) ? d[1] : d, max = Math.max(...days.map((x) => (Array.isArray(x) ? x[1] : x))) || 1; return `<div data-bar style="--v:${(v / max).toFixed(3)}" title="${v}k tokens"><i></i>${labels ? `<span>${Array.isArray(d) ? d[0] : ''}</span>` : ''}</div>`; }).join('')}</div>`;
export function engineBody() {
  const t = S.tab.engine, U = D.USAGE;
  if (t === 'accounts') return `<div data-b="engine" role="tabpanel"><h3>Sign in with an account you already have</h3><ul data-b="rows">${D.ENGINE_ACCOUNTS.map((a) => `<li><div><strong>${a.name}</strong> <small>via ${a.via}</small><p data-help>${esc(a.line)}</p></div><span data-b="actions">${a.primary ? btn('Switch', 'gate.browser', { aria: `Switch ${a.name} account`, disabled: true }) + btn('Log out', 'engine.logout', { aria: `Log out of ${a.name}` }) : a.signed ? btn('Use this sign-in', 'notice', { arg: `${a.name} linked. Pick it under Engines when it is ready.`, aria: `Use the ${a.name} sign-in` }) : btn('Not signed in', '', { disabled: true })}</span></li>`).join('')}</ul>${note('Vibeport never sees your passwords or tokens. It only notices when a provider\'s own app is signed in on this computer, and uses that sign-in when you say so.')}</div>`;
  if (t === 'keys') return `<div data-b="engine" role="tabpanel"><ul data-b="rows">${D.API_KEYS.map((k) => `<li${k.error ? ' data-invalid' : ''}><div><strong>${k.name}</strong><p data-help>${esc(k.error || k.line || k.hint)}</p>${S.ui.keyEdit === k.id ? `<div data-b="field" data-kind="secret"><label for="key-${k.id}">${k.name} API key</label><div data-control><input id="key-${k.id}" type="password" placeholder="Paste your ${k.name} API key" autocomplete="off">${btn('Save', 'key.save', { v: 'primary' })}${btn('Cancel', 'key.edit', { arg: k.id })}</div></div>` : ''}</div>${S.ui.keyEdit === k.id ? '' : `<span data-b="actions">${k.key ? btn('Replace', 'key.edit', { arg: k.id, aria: `Replace the ${k.name} key` }) + btn('Remove', 'notice', { arg: `${k.name} key removed.`, aria: `Remove the ${k.name} key` }) : btn('Add key', 'key.edit', { arg: k.id, aria: `Add a ${k.name} key` })}</span>`}</li>`).join('')}</ul>${note('Each key is checked with its provider before it\'s saved, then stored encrypted on this computer. It\'s never shown again in full.')}</div>`;
  if (t === 'usage') return `<div data-b="engine" role="tabpanel"><h3>Vibeport's usage</h3>${S.engineLimit ? note(U.limit, 'warn') : ''}<dl data-b="stats"><div><dt>Today</dt><dd>${U.today.tokens} tokens <small>${U.today.sessions} sessions · ${U.today.cost}</small></dd></div><div><dt>Last 7 days</dt><dd>${U.week.tokens} tokens <small>${U.week.sessions} sessions</small></dd></div><div><dt>Est. cost</dt><dd>${U.est.cost} <small>${U.est.note}</small></dd></div></dl><h4>Tokens per day</h4>${usageBars(U.days, true)}${btn('View all usage', 'usage', { v: 'link' })}${note('Vibeport\'s own use only — your plan\'s overall allowance is in your AI engine account.')}</div>`;
  return `<div data-b="engine" role="tabpanel"><h3>Which AI builds your themes</h3><ul data-b="engines" role="radiogroup" aria-label="Which AI builds your themes">${D.ENGINES.map((e) => `<li role="radio" aria-checked="${e.state === 'in-use'}" data-state="${e.state}"${e.state === 'use' ? ` tabindex="0" data-act="notice" data-arg="${e.name} will build your next theme."` : e.state === 'in-use' ? ' tabindex="0"' : ' aria-disabled="true"'}><div><strong>${e.name}</strong> <small>${e.maker}</small><p data-help>${e.account ? `${e.account} · ${e.plan} plan` : e.note || 'Not signed in'}</p></div><span data-b="pill" data-tone="${e.state === 'in-use' ? 'success' : 'neutral'}">${{ 'in-use': 'In use', use: 'Use', soon: 'Soon', off: 'Unavailable' }[e.state]}</span></li>`).join('')}</ul><p data-help>Connect more providers in Accounts or API keys.</p></div>`;
}
export function usageDialog() {
  if (!S.usageOpen) return '';
  const U = D.USAGE, r = S.tab.usage, table = (cap, head, rows) => `<table data-b="table"><caption>${cap}</caption><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  return `<div data-b="dialog" data-kind="usage" role="dialog" aria-modal="true" aria-labelledby="us-t"><header><div><h2 id="us-t">AI usage</h2><p>Everything Vibeport's builds used, by day, model, build and session.</p></div><div data-b="seg" role="group" aria-label="Range">${[['7', '7 days'], ['30', '30 days'], ['all', 'All time']].map(([id, l]) => btn(l, 'tab', { arg: 'usage:' + id, pressed: r === id })).join('')}</div><a href="#" data-act="notice" data-arg="Saved vibeport-usage.csv to your Downloads folder.">CSV</a>${btn('Close', 'usage', { v: 'ghost' })}</header>
  <div data-keep="usage" data-scroll><dl data-b="stats" data-kind="kpi">${U.kpis[r].map(([k, v, s]) => `<div><dt>${k}</dt><dd>${v} <small>${s}</small></dd></div>`).join('')}</dl>
  <h3>Tokens per day</h3>${r === '7' ? usageBars(U.days, true) : usageBars(U.days30, false)}
  ${table('By model', ['Model', 'Read', 'Written', 'Est. cost'], U.byModel.map((m) => `<tr>${m.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`))}
  ${table('By build', ['Build', 'Sessions', 'Tokens', 'Est. cost'], U.byBuild.map(([n, t, s, tok, c]) => `<tr><th scope="row">${esc(n)}<small>${t}</small></th><td>${s}</td><td>${tok}</td><td>${c}</td></tr>`))}
  ${table('Sessions', ['When', 'Build', 'Step', 'Tokens', 'Time', 'Est. cost'], U.sessions.map(([w, n, step, tok, tm, c, cut]) => `<tr><td>${w}</td><th scope="row">${esc(n)}</th><td>${step}${cut ? ' <span data-tag title="This session was stopped before it finished (pause, cancel or restart); its numbers are estimated from what it did.">cut short</span>' : ''}</td><td>${tok}</td><td>${tm}</td><td>${c}</td></tr>`))}
  ${note('Costs are estimates at API list prices, useful for comparing builds. Sessions marked "cut short" were stopped before they finished, so their numbers are estimated from what the AI had done by then.')}</div></div>`;
}

// ---------- connections ----------
export function connectionCard(c) {
  return `<section data-b="card" data-kind="connection" data-id="${c.id}" aria-labelledby="cn-${c.id}"><header><h3 id="cn-${c.id}">${esc(c.title)}</h3>${pill(c.pill, c.tone)}</header><p data-used><span>Used for</span> ${esc(c.usedFor)}</p>
  ${(c.facts || []).map((f) => `<p data-fact>${esc(f)}</p>`).join('')}${c.note ? note(c.note) : ''}
  ${c.stores ? (c.stores.length ? `<ul data-b="stores">${c.stores.map((s) => `<li><div><strong>${esc(s.label)}</strong><code>${esc(s.domain)}</code></div><span data-tag>${s.keys}</span><a href="#" data-act="ext" data-arg="${esc(s.adminArg)}">${s.admin}</a>${btn('Remove', 'store.remove', { arg: s.id, disabled: s.busy, tip: s.tip, aria: `Remove ${s.label}` })}</li>`).join('')}</ul>` : `<p data-b="empty">${c.empty}</p>`) : ''}
  ${c.check ? `<label data-b="check"><input type="checkbox" data-act-change="${c.check.act}"${c.check.on ? ' checked' : ''}><span data-box aria-hidden="true"></span><span data-label>${c.check.label}</span></label>` : ''}
  ${c.buttons ? `<div data-b="actions">${c.buttons.map((b) => btn(b.label, b.act, { arg: b.arg, v: b.v, disabled: b.disabled })).join('')}</div>` : ''}</section>`;
}

// ---------- new-build flow ----------
export function wizStepper() {
  const w = S.wiz, n = wizStepNo(), labels = ['Your website', 'Set up the store', w.path === 'manual' ? 'Review & start' : 'Ready to go'], first = ['site', 'how', w.path === 'manual' ? 'review' : 'ready'];
  return `<nav data-b="stepper" aria-label="Steps"><ol>${labels.map((l, i) => `<li data-state="${i + 1 < n ? 'done' : i + 1 === n ? 'active' : 'pending'}"${i + 1 === n ? ' aria-current="step"' : ''}>${i + 1 < n && !w.setup ? `<button type="button" data-act="wiz.goto" data-arg="${first[i]}"><span data-n>${i + 1}</span> ${l}</button>` : `<span><span data-n>${i + 1}</span> ${l}</span>`}</li>`).join('')}</ol><p data-count>Step ${n} of 3</p></nav>`;
}
export const wizHead = () => `<header data-b="wizhead"><h1>${D.WIZ.heading}</h1><p>${D.WIZ.sub}</p>${btn(D.WIZ.watch, 'video', { v: 'link' })}</header>`;
export function rights() { return `<div data-b="rights">${check('wiz.rights', D.WIZ.rights.label, D.WIZ.rights.sub)}</div>`; }
export function qaChoice() {
  const w = S.wiz, ch = w.chrome, all = ch.a && ch.b && ch.c;
  return `<section data-b="group" data-kind="qa">${choice('wiz.qa', 'How should Vibeport check its work?', [['quiet', 'Quiet automatic check', 'Runs in the background with its own hidden browser. Nothing to install, nothing to sign in to.', 'Recommended'], ['chrome', 'Check in my own Chrome', 'The AI also opens the pages in your everyday Chrome and looks at them like a person would. Slower, and needs a one-time Chrome setup.']])}
  ${w.qa === 'quiet' ? check('wiz.qaWatch', 'Show me the window while it checks (slower, but you can watch)', '', { rr: false }) : ch.saved ? `<div data-b="alert" data-tone="success"><p>Your Chrome is set up (since 21/11/2026). The AI uses the sign-ins Chrome already remembers.</p>${btn('Redo the setup', 'chrome.redo', { v: 'link' })}</div>` : `<section data-b="card" data-kind="chrome"><h4>One-time setup — about 3 minutes</h4><p>Chrome keeps these sign-ins itself, so you only do this once. Vibeport just remembers that it is done.</p>
  <ul data-b="checklist"><li data-state="done">Google Chrome is installed</li><li data-state="done">The AI engine's Chrome extension is installed</li><li>${check('wiz.chrome.a', 'I am signed in to Chrome')}</li><li>${check('wiz.chrome.b', 'I am signed in to the extension')}</li><li>${check('wiz.chrome.c', 'I am signed in to Shopify in Chrome')}</li></ul>
  <div data-b="actions">${btn('Open Chrome to sign in', 'setup.open')}${btn('Check again', 'notice', { arg: 'Chrome and the extension are installed.' })}${btn('Save — setup done', 'chrome.save', { v: 'primary', disabled: !all, tip: all ? '' : 'Finish every step first' })}${btn('Keep the old setup', 'wiz.path', { arg: w.path, v: 'ghost' })}</div><p data-help>Or pick the quiet automatic check instead.</p></section>`}</section>`;
}
const SAMPLE = () => ({ id: 'new', name: S.wiz.name || 'Your website', palette: { bg: '#eef3ea', ink: '#22301f', a: '#5d8a4e', b: '#c7773a' }, history: [], pages: [{ route: '/', name: 'Home', sections: ['Header', 'Hero', 'Gallery', 'Reviews', 'Footer'], planned: 5, built: 5 }] });
export function signinGate() {
  const st = S.ui.signin || 'in';
  const head = { checking: 'Checking whether you are signed in to Shopify…', in: 'You are signed in to Shopify', out: 'Please sign in to Shopify first' }[st];
  return `<section data-b="card" data-kind="signin" data-state="${st}"><h4>${head}</h4><p>${st === 'in' ? 'Vibeport will use this sign-in to create your store and connect it. You will not be asked for it again.' : 'Vibeport works inside its own built-in browser. Sign in there once, and it can create the store, connect it, and build the theme for you. Nothing starts until you are signed in.'}</p><div data-b="actions">${st === 'out' ? btn('Open Shopify sign-in', 'setup.open', { v: 'primary' }) : ''}${btn(st === 'in' ? 'Check again' : 'I\'ve signed in — check again', 'signin.check', { disabled: st === 'checking' })}</div>${st === 'out' ? '<p data-help>The sign-in page opens in the Browser tab. Log in there like you normally would (Shopify may ask you to prove you are human), then come back here and press check again.</p>' : ''}</section>`;
}
export function wizBody() {
  const w = S.wiz, e = w.errors, name = w.name.trim() || 'your store';
  if (w.step === 'site') {
    const f = w.files;
    const filesBlock = f ? `<div data-b="received"><strong>Project received: ${esc(f.name)}</strong><p>Built with ${f.framework} · ${f.pages} pages found (${f.routes})</p>${f.noStart ? note('This project has no start command, so Vibeport will not be able to run it for the preview.', 'warn') : ''}${btn('Change', 'wiz.clearFiles')}</div>`
      : w.upload ? `<div data-b="uploading" role="status">${w.upload === 'unpack' ? 'Unpacking and reading your project…' : `Uploading… ${w.upload}%`}${bar(w.upload === 'unpack' ? 1 : w.upload / 100)}</div>`
      : w.folderMode ? `<div data-control><input id="f-folder" type="text" data-m="wiz.folder" value="${esc(w.folder)}" placeholder="C:\\Users\\you\\Sites\\my-website" aria-label="Folder path">${btn('Use folder', 'wiz.useFolder')}</div><p data-help>${btn('Upload a .zip instead', 'wiz.folderMode', { v: 'link' })}</p>`
      : `<button type="button" data-b="drop" data-act="wiz.zip"><strong>Drop your project .zip here, or click to choose it</strong><span>The zip of your website's source code (the folder your developer or AI tool gave you).</span></button><p data-help>${btn('The project is already a folder on this computer', 'wiz.folderMode', { v: 'link' })}</p>`;
    return `<section data-b="wizstep" data-step="site"><h2>About your website</h2><p data-sub>The only thing you have to fill in. You choose how the Shopify store is set up in a moment.</p>
    ${text('wiz.name', 'What should the store be called?', { placeholder: 'Wild & Sacred', help: 'This becomes the name of your Shopify store and of this project.', err: e.name, enter: 'wiz.next' })}
    ${text('wiz.url', 'Link to your website (optional)', { type: 'url', placeholder: 'https://my-website.vercel.app', help: 'If the website is already online somewhere, paste its address. Vibeport compares its work against it.', err: e.url, enter: 'wiz.next' })}
    <div data-b="field" data-kind="drop"${e.files ? ' data-invalid' : ''}><span data-label>Your website's files (optional if a link is given)</span>${filesBlock}${e.files ? `<p data-err role="alert">${e.files}</p>` : ''}</div>
    ${note('Vibeport runs your project on this computer to see exactly how it should look.')}</section>`;
  }
  if (w.step === 'confirm') {
    const p = w.preview, done = p.phase === 'done', bad = p.phase === 'failed', stage = previewStage(), working = !done && !bad && p.phase !== 'stopped';
    const fl = p.feed.filter((x) => p.filter === 'all' || (p.filter === 'net' ? x.kind === 'net' : ['step', 'ok', 'err'].includes(x.kind)));
    return `<section data-b="wizstep" data-step="confirm"><h2>Is this your website?</h2><p data-sub>${w.files ? 'Vibeport is running the project you uploaded and taking a picture of its home page, so you can make sure it is the right one.' : 'Vibeport is opening the link you gave and taking a picture of the home page…'}</p>
    <p data-b="phase" role="status"><strong>${D.WIZ.previewPhase[p.phase] || 'Getting ready…'}</strong>${working ? ` <span>${p.secs} s so far${p.pkgs ? ` · ${p.pkgs} packages` : ''}</span>` : ''}</p>
    <div data-b="preview" data-phase="${p.phase}">${done ? `<figure data-b="pic">${pagePic(SAMPLE(), '/', { crop: 200 }).svg}<figcaption><code>${esc(w.url || 'http://localhost:5173')}</code></figcaption></figure>` : `<div data-b="stage" data-scene>${stepList(D.WIZ.previewStages.map((label, i) => ({ label, state: bad && i === stage ? 'failed' : i < stage ? 'done' : i === stage ? 'active' : 'pending' })))}</div>`}</div>
    ${working ? `<p data-b="offer">${btn('Play while you wait', 'game', { v: 'link' })}</p>` : ''}
    <section data-b="happening"><header><h4>What's happening</h4><div data-b="seg" role="group" aria-label="Show">${[['steps', 'Steps'], ['net', 'Network calls'], ['all', 'Everything']].map(([id, l]) => btn(l, 'wiz.pfilter', { arg: id, pressed: p.filter === id })).join('')}</div>${btn('Copy log', 'wiz.copylog', { v: 'ghost' })}</header><div data-keep="pfeed">${feed(fl, 'Nothing yet.')}</div></section>
    <div data-b="actions">${btn('Yes, that\'s my website', 'wiz.yes', { v: 'primary', disabled: !done })}${btn('No, wrong one', 'wiz.no')}${bad ? btn('Try again', 'wiz.retry') + btn('Skip this check', 'wiz.skip', { v: 'ghost' }) : ''}</div></section>`;
  }
  if (w.step === 'how') return `<section data-b="wizstep" data-step="how"><h2>How should the Shopify store be set up?</h2><p data-sub>Your website is ready. Now the store it goes into.</p>
    ${choice('wiz.path', 'Store setup', [['script', 'Let Vibeport do it', `Vibeport opens its own browser window, creates a new Shopify store called ${name}, connects it and saves the keys. You only sign in to Shopify once.`, 'Recommended', ['No store yet? No problem.', 'No card, no technical steps.']], ['manual', 'I\'ll do it manually', 'You already have a store and its connection app. Paste the store address and the two app keys yourself.', '', ['Works with any existing store.', 'Step-by-step guide included.']]], { big: true })}</section>`;
  if (w.step === 'ready') {
    const x = w.existing, chromeMissing = w.qa === 'chrome' && !w.chrome.saved, blocked = !w.rights ? 'Tick the box about your rights to this website first' : x && !w.storeOk ? 'Confirm which store to use first' : chromeMissing ? 'Finish the one-time Chrome setup' : '';
    const acct = { checking: 'Checking which Shopify account the Vibeport window uses…', ok: `Signed in as ${x?.account} — this account can open it.` }[w.storeCheck];
    return `<section data-b="wizstep" data-step="ready"><h2>Ready to go</h2><p data-sub>Press Start and Vibeport does the rest in its own browser window. The first time only, sign in to Shopify when it asks.</p>
    ${qaChoice()}
    ${x ? (w.storeOk ? `<div data-b="alert" data-tone="success"><p>Using ${esc(x.name)} · <code>${x.domain}</code></p>${btn('Change', 'wiz.storeChange', { v: 'link' })}</div>` : `<section data-b="card" data-kind="existing"><p data-eyebrow>Using an existing store — is this the right one?</p><h4>${esc(x.name)} <code>${x.domain}</code></h4><p role="status">${acct}</p><div data-b="actions">${btn('Open store', 'wiz.storeOpen')}${btn('Yes, use this one', 'wiz.storeYes', { v: 'primary' })}${btn('Make a new one', 'wiz.storeNew')}${btn('Check again', 'wiz.storeCheck', { v: 'ghost' })}</div>${w.openedHint ? '<p data-help>Opened in the Vibeport window. Close that window before pressing Start.</p>' : ''}</section>`) : ''}
    <section data-b="group" data-kind="next"><h3>What happens next</h3><ol data-b="plan">${[x ? `Use your store ${x.domain}` : `Create the store ${esc(name)}`, 'Connect Vibeport to it', 'Test the connection', 'Compare with your website', 'Build your Shopify theme'].map((s) => `<li>${s}</li>`).join('')}</ol></section>
    ${w.skipped ? note('You skipped the "is this your website?" check.', 'warn') : ''}${note('No card needed, and your other stores are never touched.')}
    ${signinGate()}${rights()}${w.startError ? `<div data-b="alert" data-tone="danger" role="alert"><strong>Could not start the build</strong><p>${esc(w.startError)}</p></div>` : ''}
    <div data-b="actions" data-start>${btn('Start building', 'wiz.start', { v: 'primary', disabled: !!blocked, tip: blocked })}${blocked ? `<span data-help>${blocked}</span>` : ''}</div></section>`;
  }
  if (w.step === 'store') return `<section data-b="wizstep" data-step="store"><h2>Which store should the theme go in?</h2><p data-sub>The new theme is added to this store as a draft theme — your current theme stays live until you publish. A build also adds the pages, menus and blog posts your site needs (and its products, if it shows any).</p>
    ${text('wiz.store', 'Your Shopify store', { placeholder: 'wild-sacred.myshopify.com', err: e.store, ok: /myshopify\.com/.test(w.store) && !e.store ? `Building in ${w.store.trim()}` : '', help: 'A store handle, an admin link, or the address all work.', enter: 'wiz.next' })}
    ${text('wiz.storePw', 'Storefront password (optional)', { type: 'password', help: 'Only needed if visitors need a password to see your store (new stores usually do). Vibeport uses it to check its work.' })}</section>`;
  if (w.step === 'connect') {
    const done = w.checklist.filter(Boolean).length;
    return `<section data-b="wizstep" data-step="connect"><h2>Connect Vibeport to your store</h2><p data-sub>Vibeport needs the two keys from the app you created for this store in Shopify's Dev Dashboard (your app → Settings). They are stored encrypted on this computer and never leave it.</p>
    <section data-b="card" data-kind="creds"><h3>Get your Shopify app credentials</h3>${w.keysOnFile ? `<div data-b="alert" data-tone="info"><p>Keys are already on file for this store</p><div data-b="actions">${btn('Change key', 'wiz.keysChange')}${btn('Remove keys', 'wiz.keysRemove', { v: 'danger' })}</div></div>` : `<div data-b="seg" role="group" aria-label="How to get the keys">${D.WIZ.methods.map((m) => btn(m, 'wiz.method', { arg: m, pressed: w.method === m })).join('')}</div>
      ${w.method === 'Manual paste' ? '<p data-help>Follow the checklist, then paste the two keys below.</p>' : `<div data-b="botpanel">${btn(w.botRun ? 'Stop the bot' : `Start: ${w.method}`, 'wiz.bot', { v: w.botRun ? 'danger' : 'primary', disabled: !!w.botRun })}${w.botRun ? feed([{ t: '0:01', lv: 'run', text: 'Opening the Dev Dashboard' }, { t: '0:02', lv: 'run', text: 'Reading the Client ID and Secret' }]) : '<p data-help>The bot opens the Dev Dashboard, reads the two keys and fills them in for you.</p>'}</div>`}`}</section>
    <section data-b="card" data-kind="checklist"><h3>Setup checklist <span data-count>${done}/8 steps done</span></h3><ol data-b="checklist">${D.WIZ.checklist.map((c, i) => `<li><label data-b="check"><input type="checkbox" data-act-change="wiz.tick" value="${i}" data-fk="tick${i}"${w.checklist[i] ? ' checked' : ''}><span data-box aria-hidden="true"></span><span data-label>${esc(i === 4 ? `${c} ("${(w.name || 'project').toLowerCase().replace(/[^a-z0-9]+/g, '_')}_bot")` : c)}</span></label>${i === 5 ? `<div data-b="copy"><code>${D.WIZ.scopes}</code>${btn('Copy', 'wiz.copyScopes', { aria: 'Copy the scope list' })}</div>` : ''}</li>`).join('')}</ol><p data-help>Prefer watching? ${btn('2-minute video of all the steps', 'video', { v: 'link' })}</p></section>
    <div data-b="field" data-kind="select"><label for="f-known">Stores you connected before</label><div data-control><select id="f-known" data-m="wiz.known"><option value="new">Enter new keys…</option>${D.STORES.map((s) => `<option value="${s.id}">${s.label} · ${s.domain}</option>`).join('')}</select></div></div>
    ${text('wiz.clientId', 'Client ID', { placeholder: '186c0a1b…', err: e.clientId })}
    ${text('wiz.secret', 'Client Secret', { type: w.showSecret ? 'text' : 'password', placeholder: 'shpss_…', err: e.secret, after: btn(w.showSecret ? 'Hide' : 'Show', 'wiz.secret', { aria: w.showSecret ? 'Hide the secret' : 'Show the secret' }) })}
    <div data-b="actions">${btn('Test connection', 'wiz.test')}${btn('Test with a tiny edit', 'wiz.testEdit', { tip: 'Makes a tiny harmless edit on your store and removes it again, to prove Vibeport is allowed to edit themes.' })}</div>
    ${w.test === 'ok' ? `<div data-b="alert" data-tone="success" role="status"><p>Connected to "${esc(w.store || 'your store')}" — Vibeport is allowed to edit themes</p><div data-b="chips">${D.WIZ.perms.map(([s, p]) => `<span data-chip data-state="${s}">${s === 'ok' ? '✓' : '~'} ${p}</span>`).join('')}</div>${w.testEdit ? '<p>Edit test: added a test file to the draft theme and removed it again.</p>' : ''}<p data-help>The marked permissions are optional but recommended: without them Vibeport may not be able to set up menus, pages, or blog posts. You can add them in the Dev Dashboard and reinstall the app.</p>${sw('wiz.remember', 'Remember this store.', 'Next time you will not have to paste the keys again.')}</div>` : w.test === 'fail' ? `<div data-b="alert" data-tone="danger" role="alert"><p>No 32-character Client ID found in what you pasted.</p></div>` : ''}</section>`;
  }
  if (w.step === 'review') {
    const site = w.url ? w.url.replace(/^https?:\/\//, '') : w.files ? w.files.name : 'your website', blocked = !w.rights ? 'Tick the box about your rights to this website first' : '';
    return `<section data-b="wizstep" data-step="review"><h2>Review &amp; start</h2><p data-sub>Everything below is a sensible default. Change it only if you know why.</p>
    <section data-b="group" data-kind="next"><h3>What will happen</h3><ul data-b="plan"><li>Vibeport copies ${esc(site)} into a new draft theme on ${esc(w.store || 'your store')}.</li>${w.autoFix ? `<li>It then compares the two sites (quietly, in the background) and fixes differences, up to ${w.maxRounds} rounds, until the match reaches ${w.threshold}%.</li>` : ''}<li${w.autoPublish ? ' data-tone="warn"' : ''}>${w.autoPublish ? 'When it passes, the new theme is published live automatically.' : 'Your current theme stays live until you publish the new one. The build also adds the pages, menus and blog posts your site needs (and its products, if it shows any).'}</li></ul></section>
    ${sw('wiz.autoFix', 'Check and fix automatically', 'After the copy, compare both sites and fix differences until they match. Recommended.', { rr: true })}
    ${w.autoFix ? qaChoice() : ''}
    <div data-b="alert" data-tone="${w.browserReady ? 'success' : 'info'}">${w.browserReady ? '<p>Checking is ready to run</p>' : `<p><strong>One-time download needed</strong> The checking step needs a small browser (about 150 MB) that is not installed yet. Install it once and you are set.</p>${btn(w.installing ? 'Installing…' : 'Install now', 'wiz.install', { disabled: w.installing })}`}</div>
    <div data-b="field" data-kind="switch"><label data-b="switch"><input type="checkbox" role="switch" data-act-change="wiz.autoPublish" data-fk="autopub"${w.autoPublish ? ' checked' : ''}><span data-track aria-hidden="true"></span><span data-label>Publish live when it passes</span></label><p data-help>Off means the result stays a draft theme for you to review first. Keep it off unless you are sure.</p></div>
    <div data-b="disclosure">${btn('Advanced settings — for developers', 'wiz.adv', { expanded: w.advOpen, v: 'link' })}${w.advOpen ? `<div data-b="group">${text('wiz.prefix', 'Section prefix (2-3 chars)', { placeholder: 'jo' })}${text('wiz.themeName', 'Draft theme name', { placeholder: `${w.name || 'Store'} (Vibeport draft)` })}<div data-b="field" data-kind="select"><label for="f-what">What to check</label><div data-control><select id="f-what" data-m="wiz.what"><option value="both">Layout + clickable things (recommended)</option><option value="layout">Layout only</option><option value="click">Clickable things only</option></select></div></div>${range('wiz.maxRounds', { label: 'Maximum fix rounds', min: 1, max: 10 })}${range('wiz.threshold', { label: 'Good enough when the match reaches', min: 50, max: 100, unit: '%' })}</div>` : ''}</div>
    ${rights()}${w.startError ? `<div data-b="alert" data-tone="danger" role="alert"><strong>Could not start the build</strong><p>${esc(w.startError)}</p></div>` : ''}
    <div data-b="actions" data-start>${btn('Start building', 'wiz.start', { v: 'primary', disabled: !!blocked, tip: blocked })}${blocked ? `<span data-help>${blocked}</span>` : ''}</div></section>`;
  }
  // live setup (script path)
  const s = w.setup, ph = s.phase;
  const desc = { running: `Store "${name}". A Chrome window opens on this computer and the bot works in it — hands off. If Shopify asks for a sign-in, log in there and the bot carries on by itself.`, needs_login: 'Vibeport waits here until you have signed in. Nothing else has been changed.', done: `Your store ${s.shop} is connected and the build has started. Follow it on the Dashboard.`, canceled: 'You stopped the setup. Nothing else was changed — pick up where it left off whenever you like.', failed: 'One step did not finish. Everything before it is kept.' }[ph];
  const buttons = { running: btn('Stop the setup', 'setup.stop', { v: 'danger' }) + (S.dev ? btn('Demo: make a step fail', 'setup.fail', { v: 'ghost' }) : ''), needs_login: btn('Stop the setup', 'setup.stop'), done: btn('Go to the Dashboard', 'setup.dashboard', { v: 'primary' }),
    canceled: btn('Continue from where it stopped', 'setup.continue', { v: 'primary' }) + btn('Back to the form', 'setup.form'),
    failed: btn('Try again', 'setup.continue', { v: 'primary' }) + btn(s.bot === 'script' ? 'Let the AI bot try instead' : 'Back to the fast script', 'setup.bot', { tip: 'Uses the AI bot in your own Chrome instead of the script — slower, but copes with Shopify page changes.' }) + btn('Back to the form', 'setup.form', { v: 'ghost' }) }[ph];
  return `<section data-b="wizstep" data-step="setup" data-phase="${ph}"><h2>Setting up "${esc(name)}"</h2><p data-sub>Sit back — Vibeport does the store, the connection, and the build. It only stops if it needs you to sign in.</p>
  <section data-b="card" data-kind="setup"><h3 role="status">${D.WIZ.setupHead[ph]}</h3><p>${esc(desc)}</p>
  ${ph === 'needs_login' ? `<div data-b="alert" data-tone="warning"><ol><li>Press <strong>Open the sign-in window</strong> — a normal Chrome window opens (Vibeport's own profile, nothing is controlling it).</li><li>Sign in to Shopify there the way you always do — Google sign-in works.</li><li>Close that window, then press <strong>I've signed in — continue</strong>. You only do this once.</li></ol><div data-b="actions">${btn(s.bot === 'ai' ? 'Open Shopify in Chrome' : 'Open the sign-in window', 'setup.open')}${btn('I\'ve signed in — continue', 'setup.signed', { v: 'primary' })}</div></div>` : ''}
  <div data-b="story">${stepList(s.steps)}</div></section>
  <section data-b="happening"><h4>What the setup bot is doing</h4><div data-keep="sfeed">${feed(s.feed, 'The bot\'s actions show up here as soon as it starts.')}</div></section><div data-b="actions">${buttons}</div></section>`;
}
export function wizFooter() {
  const w = S.wiz; if (w.setup) return '';
  const next = { site: 'Next', how: w.path === 'manual' ? 'Continue manually' : 'Next', store: 'Next', connect: 'Next' }[w.step];
  return `<footer data-b="wizfoot">${btn('Cancel', 'wiz.cancel', { v: 'ghost' })}${btn('Back', 'wiz.back', { disabled: w.step === 'site' })}${next ? btn(next, 'wiz.next', { v: 'primary' }) : ''}</footer>`;
}

// ---------- onboarding gate ----------
export const gateSteps = () => `<ol data-b="stepper" data-kind="gate">${D.GATE.steps.map((l, i) => `<li data-state="${i + 1 < S.gate.step ? 'done' : i + 1 === S.gate.step ? 'active' : 'pending'}"${i + 1 === S.gate.step ? ' aria-current="step"' : ''}><span data-n>${i + 1 < S.gate.step ? '✓' : i + 1}</span> ${l}</li>`).join('')}</ol>`;
export function gateBody() {
  const g = S.gate, G = D.GATE;
  if (g.step === 1) {
    const body = {
      checking: `<p data-b="phase" role="status" data-connecting>Checking the AI connection…</p>`,
      missing: `<h3>AI engine not found</h3><p>Vibeport builds with an AI engine that runs on this computer. Install it with the command below, sign in once, then press Re-check.</p><div data-b="copy"><code>${esc(G.installCmd)}</code>${btn('Copy', 'notice', { arg: 'Command copied.', aria: 'Copy the install command' })}</div><p data-help>Run it in PowerShell. Vibeport looks for it at <code>${esc(G.enginePath)}</code>.</p><div data-b="actions">${btn('Re-check', 'gate.recheck', { v: 'primary' })}</div>`,
      choose: `<div data-b="actions" data-stack>${btn('Use the sign-in already on this computer', 'gate.use', { v: 'primary' })}${btn('Sign in with a different account (browser)', 'gate.browser')}${btn('Use an API key instead', 'gate.key', { v: 'ghost' })}</div>${note('You\'re already signed in to the AI engine on this machine — Vibeport won\'t use it until you choose to here.')}`,
      testing: `<p data-b="phase" role="status" data-connecting>Checking your sign-in…</p>${note('Vibeport is sending a tiny test message to your AI account and waiting for the reply. This takes a few seconds.')}`,
      login: `<p data-b="phase" role="status" data-connecting>Complete the sign-in in the browser window that opened…</p><pre data-b="log" aria-live="polite">${g.out.map(esc).join('\n') || 'Opening the sign-in page…'}</pre>${btn('Back', 'gate.back', { v: 'ghost' })}`,
      key: `${text('gate.key', 'AI provider API key', { type: 'password', placeholder: 'sk-…', err: g.err, enter: 'gate.connect' })}${note('The key is encrypted on this machine and never shown again.')}<div data-b="actions">${btn('Back', 'gate.back')}${btn('Connect', 'gate.connect', { v: 'primary' })}</div>`,
    }[g.sub] || '';
    return `<section data-b="gatestep"><h2>Connect your AI</h2><p data-sub>Vibeport needs an AI account to build your stores. Sign in with the one you use — more providers are coming.</p>${body}</section>`;
  }
  if (g.step === 2) return `<section data-b="gatestep"><h2>Choose a working directory</h2><p data-sub>Vibeport initializes and remembers this folder. Existing clone projects inside it are discovered automatically, and new builds are saved here.</p>
    <div data-b="actions">${btn('Choose a folder…', 'gate.pick', { v: 'primary' })}</div><h4>Recent</h4><div data-b="chips">${G.recent.map((r) => `<button type="button" data-chip data-act="gate.folder" data-arg="${esc(r)}">${esc(r)}</button>`).join('')}</div>
    <div data-b="browser" data-kind="folders"><header><code>${esc(g.path)}</code>${btn('Up', 'gate.folder', { arg: '..' })}${btn('Refresh', 'notice', { arg: 'Folder list refreshed.' })}</header><ul>${(g.path === 'This PC' ? ['C:', 'D:'] : G.folders).map((f) => `<li><button type="button" data-act="gate.folder" data-arg="${esc(f)}">${esc(f)}</button></li>`).join('')}</ul>
    ${g.newFolder ? `<div data-control><input type="text" placeholder="new-folder-name" aria-label="New folder name">${btn('Create & open', 'gate.newFolder')}${btn('Cancel', 'gate.newFolder', { v: 'ghost' })}</div>` : ''}<div data-b="actions">${btn('New folder here', 'gate.newFolder')}${btn('Use this folder', 'gate.pick', { v: 'primary' })}</div></div>${btn('Back', 'gate.back', { v: 'link' })}</section>`;
  return `<section data-b="gatestep"><h2>Setting up your workspace</h2><p data-sub>Discovering and indexing projects with a quick AI scan. This continues in the background — you can enter now.</p><pre data-b="log" aria-live="polite">${g.out.map(esc).join('\n') || 'Waiting for output…'}</pre><div data-b="actions">${btn(g.ready ? 'Enter Vibeport' : 'Preparing…', 'gate.enter', { v: 'primary', disabled: !g.ready })}</div></section>`;
}

// ---------- developer-only screens (kept simple) ----------
export function terminal() {
  const u = S.ui, b = build('lumen') || S.builds[0];
  return `<section data-b="terminal"><header><h1>Terminal</h1><div data-b="tabs" role="tablist" aria-label="Shells">${u.shells.map((name, i) => `<span data-shell><button type="button" role="tab" aria-selected="${i === u.shell}" data-act="uiset" data-arg="shell=${i}">${esc(name)} <small>${i === u.shell ? 'connected' : 'connected'}</small></button><button type="button" data-act="term.close" data-arg="${i}" aria-label="Close shell ${esc(name)}">×</button></span>`).join('')}</div>${btn('New shell', 'term.new')}</header>
  <div data-b="actions">${btn('Clear', 'notice', { arg: 'Shell cleared.' })}${btn('Reconnect', 'notice', { arg: 'Shell reconnected.' })}</div>
  <pre data-b="log" tabindex="0" aria-label="Shell output">PS ${esc(D.WORKSPACE.path)}\\${b ? b.slug : ''}&gt; dir sections
    Directory: ${esc(D.WORKSPACE.path)}\\${b ? b.slug : ''}\\theme\\sections

Mode   Length  Name
----   ------  ----
-a---    2841  lc-hero.liquid
-a---    1967  lc-gallery.liquid
-a---    2210  lc-faq.liquid
-a---    3320  lc-comparison-table.liquid

PS ${esc(D.WORKSPACE.path)}\\${b ? b.slug : ''}&gt; <span data-caret>▍</span></pre>
  <footer>Real shells in the project or job workspace directory · localhost-only · each tab is an independent session · changes sync to the app automatically.</footer></section>`;
}
export function browser() {
  const u = S.ui, b = build('lumen') || S.builds[0];
  if (!u.browserOn) return `<section data-b="browserapp" data-state="off"><div data-b="empty"><h1>Browser is off</h1><p>Nothing is running right now, so zero CPU and memory are used. Start it when you need it — it opens on google.com.</p>${btn('Start browser', 'ui', { arg: 'browserOn', v: 'primary' })}<p data-help>1 extension will load</p></div><footer>Managed browser · stopped · localhost-only · the AI engine can start and drive it via local MCP tools.</footer></section>`;
  const pane = (title, draft) => `<div data-b="pane"><header><label data-b="select">Tab <select aria-label="Tab for this pane"><option>${title}</option></select></label><code>${draft ? `https://${b.store_url}/?preview_theme_id=draft` : b.react_url}</code></header>${pagePic(b, '/', { draft }).svg}</div>`;
  const panel = { console: `<ul data-b="rows" data-kind="console"><li><span data-tag>log</span> Theme editor ready</li><li><span data-tag data-tone="warn">warn</span> Image without width and height: hero.jpg</li></ul>`, network: `<ul data-b="rows" data-kind="console"><li><span data-tag>200</span> GET /</li><li><span data-tag>200</span> GET /cdn/assets/lc-base.css</li><li><span data-tag data-tone="danger">ERR</span> GET /cdn/assets/missing-font.woff2</li></ul>`, qa: `<div data-b="empty"><h4>No QA run yet</h4><p>Run QA on a URL to capture load time, console errors, failed requests, and a screenshot.</p></div>` }[u.bPanel];
  return `<section data-b="browserapp" data-state="on"><div data-b="toolbar" role="toolbar" aria-label="Browser">${btn('←', 'notice', { arg: 'Back', aria: 'Back' })}${btn('→', 'notice', { arg: 'Forward', aria: 'Forward' })}${btn('↻', 'notice', { arg: 'Reloaded', aria: 'Reload' })}<input type="text" aria-label="Address" placeholder="Enter a URL or search…" value="${esc(b.react_url)}">${btn('−', 'notice', { arg: 'Zoom out', aria: 'Zoom out' })}${btn('Fit', 'notice', { arg: 'Zoom: fit' })}${btn('+', 'notice', { arg: 'Zoom in', aria: 'Zoom in' })}${btn('Split view', 'ui', { arg: 'split', pressed: u.split, tip: 'Split view (compare two tabs)' })}<span data-tag>Chromium · isolated</span>${btn('AI engine', 'notice', { arg: 'Opened the AI engine\'s extension panel.' })}${btn('Extensions', 'notice', { arg: 'AI engine extension: loaded.' })}${btn('Window', 'notice', { arg: 'Headless streams only; headed also opens a real OS window.', tip: 'Headless streams only; headed also opens a real OS window' })}${btn('QA', 'uiset', { arg: 'bPanel=qa' })}${btn('Stop', 'ui', { arg: 'browserOn', v: 'danger', tip: 'Stop browser — closes every tab and frees CPU & RAM' })}<span data-b="pill" data-tone="success">connected</span></div>
  <div data-b="tabs" data-kind="browsertabs">${btn('Shopify', 'notice', { arg: 'Opened accounts.shopify.com' })}<button type="button" aria-pressed="true">${esc(b.name)}</button><button type="button" aria-pressed="false">${esc(b.name)} · draft theme</button>${btn('New tab', 'notice', { arg: 'New tab' })}</div>
  <div data-b="qarow"><input type="text" aria-label="URL to QA" placeholder="URL to QA (e.g. http://localhost:5173)"><input type="text" aria-label="Compare URL" placeholder="Compare URL (optional)">${btn('Run QA', 'uiset', { arg: 'bPanel=qa' })}</div>
  <div data-b="viewport"${u.split ? ' data-split' : ''}>${pane(b.name, false)}${u.split ? pane(`${b.name} · draft theme`, true) : ''}<aside><div data-b="tabs" role="tablist" aria-label="Browser panel">${[['console', 'Console', 2], ['network', 'Network', 3], ['qa', 'QA', 0]].map(([id, l, n]) => `<button type="button" role="tab" aria-selected="${u.bPanel === id}" data-act="uiset" data-arg="bPanel=${id}">${l} <span data-count>${n}</span></button>`).join('')}</div>${panel}</aside></div>
  <footer>Managed isolated browser · ${u.split ? 2 : 1} tab(s)${u.split ? ' · split view' : ''} · localhost-only · the AI engine drives the same view via local MCP tools.</footer></section>`;
}

// ---------- live code typing ----------
setInterval(() => {
  const pre = document.querySelector('[data-typer]'); if (!pre || !S.ui.replay || S.frozen || document.hidden) return;
  const src = D.CODE[pre.dataset.typer] || D.CODE['sections/lc-hero.liquid'];
  S.typed = S.typed >= src.length ? 0 : Math.min(src.length, S.typed + (document.body.dataset.motion === 'off' ? 400 : 7));
  pre.firstElementChild.textContent = src.slice(0, S.typed); pre.scrollTop = pre.scrollHeight;
}, 60);

// keep every [data-feed="<build id | home>"] list up to date without a full re-draw
on('feed', () => {
  document.querySelectorAll('[data-feed]').forEach((el) => {
    const id = el.dataset.feed, lines = id === 'home' ? VM.home().live.lines : (build(id)?.feed.slice(-12) || []);
    el.innerHTML = feed(lines); el.scrollTop = el.scrollHeight;
  });
});

// Vibeport UI concepts: VIEW-MODELS. Plain objects with the words and numbers each screen shows.
// No markup and no styles. A variant decides how to draw them.
import { S, D, build, isRunning, totals, issuesFor, can, liveOf, pct, pct1, dur, ago, clock, wizHasDraft, wizStepNo } from './core.js';

const st = (b) => D.STATUS[b.status];
const tileOf = (b) => st(b).tile;

// ---------- shell ----------
export function shell() {
  const nav = [['home', 'Home'], ['builds', 'Builds'], ['projects', 'Projects'], ['settings', 'Connections']];
  if (S.dev && !S.customer) nav.push(['terminal', 'Terminal', true], ['browser', 'Browser', true]);
  const health = {
    online: ['All systems normal', 'ok', ''], offline: ['Could not reach Vibeport', 'danger', ''], checking: ['Checking…', 'neutral', ''],
    cloud: ['Can\'t reach Vibeport — check your internet', 'danger', 'New builds start again as soon as Vibeport is back online.'],
  }[S.health];
  const needs = S.builds.filter((b) => tileOf(b) === 'needs').length, running = S.builds.filter(isRunning).length;
  return {
    brand: D.BRAND,
    nav: nav.map(([id, label, dev]) => ({ id, label, dev: !!dev, active: S.route === id || (id === 'builds' && S.route === 'new'),
      // a short live headline per area, for variants that show one
      note: id === 'home' ? (needs ? `${needs} need you` : 'All calm') : id === 'builds' ? (running ? `${running} building` : 'Nothing building') : id === 'projects' ? `${D.PROJECTS.length} projects` : id === 'settings' ? `${D.STORES.length - (S.removed || []).length} stores` : '' })),
    engine: { label: 'AI engine', status: S.engineLimit ? 'Paused — limit reached' : 'Connected', tone: S.engineLimit ? 'warning' : 'success' },
    settings: { label: 'Settings', route: 'preferences', active: S.route === 'preferences' },
    dark: { label: 'Dark mode', on: S.dark },
    health: { text: health[0], tone: health[1], tip: health[2] },
    notice: S.notice, counts: { needs, running },
  };
}

// ---------- home ----------
export function home() {
  const builds = S.demo.home === 'empty' ? [] : S.builds, runningB = builds.find(isRunning), setup = S.wiz.setup && ['running', 'needs_login'].includes(S.wiz.setup.phase) ? S.wiz.setup : null;
  const state = S.demo.home !== 'ok' ? S.demo.home : builds.length ? 'ok' : 'empty';
  const alerts = builds.filter((b) => ['blocked', 'exhausted', 'failed', 'aborted'].includes(b.status)).map((b) => ({
    id: b.id, name: b.name, label: st(b).label, tone: st(b).tone, sentence: b.status_detail, action: st(b).home,
  }));
  const rows = [...builds].sort((a, b) => a.updatedMin - b.updatedMin).slice(0, 5).map((b) => ({
    id: b.id, name: b.name, store: b.store_url, label: st(b).homeLabel || st(b).label, tone: st(b).tone, running: isRunning(b),
    match: b.last_score == null ? '—' : pct(b.last_score), matchF: b.last_score, goalF: b.score_threshold, round: b.iteration ? `Round ${b.iteration} of ${b.max_iterations}` : '—', action: st(b).home,
  }));
  let lines, heading;
  if (runningB || setup) {
    heading = setup ? `Setting up ${S.wiz.name || 'your store'}` : `Building ${runningB.name}`;
    lines = S.feed.filter((l) => setup ? !l.build : l.build === runningB.id).slice(-9);
  } else if (!builds.length) { heading = 'Idle'; lines = [{ t: clock(), lv: 'dim', text: 'No builds yet — start one and it shows up here live' }]; }
  else {
    heading = 'Idle';
    const last = [...builds].filter((b) => b.history.length).sort((a, b) => a.updatedMin - b.updatedMin)[0];
    const best = Math.max(...builds.map((b) => b.last_score || 0));
    lines = [last && { t: clock(), lv: 'info', text: `Last build: ${last.name} · ${st(last).label} (${ago(last.updatedMin)})` }, { t: clock(), lv: 'ok', text: `Best match so far: ${pct(best)}` }, { t: clock(), lv: 'dim', text: 'Nothing is running right now' }].filter(Boolean);
  }
  const jState = runningB ? 'running' : builds.some((b) => b.status === 'converged') ? 'done' : 'idle';
  return {
    heading: 'Your stores', sub: 'See what is happening and what needs you.', state,
    error: { title: 'Could not load your builds.', body: 'Vibeport is not answering right now. It will keep trying.', button: 'Retry now' },
    loading: 'Loading your stores…',
    empty: {
      title: 'Build your first store', body: 'Give Vibeport a website and a name. It creates the Shopify store, connects it, and rebuilds your website as a Shopify theme.',
      steps: ['Tell us about your store', 'Confirm your website', 'Press Start'],
      tagline: ['Turns any ', D.WIZ.taglines, ' into a Shopify store.'], button: 'Build a new store', video: { ...D.VIDEO.card, length: D.VIDEO.length },
    },
    alertsTitle: 'Needs you', alerts,
    table: { title: 'Latest builds', cols: ['Name', 'Store', 'Status', 'Match', 'Round', ''], rows },
    live: { title: 'Vibeport · Live activity', badge: runningB || setup ? 'Live' : 'Idle', isLive: !!(runningB || setup), heading, lines, build: runningB ? runningB.id : null },
    footer: { primary: 'Build a new store', how: 'How it works', all: 'See all builds' },
    journey: {
      state: jState, labels: ['Your website', 'Vibeport', 'Your Shopify store'], sections: D.SECTIONS, build: runningB ? runningB.id : null,
      caption: jState === 'running' ? `Vibeport is turning ${runningB.name} into a Shopify store right now.` : jState === 'done' ? 'Your website is now a Shopify store.' : 'Give Vibeport a website — it becomes a Shopify store.',
    },
  };
}

// ---------- builds ----------
export function menuFor(b) {
  const c = can(b);
  return [
    { label: 'Open details', act: 'open', arg: b.id },
    c.resume ? { label: 'Resume', act: 'build.resume', arg: b.id } : { label: 'Retry', act: 'build.retry', arg: b.id, disabled: !c.retry },
    { label: 'Rebuild', act: 'build.rebuild', arg: b.id, disabled: !c.rebuild },
    { label: 'Pause', act: 'build.pause', arg: b.id, disabled: !c.pause },
    { label: 'Stop', act: 'build.stop', arg: b.id, disabled: !c.stop, danger: true },
    { label: 'Delete', act: 'build.delete', arg: b.id, disabled: !c.delete, danger: true, tip: c.delete ? '' : 'Stop the build first' },
  ];
}
export function card(b) {
  const T = totals(b), live = liveOf(b), s = b.status;
  const position = s === 'converged' || s === 'checked' ? 'Finished' : ['aborted', 'failed', 'canceled', 'exhausted'].includes(s) ? 'Stopped' : s === 'paused' || s === 'blocked' ? 'Paused' : s === 'draft' || s === 'queued' ? 'Not started' : b.iteration ? `Round ${b.iteration} of ${b.max_iterations}` : 'First build';
  return {
    id: b.id, name: b.name, label: st(b).label, tone: st(b).tone, running: isRunning(b), tile: tileOf(b),
    match: b.last_score == null ? null : Math.round(b.last_score * 100), matchF: b.last_score, goal: Math.round(b.score_threshold * 100), goalF: b.score_threshold,
    sub: b.status_detail || `${b.react_url.replace(/^https?:\/\//, '')} → ${b.store_url}`,
    progress: T.written, spark: b.history.map((h) => h.score), subs: b.history.length ? b.history[b.history.length - 1].sub : null,
    position, matchText: b.last_score == null ? 'Match —' : `Match ${pct(b.last_score)} / ${pct(b.score_threshold)}`, time: live.cardTime,
    store: b.store_url, site: b.react_url, menu: menuFor(b), menuOpen: S.menu === b.id, pages: b.pages, totals: T, history: b.history, palette: b.palette,
  };
}
export function builds() {
  const all = S.builds, n = all.filter(isRunning).length, f = S.filter;
  const list = f ? all.filter((b) => tileOf(b) === f) : all, word = f && D.TILES.find((t) => t.id === f).word;
  const draft = wizHasDraft() ? { title: `Draft in progress — “${S.wiz.name || 'Untitled'}”`, body: `You left off on step ${wizStepNo()} of 3. Everything you entered is saved in this browser.`, resume: 'Resume where I left off', discard: 'Discard draft' } : null;
  return {
    heading: 'Builds', sub: 'Every store Vibeport is building or has built.', state: S.demo.builds,
    pill: (n ? `${n} building now` : 'Nothing building') + (S.queuePaused ? ' · queue paused' : ''),
    queueButton: all.length ? (S.queuePaused ? 'Resume queue' : 'Pause queue') : null, newButton: 'Build a new store',
    banner: S.queuePaused ? { text: 'Queue paused.', button: 'Resume queue' } : null,
    tiles: D.TILES.map((t) => ({ id: t.id, label: t.label, count: all.filter((b) => tileOf(b) === t.id).length, on: f === t.id })),
    filterLine: f ? `Showing ${list.length} build${list.length === 1 ? '' : 's'} ${word}` : null, showAll: 'Show all',
    emptyFilter: f && !list.length ? `No builds ${word} right now.` : null, draft,
    empty: all.length ? null : { title: draft ? 'No builds yet — but your draft is ready' : 'No builds yet', body: 'Give Vibeport a website and a name. It creates the Shopify store, connects it, and rebuilds your website as a Shopify theme.', button: draft ? 'Resume draft' : 'Build a new store' },
    cards: list.map(card),
  };
}

// ---------- build detail ----------
export function steps(b) {
  const s = b.status, done = ['converged', 'exhausted', 'checked'].includes(s);
  const cur = done ? 11 : s === 'fixing' || s === 'blocked' || (s === 'paused' && b.history.length) ? 9 : s === 'qa_running' ? (b.history.length ? 10 : 8) : s === 'cloning' ? (b.pages[0].built < b.pages[0].planned ? 3 : 4) : s === 'scaffolding' ? 1 : -1;
  return D.STEP_LABELS.map((label, i) => {
    const state = i < cur ? 'done' : i === cur ? (s === 'blocked' ? 'failed' : isRunning(b) ? 'running' : 'pending') : 'pending';
    return { n: i + 1, label, state, word: D.STEP_WORDS[state] };
  });
}
export function timeline(b) {
  const rows = [], base = b.startClock ? new Date().setHours(...b.startClock) : Date.now() - b.totalMin * 60000;
  const at = (min) => clock(new Date(base + min * 60000)).slice(0, 5);
  if (!b.history.length && ['draft', 'queued'].includes(b.status)) return rows;
  const first = b.history[0];
  rows.push({ time: at(0), kind: 'First build', round: 1, status: first || !isRunning(b) ? 'Done' : 'In progress', running: !first && isRunning(b) });
  b.history.forEach((h, i) => {
    const prev = b.history[i - 1];
    rows.push({ time: at(h.min), kind: 'Checked against your website', round: h.iter, score: pct1(h.score), scoreF: h.score, down: !!prev && h.score < prev.score, status: prev && h.score < prev.score ? 'Got worse than the round before' : 'Done', issues: `${h.issues} differences`, sub: h.sub.map((x, k) => [['presence', 'text', 'interaction'][k], pct(x)]) });
    const last = i === b.history.length - 1;
    if (!last) rows.push({ time: at(h.min + 1), kind: 'Fixed differences', round: h.iter, status: 'Done' });
    else if (b.status === 'fixing') rows.push({ time: at(h.min + 1), kind: 'Fixed differences', round: h.iter, status: 'In progress', running: true });
    else if (b.status === 'blocked') rows.push({ time: at(h.min + 1), kind: 'Fixed differences', round: h.iter, status: 'Stopped part-way (paused or Vibeport restarted)' });
    else if (b.status === 'paused') rows.push({ time: at(h.min + 1), kind: 'Fixed differences', round: h.iter, status: 'Stopped by you' });
  });
  if (b.status === 'qa_running') rows.push({ time: at(b.totalMin), kind: 'Checked against your website', round: b.history.length + 1, status: 'In progress', running: true });
  return rows.reverse();
}
export function detail(b) {
  const T = totals(b), live = liveOf(b), c = can(b), s = b.status, run = isRunning(b), goal = b.score_threshold, sc = b.last_score, stepList = steps(b), curStep = stepList.find((x) => x.state === 'running' || x.state === 'failed');
  const issues = issuesFor(b, b.history.length), iss = issues.length;
  const actions = [];
  if (c.start) actions.push({ label: 'Start', act: 'build.start', v: 'primary' });
  if (c.pause) actions.push({ label: 'Pause', act: 'build.pause', tip: 'Pause the build — you can resume it later' });
  if (c.resume) actions.push({ label: 'Resume', act: 'build.resume', v: 'primary', tip: 'Carry on from where it stopped' });
  if (c.retry) actions.push({ label: 'Retry', act: 'build.retry', v: 'primary', tip: 'Carry on from where it stopped' });
  if (c.rebuild) actions.push({ label: 'Rebuild', act: 'build.rebuild', tip: 'Start this build again from the first step, on the same store' });
  if (c.stop) actions.push({ label: 'Stop', act: 'build.stop', v: 'danger', tip: 'Stop this build' });
  const more = [{ label: 'Open your website', act: 'ext', arg: b.react_url }, { label: 'Open project folder', act: 'notice', arg: `Opened the folder ${b.slug}.` }];
  if (S.dev) more.push({ label: 'Compare side by side', act: 'compare' }, { label: 'Terminal in project', act: 'term.project' });

  const stuck = !!b.stuck && run;
  const progress = {
    title: 'Build progress',
    sub: curStep && run ? `Step ${curStep.n} of 11: ${curStep.label}` : s === 'scaffolding' ? 'Planning the pages first' : ['draft', 'queued'].includes(s) ? 'Not planned yet' : T.built < T.planned ? `${T.planned - T.built} sections still to write` : !b.history.length ? 'Every planned section is written — run a check to see how well it matches' : 'Every planned section is written',
    figure: live.written, figureF: T.written, figureLabel: 'written', figureTip: 'Share of the planned sections that exist in the theme — not a quality score',
    sentence: stuck ? { text: 'Nothing has happened for 12 min and nothing is running. The build may be stuck.', tone: 'stuck' } : live.sentence ? { text: live.sentence, tone: live.tone } : null,
    notes: [s === 'qa_running' && 'Shopify is limiting how fast the draft theme\'s pages can be loaded, so checks run slower for a while. The build waits and retries by itself.', run && b.id === 'lumen' && 'Your AI plan has used 80% of its weekly allowance. If it runs out, the build pauses and keeps everything built.'].filter(Boolean),
    stuck: stuck ? { text: 'You can carry on in the same AI session, from where it stopped — nothing built is lost. Or finish now and keep what is built.', buttons: [{ label: 'Continue where it stopped', act: 'demo.unstick' }, { label: 'Finish now', act: 'build.finish' }] } : null,
    running: run ? { label: `See what is running (2)`, open: S.ui.running, items: [{ label: 'Helper 1 · fixing ' + (issues[0]?.page || '/'), last: b.lastFile ? `Writing ${b.lastFile}` : 'Reading the difference report', time: '2 min' }, { label: 'Helper 2 · fixing ' + (issues[1]?.page || '/shop'), last: 'Updating text to match your website', time: '1 min' }] } : null,
    finish: (s === 'blocked' || s === 'paused') && T.pagesDone < T.pages ? { text: `${T.pagesDone} of ${T.pages} pages are built. You can finish the build here and keep what is built, or press Resume to carry on.`, button: 'Finish now' }
      : run && T.pagesDone >= T.pages && s !== 'scaffolding' ? { text: 'Every planned page is built. The build is checking its work now — you can finish here and check it yourself later.', button: 'Finish now' } : null,
    cost: live.cost,
    stats: [{ k: 'pages', v: live.pages, l: 'pages done' }, { k: 'sections', v: live.sections, l: 'sections' }, { k: 'files', v: live.files, l: 'theme files' }, { k: 'time', v: live.time, l: live.timeNote, extra: live.eta }],
    steps: { label: `See all 11 steps (${stepList.filter((x) => x.state === 'done').length} done)`, open: S.ui.steps, list: stepList },
    pages: { label: `See all ${T.pages} pages`, open: S.ui.pages, list: b.pages.map((p) => ({ name: p.name, route: p.route, built: p.built, planned: p.planned, text: `${p.name} ${p.built}/${p.planned}` })) },
  };
  const match = {
    title: 'Match with your website', pct: sc == null ? null : Math.round(sc * 100), f: sc, goal: Math.round(goal * 100), goalF: goal, subs: b.history.length ? b.history[b.history.length - 1].sub : null,
    status: s === 'qa_running' ? 'Checking against your website…' : s === 'fixing' ? `Fixing differences… (${iss} differences)` : sc == null ? 'Not checked yet — run a check to see how close it is' : sc >= goal ? `Good enough to move forward (goal ${pct(goal)})` : `Goal ${pct(goal)} — ${Math.round((goal - sc) * 100)} points to go`,
    running: s === 'qa_running' ? { label: 'Stop checking', act: 'build.stopRun' } : s === 'fixing' ? { label: 'Stop fixing', act: 'build.stopRun' } : null,
    check: run ? null : { label: 'Run check', tag: 'free', tip: 'Compare the draft theme with your website — a scripted check, no AI cost', act: 'build.check' },
    fix: run ? null : { label: 'Fix differences', open: S.ui.fixMenu, disabled: sc == null, note: sc == null ? 'Run a check first — fixes work from its report' : '', options: [{ label: '1 round · ~$0.80, ~6 min', arg: '1' }, { label: 'Up to 3 rounds (recommended)', arg: '3' }, { label: 'Up to 5 rounds', arg: '5' }] },
    sync: b.unsynced ? { text: `${b.unsynced} files not on the draft theme yet — `, button: 'upload' } : { text: 'Draft theme is up to date' },
    upload: S.ui.upload && b.unsynced ? { text: `${b.unsynced} theme files aren't on the draft theme yet. A check now would test the old version. Uploads go to the unpublished draft theme only — your current theme stays live until you publish.`, buttons: [{ label: 'Upload & check', act: 'build.uploadCheck', v: 'primary' }, { label: 'Check anyway', act: 'build.checkAnyway' }, { label: 'Cancel', act: 'ui', arg: 'upload' }] } : null,
  };
  let whatNow = null;
  if (['blocked', 'failed', 'aborted'].includes(s)) whatNow = { kind: 'fix', heading: 'What to do now', reason: b.status_detail, hint: s === 'blocked' ? 'Everything built so far is kept. Press Resume to carry on from where it stopped.' : 'Press Retry to try again. Anything already built on the draft theme is kept.' };
  else if (['converged', 'checked', 'exhausted'].includes(s)) whatNow = {
    kind: 'publish', heading: 'What to do now', lead: s === 'exhausted' ? 'The match stopped short of its goal — Differences shows what is still off. You can look at the draft theme as it is.' : 'Your draft theme is ready to look at.',
    steps: [{ text: 'Preview it on your store:', link: 'Preview the draft theme', act: 'ext', arg: `https://${b.store_url}/?preview_theme_id=draft` }, { text: 'When you\'re happy, publish it in Shopify under Online Store → Themes. Your current theme stays live until you publish.', link: 'Open Themes', act: 'ext', arg: `https://${b.store_url}/admin/themes` }],
  };
  const tabs = [{ id: 'activity', label: 'Activity' }, { id: 'code', label: 'Live code', live: run }, { id: 'diff', label: 'Differences', count: iss || null }, { id: 'pics', label: 'Pictures' }];
  if (S.dev) tabs.push({ id: 'log', label: 'Log', dev: true }, { id: 'reports', label: 'Reports', dev: true });
  return {
    id: b.id, name: b.name, label: st(b).label, tone: st(b).tone, running: run, paused: ['paused', 'blocked'].includes(s), done: s === 'converged', score: sc == null ? '' : pct1(sc),
    actions, more, moreOpen: S.ui.more,
    links: [{ k: 'Store', label: 'Storefront', arg: `https://${b.store_url}` }, { k: 'Shopify', label: 'Admin', arg: `https://${b.store_url}/admin` }, { k: 'Theme', label: 'Themes', arg: `https://${b.store_url}/admin/themes` }],
    progress, match, whatNow, tabs: tabs.map((t) => ({ ...t, on: S.tab.detail === t.id })), tab: tabs.some((t) => t.id === S.tab.detail) ? S.tab.detail : 'activity',
    pages: b.pages, totals: T, history: b.history, issues, palette: b.palette, site: b.react_url, store: b.store_url, theme: b.dev_theme_name,
  };
}
export function differences(b) {
  const rounds = b.history.map((h) => h.iter), round = S.round[b.id] ?? rounds[rounds.length - 1], list = issuesFor(b, round);
  const kinds = [...new Set(list.map((i) => i.kind))].map((k) => ({ kind: k, count: list.filter((i) => i.kind === k).length, on: S.tab.diffKind === k }));
  const shown = S.tab.diffKind && kinds.some((k) => k.on) ? list.filter((i) => i.kind === S.tab.diffKind) : list;
  const key = S.tab.diffGroup === 'page' ? 'page' : 'kind';
  const groups = [...new Set(shown.map((i) => i[key]))].map((g) => ({ title: g, items: shown.filter((i) => i[key] === g) }));
  return {
    empty: rounds.length ? null : 'No differences yet — they show up here after the first check compares the draft theme with your website.',
    rounds, round, groupBy: S.tab.diffGroup, summary: `${list.filter((i) => !i.info).length} scoring · ${list.filter((i) => i.info).length} informational`, kinds, groups, list: shown,
    none: rounds.length && !list.length ? `No differences found in round ${round} — the store matched everything that was checked.` : null,
  };
}
export function pictures(b) {
  const rounds = b.history.map((h) => h.iter), round = S.round[b.id] ?? rounds[rounds.length - 1];
  return {
    empty: rounds.length ? null : 'No pictures yet — they are taken during the first check against your website.',
    rounds, round, intro: 'Your website next to the draft theme, page by page, on desktop and mobile.',
    pairs: b.pages.slice(0, 4).flatMap((p) => ['desktop', 'mobile'].map((view) => ({ route: p.route, name: p.name, view, missing: p.built === 0 ? 'Not captured' : null }))),
    others: [{ label: 'Menu open (mobile)', route: '/' }, { label: 'Cart drawer', route: '/shop' }],
  };
}

// ---------- projects ----------
export function projects() {
  const q = S.proj.q.trim().toLowerCase(), statuses = [...new Set(D.PROJECTS.map((p) => (build(p.id) || p).status))];
  let list = D.PROJECTS.map((p) => ({ ...p, status: (build(p.id) || p).status, hasBuild: !!build(p.id) }));
  const total = list.length;
  if (S.proj.status !== 'all') list = list.filter((p) => p.status === S.proj.status);
  if (q) list = list.filter((p) => `${p.name} ${p.folder} ${p.summary} ${build(p.id)?.store_url || ''}`.toLowerCase().includes(q));
  const sort = S.proj.sort;
  list.sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : sort === 'oldest' ? b.updatedMin - a.updatedMin : sort === 'newest' ? b.createdDay - a.createdDay : a.updatedMin - b.updatedMin));
  const q2 = S.proj.q2.trim().toLowerCase(), saved = D.SAVED_PROJECTS.filter((p) => !q2 || `${p.name} ${p.handle}`.toLowerCase().includes(q2));
  return {
    heading: 'Projects', sub: `${total} project${total === 1 ? '' : 's'} in ${D.WORKSPACE.name}.`, switchButton: 'Switch folder',
    search: { value: S.proj.q, placeholder: 'Search projects — name, store, or anything in the summary' },
    sorts: D.PROJECT_SORTS, sort, sortHint: q ? 'Best match first while searching' : D.PROJECT_SORTS.find((x) => x.id === sort).hint,
    statuses: [{ id: 'all', label: 'All', count: total, on: S.proj.status === 'all' }, ...statuses.map((s) => ({ id: s, label: s.replace(/_/g, ' '), count: D.PROJECTS.filter((p) => (build(p.id) || p).status === s).length, on: S.proj.status === s }))],
    countLine: q || S.proj.status !== 'all' ? `${list.length} of ${total} projects` : null,
    noMatch: !list.length ? { title: `No projects match “${S.proj.q || S.proj.status.replace(/_/g, ' ')}”`, body: 'Try fewer letters or a different word.' } : null,
    cards: list.map((p) => ({ id: p.id, name: p.name, path: `${D.WORKSPACE.path}\\${p.folder}`, when: p.when, summary: p.summary, status: p.status, statusLabel: D.STATUS[p.status]?.label, tone: D.STATUS[p.status]?.tone, button: p.hasBuild ? 'Open build' : 'Open folder', tip: p.hasBuild ? 'Open this build' : 'No build yet — opens the project folder', palette: build(p.id)?.palette })),
    saved: {
      title: 'Saved projects', search: { value: S.proj.q2, placeholder: 'Search projects by name or handle…' }, count: `${saved.length} of ${D.SAVED_PROJECTS.length}`,
      cards: saved.map((p) => ({ ...p, badge: 'CLONE PROJECT', footer: `${p.status} · Updated ${p.updated}`, button: 'Open' })),
      noMatch: saved.length ? null : `No projects match “${S.proj.q2}”.`,
      empty: { title: 'No clone projects yet.', body: 'Start your first clone job in Builds to see it here.' }, loading: 'Loading your projects…', error: 'Projects could not be loaded.',
    },
  };
}

// ---------- connections ----------
export function connections() {
  const stores = D.STORES.filter((s) => !(S.removed || []).includes(s.id));
  const cards = [
    { id: 'account', title: 'Vibeport account', pill: 'Signed in', tone: 'success', usedFor: 'your Vibeport plan. New builds start only while Vibeport can check it, so stay online while you build.', facts: [`Signed in as ${D.ACCOUNT.email}`], note: 'To use Vibeport on another computer, sign out here first: Help → Sign out of this PC.' },
    { id: 'engine', title: 'AI engine', pill: 'Connected', tone: 'success', usedFor: 'the AI that builds your themes and checks them against your website. See which one is connected, sign in, or add API keys under Manage.', facts: [`Builds are saved in ${D.WORKSPACE.name}`], buttons: [{ label: 'Change folder', act: 'workspace' }, { label: 'Manage AI engines', act: 'engine', arg: 'engines', v: 'primary' }] },
    { id: 'browser', title: 'Vibeport browser', pill: S.wiz.setup && S.wiz.setup.phase === 'running' ? 'In use now' : S.ui.signedOut ? 'Not signed in yet' : 'Signed in', tone: S.ui.signedOut ? 'neutral' : 'success', usedFor: 'signing in to Shopify (and Google) to create your stores and connect them. It\'s a separate window: your everyday Chrome is never touched.', buttons: [{ label: 'Manage accounts', act: 'accounts' }, { label: 'Open Shopify', act: 'acct.open', disabled: !!(S.wiz.setup && S.wiz.setup.phase === 'running') }] },
    { id: 'stores', title: 'Your stores', pill: `${stores.length} connected`, tone: 'success', usedFor: 'putting the finished theme on each store. Every store has its own keys, saved encrypted on this computer.',
      stores: stores.map((s) => { const b = build(s.build), busy = !!b && isRunning(b); return { id: s.id, label: s.label, domain: s.domain, keys: 'Keys saved', admin: 'Store admin', adminArg: `https://${s.domain}/admin`, busy, tip: busy ? 'A build is using this store right now' : `Remove ${s.label}` }; }),
      empty: 'No stores yet. When you build one, Vibeport connects it here automatically.', buttons: [{ label: 'Build a new store', act: 'new', v: 'primary' }] },
  ];
  if (!S.customer) cards.push({ id: 'dev', title: 'Developer tools', pill: S.dev ? 'Shown' : 'Hidden', tone: 'neutral', usedFor: 'fixing Vibeport itself. Adds Terminal and Browser to the sidebar. You don\'t need them to build stores.', check: { label: 'Show developer tools', on: S.dev, act: 'dev' } });
  return { heading: 'Connections', sub: 'What Vibeport is signed in to, and what each one is used for.', cards };
}

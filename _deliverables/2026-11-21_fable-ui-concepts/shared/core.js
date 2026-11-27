// Vibeport UI concepts: shared BEHAVIOUR (state, live simulation, actions, routing, keyboard).
// No styles and no layout live here. Each variant draws its own interface from this state.
import * as D from './data.js';

// ---------- small helpers ----------
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const pct = (f) => (f == null ? '—' : Math.round(f * 100) + '%');
export const pct1 = (f) => (f == null ? '—' : (f * 100).toFixed(1) + '%');
export const dur = (min) => (min < 1 ? 'under 1 min' : min < 60 ? `${Math.round(min)} min` : `${Math.floor(min / 60)} h ${Math.round(min % 60)} min`);
export const ago = (min) => (min < 1 ? 'just now' : min < 60 ? `${Math.round(min)} min ago` : min < 1440 ? `${Math.round(min / 60)} h ago` : `${Math.round(min / 1440)} days ago`);
export const clock = (d = new Date()) => d.toTimeString().slice(0, 8);
export const host = (u) => String(u).replace(/^https?:\/\//, '').replace(/\/.*$/, '');
const P = new URLSearchParams(location.search);
const VARIANT = (location.pathname.match(/\/(v\d)\//) || [, 'kit'])[1];
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(`vibeport-concept-${k}`); localStorage.setItem(`vibeport-concept-${k}`, v); } catch { return null; } };
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- events ----------
const L = {};
export function on(evt, fn) { (L[evt] ||= []).push(fn); return () => { L[evt] = L[evt].filter((f) => f !== fn); }; }
function emit(evt, a) { (L[evt] || []).forEach((fn) => { try { fn(a); } catch (e) { console.error(e); } }); }
let pending = false;
/** Ask for a full re-draw of the current screen (batched). Variants listen with on('render', fn). */
export function changed() {
  if (pending) return; pending = true;
  queueMicrotask(() => { pending = false; const keep = snapshot(); emit('render'); restore(keep); });
}

// ---------- state ----------
const defaults = {};
for (const tab of D.SETTINGS) for (const g of tab.groups) for (const f of g.fields) if (f.id) defaults[f.id] = f.value;
const newWiz = () => ({
  step: 'site', path: 'script', name: '', url: '', files: null, folderMode: false, folder: '', upload: null, errors: {}, touched: false,
  preview: { phase: 'idle', secs: 0, pkgs: 0, filter: 'steps', feed: [] }, skipped: false,
  existing: null, storeOk: false, storeCheck: 'ok', openedHint: false,
  qa: 'quiet', qaWatch: false, chrome: { saved: false, a: false, b: false, c: false }, rights: false,
  store: '', storePw: '', method: 'Manual paste', checklist: [false, false, false, false, false, false, false, false], known: 'new',
  clientId: '', secret: '', showSecret: false, test: null, testEdit: false, remember: true, keysOnFile: false,
  autoFix: true, autoPublish: false, advOpen: false, prefix: '', themeName: '', what: 'both', maxRounds: 5, threshold: 92, browserReady: false, installing: false,
  startError: null, setup: null,
});
const withRuntime = (b) => ({ ...b, pages: b.pages.map((p) => ({ ...p })), history: b.history.map((h) => ({ ...h })), feed: [], sim: { t: 0 }, unsynced: b.id === 'nimbus' ? 3 : 0, running: D.RUNNING.includes(b.status) });

export const S = {
  variant: VARIANT, dark: ls('dark') === '1', dev: ls('dev') !== '0', customer: false,
  route: 'home', open: null,
  tab: { detail: 'activity', settings: ls('settingsTab') || 'accounts', engine: 'engines', diffGroup: 'kind', diffKind: null, usage: '7' },
  round: {}, filter: null, health: 'online', queuePaused: false,
  builds: D.BUILDS.map(withRuntime), feed: [], toasts: [], notice: null,
  confirm: null, menu: null, engineOpen: false, usageOpen: false, videoOpen: false, gameOpen: false, demoOpen: false, popup: null,
  demo: { home: 'ok', builds: 'ok' }, boot: 'loading', bootTry: 1, gate: null, splash: false,
  proj: { q: '', sort: ls('projSort') || 'recent', status: 'all', q2: '' },
  set: { ...defaults }, dirty: false, selftest: null, qaBrowser: true,
  wiz: newWiz(), look: ls(`look-${VARIANT}`) || 'a',
  ui: { activity: true, replay: true, pin: null, running: false, steps: false, pages: false, fixMenu: false, more: false, upload: false, follow: true, logSel: 0, report: 0, keyEdit: null, signedOut: false, shell: 0, shells: ['Shell 1'], browserOn: false, bPanel: 'console', split: false },
  engineLimit: true, simT: 0, frozen: P.has('freeze'), typed: 0,
};
export const build = (id) => S.builds.find((b) => b.id === id);
export const isRunning = (b) => D.RUNNING.includes(b.status);
export const motionOK = () => !reduce.matches && S.set.animations !== false;
export const totals = (b) => {
  const planned = b.pages.reduce((n, p) => n + p.planned, 0), built = b.pages.reduce((n, p) => n + p.built, 0);
  return { planned, built, pages: b.pages.length, pagesDone: b.pages.filter((p) => p.built >= p.planned).length, written: planned ? built / planned : 0 };
};
export const issuesFor = (b, round) => (D.ISSUES[b.id] && D.ISSUES[b.id][round ?? S.round[b.id] ?? b.history.length]) || [];
export const can = (b) => {
  const idle = !isRunning(b), fin = D.FINAL.includes(b.status), s = b.status;
  return {
    start: s === 'draft', pause: isRunning(b) || s === 'queued', resume: idle && (s === 'paused' || s === 'blocked'),
    retry: idle && ['exhausted', 'failed', 'aborted'].includes(s),
    rebuild: idle && ['canceled', 'converged', 'exhausted', 'failed', 'aborted', 'checked'].includes(s),
    stop: !fin && s !== 'checked', delete: fin || s === 'paused' || s === 'checked',
  };
};

// ---------- feed (live activity) ----------
function line(b, lv, text, t) {
  const item = { t: t || clock(), lv, text, build: b ? b.id : null };
  if (b) b.feed.push(item);
  S.feed.push(item); if (S.feed.length > 40) S.feed.shift();
  emit('feed', item);
}
function seedFeeds() {
  const now = Date.now();
  for (const b of S.builds) for (const [t, lv, text] of D.BUILDS.find((x) => x.id === b.id).feed) {
    b.feed.push({ t: typeof t === 'number' ? clock(new Date(now + t * 60000)) : t, lv, text, build: b.id });
  }
  const lum = build('lumen');
  S.feed = [...lum.feed.map((x) => ({ ...x })), { t: clock(new Date(now - 30000)), lv: 'dim', text: lum.status_detail, build: 'lumen' }];
}

// ---------- toasts, notice ----------
let uid = 1;
export function toast(v, title, detail) {
  const t = { id: uid++, v, title, detail: detail || '' };
  S.toasts.push(t); if (S.toasts.length > 5) S.toasts.shift();
  emit('toasts');
  setTimeout(() => dismissToast(t.id), v === 'destructive' ? 12000 : v === 'warning' ? 10000 : 5000);
}
function dismissToast(id) { const n = S.toasts.length; S.toasts = S.toasts.filter((t) => t.id !== id); if (S.toasts.length !== n) emit('toasts'); }
let noticeTimer;
export function notice(text) { S.notice = text; emit('notice'); clearTimeout(noticeTimer); if (text) noticeTimer = setTimeout(() => { S.notice = null; emit('notice'); }, 5000); }
function finalToast(b) {
  const st = D.STATUS[b.status];
  toast({ success: 'success', warning: 'warning', danger: 'destructive' }[st.tone] || 'default', `${b.name}: ${st.label}`, b.status_detail);
}

// ---------- the live simulation ----------
const NEXT = { lumen: [0.89, 0.93], ridge: [0.79, 0.88, 0.93], nimbus: [0.91, 0.93], wild: [0.95] };
function setStatus(b, status, detail) {
  const from = D.STATUS[b.status].label, to = D.STATUS[status].label;
  b.status = status; b.status_detail = detail; b.running = isRunning(b); b.sim.t = 0; b.updatedMin = 0;
  if (from !== to) line(b, { success: 'ok', warning: 'warn', danger: 'err' }[D.STATUS[status].tone] || 'run', `${b.name} · ${from} → ${to}`);
  if (D.FINAL.includes(status) || status === 'blocked') finalToast(b);
  S.engineLimit = S.builds.some((x) => x.status === 'blocked');
  changed();
}
function roundChecked(b) {
  const prev = b.last_score ?? 0.5, goal = b.score_threshold;
  const queue = (b.sim.next ||= [...(NEXT[b.id] || [0.64, 0.8, 0.9, 0.94])]);
  const score = queue.length ? queue.shift() : Math.min(0.99, prev + Math.max(0.02, (goal + 0.02 - prev) * 0.6));
  const iter = b.history.length + 1;
  const old = issuesFor(b, b.history.length), keep = Math.max(score >= goal ? 2 : 3, Math.round(old.length * (1 - score) / (1 - prev + 0.001) * 0.9));
  (D.ISSUES[b.id] ||= {})[iter] = (old.length ? old : D.ISSUES.lumen[2]).slice(-Math.min(keep, old.length || 4));
  const sub = [Math.min(1, score + 0.07), Math.max(0, score - 0.03), Math.max(0, score - 0.09)];
  b.history.push({ iter, score, min: b.totalMin, sub, issues: D.ISSUES[b.id][iter].length });
  b.iteration = iter; b.last_score = score; delete S.round[b.id];
  line(b, score >= goal ? 'ok' : 'info', `Round ${iter} checked · ${pct(score)} match`);
  if (b.sim.manual) { b.sim.manual = false; return setStatus(b, 'checked', `Checked — ${pct(score)} match`); }
  if (score >= goal) return setStatus(b, 'converged', `Done — ${pct(score)} match after ${iter} rounds`);
  if (iter >= b.max_iterations) return setStatus(b, 'exhausted', `Stopped at ${pct(score)} match (goal ${pct(goal)}): no fix rounds left.`);
  setStatus(b, 'fixing', `Fixing differences — ${D.ISSUES[b.id][iter].length} differences`);
}
function writeSection(b) {
  const p = b.pages.find((x) => x.built < x.planned); if (!p) return false;
  const name = p.sections[p.built], file = `sections/${b.prefix}-${name.toLowerCase().replace(/[^a-z]+/g, '-')}.liquid`;
  p.built++; b.files++; b.lastFile = file;
  (D.FILES[b.id] ||= []).unshift([file, 0]);
  line(b, 'run', `Wrote ${file} for ${p.route}`);
  return true;
}
const FIX_LINES = ['Fixed: hero headline now matches your website', 'Fixed: newsletter button now shows its message', 'Fixed: “View all” now opens /shop/all', 'Fixed: questions now open and close', 'Removed the extra “Featured collection” block'];
function advance(b) {
  const t = ++b.sim.t;
  b.sim.sec = (b.sim.sec || 0) + 1;
  if (b.sim.sec % 12 === 0) { b.runMin++; b.totalMin++; if (b.cost != null) b.cost = Math.min(b.budget, +(b.cost + 0.12).toFixed(2)); }
  if (b.status === 'queued') { if (t > 3 && !S.queuePaused) setStatus(b, 'scaffolding', 'Getting the project ready'); }
  else if (b.status === 'scaffolding') { if (t > 7) setStatus(b, 'cloning', 'Building the theme'); }
  else if (b.status === 'cloning') { if (t % 4 === 0 && !writeSection(b)) setStatus(b, 'qa_running', 'Checking against your website…'); }
  else if (b.status === 'fixing') {
    if (t % 8 === 4) { if (!writeSection(b)) line(b, 'ok', FIX_LINES[(b.sim.fix = (b.sim.fix || 0) + 1) % FIX_LINES.length]); }
    if (t > 46 && totals(b).built >= totals(b).planned) setStatus(b, 'qa_running', 'Checking against your website…');
  } else if (b.status === 'qa_running') { if (t === 6) line(b, 'dim', 'Comparing every page on desktop and mobile'); if (t > 13) roundChecked(b); }
}
function tick() {
  if (S.frozen) return;
  S.simT++;
  for (const b of S.builds) { if (isRunning(b) || b.status === 'queued') advance(b); else if (S.simT % 60 === 0) b.updatedMin++; }
  tickPreview(); tickSetup(); tickGate(); tickBoot();
  emit('tick'); bindLive();
}

/** Text that changes while a build runs. Use data-bind="<id>.<key>" in markup and it stays up to date. */
export function liveOf(b) {
  const T = totals(b), s = b.status, m = Math.max(1, Math.floor((b.sim.t || 0) / 12) + (b.id === 'lumen' && s === 'fixing' ? 6 : 1));
  let sentence = '', tone = 'ok';
  if (s === 'fixing' || s === 'cloning') sentence = `Working, with 2 helpers · ${m} min`;
  else if (s === 'qa_running') sentence = `Running: compare pages on desktop and mobile · ${m} min`;
  else if (s === 'scaffolding') sentence = `Working · ${m} min`;
  else if (s === 'queued') { sentence = 'Waiting for its turn to start'; tone = 'wait'; }
  else if (s === 'blocked') { sentence = 'Your AI plan\'s usage limit is reached. It opens again at 6:00 AM. Everything built is kept.'; tone = 'wait'; }
  const left = Math.max(1, Math.round((T.planned - T.built) * 1.2 + (s === 'qa_running' ? 2 : 6)));
  return {
    sentence, tone, written: Math.round(T.written * 100) + '%', writtenF: T.written,
    pages: `${T.pagesDone}/${T.pages}`, sections: `${T.built}/${T.planned}`, files: String(b.files),
    time: isRunning(b) ? dur(b.runMin) : dur(b.runMin), timeNote: isRunning(b) ? 'so far' : T.built >= T.planned && D.FINAL.includes(s) ? 'all built' : 'last run',
    eta: isRunning(b) ? `About ${left} min left` : '', cardTime: isRunning(b) ? `${dur(b.runMin)} so far` : b.history.length || b.runMin ? `last run ${dur(b.runMin)}` : 'not run yet',
    cost: b.cost != null ? `AI cost so far $${b.cost.toFixed(2)} of the $${b.budget.toFixed(2)} budget${isRunning(b) ? ' · updating live' : ''}` : '',
    match: pct(b.last_score), match1: pct1(b.last_score), round: `Round ${Math.max(1, b.iteration)} of ${b.max_iterations}`,
  };
}
function bindLive() {
  const cache = {};
  document.querySelectorAll('[data-bind]').forEach((el) => {
    const [id, key] = el.dataset.bind.split('.'); const b = build(id); if (!b) return;
    const v = (cache[id] ||= liveOf(b))[key]; if (v != null && el.textContent !== String(v)) el.textContent = v;
  });
  document.querySelectorAll('[data-bind-var]').forEach((el) => {
    const [name, path] = el.dataset.bindVar.split('='); const [id, key] = path.split('.'); const b = build(id); if (!b) return;
    el.style.setProperty(name, (cache[id] ||= liveOf(b))[key]);
  });
}

// ---------- routing ----------
const ROUTES = ['home', 'builds', 'new', 'projects', 'settings', 'preferences', 'terminal', 'browser'];
function readHash() {
  let [r, id] = location.hash.replace(/^#/, '').split('/');
  if (r === 'factory') r = 'builds';
  if (!ROUTES.includes(r)) r = 'home';
  if ((r === 'terminal' || r === 'browser') && (!S.dev || S.customer)) r = 'home';
  S.route = r; S.open = r === 'builds' && id && build(id) ? id : null;
  S.menu = null; changed();
}
export function go(route) { if (location.hash === '#' + route) readHash(); else location.hash = route; }
export function openBuild(id, tab) { if (tab) S.tab.detail = tab; S.ui.pin = null; go('builds/' + id); }

// ---------- confirm dialogs ----------
/** Opens the shared confirm dialog. steps: optional list shown as stepped progress while the action runs. */
export function ask(c) { S.confirm = { checked: false, running: -1, ...c }; changed(); }
function confirmOk() {
  const c = S.confirm; if (!c || c.running >= 0) return;
  const steps = typeof c.steps === 'function' ? c.steps(c) : c.steps;
  if (!steps || S.frozen) { S.confirm = null; c.ok(c); return changed(); }
  c.stepList = steps; c.running = 0; changed();
  const run = () => { c.running++; if (c.running >= steps.length) { S.confirm = null; c.ok(c); } else setTimeout(run, 650); changed(); };
  setTimeout(run, 650);
}

// ---------- actions ----------
const A = {};
/** Run an action by name. Markup can use data-act="name" data-arg="value". */
export function act(name, arg, el, ev) { const fn = A[name]; if (!fn) return console.warn('Unknown action', name); return fn(arg, el, ev); }
const need = (id) => build(id || S.open);

Object.assign(A, {
  go: (r) => go(r),
  open: (id) => openBuild(id),
  close: () => { if (S.open) go('builds'); },
  tab: (v, el) => { const [group, id] = v.split(':'); S.tab[group] = id; if (group === 'settings') ls('settingsTab', id); changed(); },
  dark: () => { S.dark = !S.dark; ls('dark', S.dark ? '1' : '0'); applyBody(); emit('theme'); changed(); },
  dev: () => { S.dev = !S.dev; ls('dev', S.dev ? '1' : '0'); if (!S.dev && ['terminal', 'browser'].includes(S.route)) go('home'); changed(); },
  look: (v) => { S.look = v; ls(`look-${VARIANT}`, v); changed(); },
  filter: (id) => { S.filter = S.filter === id || id === 'all' ? null : id; changed(); },
  menu: (id, el, ev) => { ev && ev.stopPropagation(); S.menu = S.menu === id ? null : id; changed(); },
  ui: (key) => { S.ui[key] = !S.ui[key]; changed(); },
  uiset: (v) => { const [k, val] = v.split('='); S.ui[k] = /^\d+$/.test(val) ? +val : val === 'null' ? null : val; changed(); },
  round: (v) => { const [id, n] = v.split(':'); S.round[id] = +n; changed(); },
  ext: (url) => toast('default', 'Opened in your browser', url),
  notice: (t) => notice(t), 'notice.close': () => notice(null),
  toast: (id) => dismissToast(+id),
  video: () => { S.videoOpen = !S.videoOpen; changed(); },
  game: () => { S.gameOpen = !S.gameOpen; changed(); },
  demo: () => { S.demoOpen = !S.demoOpen; changed(); },
  'confirm.ok': () => confirmOk(),
  'confirm.cancel': () => { if (S.confirm && S.confirm.running < 0) { S.confirm = null; changed(); } },
  'confirm.check': () => { S.confirm.checked = !S.confirm.checked; changed(); },

  // Home row and alert actions
  home: (id) => {
    const b = build(id), s = b.status;
    if (s === 'draft') return go('new');
    if (s === 'converged') return A.ext('https://' + b.store_url);
    if (s === 'exhausted') return openBuild(id, 'diff');
    if (s === 'blocked' || s === 'paused') return A['build.resume'](id);
    if (['aborted', 'failed'].includes(s)) return A['build.retry'](id);
    openBuild(id);
  },

  // build controls
  'build.start': (id) => { const b = need(id); S.tab.detail = 'code'; setStatus(b, 'queued', 'Waiting for its turn to start'); toast('success', 'Build started', `"${b.name}" begins as soon as a slot is free.`); },
  'build.pause': (id) => { const b = need(id); S.menu = null; setStatus(b, 'paused', 'Paused by you'); toast('default', 'Build paused'); },
  'build.resume': (id) => { const b = need(id); S.menu = null; const iss = issuesFor(b, b.history.length).length; setStatus(b, b.history.length ? 'fixing' : 'cloning', b.history.length ? `Fixing differences — ${iss} differences` : 'Building the theme'); toast('success', 'Build resumed'); },
  'build.retry': (id) => { const b = need(id); S.menu = null; if (b.iteration >= b.max_iterations) b.max_iterations = b.iteration + 2; const iss = issuesFor(b, b.history.length).length; setStatus(b, b.history.length ? 'fixing' : 'cloning', b.history.length ? `Fixing differences — ${iss} differences` : 'Building the theme'); toast('default', 'Retrying the build'); },
  'build.rebuild': (id) => { const b = need(id); S.menu = null; ask({ title: `Rebuild "${b.name}"?`, body: 'Vibeport starts this build again from the first step, on the same store with the same connection. The last run\'s reports are kept in the project folder; its rounds are cleared from this timeline.', confirm: 'Rebuild', ok: () => {
    b.history = []; b.iteration = 0; b.last_score = null; b.runMin = 0; b.totalMin = 0; b.pages.forEach((p) => (p.built = 0)); b.files = 0; b.sim = { t: 0 }; b.feed = [];
    line(b, 'run', `Build started for ${b.store_url}`); setStatus(b, 'scaffolding', 'Getting the project ready'); toast('default', 'Rebuilding');
  } }); },
  'build.stop': (id) => { const b = need(id); S.menu = null; ask({ title: `Stop "${b.name}"?`, body: 'Vibeport stops working on this store. Anything already built on the draft theme is kept, and you can delete the build afterwards.', confirm: 'Stop build', danger: true, steps: ['Telling Vibeport to stop', 'Saving what was already built', 'Stopped'], ok: () => setStatus(b, 'canceled', 'Anything already built on the draft theme is kept.') }); },
  'build.delete': (id) => { const b = need(id); S.menu = null; ask({ title: `Delete "${b.name}"?`, body: 'Removes this build and its history from Vibeport. The draft theme, and the pages, menus and other content the build added, stay in your Shopify store; your current theme stays live until you publish.', check: 'Also delete the project folder on this computer', confirm: 'Delete build', danger: true,
    steps: (c) => ['Stopping anything still running', 'Removing the build history', ...(c.checked ? ['Deleting the project folder'] : []), 'Tidying up'],
    ok: (c) => { S.builds = S.builds.filter((x) => x !== b); if (S.open === b.id) go('builds'); toast('success', `“${b.name}” deleted`, c.checked ? 'The build and its project folder are gone.' : 'The build and its history are gone. The project folder is kept.'); } }); },
  'build.finish': (id) => { const b = need(id); ask({ title: `Finish “${b.name}” now?`, body: 'The build stops where it is and counts as finished. Everything built so far stays on the draft theme, which is not published. The build\'s remaining checks don\'t run — press Run check (free) afterwards to see how well it matches.', confirm: 'Finish now', ok: () => { setStatus(b, 'converged', 'Theme built — automatic checking was off'); toast('success', 'Build finished'); } }); },
  'build.check': (id) => { const b = need(id); if (b.unsynced && !S.ui.upload) { S.ui.upload = true; return changed(); } S.ui.upload = false; b.sim.manual = true; setStatus(b, 'qa_running', 'Checking against your website…'); },
  'build.uploadCheck': (id) => { A['build.upload'](id); A['build.check'](id); },
  'build.checkAnyway': (id) => { const b = need(id); const n = b.unsynced; b.unsynced = 0; A['build.check'](id); b.unsynced = n; },
  'build.upload': (id) => { const b = need(id); toast('success', `Uploaded ${b.unsynced} files to the draft theme`); b.unsynced = 0; S.ui.upload = false; changed(); },
  'build.fix': (v) => { const b = need(); const n = +v || 3; S.ui.fixMenu = false; b.max_iterations = Math.max(b.max_iterations, b.iteration + n); const iss = issuesFor(b, b.history.length).length; setStatus(b, 'fixing', `Fixing differences — ${iss} differences`); },
  'build.stopRun': () => { const b = need(); setStatus(b, b.history.length && b.last_score >= b.score_threshold ? 'converged' : 'paused', 'Paused by you'); },
  queue: () => { S.queuePaused = !S.queuePaused; toast('default', S.queuePaused ? 'Queue paused' : 'Queue resumed'); changed(); },
  pin: (file) => { S.ui.pin = file || null; S.typed = 0; changed(); },

  // projects
  'proj.open': (id) => { const p = D.PROJECTS.find((x) => x.id === id); if (build(id)) { notice(`${p.name} — opening its build.`); openBuild(id); } else notice(`${p.name} has no Vibeport build yet — opened its folder instead.`); },
  'proj.status': (s) => { S.proj.status = s; changed(); },
  'proj.clear': () => { S.proj.q = ''; changed(); },
  'proj.clear2': () => { S.proj.q2 = ''; changed(); },
  workspace: () => ask({ title: 'Switch workspace?', body: 'You will return to the workspace picker. Indexed project summaries stay cached in each folder.', confirm: 'Switch', ok: () => openGate(2) }),

  // connections and settings
  'store.remove': (id) => { const s = D.STORES.find((x) => x.id === id); ask({ title: `Remove ${s.label} from Vibeport?`, body: 'Vibeport forgets this store\'s keys, so it can no longer update its theme. The store itself stays on Shopify, untouched. To delete the store, do that in Shopify.', confirm: 'Remove', danger: true, ok: () => { S.removed = [...(S.removed || []), id]; changed(); } }); },
  'acct.open': () => toast('default', 'Look for the new Chrome window.'),
  'acct.signout': () => ask({ title: 'Sign out of every account?', body: 'The Vibeport browser forgets all its Google and Shopify sign-ins. You sign in again the next time Vibeport sets up a store.', confirm: 'Sign out', danger: true, ok: () => { S.ui.signedOut = true; changed(); } }),
  'set.save': () => { S.dirty = false; const w = ['wPresence', 'wText', 'wInteraction'], sum = w.reduce((n, k) => n + +S.set[k], 0) || 1; w.forEach((k) => (S.set[k] = Math.round((S.set[k] / sum) * 100))); toast('success', 'Settings saved', 'They apply straight away.'); applyBody(); changed(); },
  'set.reset': () => ask({ title: 'Reset all settings?', body: 'Every setting goes back to its default. Your builds, stores and keys are not changed.', confirm: 'Reset settings', danger: true, ok: () => { S.set = { ...defaults }; S.dirty = false; toast('success', 'Settings reset to defaults'); applyBody(); } }),
  'set.stopAll': () => { const n = S.builds.filter(isRunning).length; ask({ title: `Stop ${n} running build(s)?`, body: 'Each build keeps what it has built on its draft theme. You can press Resume on each one later.', confirm: 'Stop all builds', danger: true, ok: () => { S.builds.filter(isRunning).forEach((b) => setStatus(b, 'paused', 'Paused by you')); toast('default', 'All running jobs paused'); } }); },
  'set.cancelWaiting': () => { const n = S.builds.filter((b) => b.status === 'queued').length; ask({ title: `Cancel ${n} waiting build(s)?`, body: 'Waiting builds leave the queue. Nothing has been built for them yet.', confirm: 'Cancel waiting builds', danger: true, ok: () => { S.builds.filter((b) => b.status === 'queued').forEach((b) => setStatus(b, 'canceled', 'Stopped by you')); toast('default', 'Queue cleared'); } }); },
  selftest: () => { S.selftest = 'running'; changed(); setTimeout(() => { S.selftest = 'ok'; changed(); }, S.frozen ? 0 : 2500); },
  'qa.install': () => { S.qaBrowser = true; changed(); },

  // AI engine panel
  engine: (tab) => { S.engineOpen = !S.engineOpen || !!tab; if (tab) S.tab.engine = tab; if (!S.engineOpen) S.usageOpen = false; changed(); },
  'engine.close': () => { S.engineOpen = false; changed(); },
  usage: () => { S.usageOpen = !S.usageOpen; changed(); },
  'engine.logout': () => ask({ title: 'Log out of the AI account?', body: 'Vibeport will forget its AI connection and return to the start screen. Sign-ins on this computer itself are not affected.', confirm: 'Log out', danger: true, ok: () => { S.engineOpen = false; openGate(1); } }),
  'key.edit': (id) => { S.ui.keyEdit = S.ui.keyEdit === id ? null : id; changed(); },
  'key.save': () => { S.ui.keyEdit = null; toast('success', 'Key saved', 'It was checked with its provider and stored encrypted on this computer.'); changed(); },

  accounts: () => { S.tab.settings = 'accounts'; go('preferences'); },
  'signin.check': () => { const cur = S.ui.signin || 'in'; S.ui.signin = 'checking'; changed(); setTimeout(() => { S.ui.signin = cur === 'in' ? 'out' : 'in'; changed(); }, S.frozen ? 0 : 900); },
  'wiz.adv': () => { S.wiz.advOpen = !S.wiz.advOpen; changed(); },
  'demo.stuck': () => { S.demoOpen = false; const b = S.builds.find(isRunning); if (b) { b.stuck = true; openBuild(b.id, 'activity'); } else toast('default', 'No build is running', 'Press Resume on a build first.'); changed(); },
  'demo.unstick': () => { const b = need(); b.stuck = false; toast('success', 'Build resumed'); changed(); },

  // demo states (prototype only)
  'demo.home': (v) => { S.demo.home = v; S.demoOpen = false; go('home'); changed(); },
  'demo.builds': (v) => { S.demo.builds = v; S.demoOpen = false; go('builds'); changed(); },
  'demo.health': (v) => { S.health = v; S.demoOpen = false; changed(); },
  'demo.splash': () => { S.demoOpen = false; startSplash(true); },
  'demo.gate': (v) => { S.demoOpen = false; openGate(1, v || 'choose'); },
  'demo.offline': () => { S.demoOpen = false; S.boot = 'offline'; S.bootTry = 1; S.bootWait = 2; changed(); },
  'demo.toasts': () => { S.demoOpen = false; toast('default', 'Build paused'); toast('success', 'Settings saved', 'They apply straight away.'); toast('warning', 'Ridgeline Outfitters: Paused, needs you', build('ridge')?.status_detail); toast('destructive', 'Could not start the check', 'The draft theme did not answer. Try again in a minute.'); },
  'demo.notice': () => { S.demoOpen = false; notice('Nimbus Studio has no Vibeport build yet — opened its folder instead.'); },
  'boot.retry': () => { S.boot = 'loading'; changed(); setTimeout(() => { S.boot = 'ok'; changed(); }, 500); },
  splash: () => endSplash(),

  // terminal and browser (developer only)
  'term.new': () => { S.ui.shells.push(`Shell ${S.ui.shells.length + 1}`); S.ui.shell = S.ui.shells.length - 1; changed(); },
  'term.close': (i) => { S.ui.shells.splice(+i, 1); if (!S.ui.shells.length) S.ui.shells.push('Shell 1'); S.ui.shell = 0; changed(); },
  'term.project': () => { const b = need(); S.ui.shells.push(b.slug); S.ui.shell = S.ui.shells.length - 1; go('terminal'); },
  compare: () => { S.ui.browserOn = true; S.ui.split = true; go('browser'); },
});

// ---------- new-build flow ----------
const STEP_NO = { site: 1, confirm: 1, how: 2, store: 2, connect: 2, ready: 3, review: 3, setup: 3 };
export const wizStepNo = () => STEP_NO[S.wiz.step];
export const wizHasDraft = () => !!(S.wiz.name || S.wiz.url || S.wiz.files) && !S.wiz.setup;
function validateSite() {
  const w = S.wiz, e = {};
  if (!w.name.trim()) e.name = 'Give your store a name.';
  if (w.url && !/^https:\/\/\S+\.\S+/.test(w.url.trim())) e.url = 'That does not look like a web address — it should start with https://';
  if (!w.url.trim() && !w.files) e.files = 'Add a website link or upload your project files (or both).';
  w.errors = e; return !Object.keys(e).length;
}
function startPreview() { const p = S.wiz.preview; Object.assign(p, { phase: 'queued', secs: 0, pkgs: 0, feed: [] }); if (S.frozen) { p.phase = 'done'; p.secs = 9; p.pkgs = 212; p.feed = PREVIEW_FEED.map((f) => ({ t: clock(), kind: f[1], text: f[2] })); } }
const PREVIEW_FEED = [
  [1, 'step', 'Reading your project files'], [2, 'step', 'Installing what your project needs'], [3, 'net', 'GET registry · 212 packages'], [5, 'out', 'added 212 packages in 3s'],
  [6, 'step', 'Switching your website on'], [7, 'out', 'ready on http://localhost:5173'], [7, 'step', 'Waiting for your website to answer'], [8, 'net', 'GET http://localhost:5173/ · 200'],
  [8, 'step', 'Taking a picture of the home page'], [9, 'ok', 'Picture taken · 1440 × 900'],
];
function tickPreview() {
  const p = S.wiz.preview; if (S.wiz.step !== 'confirm' || ['idle', 'done', 'failed', 'stopped'].includes(p.phase)) return;
  p.secs++; const ph = p.secs < 2 ? 'queued' : p.secs < 6 ? 'installing' : p.secs < 8 ? 'starting' : p.secs < 10 ? 'capturing' : 'done';
  if (ph === 'installing') p.pkgs = Math.min(212, p.pkgs + 60);
  PREVIEW_FEED.filter((f) => f[0] === p.secs).forEach((f) => p.feed.push({ t: clock(), kind: f[1], text: f[2] }));
  p.phase = ph; changed();
}
export const previewStage = () => { const s = S.wiz.preview.secs, ph = S.wiz.preview.phase; return ph === 'done' ? 5 : s < 2 ? 0 : s < 6 ? 1 : s < 7 ? 2 : s < 8 ? 3 : 4; };
function startSetup() {
  const w = S.wiz;
  w.setup = { phase: 'running', bot: 'script', at: 0, t: 0, feed: [], steps: D.WIZ.setupSteps.map(([id, label]) => ({ id, label, state: 'pending', detail: '' })) };
  w.setup.steps[0].state = 'active'; w.step = 'setup'; setupLine('Opening the Vibeport browser window');
  if (S.frozen) setupNeedsLogin();
}
function setupLine(text) { const s = S.wiz.setup; s.feed.push({ t: clock(), lv: 'run', text }); line(null, 'run', text); }
function setupNeedsLogin() { const s = S.wiz.setup; s.phase = 'needs_login'; s.steps[0].detail = 'Waiting for you'; setupLine('Waiting for you — sign in to Shopify in Chrome'); toast('warning', 'Vibeport — login needed ⏸', 'Sign in to Shopify once, then the setup carries on by itself.'); }
const SETUP_LINES = ['Signed in to Shopify', 'Created the store', 'Created the connection app and added the access scopes', 'Saved the two keys, encrypted, on this computer', 'Connection test passed — Vibeport is allowed to edit themes', 'Took the pictures of your website to compare with', 'Build started'];
function tickSetup() {
  const s = S.wiz.setup; if (!s || s.phase !== 'running') return;
  s.t++;
  if (s.at === 0 && !s.signed) { if (s.t >= 3) { setupNeedsLogin(); changed(); } return; }
  if (s.t % 3 !== 0) return;
  s.steps[s.at].state = 'done'; s.steps[s.at].detail = ''; setupLine(SETUP_LINES[s.at]); s.at++;
  if (s.at >= s.steps.length) finishSetup(); else s.steps[s.at].state = 'active';
  changed();
}
function finishSetup() {
  const w = S.wiz, s = w.setup; s.phase = 'done';
  const slug = w.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'new-store';
  const dom = w.path === 'manual' && w.store ? host(w.store) : `${slug}-7q.myshopify.com`;
  s.shop = dom;
  if (!build(slug)) {
    S.builds.unshift(withRuntime({ id: slug, name: w.name.trim() || 'New store', slug, framework: 'Vite + React', react_url: w.url || `http://localhost:5173`, store_url: dom, dev_theme_name: `${w.name.trim()} (Vibeport draft)`, prefix: slug.slice(0, 2),
      status: 'queued', status_detail: 'Waiting for its turn to start', iteration: 0, max_iterations: +w.maxRounds || 5, score_threshold: (+w.threshold || 92) / 100, last_score: null, history: [], startedLabel: 'just now', updatedMin: 0, runMin: 0, totalMin: 0, files: 0,
      palette: { bg: '#eef3ea', ink: '#22301f', a: '#5d8a4e', b: '#c7773a' },
      pages: [['/', 'Home', ['Header', 'Hero', 'Gallery', 'Reviews', 'Footer']], ['/shop', 'Shop', ['Header', 'Product grid', 'Footer']], ['/about', 'About', ['Header', 'Story', 'Team', 'Footer']], ['/contact', 'Contact', ['Header', 'Contact', 'Footer']]].map(([route, name, sections]) => ({ route, name, sections, planned: sections.length, built: 0 })), feed: [] }));
    line(build(slug), 'run', `Build started for ${dom}`);
  }
  toast('success', 'Build started', `"${w.name.trim()}" begins as soon as a slot is free.`);
}
const wizBack = { confirm: 'site', how: 'confirm', ready: 'how', store: 'how', connect: 'store', review: 'connect' };
Object.assign(A, {
  new: () => go('new'),
  'wiz.next': () => {
    const w = S.wiz;
    if (w.step === 'site') { if (!validateSite()) return changed(); w.step = 'confirm'; startPreview(); }
    else if (w.step === 'confirm') w.step = 'how';
    else if (w.step === 'how') w.step = w.path === 'manual' ? 'store' : 'ready';
    else if (w.step === 'store') { w.errors = {}; if (!/^[a-z0-9][a-z0-9-]*(\.myshopify\.com)?$|myshopify\.com/i.test(w.store.trim())) { w.errors.store = 'Paste the store address — it looks like something.myshopify.com'; return changed(); } if (!/myshopify\.com/.test(w.store)) w.store = w.store.trim() + '.myshopify.com'; w.step = 'connect'; }
    else if (w.step === 'connect') {
      w.errors = {};
      if (!w.keysOnFile) { if (!/^[a-f0-9]{32}$/i.test(w.clientId.trim())) w.errors.clientId = 'A Client ID is 32 letters and numbers — check what you pasted.'; if (!/^shpss_/.test(w.secret.trim())) w.errors.secret = 'The Client Secret starts with shpss_ — check what you pasted.'; }
      if (Object.keys(w.errors).length) return changed(); w.step = 'review';
    }
    changed();
  },
  'wiz.back': () => { const w = S.wiz; let to = wizBack[w.step]; if (to === 'confirm' && w.skipped) to = 'site'; if (to) w.step = to; changed(); },
  'wiz.goto': (step) => { S.wiz.step = step; changed(); },
  'wiz.cancel': () => ask({ title: 'Throw away what you entered?', body: 'The store name, link, and uploaded project are cleared. You can start again any time.', confirm: 'Throw it away', danger: true, ok: () => { S.wiz = newWiz(); go('builds'); } }),
  'wiz.discard': () => { S.wiz = newWiz(); changed(); },
  'wiz.path': (p) => { S.wiz.path = p; changed(); },
  'wiz.zip': () => { const w = S.wiz; w.upload = 40; changed(); const done = () => { w.upload = null; w.files = { name: (w.name || 'my-website').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.zip', framework: 'Vite + React', pages: 6, routes: '/, /shop, /about, …' }; w.errors = {}; changed(); }; if (S.frozen) return done(); setTimeout(() => { w.upload = 'unpack'; changed(); }, 900); setTimeout(done, 2000); },
  'wiz.folderMode': () => { S.wiz.folderMode = !S.wiz.folderMode; changed(); },
  'wiz.useFolder': () => { const w = S.wiz; if (!w.folder.trim()) w.folder = 'C:\\Users\\you\\Sites\\juniper-oak'; w.files = { name: w.folder.split(/[\\/]/).pop(), framework: 'Next.js', pages: 6, routes: '/, /shop, /about, …', noStart: true }; w.errors = {}; changed(); },
  'wiz.clearFiles': () => { S.wiz.files = null; changed(); },
  'wiz.yes': () => { S.wiz.step = 'how'; changed(); },
  'wiz.no': () => { S.wiz.step = 'site'; S.wiz.preview.phase = 'idle'; toast('default', 'No problem', 'Upload the right project (or fix the link) and try again.'); changed(); },
  'wiz.retry': () => { startPreview(); changed(); },
  'wiz.fail': () => { S.wiz.preview.phase = 'failed'; changed(); },
  'wiz.skip': () => { S.wiz.skipped = true; S.wiz.step = 'how'; changed(); },
  'wiz.pfilter': (v) => { S.wiz.preview.filter = v; changed(); },
  'wiz.copylog': () => toast('default', 'Log copied'),
  'wiz.method': (m) => { S.wiz.method = m; changed(); },
  'wiz.tick': (i) => { S.wiz.checklist[+i] = !S.wiz.checklist[+i]; changed(); },
  'wiz.copyScopes': () => toast('default', 'Scope list copied'),
  'wiz.secret': () => { S.wiz.showSecret = !S.wiz.showSecret; changed(); },
  'wiz.bot': () => { const w = S.wiz; w.botRun = true; changed(); setTimeout(() => { w.botRun = false; w.clientId = '186c0a1b9d4e4f6a8b2c3d4e5f607182'; w.secret = 'shpss_DEMO-not-a-real-secret'; S.popup = 'keys'; toast('success', 'Vibeport — keys collected 🎉'); changed(); }, S.frozen ? 0 : 2400); },
  'popup.close': () => { S.popup = null; changed(); },
  'wiz.test': () => { const w = S.wiz; w.test = /^[a-f0-9]{32}$/i.test(w.clientId.trim()) || w.keysOnFile ? 'ok' : 'fail'; w.testEdit = false; changed(); },
  'wiz.testEdit': () => { A['wiz.test'](); S.wiz.testEdit = S.wiz.test === 'ok'; changed(); },
  'wiz.keysChange': () => { S.wiz.keysOnFile = false; changed(); },
  'wiz.keysRemove': () => ask({ title: `Remove all keys for ${S.wiz.store || 'this store'}?`, body: 'Deletes the saved store (and its secret), wipes the keys from every build that uses this store, and clears the bot\'s memory of it. The store itself stays on Shopify.', confirm: 'Remove everywhere', danger: true, ok: () => { S.wiz.keysOnFile = false; S.wiz.clientId = ''; S.wiz.secret = ''; } }),
  'wiz.autoPublish': () => { const w = S.wiz; if (w.autoPublish) { w.autoPublish = false; return changed(); } ask({ title: 'Publish the new theme live automatically?', body: 'When the build reaches its goal, the new theme replaces your current theme and customers see it immediately, without you reviewing it first. Keep this off unless you are sure.', confirm: 'Yes, publish automatically', danger: true, ok: () => { w.autoPublish = true; } }); },
  'wiz.install': () => { const w = S.wiz; w.installing = true; changed(); setTimeout(() => { w.installing = false; w.browserReady = true; changed(); }, S.frozen ? 0 : 1800); },
  'wiz.storeOpen': () => { S.wiz.openedHint = true; changed(); },
  'wiz.storeYes': () => { S.wiz.storeOk = true; changed(); },
  'wiz.storeNew': () => { S.wiz.existing = null; changed(); },
  'wiz.storeChange': () => { S.wiz.storeOk = false; changed(); },
  'wiz.storeCheck': () => { S.wiz.storeCheck = 'checking'; changed(); setTimeout(() => { S.wiz.storeCheck = 'ok'; changed(); }, 900); },
  'chrome.save': () => { S.wiz.chrome.saved = true; toast('success', 'Setup saved', 'Vibeport will use your Chrome from now on and will not ask again.'); changed(); },
  'chrome.redo': () => { S.wiz.chrome = { saved: false, a: false, b: false, c: false }; changed(); },
  'wiz.start': () => {
    const w = S.wiz;
    if (!w.rights) { w.startError = 'Tick the box to confirm you own this website, or have the owner\'s permission.'; return changed(); }
    w.startError = null;
    if (w.path === 'script') return (startSetup(), changed());
    startSetup(); const s = w.setup; s.signed = true; s.phase = 'done'; s.steps.forEach((x) => (x.state = 'done')); finishSetup(); S.wiz = newWiz(); go('builds');
  },
  'setup.open': () => toast('default', 'Look for the new Chrome window.'),
  'setup.signed': () => { const s = S.wiz.setup; s.signed = true; s.phase = 'running'; s.t = 0; s.steps[0].detail = ''; changed(); },
  'setup.stop': () => { const s = S.wiz.setup; s.phase = 'canceled'; s.steps.forEach((x) => { if (x.state === 'active') x.state = 'skipped'; }); changed(); },
  'setup.fail': () => { const s = S.wiz.setup; s.phase = 'failed'; const x = s.steps[s.at]; x.state = 'failed'; x.detail = 'Shopify changed this page. The script could not find the button.'; toast('warning', 'Vibeport — the bot needs you'); changed(); },
  'setup.continue': () => { const s = S.wiz.setup; s.phase = 'running'; s.signed = true; s.steps[s.at].state = 'active'; s.steps[s.at].detail = ''; changed(); },
  'setup.bot': () => { const s = S.wiz.setup; s.bot = s.bot === 'script' ? 'ai' : 'script'; A['setup.continue'](); },
  'setup.form': () => { S.wiz.setup = null; S.wiz.step = 'ready'; changed(); },
  'setup.dashboard': () => { S.wiz = newWiz(); go('builds'); },
  // Fill the flow with sample answers (used by the screenshot script; handy for a quick look).
  'wiz.demo': (step) => {
    const w = (S.wiz = newWiz());
    Object.assign(w, { name: 'Juniper & Oak', url: 'https://juniper-oak.lovable.app', files: { name: 'juniper-oak.zip', framework: 'Vite + React', pages: 6, routes: '/, /shop, /about, …' }, store: 'juniper-oak.myshopify.com', clientId: '186c0a1b9d4e4f6a8b2c3d4e5f607182', secret: 'shpss_DEMO-not-a-real-secret', test: 'ok' });
    w.preview = { phase: 'done', secs: 9, pkgs: 212, filter: 'steps', feed: PREVIEW_FEED.map((f) => ({ t: clock(), kind: f[1], text: f[2] })) };
    if (step === 'confirm-running') { w.step = 'confirm'; w.preview = { phase: 'installing', secs: 4, pkgs: 120, filter: 'steps', feed: PREVIEW_FEED.slice(0, 3).map((f) => ({ t: clock(), kind: f[1], text: f[2] })) }; }
    else if (step === 'setup') { w.rights = true; startSetup(); if (w.setup.phase !== 'needs_login') setupNeedsLogin(); }
    else if (step === 'setup-running') { w.rights = true; startSetup(); const s = w.setup; s.phase = 'running'; s.signed = true; s.feed.length = 1; [0, 1, 2].forEach((i) => { s.steps[i].state = 'done'; s.feed.push({ t: clock(), lv: 'run', text: SETUP_LINES[i] }); }); s.steps[3].state = 'active'; s.at = 3; }
    else { w.step = step || 'site'; if (['store', 'connect', 'review'].includes(w.step)) w.path = 'manual'; if (w.step === 'ready') w.existing = { name: 'Juniper & Oak', domain: 'juniper-oak-7q.myshopify.com', account: 'owner@example.com' }; }
    go('new'); changed();
  },
});

// ---------- onboarding gate, intro, boot ----------
function openGate(step, sub) { S.gate = { step, sub: sub || (step === 1 ? 'checking' : ''), t: 0, out: [], path: D.WORKSPACE.path, newFolder: false, ready: false }; changed(); }
function tickGate() {
  const g = S.gate; if (!g) return; g.t++;
  if (g.step === 1 && g.sub === 'checking' && g.t >= 2) { g.sub = 'choose'; changed(); }
  if (g.step === 1 && g.sub === 'testing' && g.t >= 3) { g.step = 2; g.sub = ''; changed(); }
  if (g.step === 1 && g.sub === 'login') { if (g.t <= 4) { g.out.push(['Opening the sign-in page…', 'Waiting for the browser…', 'Sign-in received.', 'Checking the account…'][g.t - 1]); changed(); } else { g.step = 2; g.sub = ''; changed(); } }
  if (g.step === 3 && !g.ready) { if (g.out.length < D.GATE.indexLines.length) g.out.push(D.GATE.indexLines[g.out.length]); else g.ready = true; changed(); }
}
Object.assign(A, {
  'gate.use': () => { const g = S.gate; g.sub = 'testing'; g.t = 0; changed(); },
  'gate.browser': () => { const g = S.gate; g.sub = 'login'; g.t = 0; g.out = []; changed(); },
  'gate.key': () => { S.gate.sub = 'key'; changed(); },
  'gate.back': () => { const g = S.gate; if (g.step === 2) { g.step = 1; g.sub = 'choose'; } else g.sub = 'choose'; changed(); },
  'gate.connect': () => { const g = S.gate; if (!/^sk-/.test((g.key || '').trim())) { g.err = 'The key did not work.'; return changed(); } g.err = ''; g.step = 2; g.sub = ''; changed(); },
  'gate.recheck': () => { const g = S.gate; g.sub = 'checking'; g.t = 0; changed(); },
  'gate.sub': (v) => { S.gate.sub = v; S.gate.t = 0; changed(); },
  'gate.folder': (name) => { const g = S.gate; g.path = name === '..' ? g.path.replace(/\\[^\\]+$/, '') || 'This PC' : name.includes('\\') ? name : `${g.path}\\${name}`; changed(); },
  'gate.newFolder': () => { S.gate.newFolder = !S.gate.newFolder; changed(); },
  'gate.pick': () => { const g = S.gate; g.step = 3; g.out = []; g.ready = false; if (S.frozen) { g.out = [...D.GATE.indexLines]; g.ready = true; } changed(); },
  'gate.step': (n) => { const g = S.gate; g.step = +n; g.sub = +n === 1 ? 'choose' : ''; g.out = []; g.ready = false; if (+n === 3 && S.frozen) { g.out = [...D.GATE.indexLines]; g.ready = true; } changed(); },
  'gate.enter': () => { S.gate = null; go('home'); changed(); },
});
let splashTimer;
function startSplash(force) {
  if (!force && (reduce.matches || P.has('nosplash') || S.frozen || sessionStorage.getItem(`vp-splash-${VARIANT}`))) return;
  try { sessionStorage.setItem(`vp-splash-${VARIANT}`, '1'); } catch {}
  S.splash = true; changed(); clearTimeout(splashTimer); splashTimer = setTimeout(endSplash, 3400);
}
function endSplash() { if (!S.splash) return; S.splash = false; clearTimeout(splashTimer); changed(); }
function tickBoot() {
  if (S.boot !== 'offline') return;
  if (--S.bootWait <= 0) { S.bootTry++; S.bootWait = Math.min(30, 2 ** S.bootTry); }
  changed();
}

// ---------- body flags, forms, keyboard, focus ----------
function applyBody() {
  const b = document.body; b.dataset.theme = S.dark ? 'dark' : 'light'; b.dataset.motion = motionOK() ? 'on' : 'off';
  document.documentElement.style.colorScheme = S.dark ? 'dark' : 'light';
}
function setPath(path, value) { const ks = path.split('.'); let o = S; while (ks.length > 1) o = o[ks.shift()]; o[ks[0]] = value; }
export function getPath(path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), S); }
function onModel(e) {
  const el = e.target.closest('[data-m]'); if (!el) return;
  const path = el.dataset.m, v = el.type === 'checkbox' ? el.checked : el.type === 'range' || el.type === 'number' ? +el.value : el.value;
  if (el.type === 'radio' && !el.checked) return;
  setPath(path, v);
  document.querySelectorAll(`[data-out="${path}"]`).forEach((o) => (o.textContent = (o.dataset.pre || '') + v + (o.dataset.unit || '')));
  if (el.type === 'range') el.style.setProperty('--v', (v - el.min) / (el.max - el.min));
  if (path.startsWith('set.')) { S.dirty = true; document.querySelectorAll('[data-savebar]').forEach((n) => (n.hidden = false)); if (path === 'set.animations') applyBody(); }
  if (path === 'proj.sort') ls('projSort', v);
  if (el.dataset.rr != null && (e.type === 'change' || el.dataset.rr === 'input')) changed();
}
function snapshot() {
  const a = document.activeElement, keep = { scroll: [] };
  if (a && a !== document.body) keep.fk = a.dataset.fk || a.dataset.m || (a.dataset.act ? `${a.dataset.act}|${a.dataset.arg || ''}` : a.id), keep.sel = a.selectionStart;
  document.querySelectorAll('[data-keep]').forEach((n) => keep.scroll.push([n.dataset.keep, n.scrollTop, n.scrollLeft]));
  keep.dialogs = document.querySelectorAll('[role="dialog"]').length;
  return keep;
}
function restore(keep) {
  for (const [k, top, left] of keep.scroll) { const n = document.querySelector(`[data-keep="${k}"]`); if (n) { n.scrollTop = top; n.scrollLeft = left; } }
  const dialogs = [...document.querySelectorAll('[role="dialog"]')], top = dialogs[dialogs.length - 1];
  let target = null;
  if (keep.fk) target = [...document.querySelectorAll('[data-fk],[data-m],[data-act],[id]')].find((n) => (n.dataset.fk || n.dataset.m || (n.dataset.act ? `${n.dataset.act}|${n.dataset.arg || ''}` : n.id)) === keep.fk && !n.disabled);
  if (top && (dialogs.length !== keep.dialogs || !target || !top.contains(target))) target = top.querySelector('[data-autofocus]') || focusables(top)[0] || top;
  if (target && target !== document.activeElement) { target.focus({ preventScroll: true }); if (keep.sel != null && target.setSelectionRange && /text|url|search|password/.test(target.type)) try { target.setSelectionRange(keep.sel, keep.sel); } catch {} }
  bindLive();
}
const focusables = (root) => [...root.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter((n) => n.offsetParent !== null || n === document.activeElement);
function onKey(e) {
  if (S.splash && ['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); return endSplash(); }
  if (e.key === 'Escape') {
    if (S.confirm) return A['confirm.cancel']();
    if (S.popup) return A['popup.close']();
    if (S.menu || S.ui.fixMenu || S.ui.more || S.demoOpen) { S.menu = null; S.ui.fixMenu = S.ui.more = false; S.demoOpen = false; return changed(); }
    if (S.gameOpen) return A.game(); if (S.videoOpen) return A.video(); if (S.usageOpen) return A.usage();
    if (S.engineOpen) return A['engine.close']();
    if (S.open) return A.close();
    if (S.proj.q || S.proj.q2) { S.proj.q = S.proj.q2 = ''; return changed(); }
    emit('escape');
  }
  if (e.key === 'Enter' && S.confirm && !/TEXTAREA|BUTTON|A/.test(e.target.tagName)) { e.preventDefault(); return confirmOk(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-act]:not(button):not(a):not(input):not(select):not(textarea)')) { e.preventDefault(); e.target.click(); }
  if (e.key === 'Enter' && e.target.matches('input[data-enter]')) { e.preventDefault(); act(e.target.dataset.enter); }
  if (e.key === 'Tab') {
    const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]'), top = dialogs[dialogs.length - 1]; if (!top) return;
    const f = focusables(top); if (!f.length) return;
    if (!top.contains(document.activeElement)) { e.preventDefault(); return f[0].focus(); }
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
}
function onClick(e) {
  if (S.splash) return endSplash();
  const el = e.target.closest('[data-act]');
  if ((S.menu || S.ui.fixMenu || S.ui.more || S.demoOpen) && !e.target.closest('[data-menu]') && !(el && /^(menu|ui|demo)$/.test(el.dataset.act))) { S.menu = null; S.ui.fixMenu = S.ui.more = false; S.demoOpen = false; changed(); }
  if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
  if (el.tagName === 'A' && el.getAttribute('href') === '#') e.preventDefault();
  if (el.tagName === 'INPUT' && el.type !== 'button') return;
  act(el.dataset.act, el.dataset.arg, el, e);
}

/** Start the app. Call once after the variant has registered on('render'). */
export function start() {
  applyBody();
  seedFeeds();
  document.addEventListener('click', onClick);
  document.addEventListener('input', onModel);
  document.addEventListener('change', (e) => { onModel(e); const el = e.target.closest('[data-act-change]'); if (el) act(el.dataset.actChange, el.value, el, e); });
  document.addEventListener('keydown', onKey);
  addEventListener('hashchange', readHash);
  reduce.addEventListener?.('change', () => { applyBody(); emit('theme'); changed(); });
  document.addEventListener('visibilitychange', () => emit('visibility', !document.hidden));
  S.boot = 'loading'; readHash();
  setTimeout(() => { S.boot = 'ok'; changed(); startSplash(false); }, S.frozen ? 0 : 350);
  setInterval(tick, 1000);
  window.__vp = { S, act, go, changed, toast, build, D };
}
export { D };

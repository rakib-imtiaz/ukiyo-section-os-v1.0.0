// Two more build-panel proposals, both grown from B (the owner's pick, 2026-11-29). Dev only.
//   D · Cockpit — B's rail + canvas, but everything is clickable: the step spine switches the canvas
//                 to that step, a page in the rail focuses the canvas on that page, the compare view
//                 has a drag slider, differences act in place (with undo), and time and cost tick live.
//   E · Studio  — a grid of page tiles (one card per page, its sections filling in as they are written);
//                 a tile opens a side sheet with that page's compare, sections, differences and code.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowRight, Check, Clock, Coins, Columns2, Eye, History, Loader2, Sparkles, SquareSplitHorizontal, ThumbsUp, Undo2, Wand2, X } from 'lucide-react';
import { STEP_NAMES, type LabData, type LabDiff, type LabPage } from './fixtures';
import { CodeWindow, Finish, Header, SHOT, money } from './Layouts';

const THEME_SHOT = '/_deliverables/2026-11-29_sonnet-test/before/screens/2026-11-29T0352-check-shopify-about-is-home.png';
const RUNNING = ['copying', 'checking', 'fixing'];
const STEP_TIPS = [
  'The AI engine reads your website and plans the pages and sections.',
  'Each page becomes Shopify sections you can edit in the theme editor.',
  'Every page of the theme is compared with your website. This step has no AI cost.',
  'The AI engine fixes what is still different, then the check runs again.',
  'The theme zip and a setup pack are made for you to download.',
];

// ---------- live clock: the demo ticks so the owner can feel a running build ----------

function useTick(running: boolean, frozen: boolean) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running || frozen) return undefined;
    const id = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(id);
  }, [running, frozen]);
  return seconds;
}

const clock = (totalSeconds: number) => `${Math.floor(totalSeconds / 60)}:${String(Math.floor(totalSeconds % 60)).padStart(2, '0')}`;
const liveStep = (d: LabData) => (d.state === 'finished' ? 4 : d.step);
const pageState = (page: LabPage) => (page.built >= page.sections ? 'done' : page.built ? 'now' : 'todo');
const diffsFor = (diffs: LabDiff[], page: string | null) => (page ? diffs.filter((diff) => diff.page.startsWith(page)) : diffs);
const frozenDemo = new URLSearchParams(window.location.search).get('chrome') === '0';

// ---------- small shared pieces ----------

function Ring({ value, size = 44 }: { value: number | null; size?: number }) {
  const r = size / 2 - 4;
  const c = 2 * Math.PI * r;
  const pct = value == null ? 0 : Math.round(value * 100);
  const tone = value == null ? '' : value >= 0.92 ? ' is-good' : value >= 0.75 ? ' is-mid' : ' is-low';
  return (
    <span className={`nx-ring${tone}`} style={{ width: size, height: size }} aria-label={value == null ? 'Not checked yet' : `${pct}% match`}>
      <svg viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} className="nx-ring__track" />
        <circle cx={size / 2} cy={size / 2} r={r} className="nx-ring__fill" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} />
      </svg>
      <b>{value == null ? '–' : pct}</b>
    </span>
  );
}

function Compare({ page, focus }: { page: string; focus: number | null }) {
  const [mode, setMode] = useState<'slide' | 'side'>('slide');
  const [split, setSplit] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (focus != null) box.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [focus]);
  const marker = focus != null && <span className="nx-mark" style={{ top: `${18 + (focus % 4) * 17}%` }}><em>Here</em></span>;
  return (
    <section className="nx-compare" ref={box}>
      <div className="nx-compare__bar">
        <p className="lab-label">{page} · your website and the theme</p>
        <div className="nx-seg" role="group" aria-label="Compare view">
          <button type="button" className={mode === 'slide' ? 'is-on' : ''} onClick={() => setMode('slide')}><SquareSplitHorizontal /> Slider</button>
          <button type="button" className={mode === 'side' ? 'is-on' : ''} onClick={() => setMode('side')}><Columns2 /> Side by side</button>
        </div>
      </div>
      {mode === 'slide' ? (
        <div className="nx-wipe">
          <img src={THEME_SHOT} alt="The theme" />
          <img src={SHOT} alt="Your website" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} />
          <span className="nx-wipe__line" style={{ left: `${split}%` }}><i /></span>
          <span className="nx-wipe__tag is-left">Your website</span><span className="nx-wipe__tag is-right">The theme</span>
          {marker}
          <input type="range" min={0} max={100} value={split} onChange={(event) => setSplit(Number(event.target.value))} aria-label="Move the slider to compare" />
        </div>
      ) : (
        <div className="nx-side">
          <figure><figcaption>Your website</figcaption><img src={SHOT} alt="Your website" />{marker}</figure>
          <figure><figcaption>The theme</figcaption><img src={THEME_SHOT} alt="The theme" />{marker}</figure>
        </div>
      )}
    </section>
  );
}

function DiffList({ items, onShow, onDone }: { items: LabDiff[]; onShow: (index: number) => void; onDone: (diff: LabDiff, how: 'fine' | 'fix') => void }) {
  if (!items.length) return <p className="nx-empty"><Check /> Nothing left to look at on this page.</p>;
  return (
    <ul className="nx-diffs">
      {items.map((diff, index) => (
        <li key={diff.text}>
          <span className="nx-diffs__page">{diff.page}</span>
          <p>{diff.text}</p>
          <div>
            <button type="button" onClick={() => onShow(index)}><Eye /> Show me</button>
            <button type="button" onClick={() => onDone(diff, 'fix')}><Wand2 /> Fix this</button>
            <button type="button" onClick={() => onDone(diff, 'fine')}><ThumbsUp /> It’s fine</button>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Differences with in-place actions: "It's fine" hides one (with undo), "Fix this" queues it. */
function useDiffActions(d: LabData) {
  const [hidden, setHidden] = useState<string[]>([]);
  const [queued, setQueued] = useState<string[]>([]);
  const [toast, setToast] = useState<{ text: string; undo: () => void } | null>(null);
  useEffect(() => { setHidden([]); setQueued([]); setToast(null); }, [d.state]);
  useEffect(() => {
    if (!toast) return undefined;
    const id = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(id);
  }, [toast]);
  const open = d.diffs.filter((diff) => !hidden.includes(diff.text) && !queued.includes(diff.text));
  const act = (diff: LabDiff, how: 'fine' | 'fix') => {
    const set = how === 'fine' ? setHidden : setQueued;
    set((list) => [...list, diff.text]);
    setToast({ text: how === 'fine' ? 'Marked as fine. The fixer will skip it.' : 'Added to the next fix round.', undo: () => set((list) => list.filter((text) => text !== diff.text)) });
  };
  return { open, queued, act, toast, clearQueue: () => setQueued([]), closeToast: () => setToast(null) };
}

function Toast({ toast, onClose }: { toast: { text: string; undo: () => void } | null; onClose: () => void }) {
  if (!toast) return null;
  return (
    <div className="nx-toast" role="status">
      <span>{toast.text}</span>
      <button type="button" onClick={() => { toast.undo(); onClose(); }}><Undo2 /> Undo</button>
    </div>
  );
}

function FixQueue({ count, onRun }: { count: number; onRun: () => void }) {
  if (!count) return null;
  return (
    <div className="nx-queue">
      <Sparkles /><span><b>{count} {count === 1 ? 'difference' : 'differences'}</b> waiting for the next fix round · about {money(0.35 * count)} of credits</span>
      <button type="button" className="lab-btn lab-btn--primary" onClick={onRun}>Fix now</button>
    </div>
  );
}

function LiveMoney({ d, seconds }: { d: LabData; seconds: number }) {
  const running = RUNNING.includes(d.state) && d.state !== 'checking';
  const credits = Math.min(d.budget, d.credits + (running ? seconds * 0.004 : 0));
  const share = credits / d.budget;
  const forecastShare = d.forecast != null ? Math.min(1, d.forecast / d.budget) : null;
  return (
    <section className={`nx-money${share >= 0.8 ? ' is-warn' : ''}`}>
      <p className="lab-label"><Coins /> Credits {running && <i className="nx-live">live</i>}</p>
      <p className="nx-money__big">{money(credits)} <span>of {money(d.budget)}</span></p>
      <div className="nx-money__bar">
        <i style={{ width: `${share * 100}%` }} />
        {forecastShare != null && <span style={{ left: `${forecastShare * 100}%` }} title={`Forecast ${money(d.forecast!)}`} />}
      </div>
      <p className="lab-small">
        {d.state === 'checking' ? 'The check is free: no credits are used now.' : d.forecast != null ? <>Forecast for the whole build: <b>{money(d.forecast)}</b>{d.forecast > d.budget ? ' (over budget)' : ''}</> : `AI engine cost ${money(d.ai)}`}
      </p>
      {share >= 0.8 && d.state !== 'stopped' && <p className="lab-warn">{Math.round(share * 100)}% of the budget is used. <a>Raise budget</a></p>}
    </section>
  );
}

// ---------- D · Cockpit ----------

function Spine({ d, view, onView }: { d: LabData; view: number; onView: (step: number) => void }) {
  const live = liveStep(d);
  return (
    <nav className="nx-spine" aria-label="Build steps">
      <div className="nx-spine__track"><i style={{ width: `${(Math.min(live, 4) / 4) * 100}%` }} /></div>
      {STEP_NAMES.map((name, index) => {
        const state = d.state === 'finished' || index < live ? 'done' : index === live ? (d.state === 'stopped' ? 'stopped' : 'now') : 'todo';
        return (
          <button key={name} type="button" className={`nx-spine__step is-${state}${view === index ? ' is-viewed' : ''}`} onClick={() => onView(index)} aria-current={view === index ? 'step' : undefined}>
            <span className="nx-spine__dot">{state === 'done' ? <Check /> : state === 'now' ? <Loader2 className="nx-spin" /> : index + 1}</span>
            <span className="nx-spine__name">{name}</span>
          </button>
        );
      })}
    </nav>
  );
}

function PageRail({ d, selected, onSelect }: { d: LabData; selected: string | null; onSelect: (name: string | null) => void }) {
  const move = (event: KeyboardEvent<HTMLUListElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const names = d.pages.map((page) => page.name);
    const at = selected ? names.indexOf(selected) : -1;
    const next = event.key === 'ArrowDown' ? Math.min(names.length - 1, at + 1) : Math.max(0, at - 1);
    onSelect(names[next]);
  };
  return (
    <section className="nx-rail-pages">
      <p className="lab-label">Pages · {d.pagesDone} of {d.pagesTotal} built <button type="button" className={`nx-all${selected ? '' : ' is-on'}`} onClick={() => onSelect(null)}>All</button></p>
      <ul tabIndex={0} onKeyDown={move} aria-label="Pages (use the arrow keys)">
        {d.pages.map((page) => {
          const state = pageState(page);
          const count = diffsFor(d.diffs, page.name).length;
          return (
            <li key={page.name}>
              <button type="button" className={`is-${state}${selected === page.name ? ' is-on' : ''}`} onClick={() => onSelect(page.name)}>
                <span className="nx-pg__name">{page.name}{count > 0 && <em>{count}</em>}</span>
                <span className="nx-pg__bar">{Array.from({ length: page.sections }, (_, index) => <i key={index} className={index < page.built ? 'is-on' : index === page.built && state === 'now' && d.state === 'copying' ? 'is-writing' : ''} />)}</span>
                <span className="nx-pg__meta">{page.score != null ? `${Math.round(page.score * 100)}%` : state === 'done' ? 'built' : state === 'now' ? `${page.built}/${page.sections}` : 'to do'}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function NotYet({ step }: { step: number }) {
  return (
    <section className="nx-notyet">
      <p className="lab-label">Step {step + 1} · not started yet</p>
      <p className="nx-notyet__title">{STEP_NAMES[step]}</p>
      <p className="lab-small">{STEP_TIPS[step]}</p>
    </section>
  );
}

function StepLog({ d, step }: { d: LabData; step: number }) {
  return (
    <section className="nx-steplog">
      <p className="lab-label"><History /> What happened · {STEP_NAMES[step]}</p>
      <p className="lab-small">{STEP_TIPS[step]}</p>
      <ul className="lab-feed">{d.feed.map((entry) => <li key={entry.at + entry.text} className={`is-${entry.tone ?? 'ok'}`}><time>{entry.at}</time><span>{entry.text}</span></li>)}</ul>
    </section>
  );
}

export function LayoutD({ d }: { d: LabData }) {
  const live = liveStep(d);
  const [view, setView] = useState(live);
  const [page, setPage] = useState<string | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  const diffs = useDiffActions(d);
  const seconds = useTick(RUNNING.includes(d.state), frozenDemo);
  useEffect(() => { setView(liveStep(d)); setPage(null); setFocus(null); }, [d]);

  const shownPage = page ?? (d.pages.find((item) => pageState(item) === 'now')?.name ?? 'About');
  const left = d.leftMin != null ? Math.max(0, d.leftMin * 60 - seconds) : null;
  const pageDiffs = diffsFor(diffs.open, page);

  let body;
  if (view > live && d.state !== 'finished') body = <NotYet step={view} />;
  else if (view < live && !(view === 2 && d.match)) body = <StepLog d={d} step={view} />;
  else if (view <= 1) body = <><PageSections d={d} name={shownPage} /><CodeWindow d={d} tall /></>;
  else if (view === 2) body = <>{d.check && <CheckProgress d={d} />}<Compare page={shownPage} focus={null} /></>;
  else if (view === 3) body = <><Compare page={shownPage} focus={focus} /><DiffList items={pageDiffs} onShow={setFocus} onDone={diffs.act} /></>;
  else body = <><Finish d={d} />{diffs.open.length > 0 && <DiffList items={pageDiffs} onShow={(index) => { setView(3); setFocus(index); }} onDone={diffs.act} />}</>;

  return (
    <div className="lab lab--d">
      <Header d={d} compact />
      <Spine d={d} view={view} onView={setView} />
      <div className="nx-split">
        <aside className="nx-rail">
          <PageRail d={d} selected={page} onSelect={setPage} />
          <LiveMoney d={d} seconds={seconds} />
        </aside>
        <main className="nx-canvas">
          <div className="nx-now">
            <p className="lab-now__text">{d.now}</p>
            <div className="nx-now__time">
              {left != null ? <><Clock /><b>{clock(left)}</b><span>left · {clock(d.soFarMin * 60 + seconds)} so far</span></> : <><Clock /><span>{d.soFarMin} min in total</span></>}
            </div>
          </div>
          {view !== live && <button type="button" className="nx-back" onClick={() => setView(live)}>Viewing “{STEP_NAMES[view]}” · <b>Back to live</b> <ArrowRight /></button>}
          {d.state === 'stopped' && view === live && <Finish d={d} />}
          {body}
          <FixQueue count={diffs.queued.length} onRun={diffs.clearQueue} />
        </main>
      </div>
      <Toast toast={diffs.toast} onClose={diffs.closeToast} />
    </div>
  );
}

function CheckProgress({ d }: { d: LabData }) {
  return (
    <section className="nx-check">
      <div><b>Comparing sections</b><span>9 of 16 pages</span><div className="lab-bar"><i style={{ width: '56%' }} /></div></div>
      <div className="is-todo"><b>Testing clicks</b><span>next</span><div className="lab-bar"><i style={{ width: '0%' }} /></div></div>
      <p className="lab-small">{d.match?.caption}</p>
    </section>
  );
}

const SECTION_NAMES: Record<string, string[]> = {
  Home: ['Hero', 'Bestsellers', 'Our promise', 'Reviews'], Shop: ['Header band', 'Product grid', 'Newsletter'],
  Product: ['Gallery', 'Buy box', 'Details', 'You may also like'], About: ['Hero', 'Our story', 'Light something slow'],
  FAQ: ['Questions', 'Still stuck?'], Contact: ['Form', 'Visit us'],
};

function PageSections({ d, name }: { d: LabData; name: string }) {
  const page = d.pages.find((item) => item.name === name) ?? d.pages[0];
  const names = SECTION_NAMES[page.name] ?? [];
  return (
    <section className="nx-sections">
      <p className="lab-label">{page.name} page · sections</p>
      <ol>
        {names.map((section, index) => {
          const state = index < page.built ? 'done' : index === page.built && pageState(page) === 'now' && d.state === 'copying' ? 'now' : 'todo';
          return <li key={section} className={`is-${state}`}><span>{state === 'done' ? <Check /> : state === 'now' ? <Loader2 className="nx-spin" /> : index + 1}</span>{section}<small>{state === 'done' ? 'written' : state === 'now' ? 'writing now' : 'to do'}</small></li>;
        })}
      </ol>
    </section>
  );
}

// ---------- E · Studio ----------

function Tile({ d, page, onOpen }: { d: LabData; page: LabPage; onOpen: () => void }) {
  const state = pageState(page);
  const count = diffsFor(d.diffs, page.name).length;
  const checked = d.state !== 'copying' && d.state !== 'stopped';
  return (
    <button type="button" className={`nx-tile is-${state}`} onClick={onOpen}>
      <span className="nx-tile__view">
        {state === 'todo' ? <span className="nx-tile__empty">Not started</span>
          : state === 'now' ? <span className="nx-tile__skeleton">{Array.from({ length: page.sections }, (_, index) => <i key={index} className={index < page.built ? 'is-on' : index === page.built ? 'is-writing' : ''} />)}</span>
          : <img src={SHOT} alt="" />}
        {state === 'now' && d.state === 'copying' && <span className="nx-tile__badge"><Loader2 className="nx-spin" /> Writing</span>}
        {count > 0 && <span className="nx-tile__badge is-warn">{count} to look at</span>}
      </span>
      <span className="nx-tile__foot">
        <span><b>{page.name}</b><small>{state === 'done' ? `${page.sections} sections` : state === 'now' ? `${page.built} of ${page.sections} sections` : `${page.sections} sections planned`}</small></span>
        {checked && state === 'done' ? <Ring value={page.score ?? null} size={40} /> : <span className="nx-tile__dots">{Array.from({ length: page.sections }, (_, index) => <i key={index} className={index < page.built ? 'is-on' : ''} />)}</span>}
      </span>
    </button>
  );
}

function Sheet({ d, name, onClose, diffs }: { d: LabData; name: string; onClose: () => void; diffs: ReturnType<typeof useDiffActions> }) {
  const [tab, setTab] = useState<'compare' | 'sections' | 'diffs' | 'code'>(d.state === 'copying' || d.state === 'stopped' ? 'sections' : 'compare');
  const [focus, setFocus] = useState<number | null>(null);
  const page = d.pages.find((item) => item.name === name)!;
  const items = diffsFor(diffs.open, name);
  useEffect(() => {
    const close = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);
  const tabs = [
    ...(pageState(page) === 'done' && d.state !== 'copying' ? [['compare', 'Compare']] : []),
    ['sections', 'Sections'],
    ...(items.length ? [['diffs', `Still different · ${items.length}`]] : []),
    ['code', 'Code'],
  ] as Array<[typeof tab, string]>;
  return (
    <>
      <div className="nx-scrim" onClick={onClose} />
      <aside className="nx-sheet" role="dialog" aria-label={`${name} page`}>
        <header>
          <div><p className="lab-label">Page</p><h2>{name}</h2></div>
          {page.score != null && <Ring value={page.score} size={48} />}
          <button type="button" className="lab-btn lab-btn--icon" onClick={onClose} aria-label="Close"><X /></button>
        </header>
        <div className="nx-tabs" role="tablist">{tabs.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'is-on' : ''} onClick={() => setTab(key)}>{label}</button>)}</div>
        <div className="nx-sheet__body">
          {tab === 'compare' && <Compare page={name} focus={focus} />}
          {tab === 'sections' && <PageSections d={d} name={name} />}
          {tab === 'diffs' && <DiffList items={items} onShow={(index) => { setFocus(index); setTab('compare'); }} onDone={diffs.act} />}
          {tab === 'code' && <CodeWindow d={d} />}
        </div>
      </aside>
    </>
  );
}

export function LayoutE({ d }: { d: LabData }) {
  const [open, setOpen] = useState<string | null>(null);
  const [dock, setDock] = useState(false);
  const diffs = useDiffActions(d);
  const seconds = useTick(RUNNING.includes(d.state), frozenDemo);
  useEffect(() => { setOpen(null); }, [d]);
  const live = liveStep(d);
  const overall = useMemo(() => {
    // Share of the whole build per step: plan 5%, build pages 50%, check 20%, fix 20%, zip 5%.
    // The current step counts half done, except "build the pages", which counts its written sections.
    if (d.state === 'finished') return 1;
    const weights = [0.05, 0.5, 0.2, 0.2, 0.05];
    const built = d.pages.reduce((sum, page) => sum + page.built, 0) / d.pages.reduce((sum, page) => sum + page.sections, 0);
    const done = weights.slice(0, live).reduce((sum, weight) => sum + weight, 0);
    return Math.min(0.99, done + weights[live] * (live === 1 ? built : 0.5));
  }, [d, live]);
  const left = d.leftMin != null ? Math.max(0, d.leftMin * 60 - seconds) : null;
  const credits = Math.min(d.budget, d.credits + (d.state === 'copying' || d.state === 'fixing' ? seconds * 0.004 : 0));
  return (
    <div className="lab lab--e">
      <Header d={d} compact />
      <section className="nx-status">
        <div className="nx-status__main">
          <p className="lab-label">{d.state === 'stopped' ? 'Stopped' : d.state === 'finished' ? 'Done' : `Step ${live + 1} of 5 · ${STEP_NAMES[live]}`}</p>
          <p className="lab-now__text">{d.now}</p>
          <div className="nx-seg-bar">{STEP_NAMES.map((name, index) => <i key={name} title={name} className={d.state === 'finished' || index < live ? 'is-done' : index === live ? (d.state === 'stopped' ? 'is-stopped' : 'is-now') : ''} />)}</div>
        </div>
        <div className="nx-kpi"><small>Time</small><b>{left != null ? clock(left) : `${d.soFarMin} min`}</b><span>{left != null ? 'left' : 'in total'}</span></div>
        <div className={`nx-kpi${credits / d.budget >= 0.8 ? ' is-warn' : ''}`}><small>Credits</small><b>{money(credits)}</b><span>of {money(d.budget)}</span></div>
        <div className="nx-kpi"><small>Match</small>{d.match ? <Ring value={d.match.value} size={46} /> : <><b>–</b><span>after the check</span></>}</div>
        <div className="nx-kpi"><small>Overall</small><b>{Math.round(overall * 100)}%</b><span>done</span></div>
      </section>
      {(d.state === 'finished' || d.state === 'stopped') && <Finish d={d} />}
      {d.check && <CheckProgress d={d} />}
      <div className="nx-tiles">{d.pages.map((page) => <Tile key={page.name} d={d} page={page} onOpen={() => setOpen(page.name)} />)}</div>
      <FixQueue count={diffs.queued.length} onRun={diffs.clearQueue} />
      <section className={`nx-dock${dock ? ' is-open' : ''}`}>
        <button type="button" onClick={() => setDock(!dock)} aria-expanded={dock}>
          <History /><time>{d.feed[0].at}</time><span>{d.feed[0].text}</span><em>{dock ? 'Hide' : `All updates · ${d.feed.length}`}</em>
        </button>
        {dock && <ul className="lab-feed">{d.feed.map((entry) => <li key={entry.at + entry.text} className={`is-${entry.tone ?? 'ok'}`}><time>{entry.at}</time><span>{entry.text}</span></li>)}</ul>}
      </section>
      {open && <Sheet d={d} name={open} onClose={() => setOpen(null)} diffs={diffs} />}
      <Toast toast={diffs.toast} onClose={diffs.closeToast} />
    </div>
  );
}

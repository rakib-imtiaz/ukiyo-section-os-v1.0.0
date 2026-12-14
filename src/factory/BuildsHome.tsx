// The web app's Builds home, v2 (owner OK'd `_deliverables/redesign/html/home-v2.html` and said
// "port and deploy" on 2026-12-07, after "why all the things are so plain?? … why the cards doesn't
// have site image"). The clean look (ink/white, onyx/lime) plus:
// - a headline that says what needs the owner, its words rising in;
// - a "Your builds" board: a status bar, counts that count up and filter, and every checked build as a
//   dot on a match line with the goal;
// - every build as a card with its website's home page picture (server/factory/thumbs.ts). On hover the
//   picture scrolls down the page. Since 2026-12-13 a card holds only the name, one status chip, one
//   line and one thin bar; a running build also shows a scan line on its picture;
// - Cards or Rows (kept in this browser).
// Dashboard.tsx keeps the actions and the dialogs. Styles: src/hosted/clean.css ("Builds home v2").
// All motion shows real data and stops with "reduce motion".
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CountUp } from './countUp';
import { BuildRoute } from './BuildRoute';
import { LayoutGrid, List, MoreHorizontal, Plus, Search, Store } from 'lucide-react';
import { isHosted } from '../hosted/mode';
import { api, usePoll } from './api';
import { HeroWaves } from './HeroWaves';
import { DropdownMenu } from './ui';
import { buildEta, checkStageText, friendlyError, progressCounts, rememberProgress, startRefusal, storeWaitLine, workingOn, workingOnText } from './panelModel';
import { STATUS_META, formatDuration, isBuilding, plainDetail, statGroup, type Job, type StatGroup } from './types';
import { matchPct } from './match';

export type HomeCounts = Record<StatGroup, number>;
type MenuItems = React.ComponentProps<typeof DropdownMenu>['items'];

const pct = (value: number) => `${matchPct(value)}%`;
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
/** The website a build copies: its upload's label, or the link without "https://". */
export const siteOf = (job: Job) => job.referenceLabel ?? job.react_url.replace(/^https?:\/\//, '').replace(/\/$/, '');
const style = (vars: Record<string, string | number>) => vars as CSSProperties;

function greeting(now = new Date()) {
  const hour = now.getHours();
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

/** The headline says what needs the owner first, then what runs. Never more than the counts say. */
function headline(counts: HomeCounts, total: number): { main: string; quiet?: string } {
  if (!total) return { main: 'Turn your website into a Shopify theme.' };
  const need = counts.attention; const running = counts.running;
  if (need) return { main: `${plural(need, 'build needs', 'builds need')} you.`, quiet: running ? `${running} ${running === 1 ? 'is' : 'are'} building.` : undefined };
  if (running) return { main: `${plural(running, 'build is', 'builds are')} building.`, quiet: 'Nothing needs you.' };
  if (counts.queued) return { main: `${plural(counts.queued, 'build is', 'builds are')} waiting.`, quiet: 'Nothing needs you.' };
  return { main: 'All builds are up to date.', quiet: 'Nothing needs you.' };
}

const GROUPS: Array<{ id: StatGroup; label: string; always: boolean }> = [
  { id: 'attention', label: 'Needs you', always: true },
  { id: 'running', label: 'Building', always: true },
  { id: 'queued', label: 'Waiting', always: false },
  { id: 'converged', label: 'Finished', always: true },
  { id: 'stopped', label: 'Stopped', always: true },
];
/** The bar's order: what runs, then what needs the owner, then the rest. */
const BAR_ORDER: StatGroup[] = ['running', 'queued', 'attention', 'converged', 'stopped'];
/** The groups worth a count or a tab: the four main ones, plus Waiting when it holds a build. */
const shownGroups = (counts: HomeCounts, filter: StatGroup | null) => GROUPS.filter((group) => group.always || counts[group.id] > 0 || filter === group.id);

/** The goal most builds have (each build can have its own). */
function commonGoal(jobs: Job[]) {
  const seen = new Map<number, number>();
  for (const job of jobs) seen.set(job.score_threshold, (seen.get(job.score_threshold) ?? 0) + 1);
  let best = 0.92; let most = 0;
  for (const [goal, count] of seen) if (count > most) { best = goal; most = count; }
  return best;
}

/** Every checked build as a dot on one match line, with the goal. Click a dot to open the build. */
function MatchLine({ jobs, onOpen }: { jobs: Job[]; onOpen: (id: string) => void }) {
  const checked = jobs.filter((job) => job.last_score != null && !isBuilding(job)).sort((a, b) => a.last_score! - b.last_score!);
  const goal = commonGoal(jobs);
  if (!checked.length) {
    return <div className="cs-line cs-line--empty"><span>Match with your websites</span><b>No build checked yet</b></div>;
  }
  // The line starts at 50% (or lower, when a score is under it), so close scores don't sit on one spot.
  const low = Math.min(50, Math.floor((checked[0].last_score! * 100) / 10) * 10);
  const at = (score: number) => Math.max(0, Math.min(100, ((score * 100 - low) / (100 - low)) * 100));
  const lanes: number[] = [];
  const dots = checked.map((job) => {
    const score = job.last_score!;
    let lane = 0;
    while (lanes[lane] != null && score - lanes[lane] < 0.03) lane += 1;
    lanes[lane] = score;
    return { job, score, lane, met: score >= job.score_threshold };
  });
  const best = checked[checked.length - 1].last_score!;
  return (
    <div className="cs-line">
      <div className="cs-line__label"><span>Match with your websites</span><span><b>{checked.length}</b> checked · best <b>{pct(best)}</b></span></div>
      <div className="cs-line__track">
        <span className="cs-line__goal" style={{ left: `${at(goal)}%` }} aria-hidden />
        {dots.map((dot, index) => (
          <button key={dot.job.id} type="button" className={`cs-line__dot${dot.met ? ' is-met' : ''}${at(dot.score) > 66 ? ' tip-left' : at(dot.score) < 34 ? ' tip-right' : ''}`} data-tip={`${dot.job.name} · ${pct(dot.score)}`}
            style={style({ left: `${at(dot.score)}%`, '--lane': Math.min(dot.lane, 2), '--i': index })} onClick={() => onOpen(dot.job.id)} aria-label={`Open ${dot.job.name}, ${pct(dot.score)} match`} />
        ))}
      </div>
      <div className="cs-line__scale" aria-hidden>
        <span style={{ left: 0 }}>{low}%</span>
        {at(goal) > 62 && <span style={{ left: '50%' }}>{Math.round((low + 100) / 2)}%</span>}
        <span className="is-goal" style={{ left: `${at(goal)}%` }}>goal {pct(goal)}</span>
        {at(goal) < 88 && <span style={{ left: '100%' }}>100%</span>}
      </div>
    </div>
  );
}

/** Under the buttons: each running build and what it works on now: every page at work, not only the
 *  first (owner 2026-12-13). The text slides in when it changes; a light runs along the line while the
 *  build works. Real data only (the job list). */
function LiveStrip({ jobs, onOpen }: { jobs: Job[]; onOpen: (id: string) => void }) {
  const running = jobs.filter(isBuilding).slice(0, 3);
  // The strip's width sets how many page names fit (540 px on a computer, less on a phone).
  const list = useRef<HTMLUListElement>(null);
  const [width, setWidth] = useState(540);
  const hasRunning = running.length > 0;
  useEffect(() => {
    const el = list.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(([entry]) => { if (entry) setWidth(entry.contentRect.width); });
    watch.observe(el);
    return () => watch.disconnect();
  }, [hasRunning]);
  if (!hasRunning) return null;
  return (
    <ul ref={list} className="cs-live cs-rise" style={style({ '--i': 7 })} aria-label="Building now">
      {running.map((job) => {
        // Every page at work ("Home, Services"); a long list ends in "+N more", never in a cut word.
        // About 7 px a letter; the name takes at most 45% of the strip; 120 px for the dot, gaps and "+N more".
        const nameRoom = Math.min(job.name.length * 7.5, width * 0.45);
        const work = workingOn(plainDetail(job.status_detail), Math.floor((width - 120 - nameRoom) / 6.8));
        const step = work.pages.length ? work.pages.slice(0, work.shown).join(', ') : work.other.join(' · ') || 'Working';
        const more = work.pages.length - work.shown;
        return (
          <li key={job.id}>
            <button type="button" onClick={() => onOpen(job.id)} title={`${job.name}: ${workingOnText(work) || 'Working'}`}>
              <i className="cs-live__dot" aria-hidden />
              <b>{job.name}</b>
              <span key={step} className="cs-live__step">{step}</span>
              {more > 0 && <span className="cs-live__more">+{more} more</span>}
              <span className="cs-live__run" aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** extraAction: one more button after New build and Connect a store (the desktop app's queue button). */
export function BuildsHero({ jobs, counts, filter, onFilter, onNew, onOpen, extraAction }: {
  jobs: Job[]; counts: HomeCounts; filter: StatGroup | null; onFilter: (next: StatGroup | null) => void; onNew: () => void; onOpen: (id: string) => void;
  extraAction?: ReactNode;
}) {
  const total = jobs.length;
  const line = headline(counts, total);
  const words = [...line.main.split(' ').map((word) => ({ word, quiet: false })), ...(line.quiet ? line.quiet.split(' ').map((word) => ({ word, quiet: true })) : [])];
  return (
    <section className={`cs-hero${total ? '' : ' is-first'}`}>
      <div>
        {/* Owner 2026-12-09: the Admin home card look (grid lines, lime glow from the right) with a
            water-like light that drifts over the grid (.cs-water; still under Calm), and waves from
            every side in four colours (HeroWaves; none under Calm). */}
        <div className="cs-hero__card">
        <span className="cs-water" aria-hidden><i /><i /></span>
        <HeroWaves />
        <p className="cs-hello cs-rise" style={style({ '--i': 0 })}>{greeting()}</p>
        <h1 aria-label={[line.main, line.quiet].filter(Boolean).join(' ')}>
          {words.map((item, index) => <Fragment key={`${index}-${item.word}`}>{index > 0 && ' '}<span aria-hidden className={`cs-word${item.quiet ? ' is-quiet' : ''}${!item.quiet && item.word === 'building.' ? ' is-live' : ''}`} style={style({ '--i': index })}>{item.word}</span></Fragment>)}
        </h1>
        <p className="cs-lede cs-rise" style={style({ '--i': 5 })}>Give the AI engine your website. It rebuilds every page as a Shopify theme and checks each page against the original.</p>
        <div className="cs-actions cs-rise" style={style({ '--i': 6 })}>
          <button type="button" className="cl-btn cl-btn--main" onClick={onNew}><Plus aria-hidden /> New build</button>
          {/* Stores: the Store page online; Connections in the desktop app. */}
          <a className="cl-btn cl-btn--quiet" href={isHosted() ? '#store' : '#stores'}><Store aria-hidden /> Connect a store</a>
          {extraAction}
        </div>
        </div>
        <LiveStrip jobs={jobs} onOpen={onOpen} />
        <BuildRoute jobs={jobs} onOpen={onOpen} />
      </div>
      {total > 0 && (
        <div className="cs-board cs-rise" style={style({ '--i': 3 })} aria-label="Your builds at a glance">
          <div className="cs-board__head"><b>Your builds</b><span><CountUp value={total} /> in all</span></div>
          <div className="cs-split" aria-hidden>
            {BAR_ORDER.filter((id) => counts[id] > 0).map((id, index) => <i key={id} data-group={id} style={style({ flexGrow: counts[id], '--i': index })} />)}
          </div>
          <ul className="cs-legend" aria-label="Builds by status">
            {shownGroups(counts, filter).map((group) => (
              <li key={group.id}>
                <button type="button" data-group={group.id} aria-pressed={filter === group.id} onClick={() => onFilter(filter === group.id ? null : group.id)}
                  title={filter === group.id ? 'Show all builds' : `Show only: ${group.label.toLowerCase()}`}>
                  <i aria-hidden /><b><CountUp value={counts[group.id]} /></b><span>{group.label}</span>
                </button>
              </li>
            ))}
          </ul>
          <MatchLine jobs={jobs} onOpen={onOpen} />
        </div>
      )}
    </section>
  );
}

type Tone = 'now' | 'ok' | 'warn' | 'bad' | 'wait' | 'idle';
function toneOf(job: Job): Tone {
  if (isBuilding(job)) return 'now';
  if (startRefusal(job)) return 'bad';
  const group = statGroup(job.status);
  if (group === 'converged') return 'ok';
  if (group === 'queued') return 'wait';
  if (group === 'stopped' || job.status === 'draft') return 'idle';
  return job.status === 'failed' || job.status === 'aborted' ? 'bad' : 'warn';
}

/** The card's one status chip: the same words as the tabs above the cards. */
function chipText(job: Job) {
  // Waiting for another computer's build of the same store (D2): it has not started yet.
  if (isBuilding(job)) return storeWaitLine(job.status_detail) ? 'Waiting' : 'Building';
  if (startRefusal(job)) return 'Needs you';
  const group = statGroup(job.status);
  if (group === 'queued') return job.status === 'paused' ? 'Paused' : 'Waiting';
  return GROUPS.find((entry) => entry.id === group)?.label ?? 'Needs you';
}

/** Progress of a running build (its card polls GET /jobs/:id/progress). `waiting`: it waits on
 *  something, so no time left is shown (the build page says "Waiting" then too). */
export interface Live { total: number | null; done: number; leftMs: number | null; waiting: boolean }

/** The card's one line and its thin bar (0–1, or null for no bar). `goal`: the goal marker on a match bar. */
export function cardLine(job: Job, live: Live | null): { text: string; time?: string; bar: number | null; goal?: number } {
  const meta = STATUS_META[job.status] ?? { label: job.status, tone: 'secondary' as const };
  const score = job.last_score; const goal = job.score_threshold;
  if (isBuilding(job)) {
    if (job.status === 'qa_running') {
      const check = job.checkProgress;
      return { text: checkStageText(check) ?? 'Checking against your website', bar: check && check.total > 0 ? Math.min(1, check.done / check.total) : null };
    }
    if (job.status === 'fixing') return { text: `Fixing differences${job.iteration > 0 ? ` · round ${job.iteration}` : ''}`, bar: null };
    // Another computer builds this store with the same account (D2): it starts by itself after that one.
    const wait = storeWaitLine(job.status_detail);
    if (wait) return { text: wait, bar: null };
    const total = live?.total ?? null;
    if (!total) return { text: 'Getting ready', bar: 0 };
    const done = Math.min(live!.done, total);
    // "12 of 34 pages", never "page 13 of 34": two or more pages are often built at once.
    if (done >= total) return { text: total === 1 ? 'The page is built' : `All ${total} pages built`, bar: 1 };
    const time = live!.leftMs != null && live!.leftMs > 0 && !live!.waiting ? `about ${formatDuration(Math.max(live!.leftMs, 60_000)).replace(/ h 0 min$/, ' h')} left` : undefined;
    return { text: `${done} of ${total} ${total === 1 ? 'page' : 'pages'}`, time, bar: done / total };
  }
  const refused = startRefusal(job);
  if (refused) return { text: friendlyError(refused.reason), bar: null };
  const group = statGroup(job.status);
  // A bar only where the line says what it shows: pages built, or the match of a finished build.
  if (group === 'converged') return score != null ? { text: `${pct(score)} match · ${score >= goal ? 'goal met' : `goal ${pct(goal)}`}`, bar: score, goal } : { text: 'Not checked yet', bar: null };
  if (group === 'stopped') return { text: meta.label, bar: null };
  if (group === 'queued') return { text: job.status === 'paused' ? plainDetail(job.status_detail) || meta.label : meta.label, bar: null };
  // Needs you: the one-line reason. Raw AI report text ("# BLOCKED …") never shows on a card
  // (2026-12-13): a short plain line instead.
  const detail = plainDetail(job.status_detail);
  if (/^\s*#+\s*BLOCKED\b/i.test(job.status_detail ?? '')) return { text: job.needs_store_password ? 'Stopped: needs your store password' : 'Stopped: needs your attention', bar: null };
  return { text: friendlyError(detail) || (job.status === 'draft' ? 'Not started yet' : meta.label), bar: null };
}

/** The website's home page. Until it loads (or when there is none), the build's first letter. */
function Picture({ job, running }: { job: Job; running: boolean }) {
  const [state, setState] = useState<'loading' | 'in' | 'none'>('loading');
  return (
    <div className="cs-pic" data-state={state}>
      <span className="cs-pic__mark" aria-hidden>{job.name.trim().charAt(0) || '?'}</span>
      {state !== 'none' && (
        <img src={api.thumbUrl(job.id)} alt="" loading="lazy" decoding="async" draggable={false}
          onLoad={() => setState('in')} onError={() => setState('none')} />
      )}
      {running && <i className="cs-pic__scan" aria-hidden />}
    </div>
  );
}

/** A build's card (owner 2026-12-13: "a card should be simple with minimal info, only the important
 *  things; a user can easily go to the card and see the details"): the picture, the name, one status
 *  chip, one line and one thin bar. The steps, the source address, the page cells, credits and time
 *  so far are on the build page. */
function CardView({ job, index, onOpen, menuItems, leaving, live }: { job: Job; index: number; onOpen: () => void; menuItems: MenuItems; leaving: boolean; live: Live | null }) {
  const running = isBuilding(job);
  const line = cardLine(job, live);
  const tone = toneOf(job);
  const card = useRef<HTMLElement>(null);
  // On hover the picture scrolls down the page: as far as the picture goes, at most 72% of it.
  const setPan = () => {
    const box = card.current?.querySelector<HTMLElement>('.cs-pic');
    const img = box?.querySelector('img');
    if (box && img && img.complete) box.style.setProperty('--pan', `${-Math.max(0, img.clientHeight - box.clientHeight) * 0.72}px`);
  };
  return (
    <article ref={card} className={`cs-card${leaving ? ' is-leaving' : ''}`} data-job={job.id} data-tone={tone} style={style({ '--i': Math.min(index, 12) })}
      role="link" tabIndex={0} aria-label={`Open ${job.name}`} onMouseEnter={setPan}
      onClick={onOpen} onKeyDown={(event) => { if (event.key === 'Enter' && event.target === event.currentTarget) { event.preventDefault(); onOpen(); } }}>
      <div className="cs-card__pic">
        <Picture job={job} running={running} />
      </div>
      <div className="cs-card__body">
        {/* Over the picture on a card; in the row in the Rows view. */}
        <span className="cs-chip cs-card__chip" data-tone={tone}><i aria-hidden />{chipText(job)}</span>
        <div className="cs-title">
          <div><h3 title={job.name}>{job.name}</h3></div>
          <div className="cs-card__menu" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
            <DropdownMenu trigger={<MoreHorizontal className="size-4.5" />} label={`Actions for ${job.name}`} items={menuItems} />
          </div>
        </div>
        <p className="cs-card__line" title={[line.text, line.time].filter(Boolean).join(' · ')}>
          <span>{line.text}</span>
          {line.time && <span className="cs-card__time">{line.time}</span>}
        </p>
        {line.bar != null && (
          <div className={`cs-meter${running ? ' is-live' : line.goal != null && line.bar >= line.goal ? ' is-met' : ''}`} role="progressbar" aria-label={running ? 'Pages built' : 'Match with your website'}
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(line.bar * 100)}>
            <i style={{ width: `${Math.min(100, line.bar * 100)}%` }} />
            {line.goal != null && <u style={{ left: `${line.goal * 100}%` }} />}
          </div>
        )}
      </div>
    </article>
  );
}

/** A running build's card: asks for its progress every 3 s (pages built, the time left). The time
 *  left is the build page's smoothed one (panelModel.buildEta), so both screens say the same. */
function LiveCard(props: { job: Job; index: number; onOpen: () => void; menuItems: MenuItems; leaving: boolean }) {
  const { data: fetched } = usePoll(() => api.progress(props.job.id), 3000, [props.job.id]);
  const data = useMemo(() => rememberProgress(props.job.id, fetched), [props.job.id, fetched]);
  const counts = useMemo(() => (data ? progressCounts(data) : null), [data]);
  const leftMs = useMemo(() => buildEta(props.job.id, fetched, true), [props.job.id, fetched]);
  const live: Live = {
    total: counts?.pagesTotal ?? null,
    done: counts?.pagesDone ?? 0,
    leftMs,
    waiting: Boolean(data?.live && data.live.state !== 'working'),
  };
  return <CardView {...props} live={live} />;
}

const VIEW_KEY = 'manasites-builds-view';
type View = 'cards' | 'rows';
const savedView = (): View => { try { return localStorage.getItem(VIEW_KEY) === 'rows' ? 'rows' : 'cards'; } catch { return 'cards'; } };

export function BuildCards({ jobs, counts, filter, onFilter, query, onQuery, onOpen, menuFor, leaving }: {
  jobs: Job[]; counts: HomeCounts; filter: StatGroup | null; onFilter: (next: StatGroup | null) => void;
  query: string; onQuery: (next: string) => void; onOpen: (id: string) => void; menuFor: (job: Job) => MenuItems; leaving: Set<string>;
}) {
  const [view, setView] = useState<View>(savedView);
  const pick = (next: View) => { setView(next); try { localStorage.setItem(VIEW_KEY, next); } catch { /* private window */ } };
  const words = query.trim().toLowerCase();
  const shown = jobs.filter((job) => (!filter || statGroup(job.status) === filter)
    && (!words || `${job.name} ${siteOf(job)}`.toLowerCase().includes(words)));
  // The tabs' sliding background follows the selected tab.
  const tabs = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  useEffect(() => {
    const place = () => {
      const on = tabs.current?.querySelector<HTMLElement>('button[aria-pressed="true"]');
      if (on) setPill({ left: on.offsetLeft, width: on.offsetWidth });
    };
    place();
    const late = window.setTimeout(place, 400); // after the web fonts
    window.addEventListener('resize', place);
    return () => { window.clearTimeout(late); window.removeEventListener('resize', place); };
  }, [filter, counts.attention, counts.running, counts.queued, counts.converged, counts.stopped, jobs.length]);
  const tab = (id: StatGroup | null, label: string, count: number) => (
    <button key={id ?? 'all'} type="button" aria-pressed={filter === id} onClick={() => onFilter(id)}>{label}<small>{count}</small></button>
  );
  return (
    <>
      <div className="cs-bar">
        <h2>All builds</h2>
        <div className="cs-tabs" role="group" aria-label="Show builds" ref={tabs}>
          {pill && <span className="cs-tabs__pill" style={{ left: pill.left, width: pill.width }} aria-hidden />}
          {tab(null, 'All', jobs.length)}
          {shownGroups(counts, filter).map((group) => tab(group.id, group.label, counts[group.id]))}
        </div>
        <label className="cs-search"><Search aria-hidden /><input type="search" value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Search builds" aria-label="Search builds" /></label>
        <div className="cs-view" role="group" aria-label="View">
          <button type="button" aria-pressed={view === 'cards'} onClick={() => pick('cards')} aria-label="Cards" title="Cards"><LayoutGrid aria-hidden /></button>
          <button type="button" aria-pressed={view === 'rows'} onClick={() => pick('rows')} aria-label="Rows" title="Rows"><List aria-hidden /></button>
        </div>
      </div>
      <div className={`cs-grid${view === 'rows' ? ' is-rows' : ''}`}>
        {shown.map((job, index) => {
          const props = { job, index, onOpen: () => onOpen(job.id), menuItems: menuFor(job), leaving: leaving.has(job.id) };
          return isBuilding(job) ? <LiveCard key={job.id} {...props} /> : <CardView key={job.id} {...props} live={null} />;
        })}
      </div>
      {!shown.length && <p className="cl-empty">{words ? `No build matches “${query.trim()}”.` : 'No builds here right now.'}</p>}
    </>
  );
}

export function BuildsHomeSkeleton() {
  return (
    <div className="cl-home" aria-busy="true">
      <div className="cs-skel" style={{ height: 230, borderRadius: 14 }} />
      <div className="cs-grid">{[0, 1, 2].map((index) => <div key={index} className="cs-skel" style={{ height: 360, borderRadius: 14 }} />)}</div>
    </div>
  );
}

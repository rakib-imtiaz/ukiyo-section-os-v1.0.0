// The web app's Builds home, v2 (owner OK'd `_deliverables/redesign/html/home-v2.html` and said
// "port and deploy" on 2026-12-07, after "why all the things are so plain?? … why the cards doesn't
// have site image"). The clean look (ink/white, onyx/lime) plus:
// - a headline that says what needs the owner, its words rising in;
// - a "Your builds" board: a status bar, counts that count up and filter, and every checked build as a
//   dot on a match line with the goal;
// - every build as a card with its website's home page picture (server/factory/thumbs.ts). On hover the
//   picture scrolls down the page. A running build shows a scan line and one cell per page;
// - Cards or Rows (kept in this browser).
// Dashboard.tsx keeps the actions and the dialogs. Styles: src/hosted/clean.css ("Builds home v2").
// All motion shows real data and stops with "reduce motion".
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CountUp } from './countUp';
import { BuildRoute } from './BuildRoute';
import { Clock3, Coins, LayoutGrid, List, MoreHorizontal, Plus, Search, Store } from 'lucide-react';
import { isHosted, money } from '../hosted/mode';
import { api, usePoll } from './api';
import { HeroWaves } from './HeroWaves';
import { DropdownMenu } from './ui';
import { estimateLeftMs, progressCounts, startRefusal } from './panelModel';
import { STATUS_META, formatDuration, isBuilding, isDownloadJob, plainDetail, runDurationMs, statGroup, type Job, type StatGroup } from './types';

export type HomeCounts = Record<StatGroup, number>;
type MenuItems = React.ComponentProps<typeof DropdownMenu>['items'];

const pct = (value: number) => `${Math.round(value * 100)}%`;
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
/** The website a build copies: its upload's label, or the link without "https://". */
export const siteOf = (job: Job) => job.referenceLabel ?? job.react_url.replace(/^https?:\/\//, '').replace(/\/$/, '');
/** Where the theme goes. A download build's store is a Manasites build store: never show it. */
const targetOf = (job: Job) => (isDownloadJob(job) ? 'theme zip' : job.store_url.replace(/^https?:\/\//, '').replace(/\/$/, ''));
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

/** Under the buttons: each running build and the step it is on now. The step text slides in when it
 *  changes; a light runs along the line while the build works. Real data only (the job list). */
function LiveStrip({ jobs, onOpen }: { jobs: Job[]; onOpen: (id: string) => void }) {
  const running = jobs.filter(isBuilding).slice(0, 3);
  if (!running.length) return null;
  return (
    <ul className="cs-live cs-rise" style={style({ '--i': 7 })} aria-label="Building now">
      {running.map((job) => {
        const step = plainDetail(job.status_detail).split(' · ')[0] || 'Working';
        return (
          <li key={job.id}>
            <button type="button" onClick={() => onOpen(job.id)}>
              <i className="cs-live__dot" aria-hidden />
              <b>{job.name}</b>
              <span key={step} className="cs-live__step">{step}</span>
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
          <a className="cl-btn cl-btn--quiet" href={isHosted() ? '#store' : '#settings'}><Store aria-hidden /> Connect a store</a>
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

/** Where the build is: the same words the build cards used. */
function roundText(job: Job) {
  if (job.status === 'converged') return 'Finished';
  if (['canceled', 'failed', 'aborted'].includes(job.status)) return 'Stopped';
  if (['paused', 'blocked'].includes(job.status)) return 'Paused';
  if (job.status === 'draft') return 'Not started';
  return job.iteration > 0 && job.auto_qa ? `Round ${job.iteration} of ${job.max_iterations}` : 'First build';
}

interface Live { total: number | null; done: number; step: string; leftMs: number | null }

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

function CardView({ job, index, onOpen, menuItems, leaving, live }: { job: Job; index: number; onOpen: () => void; menuItems: MenuItems; leaving: boolean; live: Live | null }) {
  const meta = STATUS_META[job.status] ?? { label: job.status, tone: 'secondary' as const };
  const running = isBuilding(job);
  const note = job.status_detail ? plainDetail(job.status_detail.replace(/^Could not start: /, '')) : `${siteOf(job)} → ${targetOf(job)}`;
  const score = job.last_score; const goal = job.score_threshold;
  const met = score != null && score >= goal;
  const rounds = job.score_history.length;
  const total = live?.total ?? null;
  const done = live ? Math.min(live.done, total ?? Infinity) : 0;
  const allBuilt = total != null && total > 0 && done >= total;
  const cells = running && total && total <= 60 ? Array.from({ length: total }, (_, cell) => (cell < done ? 'is-done' : cell === done ? 'is-now' : '')) : null;
  const refused = startRefusal(job);
  const statusText = running && total ? (allBuilt ? `Building · all ${total} pages built` : `Building · page ${done + 1} of ${total}`) : refused ? 'Couldn’t start' : meta.label;
  const card = useRef<HTMLElement>(null);
  // On hover the picture scrolls down the page: as far as the picture goes, at most 72% of it.
  const setPan = () => {
    const box = card.current?.querySelector<HTMLElement>('.cs-pic');
    const img = box?.querySelector('img');
    if (box && img && img.complete) box.style.setProperty('--pan', `${-Math.max(0, img.clientHeight - box.clientHeight) * 0.72}px`);
  };
  return (
    <article ref={card} className={`cs-card${leaving ? ' is-leaving' : ''}`} data-job={job.id} data-tone={toneOf(job)} style={style({ '--i': Math.min(index, 12) })}
      role="link" tabIndex={0} aria-label={`Open ${job.name}`} onMouseEnter={setPan}
      onClick={onOpen} onKeyDown={(event) => { if (event.key === 'Enter' && event.target === event.currentTarget) { event.preventDefault(); onOpen(); } }}>
      <div className="cs-card__pic">
        <Picture job={job} running={running} />
        <div className="cs-chips">
          <span className="cs-chip" data-tone={toneOf(job)}><i aria-hidden />{statusText}</span>
          {met && <span className="cs-chip is-goal">Goal met</span>}
        </div>
      </div>
      <div className="cs-card__body">
        <div className="cs-title">
          <div><h3 title={job.name}>{job.name}</h3><p title={siteOf(job)}>{siteOf(job)}</p></div>
          <div className="cs-card__menu" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
            <DropdownMenu trigger={<MoreHorizontal className="size-4.5" />} label={`Actions for ${job.name}`} items={menuItems} />
          </div>
        </div>
        <p className="cs-note" title={note}>{running && live ? <><b>{live.step}</b> · {note}</> : note}</p>
        {cells ? (
          <div className="cs-match is-live" aria-label={`${done} of ${total} pages built`}>
            <b>{done}/{total}</b>
            <div className="cs-cells">{cells.map((state, cell) => <i key={cell} className={state} />)}</div>
          </div>
        ) : score != null ? (
          <div className="cs-match" title={`Match ${pct(score)} · goal ${pct(goal)}`}>
            <b>{pct(score)}</b>
            <div className={`cs-meter${met ? ' is-met' : ''}`}><i style={{ width: `${Math.min(100, score * 100)}%` }} /><u style={{ left: `${goal * 100}%` }} /></div>
          </div>
        ) : (
          <div className="cs-match is-none"><span>{running ? 'Checked after the build' : 'Not checked yet'} · goal {pct(goal)}</span></div>
        )}
        <div className="cs-foot">
          {/* Credits are the web app's: a desktop build runs on the owner's own AI engine plan. */}
          {(job.cost || isHosted()) && <span title={job.cost ? `Credits this build has used, of its ${money(job.cost.budgetUsd)} budget` : undefined}><Coins aria-hidden /><b>{job.cost ? money(job.cost.creditsUsd) : '—'}</b></span>}
          <span><Clock3 aria-hidden />{running ? (live?.leftMs != null ? `about ${formatDuration(live.leftMs)} left` : `${formatDuration(runDurationMs(job))} so far`) : job.started_at ? `${formatDuration(runDurationMs(job))} run` : 'not run yet'}</span>
          <span className="cs-foot__end">{roundText(job)}{rounds ? ` · ${plural(rounds, 'check', 'checks')}` : ''}</span>
        </div>
      </div>
    </article>
  );
}

/** A running build's card: asks for its progress every 3 s (page cells, the step, the time left). */
function LiveCard(props: { job: Job; index: number; onOpen: () => void; menuItems: MenuItems; leaving: boolean }) {
  const { data } = usePoll(() => api.progress(props.job.id), 3000, [props.job.id]);
  const counts = useMemo(() => (data ? progressCounts(data) : null), [data]);
  const live: Live = {
    total: counts?.pagesTotal ?? null,
    done: counts?.pagesDone ?? 0,
    step: data?.step?.label ?? (STATUS_META[props.job.status]?.label ?? 'Working'),
    leftMs: data && counts ? estimateLeftMs(data, counts) : null,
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

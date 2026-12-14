// The build map: a quiet console view of a build (header, stage rail, a texture map of the pages and
// their sections, counters, what is at work, and the differences after a check). It only draws the
// view model from buildMap.ts. Motion is CSS only (transform / opacity, steps() for the glyph
// spinners); prefers-reduced-motion and a resting build keep everything still.
import { memo, useEffect, useState, type ReactNode } from 'react';
import { clock, type BuildMapView, type DiffRow, type DiffState, type FilesRegion, type MapStage, type PageRegion, type TaskRow } from './buildMap';
import './build-map.css';

const STAGE_WORD: Record<MapStage['state'], string> = { done: 'done', active: 'working on it', pending: 'to do', failed: 'will try again', skipped: 'skipped' };
const DIFF_WORD: Record<DiffState, string> = { found: 'found', fixing: 'being fixed now', tried: 'a fix was tried, still different', fixed: 'fixed' };
const DIFF_GLYPH: Record<Exclude<DiffState, 'fixing'>, string> = { found: '□', tried: '◩', fixed: '■' };

/** Milliseconds since `since`, updated every second while `on` (the timers tick between polls). */
function useTicker(on: boolean, since: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return undefined;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [on, since]);
  return on ? Math.max(0, now - since) : 0;
}

/** The Manasites mark, small: four corner brackets and the alignment point. It breathes while the build works. */
function Mark() {
  return (
    <svg className="bm-mark" viewBox="0 0 24 24" aria-hidden focusable="false">
      <g className="bm-mark__corners" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square">
        <path d="M2.5 7.5v-5h5M16.5 2.5h5v5M21.5 16.5v5h-5M7.5 21.5h-5v-5" />
      </g>
      <g fill="none" stroke="currentColor" strokeWidth="1.2" opacity=".75">
        <rect x="6.6" y="8.6" width="8.4" height="6.4" />
        <rect x="9" y="7" width="8.4" height="6.4" />
      </g>
      <rect className="bm-mark__point" x="10.9" y="9.9" width="2.4" height="2.4" />
    </svg>
  );
}

/** A small spinner: four frames of a square turning, stepped (no smooth motion). */
function Spin() {
  return <span className="bm-spin" aria-hidden><span><i>◰</i><i>◳</i><i>◲</i><i>◱</i></span></span>;
}

const Region = memo(function Region({ region }: { region: PageRegion }) {
  return (
    <div className={`bm-region is-${region.state}${region.narrowHidden ? ' bm-wide-only' : ''}`} title={region.title}>
      <div className="bm-region__head">
        <span className="bm-region__name">{region.label}</span>
        <i className="bm-rule" />
        <span className="bm-region__count">{region.count}</span>
      </div>
      <div className="bm-rows">
        {region.rows.map((row) => (
          <div key={row.key} className={`bm-row is-${row.state}`}>
            <span className="bm-row__glyphs">{row.glyphs}</span>
            {row.label && <b className="bm-row__label">{row.label}</b>}
            {row.spark && <span className="bm-head-track"><i className="bm-cursor" /></span>}
            {row.flash != null && <i key={row.flash} className="bm-flash" />}
          </div>
        ))}
      </div>
      {(region.diffs.length > 0 || region.note) && (
        <div className="bm-region__foot">
          {region.diffs.map((label) => <b key={label} className="bm-tag">{label}</b>)}
          {region.moreDiffs > 0 && <span className="bm-tag bm-tag--more">+{region.moreDiffs}</span>}
          {region.note && <span className="bm-region__note">{region.note}</span>}
        </div>
      )}
    </div>
  );
});

const Files = memo(function Files({ files }: { files: FilesRegion }) {
  return (
    <div className="bm-region bm-region--files" title="Theme files by folder: one dot per file">
      <div className="bm-region__head">
        <span className="bm-region__name">{files.label}</span>
        <i className="bm-rule" />
        <span className="bm-region__count">{files.total}</span>
      </div>
      <div className="bm-rows">
        {files.rows.map((row) => (
          <div key={row.dir} className="bm-frow">
            <span className="bm-frow__dir">{row.dir}</span>
            <span className="bm-frow__glyphs"><span className="is-lit">{row.glyphs.slice(0, row.lit)}</span><span className="is-dim">{row.glyphs.slice(row.lit)}</span></span>
            <span className="bm-frow__n">{row.count}</span>
            {row.flash != null && <i key={row.flash} className="bm-flash" />}
          </div>
        ))}
      </div>
    </div>
  );
});

const MapGrid = memo(function MapGrid({ view }: { view: BuildMapView }) {
  const empty = view.regions.length === 0;
  return (
    <div className="bm-map" role="img" aria-label={view.summary}>
      <div className="bm-map__grid" aria-hidden>
        {empty && (
          <div className="bm-region bm-region--empty">
            <div className="bm-region__head"><span className="bm-region__name">pages</span><i className="bm-rule" /></div>
            <p className="bm-empty">{view.stages.find((stage) => stage.id === 'plan')?.state === 'active' ? 'Planning the pages…' : 'The pages appear here once they are planned.'}</p>
          </div>
        )}
        {view.regions.map((region) => <Region key={region.key} region={region} />)}
        {view.files && <Files files={view.files} />}
        {view.morePages.wide > 0 && <p className="bm-more bm-wide-only">and {view.morePages.wide} more page{view.morePages.wide === 1 ? '' : 's'}</p>}
        {view.morePages.narrow > 0 && <p className="bm-more bm-narrow-only">and {view.morePages.narrow} more page{view.morePages.narrow === 1 ? '' : 's'}</p>}
      </div>
    </div>
  );
});

function TaskLine({ task, offset }: { task: TaskRow; offset: number }) {
  return (
    <li className="bm-task">
      <Spin />
      <span className="bm-task__kind">{task.kind === 'helper' ? 'Helper' : 'Job'}</span>
      <b className="bm-task__label" title={task.label}>{task.label}</b>
      <i className="bm-task__leader" aria-hidden />
      {task.lastLine ? <span className="bm-task__last" title={task.lastLine}>{task.lastLine}</span> : <span className="bm-task__last" />}
      <span className="bm-task__time" title={task.kind === 'helper' ? 'An AI helper working on part of the build' : 'A background job (a check, an import, a script)'}>{clock(task.ms + offset)}</span>
    </li>
  );
}

function DiffLine({ row }: { row: DiffRow }) {
  return (
    <li className={`bm-diff is-${row.state}`}>
      <b className="bm-diff__label">{row.label}</b>
      {row.state === 'fixing' ? <Spin /> : <span className="bm-diff__glyph" aria-hidden>{DIFF_GLYPH[row.state]}</span>}
      <span className="sr-only">{DIFF_WORD[row.state]}:</span>
      <span className="bm-diff__page">{row.page}</span>
      <span className="bm-diff__text" title={row.text}>{row.text}</span>
    </li>
  );
}

/** The hidden rows: open ones are in the "Still different" tab; fixed ones are not listed there. */
function moreLine(more: number, moreOpen: number): string {
  if (moreOpen === more) return `and ${more} more in “Still different”`;
  if (moreOpen === 0) return `and ${more} more fixed`;
  return `and ${more} more: ${moreOpen} in “Still different”, ${more - moreOpen} fixed`;
}

/** The glyphs the list uses, and only those. */
function Legend({ rows }: { rows: DiffRow[] }) {
  const has = (state: DiffState) => rows.some((row) => row.state === state);
  return (
    <span className="bm-legend">
      {has('found') && <span>□ found</span>}
      {has('fixing') && <span className="is-fixing">◰ being fixed</span>}
      {has('tried') && <span>◩ fix tried</span>}
      {has('fixed') && <span className="is-fixed">■ fixed</span>}
    </span>
  );
}

export function BuildMap({ view, fetchedAt, frozen = false, countersEnd = null }: {
  view: BuildMapView;
  /** Drawn at the end of the counters line: the build's speed chip (desktop, SpeedChip.tsx). */
  countersEnd?: ReactNode;
  /** When the data was read (client clock): running timers add the time since then. */
  fetchedAt: number;
  /** Screenshots: timers stand still. */
  frozen?: boolean;
}) {
  const ticking = !frozen && (Boolean(view.timer?.ticking) || view.stages.some((stage) => stage.ticking) || Boolean(view.tasks?.working));
  const offset = useTicker(ticking, fetchedAt);
  const [allTasks, setAllTasks] = useState(false);
  const fixing = view.live && view.status.word === 'Fixing';

  return (
    <section className={`bm${view.live ? ' is-live' : ' is-rest'}${view.scanning ? ' is-scanning' : ''}${fixing ? ' is-fixing' : ''}`} aria-label="Build map">
      <header className="bm-head">
        <Mark />
        <span className="bm-brand">manasites</span>
        <span className="bm-sep" aria-hidden>·</span>
        <b className="bm-title" title={view.title}>{view.title}</b>
        <span className="bm-sep" aria-hidden>·</span>
        <span className="bm-target">{view.target}</span>
        <span className="bm-head__end">
          <span className="bm-status" data-tone={view.status.tone}>{view.status.word}</span>
          {view.timer && (
            <span className="bm-timer" title={view.timer.label === 'so far' ? 'Time this run has taken so far. Rebuild starts the clock again.' : 'How long the last run took'}>
              {clock(view.timer.ms + (view.timer.ticking ? offset : 0))}<small>{view.timer.label}</small>
            </span>
          )}
        </span>
      </header>
      <p className="bm-line" aria-live="polite">{view.line}</p>
      <div className="bm-bar" aria-hidden><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, view.share))})` }} /></div>

      <ol className="bm-rail">
        {view.stages.map((stage) => (
          <li key={stage.id} className={`bm-stage is-${stage.state}`} title={stage.hint}>
            <span className="bm-stage__top">
              <span className="bm-dot" aria-hidden />
              <span className="bm-stage__label">{stage.label}</span>
              {stage.count && <span className="bm-stage__count">{stage.count}</span>}
              <span className="sr-only">: {STAGE_WORD[stage.state]}</span>
            </span>
            <span className="bm-stage__time">{stage.ms != null ? clock(stage.ms + (stage.ticking ? offset : 0)) : ''}</span>
          </li>
        ))}
      </ol>

      <MapGrid view={view} />

      <div className={`bm-counters-row${countersEnd ? ' has-end' : ''}`}>
        <p className="bm-counters">
          {view.counters.map((counter, index) => (
            <span key={counter.id} className="bm-counter" title={counter.title}>
              {index > 0 && <i aria-hidden>·</i>}
              <b>{counter.value}</b>{counter.label && ` ${counter.label}`}
            </span>
          ))}
        </p>
        {countersEnd}
      </div>
      {view.funnel && (
        <p className="bm-funnel">
          <span><b>{view.funnel.found}</b> differences found</span><i aria-hidden>›</i>
          <span><b>{view.funnel.fixRounds}</b> fix round{view.funnel.fixRounds === 1 ? '' : 's'}</span><i aria-hidden>›</i>
          <span className="is-fixed"><b>{view.funnel.fixed}</b> fixed</span><i aria-hidden>·</i>
          <span className={view.funnel.open ? 'is-open' : ''}><b>{view.funnel.open}</b> still open</span>
        </p>
      )}

      {(view.tasks || view.differences) && (
        <div className="bm-lists">
          {view.tasks && (
            <div className="bm-list">
              <p className="bm-list__head"><b>At work</b><span>{view.tasks.working} at work{view.tasks.done != null ? ` · ${view.tasks.done} finished` : ''}</span></p>
              {view.tasks.working > 0 && (
                <ul className="bm-tasks">
                  {view.tasks.rows.map((task) => <TaskLine key={task.id} task={task} offset={offset} />)}
                  {allTasks && view.tasks.more.map((task) => <TaskLine key={task.id} task={task} offset={offset} />)}
                </ul>
              )}
              {view.tasks.more.length > 0 && (
                <button type="button" className="bm-morebtn" aria-expanded={allTasks} onClick={() => setAllTasks((value) => !value)}>
                  {allTasks ? 'Show fewer' : `and ${view.tasks.more.length} more`}
                </button>
              )}
            </div>
          )}
          {view.differences && (
            <div className="bm-list">
              <p className="bm-list__head"><b>Differences</b><Legend rows={view.differences.rows} /></p>
              <ul className="bm-diffs">
                {view.differences.rows.map((row) => <DiffLine key={row.id} row={row} />)}
              </ul>
              {view.differences.more > 0 && <p className="bm-more-line">{moreLine(view.differences.more, view.differences.moreOpen)}</p>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

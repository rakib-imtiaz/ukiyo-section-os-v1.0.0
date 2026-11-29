// The build detail's Compare workspace (Matchmark design 04): pages with their scores, the compare
// area in a carbon frame, and the differences for the chosen page.
// Three ways to look, all in the browser over the pictures the check already took
// (qa/screenshots/factory/<round>/<page>/{react,shopify}-{desktop,mobile}.png):
//   Side by side — your website next to the draft theme (on a phone: one at a time).
//   Overlay      — the draft over the original, with an opacity slider and a split you can drag.
//   Differences  — the check's own differences for the page, numbered. Where the report says where a
//                  section sits (a missing section's band on the original), a yellow box marks it;
//                  everything else stays in the list. Never a pixel heat map: the score is sections
//                  present 50% + text match 30% + interactions 20% (match.ts).
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { Crosshair, ImageOff, Monitor, Smartphone } from 'lucide-react';
import { api, usePoll } from './api';
import { issueKindMeta } from './types';
import { differencesFor, pageScores, percent, reportRounds, routeOfSlug, slugOfRoute, type Difference, type InteractionsFile, type PageScore, type SectionsFile } from './match';
import { Skeleton } from './ui';
import { useReducedMotion } from './fx';

type Mode = 'side' | 'overlay' | 'diff';
type Viewport = 'desktop' | 'mobile';
/** The check's capture widths (templates/factory/qa/section-compare.mjs VIEWPORTS). */
const WIDTH: Record<Viewport, number> = { desktop: 1440, mobile: 375 };

interface Shot { round: number; slug: string; side: 'react' | 'shopify'; viewport: Viewport; name: string }
function parseShot(name: string): Shot | null {
  const match = /^factory\/(\d+)\/(.+)\/(react|shopify)-(desktop|mobile)\.(?:png|jpe?g|webp)$/i.exec(name);
  return match ? { round: Number(match[1]), slug: match[2], side: match[3].toLowerCase() as Shot['side'], viewport: match[4].toLowerCase() as Viewport, name } : null;
}
const host = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/+$/, '');
const pageName = (route: string) => (route === '/' ? 'Home' : route.replace(/^\//, '').replace(/\.html?$/, '').replace(/[-_/]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase()));

function useNarrow(query = '(max-width: 720px)') {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const onChange = () => setNarrow(list.matches);
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, [query]);
  return narrow;
}

export function CompareView({ jobId, reports, threshold, reactUrl, focus }: {
  jobId: string; reports: string[]; threshold: number; reactUrl: string;
  /** "Show me" from What's still different: open this page with this difference picked. */
  focus?: { route: string; issueId: string; nonce: number } | null;
}) {
  const { data: shotData, loading } = usePoll(() => api.listScreenshots(jobId), 15000, [jobId]);
  const shots = useMemo(() => (shotData?.screenshots ?? []).map(parseShot).filter((shot): shot is Shot => shot != null), [shotData]);
  const rounds = useMemo(() => [...new Set([...reportRounds(reports), ...shots.map((shot) => shot.round)])].sort((a, b) => a - b), [reports, shots]);
  const [pickedRound, setPickedRound] = useState<number | null>(null);
  const round = pickedRound != null && rounds.includes(pickedRound) ? pickedRound : rounds[rounds.length - 1];

  const [files, setFiles] = useState<{ round: number; sections: SectionsFile | null; interactions: InteractionsFile | null } | null>(null);
  useEffect(() => {
    if (round == null) return;
    let alive = true;
    void Promise.all([
      api.reportJson<SectionsFile>(jobId, `factory/sections-${round}.json`).catch(() => null),
      api.reportJson<InteractionsFile>(jobId, `factory/interactions-${round}.json`).catch(() => null),
    ]).then(([sections, interactions]) => { if (alive) setFiles({ round, sections, interactions }); });
    return () => { alive = false; };
  }, [jobId, round]);
  const current = files && files.round === round ? files : null;

  // Pages: every page the report scored, plus any page that only has pictures.
  const pages = useMemo<PageScore[]>(() => {
    const scored = current ? pageScores(current.sections, current.interactions) : [];
    const known = new Set(scored.map((page) => slugOfRoute(page.route)));
    const extra = [...new Set(shots.filter((shot) => shot.round === round).map((shot) => shot.slug))].filter((slug) => !known.has(slug))
      .map((slug) => ({ route: routeOfSlug(slug), score: null, subscores: { presence: null, text: null, interaction: null }, status: 'pictures', issues: 0 }));
    return [...scored, ...extra];
  }, [current, shots, round]);
  const [pickedRoute, setPickedRoute] = useState<string | null>(null);
  const withShots = (route: string) => shots.some((shot) => shot.round === round && shot.slug === slugOfRoute(route));
  const route = pickedRoute && pages.some((page) => page.route === pickedRoute) ? pickedRoute : (pages.find((page) => withShots(page.route)) ?? pages[0])?.route ?? null;

  const narrow = useNarrow();
  const [mode, setMode] = useState<Mode>('side');
  const [solo, setSolo] = useState<'react' | 'shopify'>('react');
  const [viewport, setViewport] = useState<Viewport>('desktop');
  const [activeDiff, setActiveDiff] = useState<number | null>(null);
  useEffect(() => { setActiveDiff(null); }, [route, round]);
  // Show me: jump to the page, then pick the difference once that page's list is loaded.
  const [wanted, setWanted] = useState<string | null>(null);
  useEffect(() => { if (focus) { setPickedRoute(focus.route); setWanted(focus.issueId); } }, [focus?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const diffs = useMemo(() => (route && current ? differencesFor(route, current.sections, current.interactions) : []), [route, current]);
  useEffect(() => {
    if (!wanted) return;
    const hit = diffs.find((diff) => diff.id === wanted);
    if (!hit) return;
    setActiveDiff(hit.n);
    if (hit.band) setMode('diff');
    setWanted(null);
  }, [wanted, diffs]);
  const shotFor = (side: Shot['side']) => (route ? shots.find((shot) => shot.round === round && shot.slug === slugOfRoute(route) && shot.side === side && shot.viewport === viewport)?.name ?? null : null);
  const original = shotFor('react');
  const draft = shotFor('shopify');

  if (loading && !shotData) return <Skeleton className="h-72 w-full" />;
  if (!rounds.length) return <p className="mm-empty-line">No pictures yet — they are taken during the first check against your website.</p>;

  const marked = viewport === 'desktop' ? diffs.filter((diff) => diff.band) : [];
  const modes: Array<[Mode, string]> = [['side', 'Side by side'], ['overlay', 'Overlay'], ['diff', 'Differences']];

  return (
    <div className="mm-cmp">
      {/* Pages */}
      <section className="mm-cmp__pages" aria-label="Pages">
        <h3 className="mm-cmp__title">Pages</h3>
        {!current && <Skeleton className="h-24 w-full" />}
        <ul role="listbox" aria-label="Page to compare">
          {pages.map((page) => {
            const under = page.score != null && page.score < threshold;
            return (
              <li key={page.route}>
                <button type="button" role="option" aria-selected={page.route === route} className={`mm-page${page.route === route ? ' is-on' : ''}`} onClick={() => setPickedRoute(page.route)}
                  title={page.score == null ? (page.reason ? `Not measured: ${page.reason}` : 'Not measured in this round') : `Sections present ${percent(page.subscores.presence)} · text ${percent(page.subscores.text)} · interactions ${percent(page.subscores.interaction)}`}>
                  <span className={`mm-page__dot${page.score == null ? ' is-none' : under ? ' is-under' : ' is-ok'}`} aria-hidden />
                  <span className="mm-page__name">{pageName(page.route)}{under && <em className="mm-tag mm-tag--mark">needs a look</em>}</span>
                  <span className="mm-page__score">{page.score == null ? '—' : percent(page.score)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {rounds.length > 1 && (
          <label className="mm-cmp__round">
            <span>Round</span>
            <select value={round} onChange={(event) => setPickedRound(Number(event.target.value))}>
              {rounds.map((entry) => <option key={entry} value={entry}>Round {entry}{entry === rounds[rounds.length - 1] ? ' (latest)' : ''}</option>)}
            </select>
          </label>
        )}
        <p className="mm-cmp__how">Page score: sections present 50%, text 30%, interactions 20%.</p>
      </section>

      {/* Compare area: the carbon frame */}
      <section className="mm-cmp__frame" aria-label="Compare">
        <div className="mm-cmp__bar">
          <h3 className="mm-cmp__title mm-cmp__title--dark">Compare</h3>
          <div className="mm-seg" role="radiogroup" aria-label="How to compare">
            {modes.map(([id, label]) => <button key={id} type="button" role="radio" aria-checked={mode === id} onClick={() => setMode(id)}>{label}</button>)}
          </div>
          <div className="mm-seg mm-seg--quiet" role="radiogroup" aria-label="Screen size">
            <button type="button" role="radio" aria-checked={viewport === 'desktop'} onClick={() => setViewport('desktop')}><Monitor aria-hidden /> Desktop 1440</button>
            <button type="button" role="radio" aria-checked={viewport === 'mobile'} onClick={() => setViewport('mobile')}><Smartphone aria-hidden /> Mobile 375</button>
          </div>
        </div>
        {narrow && mode === 'side' && (
          <div className="mm-seg mm-seg--quiet mm-cmp__solo" role="radiogroup" aria-label="Which picture">
            <button type="button" role="radio" aria-checked={solo === 'react'} onClick={() => setSolo('react')}>Original</button>
            <button type="button" role="radio" aria-checked={solo === 'shopify'} onClick={() => setSolo('shopify')}>Draft</button>
          </div>
        )}
        <div key={`${mode}-${viewport}-${route}-${round}`} className={`mm-cmp__stage mm-cmp__stage--${mode} mm-cmp__stage--${viewport}`}>
          {mode === 'side' && <SideBySide jobId={jobId} original={original} draft={draft} originalLabel={`Original (${host(reactUrl)})`} solo={narrow ? solo : null} />}
          {mode === 'overlay' && <Overlay jobId={jobId} original={original} draft={draft} />}
          {mode === 'diff' && <DiffPicture jobId={jobId} original={original} viewport={viewport} marked={marked} active={activeDiff} total={diffs.length} onPick={setActiveDiff} />}
        </div>
      </section>

      {/* Differences for this page */}
      <section className="mm-cmp__diffs" aria-label="Differences">
        <h3 className="mm-cmp__title">Differences <span className="mm-mono">({diffs.length})</span></h3>
        {!current ? <Skeleton className="h-24 w-full" /> : diffs.length === 0 ? (
          <p className="mm-empty-line">{route ? `No differences on ${pageName(route)} in round ${round}.` : 'Pick a page.'}</p>
        ) : (
          <ol className="mm-diffs">
            {diffs.map((diff) => <DiffRow key={diff.id} diff={diff} route={route ?? '/'} active={activeDiff === diff.n} onPick={() => { setActiveDiff(diff.n); if (diff.band && viewport === 'desktop') setMode('diff'); }} />)}
          </ol>
        )}
        {diffs.length > 0 && <p className="mm-cmp__how">Yellow boxes mark a section only where the check recorded its position. Fix differences (above) works through the whole list.</p>}
      </section>
    </div>
  );
}

function DiffRow({ diff, route, active, onPick }: { diff: Difference; route: string; active: boolean; onPick: () => void }) {
  const meta = issueKindMeta(diff.kind);
  return (
    <li>
      <button type="button" className={`mm-diff${active ? ' is-on' : ''}`} aria-pressed={active} onClick={onPick}>
        <b className="mm-diff__n">{diff.n}</b>
        <span className="mm-diff__body">
          <span className="mm-diff__title">{diff.title}</span>
          <span className="mm-diff__meta">{meta.label} · Page: {pageName(route)}{diff.section ? ` · Section: ${diff.section}` : ''}</span>
        </span>
        {diff.band && <Crosshair className="mm-diff__pos" aria-label="Marked on the picture" />}
      </button>
    </li>
  );
}

function Picture({ jobId, name, label, onSize }: { jobId: string; name: string | null; label: string; onSize?: (size: { w: number; h: number }) => void }) {
  if (!name) return <div className="mm-shot mm-shot--none"><ImageOff aria-hidden /><span>{label}: not captured</span></div>;
  return <img className="mm-shot" src={api.screenshotUrl(jobId, name)} alt={label} draggable={false} onLoad={(event) => onSize?.({ w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight })} />;
}

function SideBySide({ jobId, original, draft, originalLabel, solo }: { jobId: string; original: string | null; draft: string | null; originalLabel: string; solo: 'react' | 'shopify' | null }) {
  // The two pictures scroll together, so the same part of the page stays side by side.
  const left = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);
  const sync = (from: HTMLDivElement | null, to: HTMLDivElement | null) => {
    if (!from || !to) return;
    const ratio = from.scrollTop / Math.max(1, from.scrollHeight - from.clientHeight);
    to.scrollTop = ratio * (to.scrollHeight - to.clientHeight);
  };
  const busy = useRef(false);
  const onScroll = (from: HTMLDivElement | null, to: HTMLDivElement | null) => { if (busy.current) return; busy.current = true; sync(from, to); requestAnimationFrame(() => { busy.current = false; }); };
  return (
    <div className={`mm-side2${solo ? ' is-solo' : ''}`}>
      {(!solo || solo === 'react') && (
        <figure>
          <figcaption>{originalLabel}</figcaption>
          <div ref={left} className="mm-scroll" onScroll={() => onScroll(left.current, right.current)}><Picture jobId={jobId} name={original} label="Your website" /></div>
        </figure>
      )}
      {(!solo || solo === 'shopify') && (
        <figure>
          <figcaption>Shopify draft</figcaption>
          <div ref={right} className="mm-scroll" onScroll={() => onScroll(right.current, left.current)}><Picture jobId={jobId} name={draft} label="Draft theme" /></div>
        </figure>
      )}
    </div>
  );
}

function Overlay({ jobId, original, draft }: { jobId: string; original: string | null; draft: string | null }) {
  const [opacity, setOpacity] = useState(100);
  const [split, setSplit] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  if (!original || !draft) return <SideBySide jobId={jobId} original={original} draft={draft} originalLabel="Original" solo={null} />;
  const fromPointer = (event: ReactPointerEvent) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    setSplit(Math.round(Math.min(100, Math.max(0, ((event.clientX - rect.left) / rect.width) * 100))));
  };
  const onKey = (event: ReactKeyboardEvent) => {
    const step = event.shiftKey ? 10 : 2;
    if (event.key === 'ArrowLeft') { event.preventDefault(); setSplit((value) => Math.max(0, value - step)); }
    if (event.key === 'ArrowRight') { event.preventDefault(); setSplit((value) => Math.min(100, value + step)); }
    if (event.key === 'Home') { event.preventDefault(); setSplit(0); }
    if (event.key === 'End') { event.preventDefault(); setSplit(100); }
  };
  return (
    <div className="mm-overlay">
      <div className="mm-overlay__controls">
        <label><span>Draft opacity</span><input type="range" min={0} max={100} value={opacity} onChange={(event) => setOpacity(Number(event.target.value))} aria-valuetext={`${opacity}%`} /><b className="mm-mono">{opacity}%</b></label>
        <span className="mm-overlay__hint">Drag the line to wipe between the original (left) and the draft (right).</span>
      </div>
      <div className="mm-scroll">
        <div ref={box} className="mm-overlay__pair" style={{ '--split': split, '--alpha': opacity / 100 } as CSSProperties}
          onPointerDown={(event) => { dragging.current = true; (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId); fromPointer(event); }}
          onPointerMove={(event) => { if (dragging.current) fromPointer(event); }}
          onPointerUp={() => { dragging.current = false; }} onPointerCancel={() => { dragging.current = false; }}>
          <Picture jobId={jobId} name={original} label="Your website" />
          <div className="mm-overlay__draft" aria-hidden><Picture jobId={jobId} name={draft} label="Draft theme" /></div>
          <span className="mm-overlay__tag mm-overlay__tag--l">Original</span>
          <span className="mm-overlay__tag mm-overlay__tag--r">Draft</span>
          <div className="mm-overlay__line" role="slider" tabIndex={0} aria-label="Split between original and draft" aria-valuemin={0} aria-valuemax={100} aria-valuenow={split} aria-valuetext={`${split}% original`} onKeyDown={onKey}>
            <span className="mm-overlay__grip" aria-hidden><i /><i /></span>
          </div>
        </div>
      </div>
    </div>
  );
}

function DiffPicture({ jobId, original, viewport, marked, active, total, onPick }: { jobId: string; original: string | null; viewport: Viewport; marked: Difference[]; active: number | null; total: number; onPick: (n: number) => void }) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const reduced = useReducedMotion();
  const scroller = useRef<HTMLDivElement>(null);
  // The report's positions are CSS px on the 1440-wide desktop capture; the picture may be scaled.
  const scale = size ? size.w / WIDTH[viewport] : 1;
  useEffect(() => {
    if (active == null || !size || !scroller.current) return;
    const diff = marked.find((entry) => entry.n === active);
    const el = scroller.current;
    if (!diff?.band) return;
    const imageHeight = el.scrollHeight;
    const top = (diff.band.y * scale / size.h) * imageHeight - el.clientHeight * 0.25;
    el.scrollTo({ top: Math.max(0, top), behavior: reduced ? 'auto' : 'smooth' });
  }, [active, marked, size, scale, reduced]);
  if (!original) return <div className="mm-shot mm-shot--none"><ImageOff aria-hidden /><span>The original was not captured for this page.</span></div>;
  return (
    <div className="mm-diffpic">
      <p className="mm-diffpic__note">
        {viewport === 'mobile' ? 'Section positions are recorded for the desktop pictures only — see the list.'
          : marked.length ? `Original page. ${marked.length} of ${total} difference${total === 1 ? '' : 's'} marked where the check recorded the section's position.`
          : total ? 'The check did not record positions for these differences — see the list.' : 'No differences on this page.'}
      </p>
      {/* A page that is not too tall is shown whole, so every marked section is in view at once. */}
      <div ref={scroller} className={`mm-scroll${size && size.h / size.w <= 2.6 ? ' is-fit' : ''}`}>
        <div className="mm-diffpic__pair">
          <Picture jobId={jobId} name={original} label="Your website" onSize={setSize} />
          <span className="mm-diffpic__veil" aria-hidden />
          {size && marked.map((diff, index) => {
            const top = (diff.band!.y * scale / size.h) * 100;
            const height = Math.max(1.2, (diff.band!.height * scale / size.h) * 100);
            return (
              <button key={diff.id} type="button" className={`mm-dbox${active === diff.n ? ' is-on' : ''}${top > 6 ? '' : ' is-below'}`}
                style={{ '--top': top, '--h': height, '--i': Math.min(index, 7) } as CSSProperties} onClick={() => onPick(diff.n)}
                aria-label={`Difference ${diff.n}: ${diff.title}`}>
                <b>{diff.n}</b>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

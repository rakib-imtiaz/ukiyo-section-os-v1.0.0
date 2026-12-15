// The right pane of the Live code workspace (BuildChat.tsx): the draft theme's page picture with
// clickable parts (Desktop / Phone), an older version's picture, or the theme code (Live code).
// On the web the preview is a picture: Shopify does not load a store inside another site's frame.
//
// Chat v2 (F16, F17, F18): the frame is there at once, at the picture's size (from the page layout),
// with a soft grey block while the picture loads. The pane asks for a smaller copy (480 px for the phone
// picture, 960 or 1440 px for desktop, by the pane's width) and the picture's time, so a new check gets
// a new address. A change of page or of Desktop / Phone keeps the old picture until the new one is
// ready, then the new one fades in (150 ms). The parts can be clicked before the picture loads: their
// places come from the layout and the frame's width, not from the loaded picture. The head has the
// page list, "New picture" (free, no AI) and "Open draft theme" (the live, clickable page).
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Camera, Crosshair, ExternalLink, Maximize, Monitor, RotateCcw, Smartphone } from 'lucide-react';
import { api } from '../api';
import { LiveCode } from '../LiveCode';
import { matchPct } from '../match';
import type { ChatLayout, ChatPageView, ChatPart, ShotWidth } from '../chatTypes';
import type { PaneMode } from './contract';
import { shotOf, type ChatVersion, type Screen } from './versions';

export type { PaneMode } from './contract';

/** The width of the smaller picture to ask for (F16): 480 for the phone picture; for desktop 1440 when
 *  the pane shows more than 960 real pixels (wide pane or a high-density screen), else 960. */
export function pickWidth(paneWidth: number, dpr: number, screen: Screen): ShotWidth {
  if (screen === 'mobile') return 480;
  return paneWidth * Math.max(1, dpr || 1) > 960 ? 1440 : 960;
}

/** The picture's age line (F17): "Picture from 14:32 · V5", "From check round 3" or "From the last check". */
export function pictureAge(page: Pick<ChatPageView, 'source'>, versionN: number | null, clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })): string {
  if (page.source.at) return `Picture from ${clock(page.source.at)}${versionN != null ? ` · V${versionN}` : ''}`;
  if (page.source.round != null) return `From check round ${page.source.round}`;
  return 'From the last check';
}

/** The draft theme's preview link opened on one page (keeps ?preview_theme_id=…). */
export function pageLink(previewUrl: string | null, route: string | null): string | null {
  if (!previewUrl) return null;
  if (!route || route === '/') return previewUrl;
  try { const url = new URL(previewUrl); url.pathname = route; return url.toString(); } catch { return previewUrl; }
}

export function PreviewPane({ jobId, running, host, pages, page, onRoute, mode, onMode, compact, picked, changing, onPick, version, currentN, versions, busy, onBack, onRollBack, codeFile, onShowCode, previewUrl, newPicture, loading }: {
  jobId: string;
  running: boolean;
  host: string | null;
  pages: ChatPageView[];
  page: ChatPageView | null;
  onRoute: (route: string) => void;
  mode: PaneMode;
  /** Phones: the pane's own Desktop / Phone switch (the top bar has Chat / Page / Code). */
  onMode?: (mode: PaneMode) => void;
  compact?: boolean;
  picked: string | null;
  changing: Set<string>;
  onPick: (part: ChatPart) => void;
  /** An older version to show instead of the current page. */
  version: ChatVersion | null;
  currentN: number;
  /** All versions: the age line names the version a picture shows. */
  versions?: ChatVersion[];
  busy: boolean;
  onBack: () => void;
  onRollBack: (version: ChatVersion) => void;
  codeFile: string | null;
  onShowCode: () => void;
  /** The draft theme's preview link (store builds, once its id is known). */
  previewUrl?: string | null;
  /** "New picture" (F17): null hides the button (a theme zip build, or the server has no such route yet). */
  newPicture?: { onTake: () => void; taking: boolean; off: string | null } | null;
  /** The chat view is not loaded yet: an empty frame keeps the place (no "no pictures" text yet). */
  loading?: boolean;
}) {
  if (mode === 'code') return <div className="cw-pane cw-pane--code" key="code"><LiveCode jobId={jobId} running={running} embedded open={codeFile} /></div>;
  const screen: Screen = mode;
  const caption = host ? `${host} · draft theme · not live` : 'draft theme · not live';
  const toggle = compact && onMode && (
    <div className="cw-seg cw-seg--mini" role="group" aria-label="Picture">
      <button type="button" aria-pressed={screen === 'desktop'} aria-label="Desktop picture" onClick={() => onMode('desktop')}><Monitor aria-hidden /></button>
      <button type="button" aria-pressed={screen === 'mobile'} aria-label="Phone picture" onClick={() => onMode('mobile')}><Smartphone aria-hidden /></button>
    </div>
  );
  if (version) {
    const shot = shotOf(version.change, screen);
    return (
      <div className="cw-pane">
        <div className="cw-pane__ver" role="status">
          <span>You are looking at <b>V{version.n}</b>. Current is V{currentN}.</span>
          <button type="button" className="bc-link" onClick={onBack}>Back to current</button>
          {version.canRollBack && <button type="button" className="bc-btn" disabled={busy} onClick={() => onRollBack(version)}><RotateCcw />Roll back to V{version.n}<small>Free</small></button>}
          {toggle}
        </div>
        <Stage>
          {(paneWidth) => (
            <Frame screen={screen} caption={caption} tag={`After V${version.n}`} full={shot ? api.screenshotUrl(jobId, shot) : null}>
              {shot ? <Shot src={api.screenshotUrl(jobId, shot, pickWidth(paneWidth, dpr(), screen))} alt={`The page after V${version.n} (${screen === 'mobile' ? 'phone' : 'desktop'})`} layout={null} />
                : <p className="bc-empty">No {screen === 'mobile' ? 'phone' : 'desktop'} picture of this version.</p>}
            </Frame>
          )}
        </Stage>
      </div>
    );
  }
  if (!page && loading) {
    return (
      <div className="cw-pane" aria-busy="true">
        <div className="bc-page__bar"><span className="cw-wait__bar" aria-hidden /></div>
        <div className="bc-stage">
          <div className="bc-frame">
            <div className="bc-frame__bar"><span className="bc-frame__dots" aria-hidden><i /><i /><i /></span><span className="bc-frame__url">{caption}</span></div>
            <div className="bc-shot is-empty is-loading" style={{ aspectRatio: screen === 'mobile' ? '390 / 844' : '16 / 10' }}>
              <div className="bc-shot__wait"><span>Loading the page picture…</span></div>
            </div>
          </div>
        </div>
      </div>
    );
  }
  if (!page) {
    return (
      <div className="cw-pane">
        <div className="bc-empty bc-empty--pane">
          <p>No page pictures yet. They appear after the first check of the draft theme.</p>
          <button type="button" className="bc-btn" onClick={onShowCode}>Show the code</button>
        </div>
      </div>
    );
  }
  const shot = page.shots[screen];
  const layout = page.layout[screen];
  const shotVersion = page.shotVersion?.[screen] ?? null;
  const madeBy = versions?.find((entry) => shotOf(entry.change, screen) === shot) ?? null;
  const age = pictureAge(page, madeBy ? madeBy.n : null);
  const live = pageLink(previewUrl ?? null, page.route);
  return (
    <div className="cw-pane">
      <div className="bc-page__bar">
        <label className="bc-select">
          <span className="sr-only">Page</span>
          <select value={page.route} onChange={(event) => onRoute(event.target.value)}>
            {pages.map((entry) => <option key={entry.route} value={entry.route}>{entry.name}{entry.match && entry.match.total > 0 ? ` · ${matchPct(entry.match.matched / entry.match.total)}%` : ''}</option>)}
          </select>
        </label>
        {toggle}
        {shot && layout && <span className="bc-hint"><Crosshair aria-hidden />Click a part to point at it</span>}
        <span className="bc-page__tools">
          {newPicture && (
            <button type="button" className="cw-tbtn" disabled={newPicture.taking || Boolean(newPicture.off)} onClick={newPicture.onTake}
              title={newPicture.off ?? (newPicture.taking ? 'Taking a picture…' : 'Free. Takes about a minute.')}>
              <Camera aria-hidden /><span>{newPicture.taking ? 'Taking a picture…' : 'New picture'}</span>
            </button>
          )}
          {live && (
            <a className="cw-tbtn" href={live} target="_blank" rel="noopener noreferrer" title="The live draft theme on this page. The store may ask for its password.">
              <ExternalLink aria-hidden /><span>Open draft theme</span>
            </a>
          )}
        </span>
      </div>
      <Stage>
        {(paneWidth) => (
          <Frame screen={screen} caption={caption} tag={age} full={shot ? api.screenshotUrl(jobId, shot) : null}>
            {!shot ? (
              <div className="bc-empty bc-empty--shot">
                <p>No {screen === 'mobile' ? 'phone' : 'desktop'} picture of this page yet. Run a check first.</p>
                {newPicture && !newPicture.off && <button type="button" className="bc-btn" disabled={newPicture.taking} onClick={newPicture.onTake}><Camera />{newPicture.taking ? 'Taking a picture…' : 'Take a picture'}<small>Free</small></button>}
              </div>
            ) : (
              <Shot
                src={api.screenshotUrl(jobId, shot, pickWidth(paneWidth, dpr(), screen), shotVersion)}
                alt={`The draft theme: ${page.name} (${screen === 'mobile' ? 'phone' : 'desktop'})`}
                layout={layout} picked={picked} changing={changing} onPick={onPick}
              />
            )}
          </Frame>
        )}
      </Stage>
      {!layout && shot && <p className="bc-sub">This picture is from before the page parts were saved. Run a check to point at parts.</p>}
    </div>
  );
}

const dpr = () => (typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1);

/** The scroll area of the pane; gives its width (for the picture size) to its child. */
function Stage({ children }: { children: (paneWidth: number) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(960);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    // Round to 120 px steps: a small drag of the divider does not ask for a new picture.
    const measure = () => setWidth(Math.max(240, Math.round(element.clientWidth / 120) * 120));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return <div className="bc-stage" ref={box}>{children(width)}</div>;
}

function Frame({ screen, caption, tag, full, children }: { screen: Screen; caption: string; tag: string; full: string | null; children: ReactNode }) {
  return (
    <div className={`bc-frame bc-frame--${screen}`}>
      <div className="bc-frame__bar">
        <span className="bc-frame__dots" aria-hidden><i /><i /><i /></span>
        <span className="bc-frame__url" title={caption}>{caption}</span>
        <span className="bc-tag" title={tag}>{tag}</span>
        {full && <a className="cw-icon cw-icon--sm" href={full} target="_blank" rel="noopener noreferrer" aria-label="Open full size" title="Open the full-size picture"><Maximize aria-hidden /></a>}
      </div>
      {children}
    </div>
  );
}

interface Layer { src: string; layout: ChatLayout | null; ready: boolean; failed: boolean; natural: { width: number; height: number } | null }

/**
 * One page picture. The old picture stays until the new one has loaded; then the new one fades in.
 * Before any picture has loaded, the frame has the page's size (from the layout) with a grey block.
 */
function Shot({ src, alt, layout, picked = null, changing, onPick }: {
  src: string; alt: string; layout: ChatLayout | null;
  picked?: string | null; changing?: Set<string>; onPick?: (part: ChatPart) => void;
}) {
  const [layers, setLayers] = useState<Layer[]>(() => [{ src, layout, ready: false, failed: false, natural: null }]);
  useEffect(() => {
    setLayers((now) => (now[now.length - 1]?.src === src ? now : [...now.filter((layer) => layer.ready).slice(-1), { src, layout, ready: false, failed: false, natural: null }]));
  }, [src]); // eslint-disable-line react-hooks/exhaustive-deps
  const settle = (key: string, change: Partial<Layer>) => {
    setLayers((now) => now.map((layer) => (layer.src === key ? { ...layer, ...change } : layer)));
    // After the fade, drop the pictures under the new one.
    if (change.ready) window.setTimeout(() => setLayers((now) => { const at = now.findIndex((layer) => layer.src === key); return at > 0 ? now.slice(at) : now; }), 200);
  };
  const box = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(0);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => setBoxWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const newest = layers[layers.length - 1];
  const shown = [...layers].reverse().find((layer) => layer.ready) ?? null;
  // The frame's size: the shown picture's own size, else the layout's (before the first load).
  const sizeOf = shown ?? newest;
  const ratio = sizeOf?.natural ? `${sizeOf.natural.width} / ${sizeOf.natural.height}` : sizeOf?.layout ? `${sizeOf.layout.width} / ${sizeOf.layout.height}` : '1440 / 900';
  const parts = (shown ?? newest)?.layout ?? null;
  const scale = parts && boxWidth ? boxWidth / parts.width : 0;
  const loading = !newest?.ready && !newest?.failed;
  const sections = useMemo(() => parts?.sections ?? [], [parts]);
  return (
    <div className={`bc-shot${shown ? '' : ' is-empty'}${loading ? ' is-loading' : ''}`} ref={box} style={{ aspectRatio: ratio }} aria-busy={loading}>
      {!shown && !newest?.failed && <div className="bc-shot__wait"><span>Loading the page picture…</span></div>}
      {newest?.failed && !shown && <p className="bc-empty">This picture could not load. <a className="bc-link" href={newest.src} target="_blank" rel="noopener noreferrer">Open it</a></p>}
      {layers.map((layer) => !layer.failed && (
        <img key={layer.src} src={layer.src} alt={layer === newest ? alt : ''} aria-hidden={layer === newest ? undefined : true} decoding="async"
          className={layer.ready ? 'is-ready' : ''}
          onLoad={(event) => settle(layer.src, { ready: true, natural: { width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight } })}
          onError={() => settle(layer.src, { failed: true })} />
      ))}
      {loading && shown && <span className="bc-shot__busy" role="status">Loading…</span>}
      {newest?.failed && shown && <span className="bc-shot__busy is-error" role="alert">The new picture could not load.</span>}
      {scale > 0 && onPick && sections.map((part) => (
        <button
          key={part.id} type="button"
          className={`bc-sec${picked === part.id ? ' is-picked' : ''}${part.file && changing?.has(part.file) ? ' is-now' : ''}`}
          style={{ top: part.top * scale, height: Math.max(part.height * scale, 14) }}
          onClick={() => onPick({ label: part.label, sectionId: part.id, file: part.file })}
          aria-label={`Point at ${part.label}`}
        >
          <span className="bc-sec__tag">{part.label}{part.file && changing?.has(part.file) ? ' · changing now' : ''}</span>
        </button>
      ))}
    </div>
  );
}

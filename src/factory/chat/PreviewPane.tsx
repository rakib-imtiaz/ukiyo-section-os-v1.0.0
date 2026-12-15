// The right pane of the Live code workspace (BuildChat.tsx): the draft theme's page picture with
// clickable parts (Desktop / Phone), an older version's picture, or the theme code (Live code).
// On the web the preview is a picture: Shopify does not load a store inside another site's frame.
import { useEffect, useRef, useState } from 'react';
import { Crosshair, RotateCcw } from 'lucide-react';
import { api } from '../api';
import { LiveCode } from '../LiveCode';
import { matchPct } from '../match';
import type { ChatPageView, ChatPart } from '../chatTypes';
import { shotOf, type ChatVersion, type Screen } from './versions';

export type PaneMode = Screen | 'code';

export function PreviewPane({ jobId, running, host, pages, page, onRoute, mode, picked, changing, onPick, version, currentN, busy, onBack, onRollBack, codeFile, onShowCode }: {
  jobId: string;
  running: boolean;
  host: string | null;
  pages: ChatPageView[];
  page: ChatPageView | null;
  onRoute: (route: string) => void;
  mode: PaneMode;
  picked: string | null;
  changing: Set<string>;
  onPick: (part: ChatPart) => void;
  /** An older version to show instead of the current page. */
  version: ChatVersion | null;
  currentN: number;
  busy: boolean;
  onBack: () => void;
  onRollBack: (version: ChatVersion) => void;
  codeFile: string | null;
  onShowCode: () => void;
}) {
  if (mode === 'code') return <div className="cw-pane cw-pane--code"><LiveCode jobId={jobId} running={running} embedded open={codeFile} /></div>;
  const screen = mode;
  if (version) {
    const shot = shotOf(version.change, screen);
    return (
      <div className="cw-pane">
        <div className="cw-pane__ver" role="status">
          <span>You are looking at <b>V{version.n}</b>. Current is V{currentN}.</span>
          <button type="button" className="bc-link" onClick={onBack}>Back to current</button>
          {version.canRollBack && <button type="button" className="bc-btn" disabled={busy} onClick={() => onRollBack(version)}><RotateCcw />Roll back to V{version.n}<small>Free</small></button>}
        </div>
        <div className="bc-stage">
          <div className={`bc-frame bc-frame--${screen}`}>
            <div className="bc-frame__bar"><span className="bc-frame__url">{host ? `${host} · draft theme · not live` : 'draft theme · not live'}</span><span className="bc-tag">After V{version.n}</span></div>
            {shot ? <VersionShot src={api.screenshotUrl(jobId, shot)} alt={`The page after V${version.n} (${screen === 'mobile' ? 'phone' : 'desktop'})`} screen={screen} />
              : <p className="bc-empty">No picture of this version.</p>}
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
  const when = page.source.kind === 'change'
    ? `After a chat change${page.source.at ? `, ${new Date(page.source.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}`
    : page.source.round != null ? `From check round ${page.source.round}` : 'From the last check';
  return (
    <div className="cw-pane">
      <div className="bc-page__bar">
        <label className="bc-select">
          <span className="sr-only">Page</span>
          <select value={page.route} onChange={(event) => onRoute(event.target.value)}>
            {pages.map((entry) => <option key={entry.route} value={entry.route}>{entry.name}{entry.match && entry.match.total > 0 ? ` · ${matchPct(entry.match.matched / entry.match.total)}%` : ''}</option>)}
          </select>
        </label>
        <span className="bc-hint"><Crosshair />Click a part to point at it</span>
      </div>
      <PageShot jobId={jobId} page={page} screen={screen} host={host} when={when} picked={picked} changing={changing} onPick={onPick} />
    </div>
  );
}

function VersionShot({ src, alt, screen }: { src: string; alt: string; screen: Screen }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  if (broken) return <p className="bc-empty">No {screen === 'mobile' ? 'phone' : 'desktop'} picture of this version.</p>;
  return <div className="bc-shot"><img src={src} alt={alt} onError={() => setBroken(true)} /></div>;
}

function PageShot({ jobId, page, screen, host, when, picked, changing, onPick }: {
  jobId: string; page: ChatPageView; screen: Screen; host: string | null; when: string; picked: string | null; changing: Set<string>; onPick: (part: ChatPart) => void;
}) {
  const shot = page.shots[screen];
  const layout = page.layout[screen];
  const image = useRef<HTMLImageElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const element = image.current;
    if (!element || !layout) return;
    const measure = () => setScale(element.clientWidth / layout.width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [layout, shot]);
  return (
    <div className="bc-stage">
      <div className={`bc-frame bc-frame--${screen}`}>
        <div className="bc-frame__bar">
          <span className="bc-frame__url">{host ? `${host} · draft theme · not live` : 'draft theme · not live'}</span>
          <span className="bc-tag">{when}</span>
        </div>
        {!shot ? (
          <p className="bc-empty">No {screen === 'mobile' ? 'phone' : 'desktop'} picture of this page yet.</p>
        ) : (
          <div className="bc-shot">
            <img ref={image} src={api.screenshotUrl(jobId, shot)} alt={`The draft theme: ${page.name} (${screen === 'mobile' ? 'phone' : 'desktop'})`} onLoad={() => layout && image.current && setScale(image.current.clientWidth / layout.width)} />
            {scale > 0 && layout?.sections.map((box) => (
              <button
                key={box.id} type="button"
                className={`bc-sec${picked === box.id ? ' is-picked' : ''}${box.file && changing.has(box.file) ? ' is-now' : ''}`}
                style={{ top: box.top * scale, height: Math.max(box.height * scale, 14) }}
                onClick={() => onPick({ label: box.label, sectionId: box.id, file: box.file })}
                aria-label={`Point at ${box.label}`}
              >
                <span className="bc-sec__tag">{box.label}{box.file && changing.has(box.file) ? ' · changing now' : ''}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {!layout && shot && <p className="bc-sub">This picture is from before the page parts were saved. Run a check to point at parts.</p>}
    </div>
  );
}

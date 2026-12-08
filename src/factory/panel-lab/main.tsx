// /panel-lab.html?layout=D&state=copying — the build-panel layout lab (dev server only; the
// production build has one entry, index.html, so this page never ships). The toolbar switches layout
// and state; Play walks through the five states. `chrome=0` hides the toolbar (for screenshots).
// `view=map` shows the build map (MapLab.tsx) instead: the real progress card with fixtures.
import { lazy, StrictMode, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '../../styles.css';
import '../../matchmark.css';
import './lab.css';
import './lab-next.css';
import { FIXTURES, STATES, type LabState } from './fixtures';
import { LayoutA, LayoutB, LayoutC } from './Layouts';
import { LayoutD, LayoutE } from './LayoutsNext';

const VIEWS = { A: LayoutA, B: LayoutB, C: LayoutC, D: LayoutD, E: LayoutE } as const;
type LayoutKey = keyof typeof VIEWS;
const NAMES: Record<LayoutKey, string> = { A: 'Guided story', B: 'Split desk', C: 'Feed', D: 'Cockpit', E: 'Studio' };
// Its own module: it loads the app's panel CSS, which the layout proposals above don't use.
const MapLab = lazy(() => import('./MapLab').then((module) => ({ default: module.MapLab })));

const params = new URLSearchParams(window.location.search);
const firstLayout = ((params.get('layout') ?? 'D').toUpperCase() in VIEWS ? (params.get('layout') ?? 'D').toUpperCase() : 'D') as LayoutKey;
const firstState = (STATES.includes(params.get('state') as LabState) ? params.get('state') : 'copying') as LabState;

function Lab() {
  const [layout, setLayout] = useState<LayoutKey>(firstLayout);
  const [state, setState] = useState<LabState>(firstState);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const next = new URLSearchParams(window.location.search);
    next.set('layout', layout); next.set('state', state);
    window.history.replaceState(null, '', `?${next}`);
  }, [layout, state]);
  useEffect(() => {
    if (!playing) return undefined;
    const id = window.setInterval(() => setState((current) => STATES[(STATES.indexOf(current) + 1) % STATES.length]), 6000);
    return () => window.clearInterval(id);
  }, [playing]);
  const View = VIEWS[layout];
  return (
    <div className="lab-page">
      {params.get('chrome') !== '0' && (
        <div className="lab-tools">
          <b>Layout</b>
          <div className="grp">{(Object.keys(VIEWS) as LayoutKey[]).map((key) => <button key={key} type="button" className={key === layout ? 'is-on' : ''} onClick={() => setLayout(key)}>{key} · {NAMES[key]}</button>)}</div>
          <b>State</b>
          <div className="grp">{STATES.map((key) => <button key={key} type="button" className={key === state ? 'is-on' : ''} onClick={() => { setPlaying(false); setState(key); }}>{key}</button>)}</div>
          <button type="button" className={playing ? 'is-on' : ''} onClick={() => setPlaying(!playing)}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
          <span>Sample numbers from the Hearth and Wick test build</span>
        </div>
      )}
      <View d={FIXTURES[state]} />
    </div>
  );
}

const mapView = params.get('view') === 'map';
createRoot(document.getElementById('root')!).render(<StrictMode>{mapView ? <Suspense fallback={null}><MapLab /></Suspense> : <Lab />}</StrictMode>);

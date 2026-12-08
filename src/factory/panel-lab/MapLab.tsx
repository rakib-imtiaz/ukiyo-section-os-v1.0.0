// /panel-lab.html?view=map&state=building&theme=dark — the build map in the layout lab (dev only).
// It draws the real progress card (BuildProgressView) with the fixtures in mapFixtures.ts, inside a
// box as wide as the build panel. `chrome=0` hides the toolbar and stops the clocks (screenshots).
import { useEffect, useState } from 'react';
import '../../glass.css';
import '../theme.css';
import '../build-panel.css';
import { BuildProgressView } from '../BuildProgressCard';
import { MAP_FIXTURES, MAP_STATES, type MapLabState } from './mapFixtures';

const params = new URLSearchParams(window.location.search);
const firstState = (MAP_STATES.includes(params.get('state') as MapLabState) ? params.get('state') : 'building') as MapLabState;
const chrome = params.get('chrome') !== '0';
const NONE = new Set<string>();

export function MapLab() {
  const [state, setState] = useState<MapLabState>(firstState);
  const [dark, setDark] = useState(params.get('theme') === 'dark');
  const [fetchedAt, setFetchedAt] = useState(() => Date.now());
  useEffect(() => {
    document.documentElement.setAttribute('data-app-theme', dark ? 'dark' : 'light');
    const next = new URLSearchParams(window.location.search);
    next.set('view', 'map'); next.set('state', state); next.set('theme', dark ? 'dark' : 'light');
    window.history.replaceState(null, '', `?${next}`);
  }, [state, dark]);
  useEffect(() => { setFetchedAt(Date.now()); }, [state]);
  // The fixtures keep the test build's own clock; the "Working · 4 min" line reads this computer's
  // clock, so its times move to now (the map itself uses the server clock and needs nothing).
  const base = MAP_FIXTURES[state];
  const shift = fetchedAt - (base.progress.startedAt + base.progress.elapsedMs);
  const fixture = base.progress.live
    ? { ...base, progress: { ...base.progress, live: { ...base.progress.live, since: base.progress.live.since + shift, lastActivityAt: base.progress.live.lastActivityAt + shift } } }
    : base;
  return (
    <div className="mlab">
      {chrome && (
        <div className="lab-tools">
          <b>Build map</b>
          <div className="grp">{MAP_STATES.map((key) => <button key={key} type="button" className={key === state ? 'is-on' : ''} onClick={() => setState(key)}>{key}</button>)}</div>
          <button type="button" className={dark ? 'is-on' : ''} onClick={() => setDark(!dark)}>{dark ? 'Dark' : 'Light'}</button>
          <span>Sample data in the real progress shape (Hearth and Wick test build)</span>
        </div>
      )}
      <div className="factory-root mlab-panel" data-theme={dark ? 'dark' : 'light'}>
        <p className="mlab-title">Build progress · {state}</p>
        <BuildProgressView
          data={fixture.progress}
          running={fixture.running}
          job={fixture.job}
          iterations={fixture.iterations}
          etaShown={fixture.etaShown}
          recent={fixture.recent}
          checks={fixture.checks}
          accepted={NONE}
          fetchedAt={fetchedAt}
          frozen={!chrome}
          actions={{ canFinish: fixture.canFinish, busy: false, onFinishNow: () => {}, onRestart: () => {} }}
        />
      </div>
    </div>
  );
}

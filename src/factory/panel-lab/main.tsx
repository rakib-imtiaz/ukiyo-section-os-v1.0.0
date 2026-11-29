// /panel-lab.html?layout=A&state=copying — the build-panel layout lab (dev server only; the
// production build has one entry, index.html, so this page never ships).
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '../../styles.css';
import '../../matchmark.css';
import './lab.css';
import { FIXTURES, STATES, type LabState } from './fixtures';
import { LayoutA, LayoutB, LayoutC } from './Layouts';

const params = new URLSearchParams(window.location.search);
const layout = (params.get('layout') ?? 'A').toUpperCase();
const state = (STATES.includes(params.get('state') as LabState) ? params.get('state') : 'copying') as LabState;
const d = FIXTURES[state];
const View = layout === 'B' ? LayoutB : layout === 'C' ? LayoutC : LayoutA;

function Lab() {
  return (
    <div className="lab-page">
      {params.get('chrome') !== '0' && (
        <p className="lab-meta">Layout {layout} · {state} <span>(proposal, sample numbers from the Hearth and Wick test build)</span></p>
      )}
      <View d={d} />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Lab /></StrictMode>);

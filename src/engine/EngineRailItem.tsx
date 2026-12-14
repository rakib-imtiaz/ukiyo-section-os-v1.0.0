// The desktop rail's "AI engine" item (DesktopRail.tsx). Owner 2026-12-13: no pop-up any more; the item
// opens the AI engine page (EnginePage.tsx) like any other page. The dot on the chip icon tells the
// state; a word shows only for a problem ("Paused", "Not connected").
import { Cpu } from 'lucide-react';
import { engineSummary, useEngines } from './engineData';

export function EngineRailItem({ tip, active = false, onSelect }: { tip?: string; active?: boolean; onSelect?: () => void }) {
  const summary = engineSummary(useEngines());
  const problem = summary.tone === 'paused' ? 'Paused' : summary.tone === 'off' ? 'Not connected' : summary.tone === 'unknown' && summary.word === 'Status unknown' ? 'Unknown' : '';
  const said = summary.tone === 'unknown' && !problem ? '' : summary.word;
  return (
    <button type="button" className={`cs-rail__item cs-rail__eng${summary.limitRecent ? ' is-limited' : ''}`} aria-current={active ? 'page' : undefined} onClick={onSelect}
      aria-label={`AI engine${said ? `: ${said}` : ''}`} data-tip={tip}>
      <span className="cs-rail__eng-icon" aria-hidden><Cpu strokeWidth={1.8} /><i className={`eng-card__dot${summary.tone === 'ok' ? ' is-on' : ''}${summary.tone === 'paused' ? ' is-warn' : ''}`} /></span>
      <span>AI engine</span>
      {problem && <small className="cs-rail__eng-note">{problem}</small>}
    </button>
  );
}

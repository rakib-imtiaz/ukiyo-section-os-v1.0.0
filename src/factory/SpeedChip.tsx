// The build's speed on its card (owner 2026-12-15: "people will less go to settings, so this build speed
// setting should be on the build card … where the user can see it during the build and change it").
// One chip next to the time left: "Speed: 2 at a time". A click opens the four speeds with this
// build's time at each, how fast each uses the AI plan, and what this computer's memory allows.
// A change applies at the next free slot (server/factory/build-speed.ts); running pages finish first.
// Desktop only: web builds run on the Manasites server at its own speed.
//
// SpeedPicker is the same choice on the review screen, before the build exists.
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Gauge } from 'lucide-react';
import { api } from './api';
import { formatDuration, resetTime, type BuildSpeed } from './types';

export const SPEEDS: ReadonlyArray<{ pages: number; name: string; plan: string; tag?: string }> = [
  { pages: 1, name: 'Steady', plan: 'Easy on your AI plan' },
  { pages: 2, name: 'Balanced', plan: 'Uses your AI plan 2× as fast', tag: 'Recommended' },
  { pages: 3, name: 'Fast', plan: 'Uses your AI plan 3× as fast' },
  { pages: 4, name: 'Turbo', plan: 'Uses your AI plan 4× as fast' },
];

const gb = (value: number) => `${value.toFixed(1).replace(/\.0$/, '')} GB`;

/** What this computer's memory says about a speed: fine, a warning, or too much ('off': not offered). */
export function memoryNote(pages: number, memory: BuildSpeed['memory']): { level: 'ok' | 'warn' | 'off'; text: string } {
  if (pages <= memory.recommended) return { level: 'ok', text: '' };
  const needs = memory.needsGb[pages] ?? 16;
  return { level: pages > memory.recommended + 1 ? 'off' : 'warn', text: `Needs ${needs} GB memory · this computer has ${gb(memory.totalGb)}` };
}

/** This build's time left at another speed: the pages still to build are shared by more (or fewer) agents. */
export function timeAt(etaMs: number | null, effective: number, pages: number): string | null {
  if (etaMs == null || etaMs <= 0 || effective < 1) return null;
  return `about ${formatDuration(Math.max(60_000, (etaMs * effective) / pages))}`;
}

const FOOT = 'Faster speeds use your AI plan faster, not more in total. If the plan runs out, the build pauses and goes on by itself when it opens again.';

function SpeedOptions({ current, memory, etaMs, effective, busy, onChoose }: {
  current: number; memory: BuildSpeed['memory']; etaMs: number | null; effective: number; busy: number | null;
  onChoose: (pages: number) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Build speed" className="speed-opts">
      {SPEEDS.map((option) => {
        const note = memoryNote(option.pages, memory);
        const on = option.pages === current;
        const off = note.level === 'off' && !on;
        const time = timeAt(etaMs, effective, option.pages);
        return (
          <button key={option.pages} type="button" role="radio" aria-checked={on} disabled={off || busy != null}
            className={`speed-opt${on ? ' is-on' : ''}${off ? ' is-off' : ''}`} onClick={() => onChoose(option.pages)} data-testid={`speed-${option.pages}`}>
            <span className="speed-opt__dot" aria-hidden />
            <span className="speed-opt__name">{option.name}{option.tag && <em>{option.tag}</em>}</span>
            {time && <span className="speed-opt__time">{busy === option.pages ? 'Saving…' : time}</span>}
            <span className="speed-opt__line"><span className="speed-opt__n">{option.pages} at a time</span><span className="speed-opt__sep"> · </span><span className="speed-opt__plan">{option.plan}</span></span>
            {note.text && <span className={`speed-opt__mem is-${note.level}`}>{note.text}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** The chip on a build's card, next to the time left. */
export function SpeedChip({ jobId, etaMs }: { jobId: string; etaMs: number | null }) {
  const [speed, setSpeed] = useState<BuildSpeed | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let alive = true;
    const read = () => { if (!document.hidden) void api.buildSpeed(jobId).then((answer) => { if (alive) setSpeed(answer); }).catch(() => {}); };
    read();
    const id = window.setInterval(read, 15_000);
    return () => { alive = false; window.clearInterval(id); };
  }, [jobId]);

  useEffect(() => {
    if (!open) return undefined;
    // The menu opens under the chip: bring all of it into view (the build page scrolls).
    box.current?.querySelector('.speed-menu')?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    const onDown = (event: MouseEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  if (!speed) return null;
  const slowed = speed.slowedUntil != null && speed.effective < speed.pages;
  const choose = async (pages: number) => {
    if (pages === speed.pages) { setOpen(false); return; }
    setSaving(pages); setError(null);
    try { setSpeed(await api.setBuildSpeed(jobId, pages)); setOpen(false); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not change the speed.'); }
    finally { setSaving(null); }
  };
  const tip = slowed
    ? `The AI engine is busy, so this build makes ${speed.effective} at a time until ${resetTime(speed.slowedUntil!)}. Then it goes back to ${speed.pages} by itself.`
    : 'How many pages this build makes at the same time. Click to change it.';

  return (
    <span className="speed" ref={box}>
      <button type="button" className={`speed-chip${slowed ? ' is-slowed' : ''}${open ? ' is-open' : ''}`} aria-expanded={open} aria-haspopup="dialog"
        onClick={() => setOpen((value) => !value)} title={tip} data-testid="speed-chip">
        <Gauge aria-hidden />
        <span>Speed: <b>{speed.effective} at a time</b>{slowed && <i> · AI busy</i>}</span>
        <ChevronDown aria-hidden className="speed-chip__caret" />
      </button>
      {open && (
        <div className="speed-menu" role="dialog" aria-label="Build speed">
          <p className="speed-menu__head">Pages this build makes at the same time</p>
          {slowed && <p className="speed-menu__note">{tip}</p>}
          <SpeedOptions current={speed.pages} memory={speed.memory} etaMs={etaMs} effective={speed.effective} busy={saving} onChoose={(pages) => void choose(pages)} />
          <p className="speed-menu__foot">A change starts with the next page. Pages already running finish first. {FOOT}</p>
          {error && <p className="speed-menu__error" role="alert">{error}</p>}
        </div>
      )}
    </span>
  );
}

/** The review screen's speed choice (before the build exists). value null = not loaded yet. */
export function SpeedPicker({ value, onChange }: { value: number | null; onChange: (pages: number) => void }) {
  const [options, setOptions] = useState<Pick<BuildSpeed, 'defaultPages' | 'memory'> | null>(null);
  useEffect(() => {
    let alive = true;
    void api.speedOptions().then((answer) => {
      if (!alive) return;
      setOptions(answer);
      if (value == null) onChange(answer.defaultPages);
    }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!options || value == null) return null;
  return (
    <div className="speed-pick" data-testid="speed-picker">
      <p className="speed-pick__head"><Gauge aria-hidden /> Build speed <span>You can change it on the build's card while it runs.</span></p>
      <SpeedOptions current={value} memory={options.memory} etaMs={null} effective={value} busy={null} onChoose={onChange} />
      <p className="speed-pick__foot">{FOOT}</p>
    </div>
  );
}

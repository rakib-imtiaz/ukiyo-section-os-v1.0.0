// The match score as a calibration ruler (Matchmark): 0–100 with ticks, the target (92% by default)
// marked in yellow, the needle at the measured value and a faint tick for each earlier round.
// Motion only when the number changes (the panel polls every 3 s): the first reading fills in
// 900 ms, later rounds move in 600 ms, crossing the target flashes it once. Animations off or
// reduced motion: it simply shows the value.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useReducedMotion } from './fx';

export function MatchRuler({ value, target, history, size = 'lg', label = 'Match', caption, className }: {
  /** 0–1, or null before the first check. */
  value: number | null;
  /** 0–1: the build's own goal (score_threshold). */
  target: number;
  /** Earlier rounds' scores (0–1), drawn as faint ticks. */
  history?: number[];
  size?: 'lg' | 'sm';
  label?: string;
  caption?: string;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const pct = value == null ? null : Math.round(Math.min(1, Math.max(0, value)) * 100);
  const goal = Math.round(target * 100);
  const [shown, setShown] = useState(() => (reduced ? pct ?? 0 : 0));
  const [first, setFirst] = useState(true);
  const [hit, setHit] = useState(false);
  const [down, setDown] = useState(false);
  const previous = useRef<number | null>(null);

  useEffect(() => {
    if (pct == null) { setShown(0); previous.current = null; return; }
    const before = previous.current;
    if (before === pct) return;
    if (reduced) { previous.current = pct; setShown(pct); return; }
    setFirst(before == null);
    setDown(before != null && pct < before);
    const timers: number[] = [];
    // The value counts as shown only when the fill really moves. If this run is cancelled first
    // (React StrictMode runs effects twice in development, or a quick re-render), the next run
    // must still see it as new, or the ruler stays at 0%.
    const raf = requestAnimationFrame(() => {
      previous.current = pct;
      setShown(pct);
      // Crossing the target (or a first reading that is already over it): one yellow flash.
      if (pct >= goal && (before == null || before < goal)) {
        const delay = before == null ? 900 : 600;
        timers.push(window.setTimeout(() => setHit(true), delay));
        timers.push(window.setTimeout(() => setHit(false), delay + 450));
      }
    });
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach((timer) => window.clearTimeout(timer));
      setHit(false);
    };
  }, [pct, goal, reduced]);

  const ghosts = (history ?? []).slice(0, -1).map((score) => Math.round(Math.min(1, Math.max(0, score)) * 100));
  const reached = pct != null && pct >= goal;
  return (
    <div className={`mm-match mm-match--${size}${className ? ` ${className}` : ''}`}>
      <div className="mm-match__read">
        <span className="mm-match__label">{label}</span>
        <span className={`mm-match__num${pct == null ? ' is-empty' : ''}`}>{pct == null ? '—' : <><Count to={pct} reduced={reduced} />%</>}</span>
        {down && <span className="mm-match__down" title="Lower than the round before">↓</span>}
      </div>
      <div
        className={`mm-ruler${hit ? ' is-hit' : ''}${first ? ' is-first' : ''}${reached ? ' is-reached' : ''}`}
        style={{ '--v': shown, '--target': goal } as CSSProperties}
        role="img"
        aria-label={pct == null ? `${label}: not checked yet. Target ${goal}%.` : `${label} ${pct}%. Target ${goal}%${reached ? ', reached' : ''}.`}
      >
        <div className="mm-ruler__track">
          {ghosts.length > 0 && <span className="mm-ruler__ghosts" aria-hidden>{ghosts.map((at, index) => <i key={index} style={{ '--at': at } as CSSProperties} />)}</span>}
          <span className="mm-ruler__fill" aria-hidden />
          {/* The goal is a labelled marker ("Goal 92%"), never a number that looks like a score. */}
          <span className="mm-ruler__target" aria-hidden><b>Goal {goal}%</b></span>
          {/* The reading is the big number beside the ruler, so the needle carries no label of its own. */}
          {pct != null && <span className="mm-ruler__needle" aria-hidden />}
        </div>
        <div className="mm-ruler__scale" aria-hidden><span>0%</span><span>100%</span></div>
      </div>
      {caption && <p className="mm-match__caption">{caption}</p>}
    </div>
  );
}

/** The reading counts to its new value in step with the ruler (400 ms), never on its own. */
function Count({ to, reduced }: { to: number; reduced: boolean }) {
  const [value, setValue] = useState(reduced ? to : 0);
  const from = useRef(reduced ? to : 0);
  useEffect(() => {
    if (reduced) { from.current = to; setValue(to); return; }
    const start = performance.now();
    const begin = from.current;
    const duration = begin === 0 ? 900 : 400;
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setValue(Math.round(begin + (to - begin) * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(step); else from.current = to;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, reduced]);
  return <span className="tabular-nums">{value}</span>;
}

/** Compact bar for lists (build cards, pages): the value, the target tick, no labels. */
export function MiniRuler({ value, target, className }: { value: number | null; target: number; className?: string }) {
  const pct = value == null ? 0 : Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <span className={`mm-mini${value != null && value >= target ? ' is-reached' : ''}${className ? ` ${className}` : ''}`} style={{ '--v': pct, '--target': Math.round(target * 100) } as CSSProperties} aria-hidden>
      <i />
    </span>
  );
}

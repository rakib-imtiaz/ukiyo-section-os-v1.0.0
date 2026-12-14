// Settings, one topic at a time (owner notes 2026-12-13: "too many things shown at once … distribute it,
// make it organized"). Shared by the desktop Settings (factory/SettingsPanel.tsx) and the web Settings
// (hosted/SettingsPage.tsx), so both look and work the same:
// - a topic list on the left (a row of chips on narrow screens); one topic on screen; the switch fades
//   (150 ms; none with Animations off or reduced motion);
// - each topic opens with a head (icon, name, one line, "Reset this section") and 1–3 main choices;
//   the exact sliders sit under a closed "Fine-tune" part;
// - one line of help per option, the rest in a small "i" tip.
// The AI engine page (engine/EnginePage.tsx) uses the same rows, choices, tips and Fine-tune.
// Styles: settings.css (prefix st-).
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { ChevronDown, Info, Moon, RotateCcw, SlidersHorizontal, Sun } from 'lucide-react';
import { Switch } from '../factory/ui';
import { animationsEnabled, motionOff, setAnimationsEnabled, systemReducedMotion } from '../motion';
import './settings.css';

export interface SettingsTopic<T extends string = string> { id: T; label: string; icon: ReactNode; danger?: boolean }

/** The page's scrolling box (the app's main area), or null for the window. */
const scrollBox = (node: HTMLElement | null) => node?.closest<HTMLElement>('.glass-main') ?? null;

/** The app's top bar stays on top while the page scrolls (glass.css .glass-topbar, sticky; hidden on the
 *  wide web app). Sets --sticky-top on the node to its height, so sticky lists and scroll targets sit
 *  under it instead of behind it. */
export function useStickyTop(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const node = ref.current;
    const bar = node?.closest('.glass-main')?.querySelector<HTMLElement>('.glass-topbar');
    if (!node) return;
    const set = () => {
      const style = bar ? getComputedStyle(bar) : null;
      const height = bar && style && style.display !== 'none' && style.position === 'sticky' ? bar.offsetHeight : 0;
      node.style.setProperty('--sticky-top', `${height}px`);
    };
    set();
    const observer = bar && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(set) : null;
    if (bar) observer?.observe(bar);
    window.addEventListener('resize', set);
    return () => { observer?.disconnect(); window.removeEventListener('resize', set); };
  }, [ref]);
}

export function SettingsLayout<T extends string>({ topics, value, onChange, label = 'Settings topics', children }: {
  topics: Array<SettingsTopic<T>>; value: T; onChange: (id: T) => void; label?: string; children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  useStickyTop(root);
  const choose = (id: T) => {
    if (id === value) return;
    onChange(id);
    // A long topic left scrolled down: the next one starts at its top (not off screen).
    const box = scrollBox(root.current);
    const top = root.current ? root.current.getBoundingClientRect().top - (box?.getBoundingClientRect().top ?? 0) : 0;
    const covered = box?.querySelector<HTMLElement>('.glass-topbar')?.offsetHeight ?? 0;
    if (top < covered) (box ?? window).scrollBy({ top: top - covered - 16 });
  };
  // Narrow screens: the topics are a row of chips that scrolls sideways; the open one is always in view.
  useEffect(() => {
    const list = root.current?.querySelector<HTMLElement>('.st-nav ul');
    const chip = list?.querySelector<HTMLElement>(`[data-topic="${value}"]`);
    if (!list || !chip || list.scrollWidth <= list.clientWidth) return;
    const left = chip.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft;
    if (left < list.scrollLeft || left + chip.offsetWidth > list.scrollLeft + list.clientWidth) list.scrollLeft = Math.max(0, left - 16);
  }, [value]);
  const onKey = (event: KeyboardEvent<HTMLUListElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const index = topics.findIndex((topic) => topic.id === value);
    const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1;
    const next = topics[(index + step + topics.length) % topics.length];
    choose(next.id);
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-topic="${next.id}"]`)?.focus());
  };
  return (
    <div className="st-wrap" ref={root}>
      <div className="st">
        <nav className="st-nav" aria-label={label}>
          <ul onKeyDown={onKey}>
            {topics.map((topic) => (
              <li key={topic.id}>
                <button type="button" data-topic={topic.id} className={`st-nav__item${topic.danger ? ' is-danger' : ''}`}
                  aria-current={topic.id === value ? 'true' : undefined} onClick={() => choose(topic.id)}>
                  <span className="st-nav__icon" aria-hidden>{topic.icon}</span><span>{topic.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
        {/* key: a new topic is a new panel, so it fades in (settings.css .st-panel). */}
        <div className="st-panel" key={value}>{children}</div>
      </div>
    </div>
  );
}

/** A topic's head: icon, name, one line, and "Reset this section" (puts this topic's defaults in the
 *  unsaved changes; Save keeps them). */
export function TopicHead({ icon, title, intro, onReset, resetDisabled, danger }: {
  icon: ReactNode; title: string; intro: string; onReset?: () => void; resetDisabled?: boolean; danger?: boolean;
}) {
  return (
    <header className={`st-head${danger ? ' is-danger' : ''}`}>
      <span className="st-head__icon" aria-hidden>{icon}</span>
      <div className="st-head__text"><h3>{title}</h3><p>{intro}</p></div>
      {onReset && <button type="button" className="st-btn st-reset" onClick={onReset} disabled={resetDisabled} title={resetDisabled ? 'Already on the defaults' : undefined}><RotateCcw aria-hidden /> Reset this section</button>}
    </header>
  );
}

/** A small "i": the longer explanation, on hover, focus or a tap. */
export function InfoTip({ text, label }: { text: string; label: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <span className={`st-info${open ? ' is-open' : ''}`} onMouseLeave={() => setOpen(false)}>
      <button type="button" aria-label={`More about ${label}`} aria-describedby={id} onClick={() => setOpen((value) => !value)} onBlur={() => setOpen(false)}>
        <Info aria-hidden />
      </button>
      <span role="tooltip" id={id} className="st-info__tip">{text}</span>
    </span>
  );
}

/** A group of flat rows, with an optional small title. */
export function Group({ title, children, className }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`st-group${className ? ` ${className}` : ''}`}>
      {title && <h4 className="st-group__title">{title}</h4>}
      <div className="st-rows">{children}</div>
    </section>
  );
}

/** One option: name (with an optional "i"), one line of help, its control on the right. */
export function Row({ title, help, info, control, children, className }: {
  title: ReactNode; help?: ReactNode; info?: string; control?: ReactNode; children?: ReactNode; className?: string;
}) {
  return (
    <div className={`st-row${className ? ` ${className}` : ''}`}>
      <div className="st-row__text">
        <p className="st-row__title">{title}{info && <InfoTip text={info} label={typeof title === 'string' ? title : 'this option'} />}</p>
        {help && <p className="st-row__help">{help}</p>}
      </div>
      {control && <div className="st-row__control">{control}</div>}
      {children}
    </div>
  );
}

export interface PresetOption<T extends string> { id: T; label: string; detail: string; tag?: string; icon?: ReactNode }

/** The topic's main choice: 1–3 named presets. value null: the exact values were changed in Fine-tune ("Custom"). */
export function Presets<T extends string>({ label, help, info, options, value, onChange, disabled, note }: {
  label: string; help?: ReactNode; info?: string; options: Array<PresetOption<T>>; value: T | null; onChange: (id: T) => void; disabled?: boolean; note?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="st-row st-row--stack">
      <div className="st-row__text">
        <p className="st-row__title" id={id}>{label}{info && <InfoTip text={info} label={label} />}{value == null && <span className="st-custom">Custom</span>}</p>
        {help && <p className="st-row__help">{help}</p>}
      </div>
      <div className="st-presets" role="radiogroup" aria-labelledby={id} style={{ '--n': options.length } as React.CSSProperties}>
        {options.map((option) => (
          <button key={option.id} type="button" role="radio" aria-checked={value === option.id} className="st-preset" disabled={disabled} onClick={() => onChange(option.id)}>
            <b>{option.icon}{option.label}{option.tag && <em>{option.tag}</em>}</b>
            <small>{option.detail}</small>
          </button>
        ))}
      </div>
      {note && <p className="st-row__note">{note}</p>}
    </div>
  );
}

/** The exact values, closed until asked for. */
export function FineTune({ label = 'Fine-tune', summary, children }: { label?: string; summary?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={`st-fine${open ? ' is-open' : ''}`}>
      <button type="button" className="st-fine__toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen((value) => !value)}>
        <SlidersHorizontal aria-hidden /><span>{label}</span>{summary && <small>{summary}</small>}<ChevronDown className="st-fine__chev" aria-hidden />
      </button>
      {open && <div className="st-fine__body" id={id}>{children}</div>}
    </div>
  );
}

// ── Weights as one bar ─────────────────────────────────────────────────────────────────────────────
export interface WeightPart { key: string; label: string; value: number }

/** Whole percentages in steps of 5 that add up to 100 (the server balances the saved values too). */
export function weightPercents(values: number[]): number[] {
  const total = values.reduce((sum, value) => sum + Math.max(0, value), 0);
  if (total <= 0) return values.map((_, index) => (index === 0 ? 100 - 5 * Math.floor(100 / values.length / 5) * (values.length - 1) : 5 * Math.floor(100 / values.length / 5)));
  const raw = values.map((value) => (Math.max(0, value) / total) * 100);
  const rounded = raw.map((value) => Math.round(value / 5) * 5);
  // Rounding can miss 100 by 5: the largest part takes the difference.
  const diff = 100 - rounded.reduce((sum, value) => sum + value, 0);
  if (diff) { const biggest = rounded.indexOf(Math.max(...rounded)); rounded[biggest] += diff; }
  return rounded;
}

/** Three parts of one whole: two handles between them; drag, or arrow keys (5 % a step). */
export function WeightBar({ parts, onChange, label }: { parts: WeightPart[]; onChange: (values: Record<string, number>) => void; label: string }) {
  const bar = useRef<HTMLDivElement>(null);
  const pct = weightPercents(parts.map((part) => part.value));
  const edges = [pct[0], pct[0] + pct[1]];
  const emit = (a: number, b: number) => {
    const next = [a, b - a, 100 - b];
    onChange(Object.fromEntries(parts.map((part, index) => [part.key, Math.round(next[index]) / 100])));
  };
  const move = (handle: 0 | 1, to: number) => {
    const snapped = Math.max(0, Math.min(100, Math.round(to / 5) * 5));
    if (handle === 0) emit(Math.min(snapped, edges[1]), edges[1]);
    else emit(edges[0], Math.max(snapped, edges[0]));
  };
  const fromPointer = (event: PointerEvent) => {
    const box = bar.current?.getBoundingClientRect();
    return box ? ((event.clientX - box.left) / box.width) * 100 : 0;
  };
  const handleProps = (handle: 0 | 1) => ({
    role: 'slider' as const, tabIndex: 0, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': edges[handle],
    'aria-label': handle === 0 ? `${parts[0].label} and ${parts[1].label}` : `${parts[1].label} and ${parts[2].label}`,
    'aria-valuetext': parts.map((part, index) => `${part.label} ${pct[index]}%`).join(', '),
    onPointerDown: (event: PointerEvent<HTMLSpanElement>) => { event.currentTarget.setPointerCapture(event.pointerId); event.preventDefault(); },
    onPointerMove: (event: PointerEvent<HTMLSpanElement>) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) move(handle, fromPointer(event)); },
    onKeyDown: (event: KeyboardEvent<HTMLSpanElement>) => {
      const step = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[event.key];
      if (step) { event.preventDefault(); move(handle, edges[handle] + step); }
      else if (event.key === 'Home') { event.preventDefault(); move(handle, 0); }
      else if (event.key === 'End') { event.preventDefault(); move(handle, 100); }
    },
    style: { left: `${edges[handle]}%` },
  });
  return (
    <div className="st-weights">
      <p className="st-row__title">{label}</p>
      <div className="st-weights__bar" ref={bar}>
        {parts.map((part, index) => (
          <span key={part.key} className={`st-weights__part is-${index}`} style={{ width: `${pct[index]}%` }} title={`${part.label}: ${pct[index]}%`}>
            {pct[index] >= 12 && <b>{pct[index]}%</b>}
          </span>
        ))}
        <span className="st-weights__handle" {...handleProps(0)} />
        <span className="st-weights__handle" {...handleProps(1)} />
      </div>
      <ul className="st-weights__legend">
        {parts.map((part, index) => <li key={part.key}><i className={`is-${index}`} aria-hidden /><span>{part.label}</span><b>{pct[index]}%</b></li>)}
      </ul>
    </div>
  );
}

/** "Unsaved changes · Undo · Save settings": slides up from the bottom while there is something to save. */
export function SaveBar({ dirty, saving, onSave, onUndo }: { dirty: boolean; saving: boolean; onSave: () => void; onUndo: () => void }) {
  return (
    <div className={`st-save${dirty ? ' is-on' : ''}`} aria-hidden={!dirty}>
      <div className="st-save__box">
        <span>Unsaved changes</span>
        <button type="button" className="st-btn" onClick={onUndo} disabled={!dirty || saving} tabIndex={dirty ? 0 : -1}>Undo</button>
        <button type="button" className="st-btn st-btn--main" onClick={onSave} disabled={!dirty || saving} tabIndex={dirty ? 0 : -1}>{saving ? 'Saving…' : 'Save settings'}</button>
      </div>
    </div>
  );
}

/** Scroll behaviour that respects Animations off and reduced motion. */
export const scrollBehavior = (): ScrollBehavior => (motionOff() ? 'auto' : 'smooth');

// ── General: the same two rows in both apps ────────────────────────────────────────────────────────
export type Look = { dark: boolean; onChange: (dark: boolean) => void };

/** Look: White or Dark, at once (the web app's account menu has the same switch; the desktop app's is only here). */
export function LookRow({ look }: { look: Look }) {
  return (
    <Presets label="Look" help="Applies at once." value={look.dark ? 'dark' : 'light'}
      onChange={(id) => { if ((id === 'dark') !== look.dark) look.onChange(id === 'dark'); }}
      options={[{ id: 'light', label: 'White', icon: <Sun aria-hidden />, detail: 'Ink on white.' }, { id: 'dark', label: 'Dark', icon: <Moon aria-hidden />, detail: 'Light text on onyx.' }]} />
  );
}

/** Animations on or off (motion.ts; off also when the computer asks for reduced motion). Applies at once. */
export function AnimationsRow() {
  const [on, setOn] = useState(animationsEnabled);
  const system = systemReducedMotion();
  return (
    <Row title="Show animations" info="Moving pictures, the spinning cube, flowing lines and page changes. Everything still works with them off."
      help={system ? 'Your computer is set to reduce motion, so animations are already off.' : 'Turn this off if Manasites feels slow or your computer gets hot.'}
      control={<Switch checked={on && !system} disabled={system} onCheckedChange={(value) => { setOn(value); setAnimationsEnabled(value); }} aria-label="Show animations" />} />
  );
}

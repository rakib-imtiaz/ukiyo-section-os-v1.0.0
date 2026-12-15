// Small parts of the Live code workspace shell (agent B, chat v2): a menu that opens from a button, a
// dialog, and the presence hook that keeps a layer mounted while it fades out. Motion (plan 5.9):
// menus 120 ms in / 90 ms out, dialogs 180 ms in / 120 ms out, only opacity and transform; none under
// Calm or reduced motion (motionOff(): the layer mounts and unmounts at once). Esc closes the top layer
// only: each layer takes the key first (capture phase) and marks it handled, so Back does not run.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from 'react';
import { X } from 'lucide-react';
import { motionOff } from '../../motion';

/** Keeps a layer mounted through its exit. `state` drives the CSS ([data-state='open'|'closed']). */
export function useLayer(open: boolean, outMs: number) {
  const [mounted, setMounted] = useState(open);
  const [state, setState] = useState<'open' | 'closed'>(open ? 'open' : 'closed');
  useLayoutEffect(() => {
    if (open) {
      setMounted(true);
      if (motionOff()) { setState('open'); return; }
      // One frame in the closed state first, so the browser has a start for the transition. A timer
      // backs up requestAnimationFrame (paused in a hidden tab).
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => setState('open')));
      const timer = window.setTimeout(() => setState('open'), 60);
      return () => { cancelAnimationFrame(raf); window.clearTimeout(timer); };
    }
    setState('closed');
    if (motionOff()) { setMounted(false); return; }
    const timer = window.setTimeout(() => setMounted(false), outMs);
    return () => window.clearTimeout(timer);
  }, [open, outMs]);
  return { mounted, state };
}

/** Esc on this layer: handled here, never passed on (Back must not run). */
function useEscape(active: boolean, onEscape: () => void) {
  const saved = useRef(onEscape);
  saved.current = onEscape;
  useEffect(() => {
    if (!active) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      saved.current();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [active]);
}

export interface MenuItem {
  key: string;
  label: string;
  /** A second line in grey (what the item does, or why it is off). */
  note?: string;
  icon?: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  destructive?: boolean;
  /** A line above this item. */
  divider?: boolean;
}

/**
 * A button that opens a short menu under it. Arrow keys move between items; Esc and a click outside
 * close it and give the focus back to the button.
 */
export function Menu({ label, trigger, items, align = 'end', className, triggerClassName, title, head, width }: {
  /** The button's accessible name (and the menu's). */
  label: string;
  trigger: ReactNode;
  items: MenuItem[];
  align?: 'start' | 'end';
  className?: string;
  triggerClassName?: string;
  title?: string;
  /** An optional line at the top of the menu. */
  head?: ReactNode;
  width?: number;
}) {
  const [open, setOpen] = useState(false);
  const { mounted, state } = useLayer(open, 90);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = useCallback((focus = true) => { setOpen(false); if (focus) button.current?.focus({ preventScroll: true }); }, []);
  useEscape(open, () => close());
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) close(false); };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [open, close]);
  useEffect(() => {
    if (open && state === 'open') list.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus({ preventScroll: true });
  }, [open, state]);
  const move = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const rows = [...(list.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])];
    if (!rows.length) return;
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1 : event.key === 'ArrowDown' ? (at + 1) % rows.length : (at - 1 + rows.length) % rows.length;
    rows[next].focus();
  };
  return (
    <div className={`cw-menu${className ? ` ${className}` : ''}`} ref={box}>
      <button ref={button} type="button" className={triggerClassName ?? 'cw-icon'} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-label={label} title={title ?? label} onClick={() => setOpen((value) => !value)}>
        {trigger}
      </button>
      {mounted && (
        <div ref={list} id={id} role="menu" aria-label={label} className={`cw-pop cw-pop--${align}`} data-state={state} onKeyDown={move} style={width ? { width } : undefined}>
          {head && <div className="cw-pop__head">{head}</div>}
          {items.map((item) => (
            <div key={item.key} className="cw-pop__group">
              {item.divider && <div className="cw-pop__line" role="separator" />}
              <button type="button" role="menuitem" disabled={item.disabled} className={`cw-pop__item${item.destructive ? ' is-danger' : ''}`}
                onClick={() => { close(); item.onSelect(); }}>
                {item.icon && <span className="cw-pop__icon" aria-hidden>{item.icon}</span>}
                <span className="cw-pop__text"><b>{item.label}</b>{item.note && <small>{item.note}</small>}</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * A dialog over the workspace: a scrim and a centred panel. The focus moves into it, stays in it
 * (Tab wraps) and goes back to the element that had it before. Esc and a click on the scrim close it.
 */
export function ShellDialog({ open, onClose, title, children, foot, labelledBy, initialFocus, tone, size = 'md' }: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** The button row. */
  foot: ReactNode;
  labelledBy?: string;
  /** The element to focus first (else the first button of the foot). */
  initialFocus?: RefObject<HTMLElement | null>;
  tone?: 'danger';
  size?: 'md' | 'lg';
}) {
  const { mounted, state } = useLayer(open, 120);
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const titleId = useId();
  useEscape(open, onClose);
  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement as HTMLElement | null;
    const frame = requestAnimationFrame(() => {
      const first = initialFocus?.current ?? panel.current?.querySelector<HTMLElement>('.cw-dlg__foot button:not(:disabled)') ?? panel.current;
      first?.focus({ preventScroll: true });
    });
    return () => { cancelAnimationFrame(frame); opener.current?.focus?.({ preventScroll: true }); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const trap = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab' || !panel.current) return;
    const focusable = [...panel.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  if (!mounted) return null;
  return (
    <div className="cw-dlg" data-state={state}>
      <div className="cw-dlg__scrim" onClick={onClose} aria-hidden />
      <div ref={panel} className={`cw-dlg__panel cw-dlg__panel--${size}${tone === 'danger' ? ' is-danger' : ''}`} role="dialog" aria-modal="true"
        aria-labelledby={labelledBy ?? titleId} tabIndex={-1} onKeyDown={trap}>
        <div className="cw-dlg__head">
          <h3 id={titleId}>{title}</h3>
          <button type="button" className="cw-icon" aria-label="Close" title="Close (Esc)" onClick={onClose}><X aria-hidden /></button>
        </div>
        <div className="cw-dlg__body">{children}</div>
        <div className="cw-dlg__foot">{foot}</div>
      </div>
    </div>
  );
}

/** The window's width, live (the layout rules of plan 5.1). Server render: 1440. */
export function useWindowWidth(): number {
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1440 : window.innerWidth));
  useEffect(() => {
    const update = () => setWidth(window.innerWidth);
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return width;
}

/** Layout breakpoints of plan 5.1. */
export const WIDE_RAIL = 1680;
export const NARROW_BAR = 1100;
export const ONE_PANE = 840;

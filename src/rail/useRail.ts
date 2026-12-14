// The side rail's moving parts, shared by the web app's rail (hosted/WorkspaceRail.tsx) and the desktop
// app's rail (DesktopRail.tsx), so both fold, show tooltips and slide the highlight the same way.
// - Fold: the button in the logo row (RailHead.tsx) folds it to its icons (68 px); the choice is kept on this device.
// - Tooltips: folded, the words are hidden, so an item's name fades in beside the rail (`data-tip`).
// - Highlight: the pill slides to the open page (the item with aria-current="page") and follows the fold.
import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type MouseEvent } from 'react';

function readCollapsed(key: string) {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(key) === 'collapsed'; } catch { return false; }
}

export interface RailHint { text: string; top: number; on: boolean; moving: boolean }
export interface RailPill { top: number; height: number; ready: boolean }

/** `deps`: what changes the open page (the view, the role): the highlight measures again. */
export function useRail(storageKey: string, deps: readonly unknown[]) {
  const [collapsed, setCollapsed] = useState(() => readCollapsed(storageKey));
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem(storageKey, next ? 'collapsed' : 'open'); } catch { /* private mode: only this visit */ }
  };
  /** The `data-tip` of an item: its name, only while folded. */
  const tip = (label: string) => (collapsed ? label : undefined);
  const rail = useRef<HTMLElement>(null);
  const nav = useRef<HTMLElement>(null);
  // `moving`: it was already showing, so it glides to the next item instead of popping in there.
  const [hint, setHint] = useState<RailHint | null>(null);
  const hideHint = () => setHint((previous) => (previous?.on ? { ...previous, on: false, moving: false } : previous));
  const showHint = (event: MouseEvent | FocusEvent) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-tip]');
    if (!collapsed || !target || !rail.current) { hideHint(); return; }
    const box = target.getBoundingClientRect();
    const top = box.top - rail.current.getBoundingClientRect().top + box.height / 2;
    const text = target.dataset.tip ?? '';
    setHint((previous) => (previous?.on && previous.text === text ? previous : { text, top, on: true, moving: Boolean(previous?.on) }));
  };
  const [pill, setPill] = useState<RailPill | null>(null);
  const measurePill = () => {
    // A link (web app) or a button (desktop app).
    const active = nav.current?.querySelector<HTMLElement>('[aria-current="page"]');
    setPill((previous) => {
      if (!active) return null;
      const next = { top: active.offsetTop, height: active.offsetHeight, ready: previous != null };
      return previous && previous.top === next.top && previous.height === next.height && previous.ready === next.ready ? previous : next;
    });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the caller lists what moves the open page
  useLayoutEffect(measurePill, [...deps, collapsed]);
  // Measure again when the rail changes size: the web font arrives after the first measure (each row
  // grows a little, so a lower row was off by more), and the window can change size.
  useEffect(() => {
    const box = nav.current;
    if (!box) return;
    let frame = 0;
    const again = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measurePill); };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(again);
    observer?.observe(box);
    void document.fonts?.ready.then(again).catch(() => {});
    return () => { observer?.disconnect(); cancelAnimationFrame(frame); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- measurePill reads refs only
  }, []);
  useLayoutEffect(() => { if (!collapsed) setHint(null); }, [collapsed]);
  return { collapsed, toggle, tip, rail, nav, hint, showHint, hideHint, pill };
}

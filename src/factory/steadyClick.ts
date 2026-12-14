// "Start building" reacts only to a full, steady click on itself (owner 2026-12-13: after "Options ·
// Change" the page jumped and the next click landed on Start building). A normal browser click already
// needs the pointer to go down and up on the same element; this also needs the press to begin on the
// button itself, the button not to move while pressed, and the page to have stood still for a moment
// before the press. Keyboard clicks (Enter, Space) always count.
import { useEffect, useRef, type MouseEvent, type PointerEvent, type RefObject } from 'react';

/** Where the button was when the pointer went down on it, and when. */
export interface Press { x: number; y: number; at: number }

/** How long the page must stand still before a press counts. */
export const SETTLE_MS = 400;

export function steadyClick({ keyboard, press, now, changedAt, settleMs = SETTLE_MS }: {
  keyboard: boolean; press: Press | null; now: { x: number; y: number }; changedAt: number; settleMs?: number;
}): boolean {
  if (keyboard) return true;
  if (!press) return false;                                                     // the press began somewhere else
  if (Math.abs(now.x - press.x) > 1 || Math.abs(now.y - press.y) > 1) return false; // it moved under the pointer
  return press.at - changedAt >= settleMs;                                      // the page had just changed
}

/**
 * Props for the button, and `changed()` to call when the page is about to change (options open or close).
 * While `active`, a watch on `area` also counts any change of its height (the pages list, an alert) as
 * "the page changed". `action` runs only for a steady click.
 */
export function useSteadyClick(action: () => void, area: RefObject<HTMLElement | null>, active = true) {
  const press = useRef<Press | null>(null);
  const changedAt = useRef(0);
  useEffect(() => {
    const box = area.current;
    if (!active || !box || typeof ResizeObserver === 'undefined') return;
    let last = -1;
    const watch = new ResizeObserver(([entry]) => {
      const height = Math.round(entry.contentRect.height);
      if (height !== last) { last = height; changedAt.current = Date.now(); }
    });
    watch.observe(box);
    return () => watch.disconnect();
  }, [area, active]);
  const props = {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      const rect = event.currentTarget.getBoundingClientRect();
      press.current = { x: rect.left, y: rect.top, at: Date.now() };
    },
    onClick: (event: MouseEvent<HTMLElement>) => {
      const rect = event.currentTarget.getBoundingClientRect();
      const ok = steadyClick({ keyboard: event.detail === 0, press: press.current, now: { x: rect.left, y: rect.top }, changedAt: changedAt.current });
      press.current = null;
      if (ok) action();
    },
  };
  const changed = () => { changedAt.current = Date.now(); };
  return [props, changed] as const;
}

import { useLayoutEffect, type RefObject } from 'react';

/** The nearest box that scrolls this one (null: the page itself scrolls). */
function scrollParent(node: HTMLElement): HTMLElement | null {
  for (let parent = node.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(parent).overflowY)) return parent;
  }
  return null;
}

/** Step 1: the height that reaches the area's bottom, less the gap. Never under min. */
export const fillTarget = (areaBottom: number, top: number, min: number, gap: number) => Math.max(min, Math.floor(areaBottom - top - gap));

/** Step 2: what sits under the box (page padding, a note) must still fit, so give back what overflows. Never under min. */
export const giveBack = (height: number, over: number, min: number) => (over > 0 && height > min ? Math.max(min, height - over) : height);

/**
 * Grow a box down to the bottom of its scroll area, so a tall window has no empty space under it,
 * without giving the page a scrollbar (owner 2026-12-09: "make the height bigger if we have space but
 * not introduce any scrollbar"). Only on a build's own page (`.bpage`) and wider than 640 px. `min`
 * stays the least height: a short window keeps today's size and scrolls as before. The box's own
 * lists keep scrolling inside it.
 */
export function useFillHeight(ref: RefObject<HTMLElement | null>, { min, gap = 24 }: { min: number; gap?: number }) {
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const scroller = scrollParent(box);
    const root = scroller ?? document.scrollingElement ?? document.documentElement;
    const page = box.closest<HTMLElement>('.bpage');
    let frame = 0;
    const fit = () => {
      frame = 0;
      if (!box.isConnected) return;
      if (!page || window.innerWidth < 640) { box.style.height = ''; return; }
      const areaBottom = scroller ? scroller.getBoundingClientRect().bottom : window.innerHeight;
      // The box's top as if the page were not scrolled.
      const top = box.getBoundingClientRect().top + root.scrollTop;
      const height = fillTarget(areaBottom, top, min, gap);
      box.style.height = `${height}px`;
      const fitted = giveBack(height, root.scrollHeight - root.clientHeight, min);
      if (fitted !== height) box.style.height = `${fitted}px`;
    };
    const later = () => { if (!frame) frame = requestAnimationFrame(fit); };
    fit();
    window.addEventListener('resize', later);
    // The page above the box can change height (the header wraps, the menu becomes a row, a card opens).
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(later);
    if (page) watch?.observe(page);
    if (scroller) watch?.observe(scroller);
    return () => {
      window.removeEventListener('resize', later);
      watch?.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ref, min, gap]);
}

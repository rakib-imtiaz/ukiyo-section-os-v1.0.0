// Keeps a pop-up in the page while it fades out, so closing animates as well as opening.
//   const pop = usePresence(open);
//   {pop.mounted && <div className="cs-pop" data-state={pop.state}>…</div>}
// The CSS plays the open animation on mount and the close animation on data-state="closed"
// (clean.css, "Pop-ups"). With reduced motion the pop-up goes at once.
import { useEffect, useState } from 'react';

export const POP_EXIT_MS = 150;

const reducedMotion = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function usePresence(open: boolean, exitMs = POP_EXIT_MS): { mounted: boolean; state: 'open' | 'closed' } {
  const [leaving, setLeaving] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  // Closed this render after being open: keep it mounted for the exit (state set during render, React's
  // "adjust state on prop change" pattern, so there is no frame where it vanishes).
  if (open !== wasOpen) {
    setWasOpen(open);
    setLeaving(!open && !reducedMotion());
  }
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => setLeaving(false), exitMs);
    return () => window.clearTimeout(timer);
  }, [leaving, exitMs]);
  return { mounted: open || leaving, state: open ? 'open' : 'closed' };
}

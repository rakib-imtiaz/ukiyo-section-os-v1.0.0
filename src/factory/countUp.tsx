// Numbers that count up to their value (Builds home v2, the credits card). "Reduce motion" shows the
// value at once; a server render shows it too.
import { useEffect, useRef, useState } from 'react';

export const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** A number that counts from its last value to the new one (from 0 the first time). */
export function useCountUp(target: number, ms = 900) {
  const [value, setValue] = useState(() => (typeof window === 'undefined' || reducedMotion() ? target : 0));
  const shown = useRef(value);
  useEffect(() => {
    if (reducedMotion()) { shown.current = target; setValue(target); return; }
    const begin = shown.current; const start = performance.now(); let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / ms);
      const next = begin + (target - begin) * (1 - Math.pow(1 - progress, 3));
      shown.current = next; setValue(next);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, ms]);
  return value;
}
export function CountUp({ value, format = (shown) => String(Math.round(shown)), ms }: { value: number; format?: (shown: number) => string; ms?: number }) {
  return <>{format(useCountUp(value, ms))}</>;
}


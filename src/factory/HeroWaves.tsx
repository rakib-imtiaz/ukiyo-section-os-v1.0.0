// Waves of light over the Builds home card's grid (owner 2026-12-09: "this wave should be more
// randomized and frequent ... like a wave from multiple sides in different colors and visuals").
// Every 0.7–2.1 s a ring starts at a random point on one of the card's four edges (the right edge, near
// the lime glow, a little more often), in one of four colours, with its own width, reach and speed. The
// grid lines light up where the ring passes. CSS: `.cs-waves` / `.cs-wave` in src/hosted/clean.css.
// Calm and reduced motion: no waves at all (the card keeps its still glow).
import { useEffect, useRef } from 'react';
import { motionOff } from '../motion';

export interface WaveSpec { x: number; y: number; hue: 1 | 2 | 3 | 4; width: number; reach: number; seconds: number }

/** At most this many waves at once: enough to cross, never a mess. */
export const MAX_WAVES = 6;

/** One wave for a card of this size. `random` returns 0 ≤ n < 1 (Math.random, or a fixed list in tests). */
export function waveSpec(cardWidth: number, cardHeight: number, random: () => number = Math.random): WaveSpec {
  const between = (low: number, high: number) => low + random() * (high - low);
  // 0 top, 1 right, 2 bottom, 3 left. The right edge (the glow's side) gets about half of them.
  const side = random() < 0.35 ? 1 : Math.min(3, Math.floor(random() * 4));
  const along = Math.round(between(0, 100));
  const [x, y] = ([[along, 0], [100, along], [along, 100], [0, along]] as const)[side];
  const hue = (1 + Math.min(3, Math.floor(random() * 4))) as WaveSpec['hue'];
  const diagonal = Math.hypot(cardWidth, cardHeight);
  return {
    x, y, hue,
    width: Math.round(between(15, 50)),
    reach: Math.round(diagonal * between(0.55, 1.05)),
    seconds: Number(between(3.6, 6.4).toFixed(2)),
  };
}

/** The wait before the next wave, in ms. */
export const nextWaveMs = (random: () => number = Math.random) => Math.round(700 + random() * 1400);

/** The wave layer. Put it first inside `.cs-hero__card`. */
export function HeroWaves() {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const layer = box.current;
    const card = layer?.parentElement;
    if (!layer || !card) return;
    let timer = 0;
    let seen = true;
    const spawn = () => {
      if (!seen || document.hidden || motionOff() || layer.childElementCount >= MAX_WAVES) return;
      const { width, height } = card.getBoundingClientRect();
      if (!width || !height) return;
      const wave = waveSpec(width, height);
      const ring = document.createElement('i');
      ring.className = 'cs-wave';
      ring.style.cssText = `--x:${wave.x}%;--y:${wave.y}%;--c:var(--csw-${wave.hue});--w:${wave.width}px;--to:${wave.reach}px;--d:${wave.seconds}s`;
      ring.addEventListener('animationend', () => ring.remove(), { once: true });
      // A ring whose animation never runs (motion switched off meanwhile) still goes.
      window.setTimeout(() => ring.remove(), wave.seconds * 1000 + 500);
      layer.append(ring);
    };
    const loop = () => { spawn(); timer = window.setTimeout(loop, nextWaveMs()); };
    loop();
    // Off screen: no new waves (the timer keeps ticking, but cheaply).
    const watch = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; });
    watch?.observe(card);
    // Calm switched on: the waves on screen go at once.
    const onMotion = () => { if (motionOff()) layer.replaceChildren(); };
    window.addEventListener('manasites:motion', onMotion);
    return () => {
      window.clearTimeout(timer);
      watch?.disconnect();
      window.removeEventListener('manasites:motion', onMotion);
      layer.replaceChildren();
    };
  }, []);
  return <span ref={box} className="cs-waves" aria-hidden />;
}

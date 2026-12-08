// v2 core: the beat timeline (src/data/v2-*.json from scripts/mix_v2.py), speed ramps, and the
// energetic effects: whip-pans with streak blur, zoom punches, flash frames, impact shake, RGB split,
// speed lines and word slams. Everything is a pure function of the frame.
import React, {createContext, useContext} from 'react';
import {AbsoluteFill, Easing, useCurrentFrame} from 'remotion';
import {C, SORA} from '../brand';
import {clamp01, useLayout} from '../kit';

export const FPS = 30;
export const BEAT = 15; // frames: 120 BPM at 30 fps

export type Word = {w: string; start: number; end: number};
export type Line = {id: string; text: string; start: number; end: number; words: Word[]};
export type SceneSpec = {id: string; from: number; to: number; fx: Fx};
export type Fx = 'whipL' | 'whipR' | 'whipU' | 'punch' | 'flash' | 'cut';
export type Hit = {t: number; k: 'big' | 'mid' | 'tick'};
export type TimelineV2 = {
  cut: string;
  fps: number;
  bpm: number;
  durationInFrames: number;
  duration: number;
  lines: Line[];
  marks: Record<string, number>;
  scenes: SceneSpec[];
  hits: Hit[];
  flash: number[];
  sections: [number, number, string][];
  hookHits: Record<string, Hit[]>;
  hookFlash: Record<string, number[]>;
};
export type Hook = 'a' | 'b' | 'c';

export const TLCtx = createContext<TimelineV2 | null>(null);
export const useTL = () => useContext(TLCtx)!;
/** Seconds of a named mark. */
export const useMark = () => {
  const tl = useTL();
  return (name: string) => {
    const v = tl.marks[name];
    if (v === undefined) throw new Error(`No mark ${name}`);
    return v;
  };
};
export const f30 = (s: number) => Math.round(s * FPS);

// ---------- easing ----------
export const outExpo = Easing.bezier(0.16, 1, 0.3, 1);
export const inExpo = Easing.bezier(0.7, 0, 0.84, 0);
export const inOut = Easing.bezier(0.65, 0, 0.35, 1);
export const prog = (f: number, a: number, b: number, curve = inOut) => curve(clamp01((f - a) / Math.max(1e-6, b - a)));
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
/** Deterministic pseudo-random 0..1. */
export const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// ---------- speed ramps ----------
/** [local frame where this speed starts, speed]; the first entry's frame is ignored. */
export type Seg = [number, number];
const speedAt = (x: number, segs: Seg[], blend: number) => {
  let v = segs[0][1];
  for (let i = 1; i < segs.length; i += 1) {
    const [at, s] = segs[i];
    const p = clamp01((x - (at - blend / 2)) / blend);
    v += (s - v) * (p * p * (3 - 2 * p));
  }
  return v;
};
/** Content time (frames) at local frame f: the integral of the speed curve. Speeds ease over `blend` frames. */
export const ramp = (f: number, segs: Seg[], blend = 6) => {
  if (f <= 0) return f * segs[0][1];
  let t = 0;
  const whole = Math.floor(f);
  for (let k = 0; k < whole; k += 1) t += speedAt(k + 0.5, segs, blend);
  return t + (f - whole) * speedAt(whole + 0.5, segs, blend);
};
export const speedOf = (f: number, segs: Seg[], blend = 6) => speedAt(f, segs, blend);

// ---------- streak (directional motion) blur ----------
/** An SVG filter for a directional blur; use with `filter: url(#id)`. */
export const Streak: React.FC<{id: string; x: number; y?: number}> = ({id, x, y = 0}) => (
  <svg width={0} height={0} style={{position: 'absolute'}}>
    <defs>
      <filter id={id} x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
        <feGaussianBlur stdDeviation={`${Math.max(0, x).toFixed(1)} ${Math.max(0, y).toFixed(1)}`} />
      </filter>
    </defs>
  </svg>
);

// ---------- scene clip: in and out transitions ----------
export const PRE = 4; // frames of overlap on each side of a whip cut
export const isWhip = (fx: Fx) => fx === 'whipL' || fx === 'whipR' || fx === 'whipU';

export const Clip: React.FC<{
  id: string;
  dur: number;
  fxIn: Fx;
  fxOut: Fx | null;
  children: (f: number) => React.ReactNode;
}> = ({id, dur, fxIn, fxOut, children}) => {
  const L = useLayout();
  const raw = useCurrentFrame();
  const pre = isWhip(fxIn) ? PRE : 0;
  const f = raw - pre; // scene frame: 0 at the cut
  let x = 0;
  let y = 0;
  let s = 1;
  let blurX = 0;
  let blurY = 0;
  let op = 1;
  let plain = 0;
  // in
  if (isWhip(fxIn) && f < PRE) {
    const p = prog(f, -PRE, PRE, outExpo);
    const d = fxIn === 'whipU' ? L.H * 0.55 : L.W * 0.55;
    const off = (1 - p) * d * (fxIn === 'whipR' ? -1 : 1);
    if (fxIn === 'whipU') {
      y += off;
      blurY += (1 - p) * 46;
    } else {
      x += off;
      blurX += (1 - p) * 60;
    }
    op *= clamp01((f + PRE) / 3);
  } else if (fxIn === 'punch' && f < 8) {
    const p = prog(f, 0, 8, outExpo);
    s *= lerp(1.16, 1, p);
    plain += (1 - p) * 6;
  } else if (fxIn === 'flash' && f < 10) {
    s *= lerp(1.1, 1, prog(f, 0, 10, outExpo));
  }
  // out
  if (fxOut && isWhip(fxOut) && f > dur - PRE) {
    const p = prog(f, dur - PRE, dur + PRE, inExpo);
    const d = fxOut === 'whipU' ? L.H * 0.55 : L.W * 0.55;
    const off = p * d * (fxOut === 'whipR' ? 1 : -1);
    if (fxOut === 'whipU') {
      y += off;
      blurY += p * 46;
    } else {
      x += off;
      blurX += p * 60;
    }
    op *= 1 - clamp01((f - dur) / PRE);
  } else if (fxOut === 'punch' && f > dur - 3) {
    const p = prog(f, dur - 3, dur, inExpo);
    s *= lerp(1, 1.1, p);
    op *= 1 - p * 0.6;
  }
  const fid = `streak-${id}`;
  const streak = blurX > 0.5 || blurY > 0.5;
  return (
    <AbsoluteFill
      style={{
        opacity: op,
        transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${s.toFixed(4)})`,
        filter: streak ? `url(#${fid})` : plain > 0.3 ? `blur(${plain.toFixed(1)}px)` : undefined,
      }}
    >
      {streak && <Streak id={fid} x={blurX} y={blurY} />}
      {children(f)}
    </AbsoluteFill>
  );
};

// ---------- impacts ----------
const shakeAmp = {big: 16, mid: 9, tick: 0};
/** Camera shake and a zoom punch for hits (only on impacts). */
export const Impact: React.FC<{hits: Hit[]; children: React.ReactNode}> = ({hits, children}) => {
  const frame = useCurrentFrame();
  let dx = 0;
  let dy = 0;
  let zoom = 1;
  for (const h of hits) {
    const d = frame - h.t * FPS;
    if (d < 0 || d > 14) continue;
    const a = shakeAmp[h.k] * Math.exp(-d / 3.2);
    dx += a * Math.sin(d * 2.9 + h.t * 7);
    dy += a * 0.7 * Math.cos(d * 3.7 + h.t * 3);
    if (h.k !== 'tick') zoom += (h.k === 'big' ? 0.05 : 0.03) * Math.exp(-d / 3.5);
  }
  return <AbsoluteFill style={{transform: `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) scale(${zoom.toFixed(4)})`}}>{children}</AbsoluteFill>;
};

/** Short flash frames on the biggest cuts. */
export const Flash: React.FC<{times: number[]}> = ({times}) => {
  const frame = useCurrentFrame();
  let a = 0;
  for (const t of times) {
    const d = frame - Math.round(t * FPS);
    if (d >= 0 && d < 6) a = Math.max(a, [0.85, 0.55, 0.3, 0.15, 0.07, 0.02][d]);
  }
  if (a <= 0) return null;
  return <AbsoluteFill style={{background: '#F1F2FF', opacity: a, mixBlendMode: 'screen'}} />;
};

/** RGB split for a few frames: three channel copies offset sideways (used at most twice per film). */
export const RGBSplit: React.FC<{at: number[]; children: React.ReactNode}> = ({at, children}) => {
  const frame = useCurrentFrame();
  const hit = at.map((t) => frame - Math.round(t * FPS)).find((d) => d >= 0 && d < 5);
  if (hit === undefined) return <>{children}</>;
  const off = [14, 9, 5, 3, 1][hit];
  const ch = (id: string, dx: number) => (
    <AbsoluteFill key={id} style={{filter: `url(#${id})`, mixBlendMode: 'screen', transform: `translateX(${dx}px)`}}>
      {children}
    </AbsoluteFill>
  );
  return (
    <AbsoluteFill style={{background: '#000', isolation: 'isolate'}}>
      <svg width={0} height={0} style={{position: 'absolute'}}>
        <defs>
          <filter id="rgb-r" colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" />
          </filter>
          <filter id="rgb-g" colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" />
          </filter>
          <filter id="rgb-b" colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" />
          </filter>
        </defs>
      </svg>
      {ch('rgb-r', -off)}
      {ch('rgb-g', 0)}
      {ch('rgb-b', off)}
    </AbsoluteFill>
  );
};

/** Fast-forward streaks: thin lines racing across the frame. */
export const SpeedLines: React.FC<{f: number; amount: number; dir?: 1 | -1}> = ({f, amount, dir = -1}) => {
  const L = useLayout();
  if (amount <= 0.01) return null;
  const n = 34;
  return (
    <AbsoluteFill style={{pointerEvents: 'none', opacity: amount}}>
      {Array.from({length: n}, (_, i) => {
        const len = 180 + hash(i) * 520;
        const v = 70 + hash(i + 50) * 110;
        const span = L.W + len;
        const x0 = ((f * v + hash(i + 9) * span * 3) % span) - len;
        const x = dir < 0 ? L.W - x0 - len : x0;
        const y = hash(i + 20) * L.H;
        const op = 0.05 + hash(i + 33) * 0.16;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: len,
              height: 1.5 + hash(i + 7) * 1.5,
              background: `linear-gradient(90deg, transparent, rgba(245,244,239,${op}), transparent)`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};

/** A word slam: big type that hits on a beat and holds. */
export const Slam: React.FC<{
  text: string;
  f: number; // frames since the slam started
  hold: number; // frames it stays
  size: number;
  box: {x: number; y: number; w: number; h: number};
  dot?: boolean;
  color?: string;
  out?: boolean;
}> = ({text, f, hold, size, box, dot = true, color = C.porcelain, out = true}) => {
  if (f < 0 || f >= hold) return null;
  const p = prog(f, 0, 6, outExpo);
  const e = out ? prog(f, hold - 3, hold, inExpo) : 0;
  const s = lerp(1.32, 1, p) * lerp(1, 0.94, e);
  const blur = (1 - p) * 10 + e * 8;
  const ends = dot && /\.$/.test(text);
  const body = ends ? text.slice(0, -1) : text;
  return (
    <div style={{position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
      <div
        style={{
          fontFamily: SORA,
          fontWeight: 700,
          fontSize: size,
          lineHeight: 1.02,
          letterSpacing: '-0.045em',
          color,
          textAlign: 'center',
          textWrap: 'balance',
          opacity: clamp01(p * 2.5) * (1 - e),
          transform: `scale(${s.toFixed(4)})`,
          filter: blur > 0.3 ? `blur(${blur.toFixed(1)}px)` : undefined,
          textShadow: '0 6px 40px rgba(0,0,0,0.55)',
        } as React.CSSProperties}
      >
        {body}
        {ends && <i style={{display: 'inline-block', width: '0.19em', height: '0.19em', marginLeft: '0.05em', borderRadius: '50%', background: C.yellow}} />}
      </div>
    </div>
  );
};

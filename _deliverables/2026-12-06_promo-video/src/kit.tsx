// Building blocks: the stage layout, a camera over a capture (push-ins, pans), CSS device frames,
// the enter/exit blur reveal, an animated cursor and small helpers. Everything is a pure function of
// the frame (no CSS animations), so every render is identical.
import React, {createContext, useContext} from 'react';
import {AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import assets from './data/assets.json';
import {C, INTER, MONO} from './brand';

export const FPS = 30;
export type Box = {x: number; y: number; w: number; h: number};

// ---------- layout ----------
export type Layout = {vertical: boolean; W: number; H: number; stage: Box; caption: Box};
export const LAYOUT_16x9: Layout = {
  vertical: false,
  W: 1920,
  H: 1080,
  stage: {x: 150, y: 56, w: 1620, h: 800},
  caption: {x: 160, y: 884, w: 1600, h: 150},
};
// 9:16: keep captions and key UI out of the top 220 px and the bottom 380 px.
export const LAYOUT_9x16: Layout = {
  vertical: true,
  W: 1080,
  H: 1920,
  stage: {x: 54, y: 250, w: 972, h: 900},
  caption: {x: 70, y: 1190, w: 940, h: 330},
};
export const LayoutCtx = createContext<Layout>(LAYOUT_16x9);
export const useLayout = () => useContext(LayoutCtx);
/** Pick the 16:9 or the 9:16 value. */
export const pick = <T,>(L: Layout, wide: T, tall: T): T => (L.vertical ? tall : wide);

// ---------- helpers ----------
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const sec = (s: number) => Math.round(s * FPS);
const inOut = Easing.bezier(0.65, 0, 0.35, 1);
const outExpo = Easing.bezier(0.16, 1, 0.3, 1);
export const ease = (frame: number, a: number, b: number, from = 0, to = 1, curve = inOut) =>
  interpolate(frame, [a, b], [from, to], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: curve});
export const easeOut = (frame: number, a: number, b: number, from = 0, to = 1) => ease(frame, a, b, from, to, outExpo);
export const img = (key: string): [number, number] => {
  const size = (assets.images as Record<string, number[]>)[key];
  if (!size) throw new Error(`Unknown asset ${key}`);
  return [size[0], size[1]];
};
export const seqCount = (key: string) => (assets.sequences as Record<string, number>)[key];
/** Fit an aspect into a box (contain), centred. */
export const fit = (box: Box, aspect: number, maxW = box.w, maxH = box.h): Box => {
  let w = Math.min(maxW, box.w);
  let h = w / aspect;
  if (h > Math.min(maxH, box.h)) {
    h = Math.min(maxH, box.h);
    w = h * aspect;
  }
  return {x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h};
};

// ---------- camera over an image ----------
/** f: frame; cx, cy: point of the image (0..1) at the frame centre; vw: visible share of the image width. */
export type Key = {f: number; cx: number; cy: number; vw: number};
export const camAt = (keys: Key[], frame: number): Omit<Key, 'f'> => {
  if (frame <= keys[0].f) return keys[0];
  const last = keys[keys.length - 1];
  if (frame >= last.f) return last;
  let i = 0;
  while (i < keys.length - 2 && frame > keys[i + 1].f) i += 1;
  const a = keys[i];
  const b = keys[i + 1];
  const p = inOut(clamp01((frame - a.f) / Math.max(1, b.f - a.f)));
  return {
    cx: a.cx + (b.cx - a.cx) * p,
    cy: a.cy + (b.cy - a.cy) * p,
    vw: Math.exp(Math.log(a.vw) + (Math.log(b.vw) - Math.log(a.vw)) * p),
  };
};
export type View = {s: number; tx: number; ty: number};
export const viewOf = (iw: number, ih: number, w: number, h: number, cam: Omit<Key, 'f'>, bound = true): View => {
  const s = w / (cam.vw * iw);
  const dw = iw * s;
  const dh = ih * s;
  let tx = w / 2 - cam.cx * dw;
  let ty = h / 2 - cam.cy * dh;
  if (bound) {
    tx = dw >= w ? Math.min(0, Math.max(w - dw, tx)) : (w - dw) / 2;
    ty = dh >= h ? Math.min(0, Math.max(h - dh, ty)) : (h - dh) / 2;
  }
  return {s, tx, ty};
};
/** Image pixel -> frame pixel. */
export const project = (v: View, x: number, y: number) => ({x: v.tx + x * v.s, y: v.ty + y * v.s});

export const Shot: React.FC<{
  src: string;
  w: number;
  h: number;
  keys: Key[];
  frame: number;
  bound?: boolean;
  bg?: string;
  imgStyle?: React.CSSProperties;
  /** Overlays drawn in image pixels (they move with the camera). */
  children?: React.ReactNode;
}> = ({src, w, h, keys, frame, bound = true, bg = 'transparent', imgStyle, children}) => {
  const [iw, ih] = img(src.replace(/\/\d{3}\.jpg$/, '/000.jpg'));
  const v = viewOf(iw, ih, w, h, camAt(keys, frame), bound);
  return (
    <div style={{position: 'relative', width: w, height: h, overflow: 'hidden', background: bg}}>
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: iw,
          height: ih,
          transformOrigin: '0 0',
          transform: `translate(${v.tx}px, ${v.ty}px) scale(${v.s})`,
        }}
      >
        <Img src={staticFile(src)} style={{width: iw, height: ih, display: 'block', ...imgStyle}} />
        {children}
      </div>
    </div>
  );
};

/** Pick the frame of a captured image sequence for progress p (0..1). */
export const seqSrc = (dir: string, p: number) => {
  const n = seqCount(dir);
  const i = Math.round(clamp01(p) * (n - 1));
  return `${dir}/${String(i).padStart(3, '0')}.jpg`;
};

// ---------- reveal: soft blur in, blur out ----------
export const Reveal: React.FC<{
  dur: number;
  inFrames?: number;
  outFrames?: number;
  noIn?: boolean;
  noOut?: boolean;
  lift?: number;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({dur, inFrames = 22, outFrames = 12, noIn, noOut, lift = 28, style, children}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pin = noIn ? 1 : spring({frame, fps, config: {damping: 200, mass: 0.9}, durationInFrames: inFrames});
  const pout = noOut ? 0 : ease(frame, dur - outFrames, dur, 0, 1);
  const blur = (1 - pin) * 18 + pout * 16;
  return (
    <AbsoluteFill
      style={{
        opacity: Math.min(pin * 1.4, 1) * (1 - pout),
        filter: blur > 0.2 ? `blur(${blur.toFixed(2)}px)` : undefined,
        transform: `translateY(${((1 - pin) * lift - pout * 10).toFixed(2)}px) scale(${(0.965 + 0.035 * pin + 0.025 * pout).toFixed(4)})`,
        ...style,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

// ---------- device frames ----------
export const SHADOW = '0 50px 120px rgba(0,0,0,0.55), 0 18px 40px rgba(0,0,0,0.35), 0 0 0 1px rgba(255,255,255,0.07)';

/** A browser-like window: a quiet title bar and the content under it. */
export const Window: React.FC<{
  box: Box;
  bar?: number;
  title?: string;
  dark?: boolean;
  radius?: number;
  tilt?: {rx: number; ry: number};
  glow?: number;
  children: (w: number, h: number) => React.ReactNode;
}> = ({box, bar = 40, title, dark = true, radius = 20, tilt, glow = 0.35, children}) => {
  const barBg = dark ? '#16181F' : '#ECEBE6';
  const dot = dark ? 'rgba(245,244,239,0.22)' : 'rgba(25,27,36,0.18)';
  return (
    <div style={{position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, perspective: 2200}}>
      <div
        style={{
          position: 'absolute',
          left: '8%',
          right: '8%',
          bottom: -40,
          height: 120,
          background: `radial-gradient(closest-side, rgba(64,85,232,${glow}), transparent)`,
          filter: 'blur(30px)',
        }}
      />
      <div
        style={{
          width: '100%',
          height: '100%',
          borderRadius: radius,
          overflow: 'hidden',
          boxShadow: SHADOW,
          background: barBg,
          transform: tilt ? `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)` : undefined,
          transformStyle: 'preserve-3d',
        }}
      >
        {bar > 0 && (
          <div style={{height: bar, display: 'flex', alignItems: 'center', padding: `0 ${bar * 0.45}px`, gap: bar * 0.2, position: 'relative'}}>
            {[0, 1, 2].map((i) => (
              <span key={i} style={{width: bar * 0.26, height: bar * 0.26, borderRadius: '50%', background: dot}} />
            ))}
            {title && (
              <span
                style={{
                  position: 'absolute',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  fontFamily: INTER,
                  fontWeight: 500,
                  fontSize: bar * 0.36,
                  color: dark ? 'rgba(245,244,239,0.62)' : 'rgba(25,27,36,0.55)',
                  background: dark ? 'rgba(255,255,255,0.05)' : 'rgba(25,27,36,0.05)',
                  padding: `${bar * 0.1}px ${bar * 0.5}px`,
                  borderRadius: 999,
                }}
              >
                {title}
              </span>
            )}
          </div>
        )}
        <div style={{position: 'relative', width: box.w, height: box.h - bar}}>{children(box.w, box.h - bar)}</div>
      </div>
    </div>
  );
};

/** A phone: dark bezel, rounded screen, an island. */
export const Phone: React.FC<{box: Box; children: (w: number, h: number) => React.ReactNode; tilt?: {rx: number; ry: number}}> = ({
  box,
  children,
  tilt,
}) => {
  const bezel = Math.round(box.w * 0.035);
  const r = box.w * 0.15;
  return (
    <div style={{position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, perspective: 2000}}>
      <div
        style={{
          width: '100%',
          height: '100%',
          borderRadius: r,
          background: '#0B0C10',
          padding: bezel,
          boxShadow: `${SHADOW}, inset 0 0 0 2px rgba(255,255,255,0.08)`,
          transform: tilt ? `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)` : undefined,
          boxSizing: 'border-box',
        }}
      >
        <div style={{position: 'relative', width: box.w - 2 * bezel, height: box.h - 2 * bezel, borderRadius: r - bezel, overflow: 'hidden', background: C.porcelain}}>
          {children(box.w - 2 * bezel, box.h - 2 * bezel)}
          <div
            style={{
              position: 'absolute',
              top: box.w * 0.03,
              left: '50%',
              transform: 'translateX(-50%)',
              width: box.w * 0.3,
              height: box.w * 0.085,
              borderRadius: 999,
              background: '#0B0C10',
            }}
          />
        </div>
      </div>
    </div>
  );
};

// ---------- cursor ----------
export type CursorKey = {f: number; x: number; y: number};
export const Cursor: React.FC<{keys: CursorKey[]; clicks?: number[]; frame: number; size?: number; appear?: number}> = ({
  keys,
  clicks = [],
  frame,
  size = 34,
  appear = 0,
}) => {
  let x = keys[0].x;
  let y = keys[0].y;
  for (let i = 0; i < keys.length - 1; i += 1) {
    const a = keys[i];
    const b = keys[i + 1];
    if (frame >= a.f) {
      const p = Easing.bezier(0.5, 0, 0.2, 1)(clamp01((frame - a.f) / Math.max(1, b.f - a.f)));
      x = a.x + (b.x - a.x) * p;
      y = a.y + (b.y - a.y) * p;
    }
  }
  const op = ease(frame, appear, appear + 8, 0, 1);
  let press = 0;
  let ring = -1;
  for (const c of clicks) {
    if (frame >= c - 4 && frame <= c + 6) press = Math.max(press, 1 - Math.abs(frame - c) / 6);
    if (frame >= c && frame < c + 18) ring = (frame - c) / 18;
  }
  return (
    <div style={{position: 'absolute', left: x, top: y, width: 0, height: 0, opacity: op, zIndex: 50}}>
      {ring >= 0 && (
        <div
          style={{
            position: 'absolute',
            left: -size * (0.4 + ring * 0.9),
            top: -size * (0.4 + ring * 0.9),
            width: size * (0.8 + ring * 1.8),
            height: size * (0.8 + ring * 1.8),
            borderRadius: '50%',
            border: `${2.5 * (1 - ring) + 0.5}px solid ${C.blueHi}`,
            opacity: 1 - ring,
          }}
        />
      )}
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        style={{position: 'absolute', left: -3, top: -2, transform: `scale(${1 - press * 0.14})`, transformOrigin: '3px 2px', filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.45))'}}
      >
        <path d="M4 2.5L19 13.2L12.2 14.4L15.8 21.2L13.1 22.5L9.6 15.6L4.6 20.1Z" fill="#fff" stroke="#111318" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
    </div>
  );
};

// ---------- small pieces ----------
export const Chip: React.FC<{children: React.ReactNode; tone?: 'yellow' | 'glass' | 'blue'; size?: number; style?: React.CSSProperties}> = ({
  children,
  tone = 'glass',
  size = 18,
  style,
}) => {
  const tones = {
    yellow: {background: C.yellow, color: C.ink, border: 'none'},
    blue: {background: C.blue, color: '#fff', border: 'none'},
    glass: {background: 'rgba(20,22,30,0.72)', color: C.porcelain, border: '1px solid rgba(245,244,239,0.16)'},
  }[tone];
  return (
    <span
      style={{
        fontFamily: MONO,
        fontWeight: 500,
        fontSize: size,
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        padding: `${size * 0.42}px ${size * 0.8}px`,
        borderRadius: 999,
        display: 'inline-flex',
        alignItems: 'center',
        gap: size * 0.5,
        backdropFilter: 'blur(10px)',
        whiteSpace: 'nowrap',
        ...tones,
        ...style,
      }}
    >
      {children}
    </span>
  );
};

/** A soft focus ring around a rectangle (image pixels when used inside a Shot). */
export const Focus: React.FC<{x: number; y: number; w: number; h: number; p: number; radius?: number; color?: string; width?: number}> = ({
  x,
  y,
  w,
  h,
  p,
  radius = 14,
  color = C.blueHi,
  width = 5,
}) => {
  if (p <= 0.001) return null;
  const grow = (1 - p) * 26;
  return (
    <div
      style={{
        position: 'absolute',
        left: x - grow,
        top: y - grow,
        width: w + grow * 2,
        height: h + grow * 2,
        borderRadius: radius + grow / 2,
        border: `${width}px solid ${color}`,
        boxShadow: `0 0 0 ${width * 2}px ${color}33, 0 0 60px ${color}55`,
        opacity: p,
      }}
    />
  );
};

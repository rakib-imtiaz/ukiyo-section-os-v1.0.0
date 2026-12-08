// v3 kit: the clean look of the web app (white + onyx, lime point) for the film around the captures,
// a camera that can also "cover" the 9:16 frame (no empty bands), cards, a phone, rings and a cursor.
// Everything is a pure function of the frame.
import React from 'react';
import {AbsoluteFill, Easing, Img, staticFile} from 'remotion';
import v2assets from '../data/assets.json';
import v3assets from '../data/v3-assets.json';
import {INTER, MONO, SORA} from '../brand';
import {Box, Key, Layout, camAt, clamp01, useLayout, viewOf} from '../kit';

/** The approved clean look (2026-12-07): onyx and white, one lime point. */
export const K = {
  onyx: '#0B0B0C',
  onyx2: '#141416',
  onyx3: '#1B1B1E',
  ink: '#0C0C0D',
  white: '#F3F3F1',
  paper: '#FFFFFF',
  lime: '#D9F24A',
  muted: '#8B8C91',
  line: 'rgba(243,243,241,0.10)',
};

const SIZES = {...(v2assets.images as Record<string, number[]>), ...(v3assets.images as Record<string, number[]>)};
const SEQS = {...(v2assets.sequences as Record<string, number>), ...(v3assets.sequences as Record<string, number>)};

export const size3 = (src: string): [number, number] => {
  const key = src.replace(/\/\d{3}\.(jpg|png)$/, '/000.$1');
  const s = SIZES[key] ?? SIZES[src];
  if (!s) throw new Error(`Unknown asset ${src}`);
  return [s[0], s[1]];
};
/** Frame of a captured sequence for progress p (0..1). v2 sequences are .jpg, v3 ones .png. */
export const seq3 = (dir: string, p: number) => {
  const n = SEQS[dir];
  if (!n) throw new Error(`Unknown sequence ${dir}`);
  const i = Math.round(clamp01(p) * (n - 1));
  return `${dir}/${String(i).padStart(3, '0')}.${dir.startsWith('cap/v3/') ? 'png' : 'jpg'}`;
};
export const seqN = (dir: string, i: number) => `${dir}/${String(Math.max(0, Math.min(SEQS[dir] - 1, i))).padStart(3, '0')}.png`;

/** Cover camera key: z = 1 fills the box exactly (no band); z > 1 zooms in. */
export type CKey = {f: number; cx: number; cy: number; z: number};
export const coverKeys = (src: string, w: number, h: number, keys: CKey[]): Key[] => {
  const [iw, ih] = size3(src);
  const sCover = Math.max(w / iw, h / ih);
  return keys.map((k) => ({f: k.f, cx: k.cx, cy: k.cy, vw: w / (sCover * Math.max(1, k.z) * iw)}));
};

export const Shot3: React.FC<{
  src: string;
  w: number;
  h: number;
  keys: Key[];
  frame: number;
  bg?: string;
  children?: React.ReactNode;
}> = ({src, w, h, keys, frame, bg = 'transparent', children}) => {
  const [iw, ih] = size3(src);
  const v = viewOf(iw, ih, w, h, camAt(keys, frame), true);
  return (
    <div style={{position: 'relative', width: w, height: h, overflow: 'hidden', background: bg}}>
      <div style={{position: 'absolute', left: 0, top: 0, width: iw, height: ih, transformOrigin: '0 0', transform: `translate(${v.tx}px, ${v.ty}px) scale(${v.s})`}}>
        <Img src={staticFile(src)} style={{width: iw, height: ih, display: 'block'}} />
        {children}
      </div>
    </div>
  );
};

/** A full-frame (9:16) or any-box cover shot. */
export const Cover: React.FC<{src: string; box?: Box; keys: CKey[]; frame: number; bg?: string; children?: React.ReactNode}> = ({src, box, keys, frame, bg, children}) => {
  const L = useLayout();
  const b = box ?? {x: 0, y: 0, w: L.W, h: L.H};
  return (
    <div style={{position: 'absolute', left: b.x, top: b.y, width: b.w, height: b.h, overflow: 'hidden'}}>
      <Shot3 src={src} w={b.w} h={b.h} keys={coverKeys(src, b.w, b.h, keys)} frame={frame} bg={bg}>
        {children}
      </Shot3>
    </div>
  );
};

export const SHADOW3 = '0 40px 110px rgba(0,0,0,0.55), 0 14px 36px rgba(0,0,0,0.35), 0 0 0 1px rgba(255,255,255,0.08)';

/** A quiet browser card: thin bar with three dots and an optional title. */
export const Card: React.FC<{
  box: Box;
  bar?: number;
  title?: string;
  light?: boolean;
  radius?: number;
  tilt?: {rx: number; ry: number};
  children: (w: number, h: number) => React.ReactNode;
}> = ({box, bar = 0, title, light = true, radius = 18, tilt, children}) => {
  const barBg = light ? '#F3F3F1' : '#161618';
  const dot = light ? 'rgba(12,12,13,0.16)' : 'rgba(243,243,241,0.22)';
  return (
    <div style={{position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, perspective: 2200}}>
      <div
        style={{
          width: '100%',
          height: '100%',
          borderRadius: radius,
          overflow: 'hidden',
          boxShadow: SHADOW3,
          background: barBg,
          transform: tilt ? `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)` : undefined,
        }}
      >
        {bar > 0 && (
          <div style={{height: bar, display: 'flex', alignItems: 'center', padding: `0 ${bar * 0.45}px`, gap: bar * 0.2, position: 'relative', borderBottom: `1px solid ${light ? '#E6E6E2' : '#232326'}`}}>
            {[0, 1, 2].map((i) => (
              <span key={i} style={{width: bar * 0.24, height: bar * 0.24, borderRadius: '50%', background: dot}} />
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
                  color: light ? 'rgba(12,12,13,0.55)' : 'rgba(243,243,241,0.6)',
                  background: light ? 'rgba(12,12,13,0.05)' : 'rgba(255,255,255,0.05)',
                  padding: `${bar * 0.1}px ${bar * 0.6}px`,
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

/** A phone: onyx bezel, rounded screen, an island. */
export const Phone3: React.FC<{box: Box; tilt?: {rx: number; ry: number}; children: (w: number, h: number) => React.ReactNode}> = ({box, tilt, children}) => {
  const bezel = Math.round(box.w * 0.035);
  const r = box.w * 0.14;
  return (
    <div style={{position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, perspective: 2400}}>
      <div
        style={{
          width: '100%',
          height: '100%',
          borderRadius: r,
          background: '#050506',
          padding: bezel,
          boxSizing: 'border-box',
          boxShadow: `${SHADOW3}, inset 0 0 0 2px rgba(255,255,255,0.10)`,
          transform: tilt ? `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)` : undefined,
        }}
      >
        <div style={{position: 'relative', width: box.w - 2 * bezel, height: box.h - 2 * bezel, borderRadius: r - bezel, overflow: 'hidden', background: K.paper}}>
          {children(box.w - 2 * bezel, box.h - 2 * bezel)}
          <div style={{position: 'absolute', top: box.w * 0.028, left: '50%', transform: 'translateX(-50%)', width: box.w * 0.28, height: box.w * 0.08, borderRadius: 999, background: '#050506'}} />
        </div>
      </div>
    </div>
  );
};

/** A ring around a rectangle (image pixels inside a Shot). Lime with a thin ink edge so it reads on white too. */
export const Ring: React.FC<{x: number; y: number; w: number; h: number; p: number; radius?: number; width?: number; color?: string}> = ({x, y, w, h, p, radius = 16, width = 6, color = K.lime}) => {
  if (p <= 0.001) return null;
  const grow = (1 - p) * 28;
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
        boxShadow: `0 0 0 2px rgba(12,12,13,0.85), inset 0 0 0 2px rgba(12,12,13,0.85), 0 0 50px ${color}66`,
        opacity: p,
      }}
    />
  );
};

export type CursorKey = {f: number; x: number; y: number};
export const Cursor3: React.FC<{keys: CursorKey[]; clicks?: number[]; frame: number; size?: number; appear?: number}> = ({keys, clicks = [], frame, size = 36, appear = 0}) => {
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
  const op = clamp01((frame - appear) / 6);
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
            border: `${3 * (1 - ring) + 0.5}px solid ${K.lime}`,
            boxShadow: '0 0 0 1px rgba(12,12,13,0.5)',
            opacity: 1 - ring,
          }}
        />
      )}
      <svg width={size} height={size} viewBox="0 0 24 24" style={{position: 'absolute', left: -3, top: -2, transform: `scale(${1 - press * 0.14})`, transformOrigin: '3px 2px', filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.45))'}}>
        <path d="M4 2.5L19 13.2L12.2 14.4L15.8 21.2L13.1 22.5L9.6 15.6L4.6 20.1Z" fill="#fff" stroke="#0C0C0D" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
    </div>
  );
};

export const Chip3: React.FC<{children: React.ReactNode; tone?: 'lime' | 'onyx' | 'white'; size?: number; style?: React.CSSProperties}> = ({children, tone = 'onyx', size = 20, style}) => {
  const tones = {
    lime: {background: K.lime, color: K.ink, border: '1px solid rgba(12,12,13,0.15)'},
    onyx: {background: 'rgba(11,11,12,0.88)', color: K.white, border: '1px solid rgba(243,243,241,0.16)'},
    white: {background: K.paper, color: K.ink, border: '1px solid #E6E6E2'},
  }[tone];
  return (
    <span
      style={{
        fontFamily: MONO,
        fontWeight: 500,
        fontSize: size,
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        padding: `${size * 0.45}px ${size * 0.85}px`,
        borderRadius: 999,
        display: 'inline-flex',
        alignItems: 'center',
        gap: size * 0.5,
        whiteSpace: 'nowrap',
        boxShadow: '0 10px 30px rgba(0,0,0,0.35)',
        ...tones,
        ...style,
      }}
    >
      {children}
    </span>
  );
};

/** The film's background: onyx, a fine neutral grid, a soft light from the top. */
export const Backdrop: React.FC<{frame: number}> = ({frame}) => {
  const L = useLayout();
  return (
    <AbsoluteFill style={{background: K.onyx}}>
      <AbsoluteFill style={{background: `radial-gradient(${L.vertical ? '120% 60%' : '70% 80%'} at 50% 0%, rgba(243,243,241,0.07), transparent 70%)`}} />
      <AbsoluteFill
        style={{
          backgroundImage: 'linear-gradient(rgba(243,243,241,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(243,243,241,0.035) 1px, transparent 1px)',
          backgroundSize: '72px 72px',
          backgroundPosition: `${(-frame * 0.8) % 72}px ${(frame * 0.4) % 72}px`,
          WebkitMaskImage: 'radial-gradient(ellipse 75% 65% at 50% 45%, #000 0%, transparent 85%)',
          maskImage: 'radial-gradient(ellipse 75% 65% at 50% 45%, #000 0%, transparent 85%)',
        }}
      />
    </AbsoluteFill>
  );
};

/** A slam word or line, optionally on an onyx plate (for light screens behind it). */
export const Slam3: React.FC<{
  text: string;
  f: number;
  hold: number;
  size: number;
  box: Box;
  plate?: boolean;
  out?: boolean;
}> = ({text, f, hold, size, box, plate = false, out = true}) => {
  if (f < 0 || f >= hold) return null;
  const outExpo = Easing.bezier(0.16, 1, 0.3, 1);
  const inExpo = Easing.bezier(0.7, 0, 0.84, 0);
  const p = outExpo(clamp01(f / 6));
  const e = out ? inExpo(clamp01((f - (hold - 3)) / 3)) : 0;
  const s = (1.3 - 0.3 * p) * (1 - 0.06 * e);
  const blur = (1 - p) * 10 + e * 8;
  const ends = /\.$/.test(text);
  const body = ends ? text.slice(0, -1) : text;
  return (
    <div style={{position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
      <div
        style={{
          fontFamily: SORA,
          fontWeight: 700,
          fontSize: size,
          lineHeight: 1.04,
          letterSpacing: '-0.045em',
          color: K.white,
          textAlign: 'center',
          textWrap: 'balance',
          opacity: clamp01(p * 2.5) * (1 - e),
          transform: `scale(${s.toFixed(4)})`,
          filter: blur > 0.3 ? `blur(${blur.toFixed(1)}px)` : undefined,
          textShadow: plate ? undefined : '0 6px 40px rgba(0,0,0,0.6)',
          background: plate ? 'rgba(11,11,12,0.92)' : undefined,
          padding: plate ? `${size * 0.22}px ${size * 0.42}px` : undefined,
          borderRadius: plate ? size * 0.32 : undefined,
          boxShadow: plate ? '0 20px 60px rgba(0,0,0,0.45)' : undefined,
        } as React.CSSProperties}
      >
        {body}
        {ends && <i style={{display: 'inline-block', width: '0.19em', height: '0.19em', marginLeft: '0.05em', borderRadius: '50%', background: K.lime}} />}
      </div>
    </div>
  );
};

export const stage16: Box = {x: 150, y: 56, w: 1620, h: 800};
export const isTall = (L: Layout) => L.vertical;

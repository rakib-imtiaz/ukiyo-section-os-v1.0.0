// Burned-in kinetic captions, timed from the voice lines (audio/lines.json -> src/data/<cut>.json).
// "lower": a line under the picture, in the caption zone that never covers the UI.
// "hero": big centred type over an empty background (the hook). "none": the scene draws the words.
import React from 'react';
import {useCurrentFrame} from 'remotion';
import {C, SORA} from './brand';
import {FPS, clamp01, useLayout} from './kit';

export type Word = {w: string; start: number; end: number};
export type Line = {id: string; text: string; start: number; end: number; words: Word[]};
export type Mode = 'lower' | 'hero' | 'none';
type Chunk = {words: Word[]; start: number; end: number; mode: Mode};

const LEAD = 0.07; // show a word a hair before it is heard

export const chunksOf = (lines: Line[], modes: Record<string, Mode>, maxWords: number): Chunk[] => {
  const out: Chunk[] = [];
  lines.forEach((line, li) => {
    const mode = modes[line.id] ?? 'lower';
    if (mode === 'none') return;
    // Phrases end at sentence marks (hero: only there) and at commas; short phrases join the next one
    // when the pair still fits; long phrases split in two balanced halves.
    const phrases: Word[][] = [];
    let cur: Word[] = [];
    line.words.forEach((w, i) => {
      cur.push(w);
      const stop = /[.?!]$/.test(w.w) || (mode !== 'hero' && /,$/.test(w.w));
      if (stop || i === line.words.length - 1) {
        phrases.push(cur);
        cur = [];
      }
    });
    const merged: Word[][] = [];
    for (const p of phrases) {
      const prev = merged[merged.length - 1];
      const prevOpen = prev && !/[.?!]$/.test(prev[prev.length - 1].w);
      if (prev && prevOpen && (prev.length <= 3 || p.length <= 2) && prev.length + p.length <= maxWords) prev.push(...p);
      else merged.push([...p]);
    }
    const groups: Word[][] = [];
    for (const g of merged) {
      if (mode === 'hero' || g.length <= maxWords) groups.push(g);
      else {
        const half = Math.ceil(g.length / 2);
        groups.push(g.slice(0, half), g.slice(half));
      }
    }
    const next = lines[li + 1];
    groups.forEach((g, gi) => {
      const after = groups[gi + 1];
      const end = after ? after[0].start : Math.min(line.end + 0.45, next ? next.start - 0.12 : line.end + 0.9);
      out.push({words: g, start: g[0].start, end, mode});
    });
  });
  return out;
};

export const Captions: React.FC<{lines: Line[]; modes: Record<string, Mode>}> = ({lines, modes}) => {
  const frame = useCurrentFrame();
  const L = useLayout();
  const t = frame / FPS + LEAD;
  const chunks = chunksOf(lines, modes, L.vertical ? 9 : 10);
  const live = chunks.filter((c) => t >= c.start - 0.05 && t < c.end + 0.25);
  return (
    <>
      {live.map((c) => {
        const out = clamp01((t - c.end) / 0.22);
        const hero = c.mode === 'hero';
        const size = hero ? (L.vertical ? 92 : 112) : L.vertical ? 62 : 52;
        const zone = hero
          ? L.vertical
            ? {x: 70, y: 560, w: 940, h: 700}
            : {x: 200, y: 300, w: 1520, h: 480}
          : L.caption;
        return (
          <div
            key={`${c.start}`}
            style={{
              position: 'absolute',
              left: zone.x,
              top: zone.y,
              width: zone.w,
              height: zone.h,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: 1 - out,
              transform: `translateY(${-out * 10}px)`,
              filter: out > 0.01 ? `blur(${out * 8}px)` : undefined,
            }}
          >
            <p
              style={{
                margin: 0,
                fontFamily: SORA,
                fontWeight: 600,
                fontSize: size,
                lineHeight: hero ? 1.04 : 1.16,
                letterSpacing: hero ? '-0.04em' : '-0.025em',
                color: C.porcelain,
                textAlign: 'center',
                textWrap: 'balance',
                textShadow: '0 2px 24px rgba(0,0,0,0.45)',
              } as React.CSSProperties}
            >
              {c.words.map((w, i) => {
                const p = clamp01((t - w.start) / (hero ? 0.3 : 0.22));
                const e = 1 - Math.pow(1 - p, 3);
                const endsSentence = hero && /\.$/.test(w.w) && i === c.words.length - 1;
                const text = endsSentence ? w.w.slice(0, -1) : w.w;
                return (
                  <span
                    key={i}
                    style={{
                      display: 'inline-block',
                      whiteSpace: 'pre',
                      opacity: e,
                      transform: `translateY(${(1 - e) * (hero ? 26 : 14)}px)`,
                      filter: e < 0.99 ? `blur(${(1 - e) * (hero ? 12 : 7)}px)` : undefined,
                    }}
                  >
                    {text}
                    {endsSentence && (
                      <i
                        style={{
                          display: 'inline-block',
                          width: '0.2em',
                          height: '0.2em',
                          marginLeft: '0.06em',
                          borderRadius: '50%',
                          background: C.yellow,
                        }}
                      />
                    )}
                    {i < c.words.length - 1 ? ' ' : ''}
                  </span>
                );
              })}
            </p>
          </div>
        );
      })}
    </>
  );
};

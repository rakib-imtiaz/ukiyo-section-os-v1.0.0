// v2 captions: punchy, word-by-word pops in the caption zone (never over the UI being shown).
// Each chunk stays on screen at least 0.6 s so fast cuts stay readable. One key word per line is yellow.
import React from 'react';
import {useCurrentFrame} from 'remotion';
import {C, SORA} from '../brand';
import {clamp01, useLayout} from '../kit';
import {FPS, Line, Word, lerp, outExpo, prog} from './core';

const LEAD = 0.06;
const MIN_HOLD = 0.6;
type Chunk = {words: Word[]; start: number; end: number; line: string};

const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, '');
const KEY: Record<string, string[]> = {
  open: ['ai'],
  need: ['shopify', 'theme'],
  bring: ['link', 'files'],
  plan: ['ai', 'engine'],
  build: ['build'],
  check: ['original'],
  fix: ['fixed'],
  theme: ['shopify', 'theme', 'editor'],
  draft: ['draft', 'live'],
  m1: ['zip', 'store'],
  m3: ['side'],
  m4: ['code'],
  m5: ['pause'],
  m6: ['web', 'phone', 'desktop'],
  teaser: ['shopify', 'theme', 'original'],
};

export const chunksV2 = (lines: Line[], skip: Record<string, string>, maxWords: number): Chunk[] => {
  const out: Chunk[] = [];
  lines.forEach((line, li) => {
    if (skip[line.id] === '*') return;
    const cutAt = skip[line.id] ? line.words.findIndex((w) => norm(w.w) === norm(skip[line.id])) : -1;
    const words = cutAt >= 0 ? line.words.slice(0, cutAt) : line.words;
    const phrases: Word[][] = [];
    let cur: Word[] = [];
    words.forEach((w, i) => {
      cur.push(w);
      if (/[.?!,]$/.test(w.w) || i === words.length - 1) {
        phrases.push(cur);
        cur = [];
      }
    });
    // long phrases split in two
    let groups: Word[][] = [];
    for (const p of phrases) {
      if (p.length <= maxWords) groups.push(p);
      else groups.push(p.slice(0, Math.ceil(p.length / 2)), p.slice(Math.ceil(p.length / 2)));
    }
    const next = lines[li + 1];
    const lineEnd = Math.min(line.end + 0.35, next ? next.start - 0.06 : line.end + 0.8);
    const span = (g: Word[][], i: number) => ({start: g[i][0].start, end: i + 1 < g.length ? g[i + 1][0].start : lineEnd});
    // merge until every chunk holds MIN_HOLD (or nothing is left to merge)
    let changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < groups.length; i += 1) {
        const {start, end} = span(groups, i);
        if (end - start >= MIN_HOLD || groups.length === 1) continue;
        const j = i + 1 < groups.length ? i + 1 : i - 1;
        const a = Math.min(i, j);
        groups = [...groups.slice(0, a), [...groups[a], ...groups[a + 1]], ...groups.slice(a + 2)];
        changed = true;
        break;
      }
    }
    groups.forEach((g, i) => {
      const {start, end} = span(groups, i);
      out.push({words: g, start, end: Math.max(end, Math.min(start + MIN_HOLD, next ? next.start - 0.06 : start + MIN_HOLD)), line: line.id});
    });
  });
  return out;
};

export const CaptionsV2: React.FC<{lines: Line[]; skip: Record<string, string>}> = ({lines, skip}) => {
  const frame = useCurrentFrame();
  const L = useLayout();
  const t = frame / FPS + LEAD;
  const chunks = chunksV2(lines, skip, L.vertical ? 6 : 7);
  // a chunk fades out over 0.1 s, but is cut at once when the next one starts right away (no double text)
  const handoff = (i: number) => i + 1 < chunks.length && chunks[i + 1].start <= chunks[i].end + 0.1;
  const live = chunks.map((c, i) => ({c, i})).filter(({c, i}) => t >= c.start - 0.02 && t < c.end + (handoff(i) ? 0 : 0.1));
  const size = L.vertical ? 70 : 60;
  return (
    <>
      {live.map(({c}) => {
        const e = clamp01((t - c.end) / 0.1);
        const keys = KEY[c.line] ?? [];
        return (
          <div
            key={`${c.start}`}
            style={{
              position: 'absolute',
              left: L.caption.x,
              top: L.caption.y,
              width: L.caption.w,
              height: L.caption.h,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: 1 - e,
              transform: `scale(${lerp(1, 0.96, e)})`,
            }}
          >
            <p
              style={{
                margin: 0,
                fontFamily: SORA,
                fontWeight: 700,
                fontSize: size,
                lineHeight: 1.12,
                letterSpacing: '-0.03em',
                color: C.porcelain,
                textAlign: 'center',
                textWrap: 'balance',
                textShadow: '0 3px 26px rgba(0,0,0,0.6)',
              } as React.CSSProperties}
            >
              {c.words.map((w, i) => {
                const p = prog(t * FPS, w.start * FPS, w.start * FPS + 5, outExpo);
                const key = keys.includes(norm(w.w));
                return (
                  <span
                    key={i}
                    style={{
                      display: 'inline-block',
                      whiteSpace: 'pre',
                      opacity: clamp01(p * 3),
                      transform: `translateY(${((1 - p) * 18).toFixed(1)}px) scale(${lerp(1.28, 1, p).toFixed(3)})`,
                      color: key ? C.yellow : C.porcelain,
                    }}
                  >
                    {w.w}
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

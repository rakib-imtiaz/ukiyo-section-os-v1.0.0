// v3 captions: the v2 word-by-word pops (same chunk rules) in the clean look: white Sora, lime key words.
// In 9:16 every chunk sits on an onyx plate, because the screens behind it fill the frame (often white).
import React from 'react';
import {useCurrentFrame} from 'remotion';
import {SORA} from '../brand';
import {clamp01, useLayout} from '../kit';
import {chunksV2} from '../v2/CaptionsV2';
import {FPS, Line, lerp, outExpo, prog} from '../v2/core';
import {K} from './kit3';

const LEAD = 0.06;
const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, '');
const KEY: Record<string, string[]> = {
  open: ['ai'],
  need: ['shopify', 'theme'],
  bring: ['link', 'files'],
  plan: ['ai', 'engine'],
  build: ['page'],
  check: ['original'],
  fix: ['fixed'],
  theme: ['shopify', 'theme', 'editor'],
  draft: ['draft', 'live'],
  m1: ['zip', 'store'],
  home: ['running', 'needs', 'you'],
  m3: ['side'],
  m4: ['code'],
  m5: ['pause'],
  m6: ['web', 'phone', 'desktop'],
  teaser: ['shopify', 'theme', 'original'],
};

export const Captions3: React.FC<{lines: Line[]; skip: Record<string, string>}> = ({lines, skip}) => {
  const frame = useCurrentFrame();
  const L = useLayout();
  const t = frame / FPS + LEAD;
  const chunks = chunksV2(lines, skip, L.vertical ? 6 : 7);
  const handoff = (i: number) => i + 1 < chunks.length && chunks[i + 1].start <= chunks[i].end + 0.1;
  const live = chunks.map((c, i) => ({c, i})).filter(({c, i}) => t >= c.start - 0.02 && t < c.end + (handoff(i) ? 0 : 0.1));
  const size = L.vertical ? 68 : 58;
  const plate = L.vertical;
  return (
    <>
      {live.map(({c}) => {
        const e = clamp01((t - c.end) / 0.1);
        const keys = KEY[c.line] ?? [];
        const pin = prog(t * FPS, c.start * FPS, c.start * FPS + 5, outExpo);
        const born = clamp01(prog(t * FPS, c.words[0].start * FPS, c.words[0].start * FPS + 5, outExpo) * 4); // no empty plate before the first word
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
              opacity: (1 - e) * born,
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
                color: K.white,
                textAlign: 'center',
                textWrap: 'balance',
                textShadow: plate ? undefined : '0 3px 26px rgba(0,0,0,0.6)',
                background: plate ? 'rgba(11,11,12,0.9)' : undefined,
                padding: plate ? '22px 38px 26px' : undefined,
                borderRadius: plate ? 30 : undefined,
                boxShadow: plate ? '0 24px 70px rgba(0,0,0,0.45), 0 0 0 1px rgba(243,243,241,0.08)' : undefined,
                transform: plate ? `scale(${lerp(0.94, 1, pin).toFixed(3)})` : undefined,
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
                      color: key ? K.lime : K.white,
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

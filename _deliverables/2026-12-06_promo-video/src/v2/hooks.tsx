// The three 3-second hooks (the body after the hook is the same in every cut).
// A: montage slam (cuts every 8th note).  B: before/after snap.  C: match counter 85 -> 91 -> 94.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {C, MONO, SORA} from '../brand';
import {Box, Focus, Key, Shot, Window, clamp01, pick, seqSrc, useLayout} from '../kit';
import {Slam, SpeedLines, Streak, inExpo, lerp, outExpo, prog} from './core';

type ShotSpec = {src: string; wide: [number, number, number]; tall: [number, number, number]; ring?: boolean; blink?: boolean};
const A_SHOTS: ShotSpec[] = [
  {src: 'cap/site/home.webp', wide: [0.5, 0.06, 0.92], tall: [0.5, 0.06, 0.78]},
  {src: 'cap/site/home.webp', wide: [0.5, 0.42, 0.8], tall: [0.5, 0.42, 0.62]},
  {src: 'cap/site/home.webp', wide: [0.3, 0.06, 0.5], tall: [0.3, 0.07, 0.44]},
  {src: 'cap/site/home.webp', wide: [0.5, 0.64, 0.72], tall: [0.5, 0.63, 0.6]},
  {src: seqSrc('cap/landing/hero-dock', 0.62), wide: [0.5, 0.5, 0.9], tall: [0.54, 0.5, 0.6]},
  {src: 'cap/app/map-building.png', wide: [0.5, 0.5, 0.66], tall: [0.56, 0.5, 0.34], blink: true},
  {src: 'cap/landing/compare-side-r1.png', wide: [0.84, 0.22, 0.34], tall: [0.85, 0.21, 0.3]},
  {src: 'cap/landing/compare-side-r2.png', wide: [0.84, 0.22, 0.34], tall: [0.85, 0.21, 0.3]},
  {src: 'cap/landing/compare-side-r3.png', wide: [0.84, 0.22, 0.34], tall: [0.85, 0.21, 0.3], ring: true},
  {src: 'cap/landing/compare-side-r3.png', wide: [0.355, 0.5, 0.7], tall: [0.355, 0.45, 0.7]},
  {src: seqSrc('cap/landing/story-rebuild', 0.45), wide: [0.5, 0.5, 0.95], tall: [0.5, 0.5, 0.9]},
  {src: seqSrc('cap/landing/story-rebuild', 1), wide: [0.45, 0.5, 0.8], tall: [0.48, 0.5, 0.8]},
];
const A_CUTS = [0, 8, 15, 23, 30, 38, 45, 53, 60, 68, 75, 83, 90];
// 85 % and 91 % sit under "Real Shopify theme."; "Matched." lands with 94 % on the 2.0 s hit.
const A_SLAMS = [
  {at: 0, text: 'AI site.'},
  {at: 30, text: 'Real Shopify theme.'},
  {at: 60, text: 'Matched.'},
];

/** Where hook shots go: full-bleed in 16:9; in 9:16 a wide band under the top safe area. */
const useHookBox = (): Box => {
  const L = useLayout();
  return pick(L, {x: 0, y: 0, w: 1920, h: 1080}, {x: 0, y: 236, w: 1080, h: 930});
};
const useSlamBox = (): {box: Box; size: number} => {
  const L = useLayout();
  return pick(L, {box: {x: 80, y: 620, w: 1760, h: 330}, size: 150}, {box: {x: 50, y: 1180, w: 980, h: 350}, size: 108});
};

const Darken: React.FC<{a: number}> = ({a}) => {
  const L = useLayout();
  return (
    <AbsoluteFill
      style={{
        background: L.vertical
          ? `linear-gradient(180deg, rgba(10,11,15,${a * 0.4}) 0%, rgba(10,11,15,${a * 0.2}) 60%, rgba(10,11,15,${a}) 100%)`
          : `linear-gradient(180deg, rgba(10,11,15,${a * 0.3}) 0%, rgba(10,11,15,${a * 0.45}) 45%, rgba(10,11,15,${Math.min(0.92, a * 1.7)}) 100%)`,
      }}
    />
  );
};

export const HookA: React.FC<{f: number}> = ({f}) => {
  const L = useLayout();
  const box = useHookBox();
  const {box: sb, size} = useSlamBox();
  const i = Math.max(0, A_CUTS.findIndex((c, k) => f >= c && f < A_CUTS[k + 1]));
  const s = A_SHOTS[i];
  const g = f - A_CUTS[i];
  const len = A_CUTS[i + 1] - A_CUTS[i];
  const [cx, cy, vw] = L.vertical ? s.tall : s.wide;
  const keys: Key[] = [{f: 0, cx, cy, vw: vw * 1.07}, {f: len, cx, cy, vw}];
  const p = prog(g, 0, 3, outExpo);
  const rot = (i % 2 === 0 ? 1 : -1) * 0.8;
  const fid = 'hooka-streak';
  const kick = Math.exp(-g / 1.1);
  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, overflow: 'hidden', transform: `scale(${lerp(1.08, 1, p)}) rotate(${rot}deg)`, filter: kick > 0.15 ? `url(#${fid})` : undefined}}>
        <Streak id={fid} x={kick * 14} />
        <Shot src={s.src} w={box.w} h={box.h} keys={keys} frame={g} bg="#0E1016">
          {s.ring && <Focus x={1836} y={212} w={510} h={116} p={prog(g, 0, 3, outExpo)} radius={22} width={7} color={C.yellow} />}
          {s.blink &&
            [
              [1404, 372],
              [1768, 372],
            ].map(([x, y]) => <div key={x} style={{position: 'absolute', left: x, top: y, width: 14, height: 28, background: C.yellow, opacity: Math.floor(f / 2) % 2 ? 1 : 0.2, boxShadow: `0 0 18px ${C.yellow}`}} />)}
        </Shot>
        {L.vertical && <AbsoluteFill style={{boxShadow: 'inset 0 0 120px rgba(10,11,15,0.9)'}} />}
      </div>
      <Darken a={pick(L, 0.5, 0.0)} />
      {s.blink && <SpeedLines f={f} amount={0.9} />}
      {A_SLAMS.map((sl, k) => (
        <Slam key={sl.text} text={sl.text} f={f - sl.at} hold={(A_SLAMS[k + 1]?.at ?? 90) - sl.at} size={size} box={sb} out={false} />
      ))}
    </AbsoluteFill>
  );
};

export const HookB: React.FC<{f: number}> = ({f}) => {
  const L = useLayout();
  const box = useHookBox();
  const {box: sb, size} = useSlamBox();
  const snap = 45;
  const winBox: Box = pick(L, {x: 250, y: 90, w: 1420, h: 880}, {x: 50, y: 262, w: 980, h: 880});
  if (f < snap) {
    // the AI-built site, almost still (slow motion), then a whip toward the camera into the snap
    const pull = prog(f, snap - 7, snap, inExpo);
    const fid = 'hookb-streak';
    const keys: Key[] = [{f: 0, cx: 0.5, cy: 0.02, vw: 1}, {f: snap, cx: 0.5, cy: 0.12, vw: 0.88}];
    return (
      <AbsoluteFill>
        <AbsoluteFill style={{transform: `scale(${1 + pull * 0.9})`, filter: pull > 0.05 ? `url(#${fid})` : undefined, opacity: 1 - pull * 0.3}}>
          <Streak id={fid} x={pull * 8} y={pull * 30} />
          <Window box={winBox} title="aurelune.com" bar={pick(L, 40, 44)} tilt={{rx: lerp(5, 2, f / snap), ry: lerp(-8, -3, f / snap)}}>
            {(w, h) => <Shot src="cap/site/home.webp" w={w} h={h} keys={keys} frame={f * 0.6} />}
          </Window>
        </AbsoluteFill>
        <Darken a={pick(L, 0.38, 0)} />
        <Slam text="Your AI-built site." f={f} hold={snap} size={size} box={sb} out={false} />
      </AbsoluteFill>
    );
  }
  const g = f - snap;
  const dock = clamp01(0.5 + g / 18);
  const edit = prog(g, 22, 26);
  const keysDock: Key[] = pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 0.8}, {f: 45, cx: 0.5, cy: 0.5, vw: 0.72}], [{f: 0, cx: 0.54, cy: 0.5, vw: 0.62}, {f: 45, cx: 0.54, cy: 0.5, vw: 0.56}]);
  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, overflow: 'hidden', transform: `scale(${lerp(1.25, 1, prog(g, 0, 8, outExpo))})`}}>
        <AbsoluteFill style={{opacity: 1 - edit}}>
          <Shot src={seqSrc('cap/landing/hero-dock', dock)} w={box.w} h={box.h} keys={keysDock} frame={g} bg="#0E1016" />
        </AbsoluteFill>
        {edit > 0 && (
          <AbsoluteFill style={{opacity: edit}}>
            <Shot src={seqSrc('cap/landing/story-rebuild', clamp01((g - 22) / 20))} w={box.w} h={box.h} keys={pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 0.95}], [{f: 0, cx: 0.5, cy: 0.5, vw: 0.9}])} frame={g} bg="#F4F3EE" />
          </AbsoluteFill>
        )}
        {L.vertical && <AbsoluteFill style={{boxShadow: 'inset 0 0 120px rgba(10,11,15,0.9)'}} />}
      </div>
      <Darken a={pick(L, 0.5, 0)} />
      <Slam text="A real Shopify theme." f={g} hold={90 - snap} size={size} box={sb} out={false} />
    </AbsoluteFill>
  );
};

const C_STEPS = [
  {at: 0, n: 85, src: 'cap/landing/compare-side-r1.png', label: 'Round 1'},
  {at: 23, n: 91, src: 'cap/landing/compare-side-r2.png', label: 'Round 2'},
  {at: 45, n: 94, src: 'cap/landing/compare-side-r3.png', label: 'Round 3 · target reached'},
];
export const HookC: React.FC<{f: number}> = ({f}) => {
  const L = useLayout();
  const box = useHookBox();
  const {box: sb, size} = useSlamBox();
  const matched = 68;
  const k = C_STEPS.filter((s) => f >= s.at).length - 1;
  const st = C_STEPS[Math.max(0, k)];
  const next = C_STEPS[k + 1];
  const g = f - st.at;
  // the digits roll up in the last frames before the next hit
  const roll = next ? prog(f, next.at - 6, next.at, inExpo) : 0;
  const n = Math.round(lerp(st.n, next ? next.n : st.n, roll));
  const slam = prog(g, 0, 5, outExpo);
  const bgKeys: Key[] = L.vertical ? [{f: 0, cx: 0.85, cy: 0.21, vw: 0.34}, {f: 30, cx: 0.85, cy: 0.21, vw: 0.3}] : [{f: 0, cx: 0.84, cy: 0.22, vw: 0.4}, {f: 30, cx: 0.84, cy: 0.22, vw: 0.36}];
  if (f >= matched) {
    const m = f - matched;
    const keys: Key[] = pick(L, [{f: 0, cx: 0.355, cy: 0.5, vw: 0.78}, {f: 22, cx: 0.355, cy: 0.5, vw: 0.7}], [{f: 0, cx: 0.355, cy: 0.45, vw: 0.76}, {f: 22, cx: 0.355, cy: 0.45, vw: 0.7}]);
    return (
      <AbsoluteFill>
        <div style={{position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, overflow: 'hidden', transform: `scale(${lerp(1.18, 1, prog(m, 0, 6, outExpo))})`}}>
          <Shot src="cap/landing/compare-side-r3.png" w={box.w} h={box.h} keys={keys} frame={m} bg="#0E1016" />
          {L.vertical && <AbsoluteFill style={{boxShadow: 'inset 0 0 120px rgba(10,11,15,0.9)'}} />}
        </div>
        <Darken a={pick(L, 0.55, 0)} />
        <Slam text="Matched." f={m} hold={90 - matched} size={pick(L, 190, 120)} box={sb} out={false} />
      </AbsoluteFill>
    );
  }
  const yellow = st.n === 94;
  const numSize = pick(L, 330, 300);
  const numBox: Box = pick(L, {x: 0, y: 250, w: 1920, h: 520}, {x: 0, y: 470, w: 1080, h: 520});
  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, overflow: 'hidden', filter: 'blur(7px) brightness(0.45)', transform: `scale(${lerp(1.12, 1.02, slam)})`}}>
        <Shot src={st.src} w={box.w} h={box.h} keys={bgKeys} frame={g} bg="#0E1016" />
      </div>
      <div style={{position: 'absolute', left: numBox.x, top: numBox.y, width: numBox.w, height: numBox.h, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'}}>
        <div style={{fontFamily: MONO, fontWeight: 500, fontSize: pick(L, 30, 34), letterSpacing: '0.12em', textTransform: 'uppercase', color: yellow ? C.yellow : C.slate, opacity: slam}}>
          Match · {st.label}
        </div>
        <div
          style={{
            fontFamily: SORA,
            fontWeight: 700,
            fontSize: numSize,
            lineHeight: 1,
            letterSpacing: '-0.06em',
            color: yellow ? C.yellow : C.porcelain,
            transform: `scale(${lerp(1.3, 1, slam)})`,
            filter: slam < 0.95 ? `blur(${(1 - slam) * 10}px)` : undefined,
            textShadow: yellow ? `0 0 80px rgba(217,240,91,0.45)` : '0 10px 60px rgba(0,0,0,0.5)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {n}%
        </div>
        <div style={{fontFamily: MONO, fontSize: pick(L, 20, 24), color: 'rgba(245,244,239,0.45)', letterSpacing: '0.08em', textTransform: 'uppercase'}}>Example build</div>
      </div>
    </AbsoluteFill>
  );
};

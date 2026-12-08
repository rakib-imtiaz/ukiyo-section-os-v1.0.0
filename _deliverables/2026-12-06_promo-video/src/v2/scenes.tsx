// v2 shots. Same real captures as v1, cut on the beat: snap camera moves, fast-forward and slow-motion
// ramps, impacts. Each scene gets its frame `f` (0 at its cut; it can be a few frames below 0 or past
// `dur` while a whip-pan overlaps) and its start time `s0` in seconds.
import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import {BrandMark, C, INTER, LOCK_PATHS, M_PATH, MONO, SORA, Wordmark} from '../brand';
import {Box, Chip, Cursor, Focus, Key, Phone, SHADOW, Shot, Window, camAt, clamp01, fit, pick, project, seqSrc, useLayout, viewOf} from '../kit';
import {FPS, Slam, SpeedLines, Streak, hash, inExpo, lerp, outExpo, prog, ramp, useMark} from './core';

export type SP = {f: number; dur: number; s0: number};
const at = (s0: number) => (s: number) => (s - s0) * FPS;
const boxStyle = (b: Box): React.CSSProperties => ({position: 'absolute', left: b.x, top: b.y, width: b.w, height: b.h});
const feather = (inner = 60): React.CSSProperties => ({
  WebkitMaskImage: `radial-gradient(ellipse 72% 70% at 50% 48%, #000 ${inner}%, transparent 100%)`,
  maskImage: `radial-gradient(ellipse 72% 70% at 50% 48%, #000 ${inner}%, transparent 100%)`,
});
/** A small zoom punch after each listed frame (beat accents inside a shot). */
const punch = (f: number, beats: number[], amt = 0.035) => beats.reduce((s, b) => (f >= b ? s + amt * Math.exp(-(f - b) / 3.2) : s), 1);
/** Camera keys that snap from one framing to the next in `snap` frames, landing on each listed frame. */
const snaps = (pos: [number, number, number, number][], snap = 6): Key[] => {
  const out: Key[] = [];
  pos.forEach(([f, cx, cy, vw], i) => {
    if (i > 0) out.push({...out[out.length - 1], f: f - snap});
    out.push({f, cx, cy, vw});
  });
  return out;
};
/** A damped spring 0 -> 1 (t in frames); works with the fractional frames of a speed ramp. */
const springy = (t: number, freq = 2.1, damp = 0.42) => {
  if (t <= 0) return 0;
  const w = 2 * Math.PI * freq;
  const s = t / FPS;
  const wd = w * Math.sqrt(1 - damp * damp);
  return 1 - Math.exp(-damp * w * s) * (Math.cos(wd * s) + ((damp * w) / wd) * Math.sin(wd * s));
};

// ---------- open: the AI-built site ----------
export const OpenScene: React.FC<SP> = ({f, dur}) => {
  const L = useLayout();
  const box: Box = pick(L, fit(L.stage, 1.62, 1340, 800), {x: 60, y: 262, w: 960, h: 900});
  const keys = snaps([
    [0, 0.5, 0, pick(L, 1, 1)],
    [15, 0.5, pick(L, 0.3, 0.27), pick(L, 0.86, 0.9)],
    [30, 0.42, pick(L, 0.6, 0.55), pick(L, 0.74, 0.78)],
  ]);
  const s = punch(f, [0, 15, 30]);
  return (
    <AbsoluteFill style={{transform: `scale(${s})`}}>
      <Window box={box} title="aurelune.com" bar={pick(L, 40, 44)} tilt={{rx: lerp(6, 1, clamp01(f / dur)), ry: lerp(-7, -2, clamp01(f / dur))}}>
        {(w, h) => <Shot src="cap/site/home.webp" w={w} h={h} keys={keys} frame={f} />}
      </Window>
    </AbsoluteFill>
  );
};

// ---------- need: the site docks into the theme editor, slowing into the drop ----------
export const NeedScene: React.FC<SP> = ({f, dur}) => {
  const L = useLayout();
  const c = ramp(f, [[0, 1.4], [dur - 22, 0.22]], 8);
  const p = clamp01(c / 62);
  const box = pick(L, fit({...L.stage, y: L.stage.y - 20, h: L.stage.h + 40}, 2400 / 1392), {x: 0, y: 250, w: 1080, h: 900});
  const keys: Key[] = pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 0.9}, {f: 70, cx: 0.48, cy: 0.5, vw: 0.72}], [
    {f: 0, cx: 0.54, cy: 0.5, vw: 0.7},
    {f: 70, cx: 0.54, cy: 0.5, vw: 0.6},
  ]);
  const tense = prog(f, dur - 15, dur, inExpo);
  return (
    <AbsoluteFill style={{transform: `scale(${1 + tense * 0.07})`, filter: tense > 0.01 ? `brightness(${1 - tense * 0.35})` : undefined}}>
      <div style={{...boxStyle(box), ...feather(62)}}>
        <Shot src={seqSrc('cap/landing/hero-dock', p)} w={box.w} h={box.h} keys={keys} frame={c} />
      </div>
    </AbsoluteFill>
  );
};

// ---------- logo: slams in on the drop, slow motion on the dot, snaps back ----------
export const LogoScene: React.FC<SP> = ({f, dur, s0}) => {
  const L = useLayout();
  const mark = useMark();
  const name = at(s0)(mark('nameAt'));
  const c = ramp(f, [[0, 1], [12, 0.25], [dur - 15, 1.9]], 6);
  const slam = prog(f, 0, 7, outExpo);
  const dot = springy(c - 9, 2.0, 0.32);
  const lock = springy(c - 16, 1.6, 0.6);
  const word = prog(f, name - 2, name + 5, outExpo);
  const markW = pick(L, 230, 270);
  const markH = (markW * 48) / 78;
  const glow = 0.35 + 0.25 * Math.exp(-Math.max(0, f) / 10);
  const lockup = L.vertical ? 'column' : 'row';
  return (
    <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', top: pick(L, 0, -120)}}>
      <div
        style={{
          position: 'absolute',
          width: pick(L, 1100, 900),
          height: pick(L, 500, 700),
          background: `radial-gradient(closest-side, rgba(64,85,232,${glow}), transparent)`,
          filter: 'blur(40px)',
        }}
      />
      <div style={{fontFamily: INTER, fontWeight: 600, fontSize: pick(L, 40, 46), color: C.slate, marginBottom: pick(L, 30, 44), opacity: slam}}>Meet</div>
      <div style={{display: 'flex', flexDirection: lockup, alignItems: 'center', gap: pick(L, 46, 56), transform: `scale(${lerp(1.5, 1, slam) * (1 + 0.02 * Math.sin(c / 9))})`}}>
        <svg width={markW} height={markH} viewBox="0 0 78 48" style={{overflow: 'visible'}}>
          <path d={M_PATH} fill={C.porcelain} />
          <circle cx="70" cy={40 - (1 - Math.min(1, dot)) * 34} r={6 * clamp01(dot * 3)} fill={C.yellow} />
          <g stroke={C.yellow} strokeWidth={0.9} fill="none" opacity={clamp01(lock * 1.4) * (1 - prog(c, 40, 52))} style={{transformOrigin: '70px 40px', transform: `scale(${1.9 - 0.9 * lock})`}}>
            {LOCK_PATHS.map((d) => (
              <path key={d} d={d} />
            ))}
          </g>
        </svg>
        <div style={{opacity: word, transform: `translateX(${L.vertical ? 0 : (1 - word) * 160}px) translateY(${L.vertical ? (1 - word) * 60 : 0}px)`, filter: word < 0.98 ? `blur(${(1 - word) * 14}px)` : undefined}}>
          <Wordmark size={pick(L, 132, 128)} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ---------- bring: paste the link, add the files ----------
export const BringScene: React.FC<SP> = ({f}) => {
  const L = useLayout();
  const bar = 36;
  const box: Box = pick(L, fit(L.stage, 1.53, 1500, 800), {x: 54, y: 280, w: 972, h: 860});
  const keys = snaps(
    pick(L, [
      [0, 0.5, 0.5, 1],
      [8, 0.58, 0.58, 0.68],
      [30, 0.58, 0.64, 0.68],
    ], [
      [0, 0.56, 0.52, 0.72],
      [8, 0.59, 0.6, 0.6],
      [30, 0.59, 0.73, 0.6],
    ]) as [number, number, number, number][],
  );
  const v = viewOf(2880, 1800, box.w, box.h - bar, camAt(keys, f));
  const link = 'https://aurelune.com';
  const typed = Math.round(clamp01((f - 6) / 9) * link.length);
  const inputFocus = prog(f, 2, 8) * (1 - prog(f, 26, 30));
  const dropFocus = prog(f, 30, 36, outExpo);
  const c0 = project(v, 2350, 1560);
  const c1 = project(v, 1450, 1114);
  const c2 = project(v, 1690, 1470);
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [0, 30])})`}}>
      <Window box={box} bar={bar} title="New build" dark={false}>
        {(w, h) => (
          <>
            <Shot src="cap/app/new-step1.png" w={w} h={h} keys={keys} frame={f}>
              <div style={{position: 'absolute', left: 846, top: 1080, width: 1684, height: 64, background: '#fff'}} />
              <div style={{position: 'absolute', left: 870, top: 1080, height: 64, display: 'flex', alignItems: 'center', fontFamily: INTER, fontSize: 32, color: C.ink}}>
                {link.slice(0, typed)}
                {f >= 2 && f < 28 && Math.floor(f / 6) % 2 === 0 && <span style={{width: 3, height: 38, background: C.blue, marginLeft: 2}} />}
              </div>
              <Focus x={840} y={1074} w={1696} h={77} p={inputFocus} radius={14} width={6} />
              <Focus x={839} y={1309} w={1697} h={339} p={dropFocus} radius={18} width={6} />
            </Shot>
            <Cursor
              frame={f}
              appear={0}
              size={pick(L, 34, 40)}
              keys={[
                {f: -4, x: c0.x, y: c0.y},
                {f: 1, x: c1.x, y: c1.y},
                {f: 22, x: c1.x, y: c1.y},
                {f: 29, x: c2.x, y: c2.y},
              ]}
              clicks={[2, 30]}
            />
          </>
        )}
      </Window>
    </AbsoluteFill>
  );
};

// ---------- plan: every page (fast), then every section (split, slow motion) ----------
export const PlanScene: React.FC<SP> = ({f, s0}) => {
  const L = useLayout();
  const mark = useMark();
  const cut = Math.round(at(s0)(mark('sectionsAt')));
  const storyBox = pick(L, fit(L.stage, 1560 / 1230, 1100, 860), {x: 20, y: 250, w: 1040, h: 820});
  const heroBox = pick(L, fit({...L.stage, y: L.stage.y - 20, h: L.stage.h + 40}, 2400 / 1392), {x: 0, y: 250, w: 1080, h: 900});
  if (f < cut) {
    const p = clamp01(ramp(f, [[0, 1.5]]) / (cut * 1.1));
    return (
      <AbsoluteFill style={{transform: `scale(${punch(f, [0, 30])})`}}>
        <div style={{...boxStyle(storyBox), ...feather(60)}}>
          <Shot src={seqSrc('cap/landing/story-measure', p)} w={storyBox.w} h={storyBox.h} keys={[{f: 0, cx: 0.47, cy: 0.42, vw: 0.8}, {f: cut, cx: 0.47, cy: 0.42, vw: 0.68}]} frame={f} />
        </div>
      </AbsoluteFill>
    );
  }
  const g = f - cut;
  const c = ramp(g, [[0, 2.6], [9, 0.45]], 6);
  const p = clamp01(c / 33);
  const keys: Key[] = pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 1}, {f: 40, cx: 0.52, cy: 0.5, vw: 0.9}], [
    {f: 0, cx: 0.5, cy: 0.5, vw: 0.62},
    {f: 40, cx: 0.55, cy: 0.5, vw: 0.58},
  ]);
  return (
    <AbsoluteFill style={{transform: `scale(${lerp(1.14, 1, prog(g, 0, 7, outExpo))})`}}>
      <div style={{...boxStyle(heroBox), ...feather(62)}}>
        <Shot src={seqSrc('cap/landing/hero-explode', p)} w={heroBox.w} h={heroBox.h} keys={keys} frame={c} />
      </div>
    </AbsoluteFill>
  );
};

// ---------- the build map in fast forward (not live yet: "coming soon") ----------
const MAP_STATES: {src: string; h: number; cy: number}[] = [
  {src: 'cap/app/map-planning.png', h: 652, cy: 0.55},
  {src: 'cap/app/map-building.png', h: 854, cy: 0.5},
  {src: 'cap/app/map-checking.png', h: 652, cy: 0.55},
  {src: 'cap/app/map-fixing.png', h: 1075, cy: 0.42},
  {src: 'cap/app/map-done.png', h: 1075, cy: 0.42},
];
export const MapFF: React.FC<{f: number; dur: number; cuts: number[]; box: Box; chips?: boolean}> = ({f, dur, cuts, box, chips = true}) => {
  const L = useLayout();
  const idx = cuts.filter((c) => f >= c).length;
  const st = MAP_STATES[Math.min(MAP_STATES.length - 1, idx)];
  const since = f - (idx > 0 ? cuts[idx - 1] : -10);
  const kick = Math.exp(-Math.max(0, since) / 2.5);
  const vw0 = pick(L, 0.82, 0.42);
  const pan = pick(L, 0.5, lerp(0.3, 0.62, clamp01(f / dur)));
  const keys: Key[] = [{f: 0, cx: pan, cy: st.cy, vw: vw0 * 1.04}, {f: 30, cx: pan, cy: st.cy, vw: vw0}];
  const blink = Math.floor(f / 3) % 2 === 0 ? 1 : 0.2;
  const scan = ((f % 15) / 15) * 1.4 - 0.2;
  const fid = 'mapff-streak';
  return (
    <>
      {chips && (
        <div style={{position: 'absolute', left: box.x, top: box.y - pick(L, 66, 78), display: 'flex', gap: 14}}>
          <Chip tone="yellow" size={pick(L, 19, 24)}>▶▶ Timelapse</Chip>
          <Chip size={pick(L, 19, 24)}>
            Build map <span style={{color: C.yellow}}>· coming soon</span>
          </Chip>
        </div>
      )}
      <div style={{...boxStyle(box), filter: kick > 0.08 ? `url(#${fid})` : undefined, transform: `translateX(${(-kick * 40).toFixed(1)}px)`}}>
        <Streak id={fid} x={kick * 26} />
        <Window box={{x: 0, y: 0, w: box.w, h: box.h}} bar={0} radius={18} glow={0.55}>
          {(w, h) => (
            <Shot src={st.src} w={w} h={h} keys={keys} frame={since} bg="#09090B">
              {idx === 1 &&
                [
                  [1404, 372],
                  [1768, 372],
                ].map(([x, y]) => <div key={x} style={{position: 'absolute', left: x, top: y, width: 14, height: 28, background: C.yellow, opacity: blink, boxShadow: `0 0 18px ${C.yellow}`}} />)}
              <div
                style={{
                  position: 'absolute',
                  left: `${scan * 100}%`,
                  top: 0,
                  width: 260,
                  height: st.h,
                  background: 'linear-gradient(90deg, transparent, rgba(217,240,91,0.10), transparent)',
                }}
              />
            </Shot>
          )}
        </Window>
      </div>
      <AbsoluteFill style={{background: '#fff', opacity: kick * 0.18, mixBlendMode: 'screen', pointerEvents: 'none'}} />
    </>
  );
};
export const FFScene: React.FC<SP> = ({f, dur}) => {
  const L = useLayout();
  const box: Box = pick(L, {x: 180, y: 150, w: 1560, h: 660}, {x: 54, y: 330, w: 972, h: 760});
  return (
    <AbsoluteFill>
      <MapFF f={f} dur={dur} cuts={[8, 30, 45, 60]} box={box} />
      <SpeedLines f={f} amount={0.9} />
    </AbsoluteFill>
  );
};

// ---------- match: checked against the original, fixed round after round ----------
const SIDE_KEYS = (L: ReturnType<typeof useLayout>, end: number): Key[] =>
  pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 1}, {f: end, cx: 0.44, cy: 0.5, vw: 0.9}], [
    {f: 0, cx: 0.33, cy: 0.5, vw: 0.66},
    {f: end, cx: 0.33, cy: 0.44, vw: 0.6},
  ]);
export const MatchScene: React.FC<SP> = ({f, dur, s0}) => {
  const L = useLayout();
  const mark = useMark();
  const toDiff = Math.round(at(s0)(mark('diffAt')));
  const toR2 = Math.round(at(s0)(mark('r2At')));
  const box: Box = pick(L, fit(L.stage, 2560 / 1419, 1620, 800), {x: 54, y: 270, w: 972, h: 880});
  let src = 'cap/landing/compare-side-r1.png';
  let keys = SIDE_KEYS(L, toDiff);
  let g = f;
  if (f >= toDiff && f < toR2) {
    src = 'cap/landing/compare-diff-r1.png';
    g = f - toDiff;
    keys = pick(L, [{f: 0, cx: 0.5, cy: 0.3, vw: 0.98}, {f: toR2 - toDiff, cx: 0.6, cy: 0.3, vw: 0.8}], [
      {f: 0, cx: 0.36, cy: 0.4, vw: 0.6},
      {f: 40, cx: 0.36, cy: 0.4, vw: 0.56},
      {f: 52, cx: 0.84, cy: 0.3, vw: 0.42},
    ]);
  } else if (f >= toR2) {
    src = 'cap/landing/compare-side-r2.png';
    g = f - toR2;
    keys = pick(L, [{f: 0, cx: 0.62, cy: 0.42, vw: 0.74}, {f: dur - toR2, cx: 0.7, cy: 0.38, vw: 0.6}], [
      {f: 0, cx: 0.85, cy: 0.3, vw: 0.42},
      {f: dur - toR2, cx: 0.85, cy: 0.26, vw: 0.38},
    ]);
  }
  const s = punch(f, [0, toDiff, toR2], 0.045);
  return (
    <AbsoluteFill style={{transform: `scale(${s})`}}>
      <Window box={box} bar={0} radius={20} glow={0.45}>
        {(w, h) => <Shot src={src} w={w} h={h} keys={keys} frame={g} bg="#0E1016" />}
      </Window>
    </AbsoluteFill>
  );
};

/** The match hits its target: slow motion into the hit, 94 %, then snap back. Target hit at frame `hitAt`. */
export const TargetScene: React.FC<SP & {hitAt?: number}> = ({f, dur, hitAt = 15}) => {
  const L = useLayout();
  const c = ramp(f, [[0, 1], [hitAt - 8, 0.3], [hitAt + 2, 0.22], [dur - 9, 2.4]], 6);
  const box: Box = pick(L, fit(L.stage, 2560 / 1419, 1620, 800), {x: 54, y: 270, w: 972, h: 880});
  const before = f < hitAt;
  const hk = c - ramp(hitAt, [[0, 1], [hitAt - 8, 0.3], [hitAt + 2, 0.22], [dur - 9, 2.4]], 6);
  const keys: Key[] = before
    ? pick(L, [{f: 0, cx: 0.7, cy: 0.38, vw: 0.6}, {f: hitAt * 0.8, cx: 0.84, cy: 0.24, vw: 0.36}], [
        {f: 0, cx: 0.85, cy: 0.26, vw: 0.38},
        {f: hitAt * 0.8, cx: 0.85, cy: 0.21, vw: 0.3},
      ])
    : pick(L, [{f: 0, cx: 0.84, cy: 0.22, vw: 0.34}, {f: 10, cx: 0.84, cy: 0.22, vw: 0.31}, {f: 22, cx: 0.55, cy: 0.45, vw: 0.95}], [
        {f: 0, cx: 0.85, cy: 0.21, vw: 0.3},
        {f: 10, cx: 0.85, cy: 0.21, vw: 0.27},
        {f: 22, cx: 0.85, cy: 0.3, vw: 0.42},
      ]);
  const ring = before ? 0 : prog(f, hitAt, hitAt + 4, outExpo) * (1 - prog(f, dur - 8, dur));
  return (
    <AbsoluteFill>
      <Window box={box} bar={0} radius={20} glow={before ? 0.45 : 0.8}>
        {(w, h) => (
          <Shot src={before ? 'cap/landing/compare-side-r2.png' : 'cap/landing/compare-side-r3.png'} w={w} h={h} keys={keys} frame={before ? c : hk} bg="#0E1016">
            <Focus x={1836} y={212} w={510} h={116} p={ring} radius={22} width={6} color={C.yellow} />
          </Shot>
        )}
      </Window>
    </AbsoluteFill>
  );
};

// ---------- theme: a real Shopify theme in the theme editor; "No code." slams ----------
export const ThemeScene: React.FC<SP> = ({f, dur, s0}) => {
  const L = useLayout();
  const mark = useMark();
  const native = Math.round(at(s0)(mark('nativeAt')));
  const noCode = Math.round(at(s0)(mark('noCodeAt')));
  const dockBox = pick(L, fit({...L.stage, y: L.stage.y - 20, h: L.stage.h + 40}, 2400 / 1392), {x: 0, y: 250, w: 1080, h: 900});
  const editBox = pick(L, fit({...L.stage, y: L.stage.y - 30, h: L.stage.h + 60}, 1560 / 1230), {x: 0, y: 240, w: 1080, h: 900});
  if (f < native) {
    const p = clamp01(ramp(f, [[0, 1.7]]) / 52);
    return (
      <AbsoluteFill style={{transform: `scale(${punch(f, [0, 15, 30])})`}}>
        <div style={{...boxStyle(dockBox), ...feather(62)}}>
          <Shot src={seqSrc('cap/landing/hero-dock', p)} w={dockBox.w} h={dockBox.h} keys={pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 0.86}, {f: native, cx: 0.48, cy: 0.5, vw: 0.74}], [{f: 0, cx: 0.54, cy: 0.5, vw: 0.68}, {f: native, cx: 0.54, cy: 0.5, vw: 0.62}])} frame={f} />
        </div>
      </AbsoluteFill>
    );
  }
  const g = f - native;
  const p = clamp01(g / Math.max(1, noCode - native - 4));
  const nc = f - noCode;
  const dim = prog(nc, 0, 5, outExpo);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{transform: `scale(${lerp(1.12, 1, prog(g, 0, 7, outExpo)) * (1 + dim * 0.05)})`, filter: dim > 0.01 ? `brightness(${1 - dim * 0.55}) blur(${dim * 5}px)` : undefined}}>
        <div style={{...boxStyle(editBox), ...feather(64)}}>
          <Shot src={seqSrc('cap/landing/story-rebuild', p)} w={editBox.w} h={editBox.h} keys={pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 1}, {f: 80, cx: 0.55, cy: 0.5, vw: 0.86}], [{f: 0, cx: 0.5, cy: 0.5, vw: 0.94}, {f: 80, cx: 0.52, cy: 0.5, vw: 0.86}])} frame={g} />
        </div>
      </AbsoluteFill>
      <Slam text="No code." f={nc} hold={dur - noCode + 6} size={pick(L, 190, 150)} box={pick(L, {x: 0, y: 200, w: 1920, h: 520}, {x: 40, y: 420, w: 1000, h: 520})} out={false} />
    </AbsoluteFill>
  );
};

// ---------- draft: the draft row drops in slow motion and lands on the beat ----------
export const DraftScene: React.FC<SP> = ({f, dur, s0}) => {
  const L = useLayout();
  const mark = useMark();
  const land = Math.round(at(s0)(mark('draftLand')));
  const live = Math.round(at(s0)(mark('liveAt')));
  const box: Box = pick(L, fit(L.stage, 980 / 620, 1060, 700), fit(L.stage, 980 / 620, 972, 760));
  const s = box.w / 980;
  // fall fast, hang in slow motion just above the slot, snap down on the beat
  let y: number;
  if (f < land - 22) y = lerp(-320, -70, prog(f, land - 30, land - 22, outExpo));
  else if (f < land - 3) y = lerp(-70, -26, prog(f, land - 22, land - 3, (x) => x));
  else y = lerp(-26, 0, prog(f, land - 3, land, inExpo));
  const shown = f >= land - 30;
  const squash = f >= land ? 1 + 0.03 * Math.exp(-(f - land) / 3) : 1;
  const draftP = prog(f, land, land + 5, outExpo) * (1 - prog(f, live - 6, live));
  const liveP = prog(f, live, live + 6, outExpo);
  const tilt = {rx: lerp(8, 2, clamp01(f / dur)), ry: lerp(9, -4, clamp01(f / dur))};
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [land, live], 0.03)})`}}>
      <div style={{...boxStyle(box), perspective: 2000}}>
        <div style={{width: '100%', height: '100%', borderRadius: 24 * s, overflow: 'visible', transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`}}>
          <div style={{position: 'absolute', inset: 0, borderRadius: 24 * s, overflow: 'hidden', boxShadow: SHADOW, background: '#fff'}}>
            <div style={{position: 'absolute', left: 0, top: 0, width: 980, height: 620, transform: `scale(${s})`, transformOrigin: '0 0'}}>
              <Img src={staticFile('cap/landing/lib.png')} style={{width: 980, height: 620, display: 'block'}} />
              <div style={{position: 'absolute', left: 38, top: 262, width: 904, height: 176, background: '#fff', opacity: f < land ? 1 : 0}} />
              <Focus x={44} y={104} w={892} h={158} p={liveP} radius={22} width={5} color="#7FA81E" />
            </div>
          </div>
          {shown && (
            <div style={{position: 'absolute', left: 0, top: 0, width: 980, height: 620, transform: `scale(${s})`, transformOrigin: '0 0', pointerEvents: 'none'}}>
              <div
                style={{
                  position: 'absolute',
                  left: 38,
                  top: 262,
                  width: 904,
                  height: 176,
                  overflow: 'hidden',
                  borderRadius: 22,
                  transform: `translateY(${y}px) scale(${squash})`,
                  boxShadow: f < land ? `0 ${30 + -y * 0.2}px ${60 + -y * 0.2}px rgba(0,0,0,${0.35 * clamp01(-y / 60)})` : undefined,
                }}
              >
                <Img src={staticFile('cap/landing/lib.png')} style={{position: 'absolute', left: -38, top: -262, width: 980, height: 620}} />
              </div>
              <Focus x={44} y={268} w={892} h={162} p={draftP} radius={22} width={5} />
            </div>
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ---------- montage ----------
export const DeliveryScene: React.FC<SP> = ({f, dur, s0}) => {
  const L = useLayout();
  const mark = useMark();
  const store = Math.round(at(s0)(mark('storeAt')));
  const box: Box = pick(L, fit({...L.stage, h: L.stage.h - 90}, 1800 / 720, 1560, 640), {x: 54, y: 350, w: 972, h: 620});
  const keys = pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 1.05}, {f: dur, cx: 0.5, cy: 0.5, vw: 1.0}], snaps([
    [0, 0.27, 0.55, 0.56],
    [store, 0.74, 0.55, 0.56],
  ]));
  const zipP = prog(f, 3, 9, outExpo) * (1 - prog(f, store - 4, store));
  const storeP = prog(f, store, store + 6, outExpo);
  const tagAt = store + 15;
  const tag = prog(f, tagAt, tagAt + 6, outExpo);
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [0, store, tagAt])})`}}>
      <Window box={box} bar={0} dark={false} radius={22} glow={0.3}>
        {(w, h) => (
          <Shot src="cap/crop/delivery.png" w={w} h={h} keys={keys} frame={f} bg="#fff">
            <Focus x={48} y={150} w={836} h={540} p={zipP} radius={26} width={6} />
            <Focus x={910} y={150} w={840} h={540} p={storeP} radius={26} width={6} />
          </Shot>
        )}
      </Window>
      {f >= tagAt && (
        <div style={{position: 'absolute', left: 0, right: 0, top: box.y + box.h + pick(L, 26, 40), display: 'flex', justifyContent: 'center', opacity: tag, transform: `scale(${lerp(1.3, 1, tag)})`}}>
          <Chip tone="yellow" size={pick(L, 34, 38)} style={{textTransform: 'none', letterSpacing: '0', fontFamily: SORA, fontWeight: 700}}>
            Pages and menus set up
          </Chip>
        </div>
      )}
    </AbsoluteFill>
  );
};

export const CompareScene: React.FC<SP> = ({f}) => {
  const L = useLayout();
  const box: Box = pick(L, fit(L.stage, 1720 / 1180, 1180, 800), {x: 54, y: 270, w: 972, h: 880});
  // "side" -> the original, "side." -> the Shopify draft (9:16); 16:9 shows both and punches on the beats
  const keys = pick(L, snaps([
    [0, 0.355, 0.55, 0.7],
    [15, 0.34, 0.55, 0.68],
    [30, 0.37, 0.55, 0.66],
  ]), snaps([
    [0, 0.355, 0.55, 0.68],
    [15, 0.185, 0.5, 0.36],
    [30, 0.52, 0.5, 0.36],
  ]));
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [0, 15, 30])})`}}>
      <Window box={box} bar={0} radius={20} glow={0.4}>
        {(w, h) => <Shot src="cap/landing/compare-side-r3.png" w={w} h={h} keys={keys} frame={f} bg="#0E1016" />}
      </Window>
    </AbsoluteFill>
  );
};

export const CodeScene: React.FC<SP> = ({f, dur}) => {
  const L = useLayout();
  const box: Box = pick(L, fit(L.stage, 2686 / 1100, 1560, 700), {x: 54, y: 330, w: 972, h: 760});
  const keys: Key[] = pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 1}, {f: dur, cx: 0.45, cy: 0.5, vw: 0.86}], [
    {f: 0, cx: 0.3, cy: 0.5, vw: 0.54},
    {f: dur, cx: 0.32, cy: 0.48, vw: 0.48},
  ]);
  const lines = 17;
  const shown = clamp01(ramp(f, [[0, 2.2]]) / (dur * 1.5)) * lines;
  const line = Math.floor(shown);
  const top = 236 + line * 40.2;
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [0, 15, 30])})`}}>
      <Window box={box} bar={0} dark={false} radius={22} glow={0.45}>
        {(w, h) => (
          <Shot src="cap/crop/livecode.png" w={w} h={h} keys={keys} frame={f} bg="#F4F3EE">
            {line < lines && <div style={{position: 'absolute', left: 430, top: top + 40, width: 2220, height: 1060 - top, background: 'rgb(15,27,37)'}} />}
            {line < lines && <div style={{position: 'absolute', left: 430 + (shown - line) * 900, top: top + 8, width: 1800, height: 34, background: 'rgb(15,27,37)'}} />}
            {line < lines && <div style={{position: 'absolute', left: 430 + (shown - line) * 900, top: top + 8, width: 16, height: 30, background: C.yellow, opacity: 0.9}} />}
          </Shot>
        )}
      </Window>
      <SpeedLines f={f} amount={0.45} />
    </AbsoluteFill>
  );
};

export const MenuScene: React.FC<SP> = ({f}) => {
  const L = useLayout();
  const click = 5;
  const box: Box = pick(L, fit(L.stage, 1.6, 1400, 800), {x: 54, y: 280, w: 972, h: 860});
  // the camera stops dead after the menu opens: "pause"
  const g = Math.min(f, click + 14);
  const keys: Key[] = pick(L, [
    {f: 0, cx: 0.45, cy: 0.6, vw: 0.8},
    {f: click, cx: 0.37, cy: 0.66, vw: 0.6},
    {f: click + 14, cx: 0.37, cy: 0.7, vw: 0.54},
  ], [
    {f: 0, cx: 0.3, cy: 0.6, vw: 0.46},
    {f: click, cx: 0.33, cy: 0.67, vw: 0.4},
    {f: click + 14, cx: 0.34, cy: 0.72, vw: 0.36},
  ]);
  const v = viewOf(2880, 1800, box.w, box.h, camAt(keys, g));
  const menuIn = prog(f, click + 1, click + 7, outExpo);
  const k0 = project(v, 1480, 1330);
  const k1 = project(v, 1219, 1156);
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [click + 1])})`}}>
      <Window box={box} bar={0} dark={false} radius={20}>
        {(w, h) => (
          <>
            <Shot src="cap/app/builds-light.png" w={w} h={h} keys={keys} frame={g}>
              {f >= click + 1 && (
                <div style={{position: 'absolute', left: 864, top: 1190, width: 400, height: 530, overflow: 'hidden', opacity: menuIn, transformOrigin: '360px 0', transform: `scale(${0.9 + 0.1 * menuIn})`}}>
                  <Img src={staticFile('cap/app/builds-menu.png')} style={{position: 'absolute', left: -864, top: -1190, width: 2880, height: 1800}} />
                </div>
              )}
              <Focus x={872} y={1198} w={384} h={510} p={prog(f, click + 8, click + 14, outExpo)} radius={22} width={5} />
            </Shot>
            <Cursor frame={f} appear={-4} size={pick(L, 34, 40)} keys={[{f: -4, x: k0.x, y: k0.y}, {f: click - 1, x: k1.x, y: k1.y}]} clicks={[click]} />
          </>
        )}
      </Window>
    </AbsoluteFill>
  );
};

export const WebScene: React.FC<SP> = ({f, dur}) => {
  const L = useLayout();
  const box: Box = pick(L, fit(L.stage, 1.58, 1340, 800), {x: 54, y: 300, w: 972, h: 820});
  const keys: Key[] = pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 1}, {f: dur, cx: 0.5, cy: 0.5, vw: 0.94}], [
    {f: 0, cx: 0.4, cy: 0.42, vw: 0.58},
    {f: dur, cx: 0.4, cy: 0.42, vw: 0.52},
  ]);
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [0])})`}}>
      <Window box={box} bar={36} title="Manasites" radius={18}>
        {(w, h) => <Shot src="cap/app/builds-dark.png" w={w} h={h} keys={keys} frame={f} />}
      </Window>
    </AbsoluteFill>
  );
};

export const PhoneScene: React.FC<SP> = ({f, dur}) => {
  const L = useLayout();
  const h = pick(L, 800, 900);
  const w = h * (390 / 844) + 2 * Math.round(h * (390 / 844) * 0.035);
  const box: Box = {x: (L.W - w) / 2, y: pick(L, 52, 258), w, h};
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [0])})`}}>
      <Phone box={box} tilt={{rx: lerp(6, 0, clamp01(f / dur)), ry: lerp(-16, -6, clamp01(f / dur))}}>
        {(sw, sh) => (
          <div style={{width: sw, height: sh, background: 'rgb(244,242,239)', paddingTop: sh * 0.06, boxSizing: 'border-box'}}>
            <Shot src="cap/app/phone-builds.png" w={sw} h={sh * 0.94} keys={[{f: 0, cx: 0.5, cy: 0, vw: 1}, {f: dur, cx: 0.5, cy: 0.06, vw: 1}]} frame={f} />
          </div>
        )}
      </Phone>
    </AbsoluteFill>
  );
};

export const DesktopScene: React.FC<SP> = ({f}) => {
  const L = useLayout();
  const box: Box = pick(L, {x: 460, y: 200, w: 1000, h: 520}, {x: 90, y: 400, w: 900, h: 640});
  const p = prog(f, 0, 8, outExpo);
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [0, 15, 30])})`}}>
      <div
        style={{
          ...boxStyle(box),
          borderRadius: 28,
          background: 'linear-gradient(160deg, #1B1E2B 0%, #12141C 100%)',
          boxShadow: `${SHADOW}, inset 0 1px 0 rgba(255,255,255,0.06)`,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: pick(L, '0 84px', '0 76px'),
          gap: pick(L, 22, 28),
        }}
      >
        <BrandMark size={pick(L, 84, 96)} />
        <div style={{fontFamily: SORA, fontWeight: 700, fontSize: pick(L, 92, 96), letterSpacing: '-0.045em', color: C.porcelain, lineHeight: 1, transform: `translateY(${(1 - p) * 24}px)`}}>Desktop app</div>
        <div style={{fontFamily: INTER, fontWeight: 500, fontSize: pick(L, 34, 40), color: C.slate}}>For agencies</div>
        <div style={{display: 'flex', gap: 14, marginTop: 8, flexWrap: 'wrap'}}>
          <Chip size={pick(L, 20, 24)}>Windows</Chip>
          <Chip size={pick(L, 20, 24)}>Mac · beta</Chip>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** Rapid feature beats: one real screen and one label per beat. */
const WALL: {src: string; label: string; cx: number; cy: number; vw: number; tall: [number, number, number]}[] = [
  {src: 'cap/app/signin.png', label: 'Sign in with an email code', cx: 0.6, cy: 0.45, vw: 0.62, tall: [0.62, 0.45, 0.4]},
  {src: 'cap/app/stores.png', label: 'Connect a store', cx: 0.45, cy: 0.42, vw: 0.8, tall: [0.4, 0.4, 0.45]},
  {src: 'cap/landing/compare-diff-r3.png', label: 'Numbered differences', cx: 0.5, cy: 0.4, vw: 1, tall: [0.84, 0.3, 0.42]},
  {src: 'cap/app/panel-dark.png', label: 'Dark mode', cx: 0.5, cy: 0.45, vw: 1, tall: [0.4, 0.45, 0.5]},
];
export const WallScene: React.FC<SP> = ({f}) => {
  const L = useLayout();
  const i = Math.max(0, Math.min(WALL.length - 1, Math.floor(f / 15)));
  const t = WALL[i];
  const g = f - i * 15;
  const box: Box = pick(L, fit(L.stage, 1.6, 1340, 780), {x: 54, y: 290, w: 972, h: 840});
  const keys: Key[] = L.vertical
    ? [{f: 0, cx: t.tall[0], cy: t.tall[1], vw: t.tall[2] * 1.06}, {f: 15, cx: t.tall[0], cy: t.tall[1], vw: t.tall[2]}]
    : [{f: 0, cx: t.cx, cy: t.cy, vw: t.vw * 1.05}, {f: 15, cx: t.cx, cy: t.cy, vw: t.vw}];
  const p = prog(g, 0, 5, outExpo);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{transform: `scale(${lerp(1.1, 1, p)})`}}>
        <Window box={box} bar={0} radius={20} glow={0.4}>
          {(w, h) => <Shot src={t.src} w={w} h={h} keys={keys} frame={g} bg="#111" />}
        </Window>
      </AbsoluteFill>
      <Slam text={t.label} f={g} hold={15} size={pick(L, 66, 72)} box={L.caption} dot={false} out={false} />
    </AbsoluteFill>
  );
};

// ---------- end card ----------
const LEGAL =
  'Shopify is a trademark of Shopify Inc. Windows is a trademark of Microsoft Corporation. Mac is a trademark of Apple Inc. ' +
  'Manasites is an independent product, not affiliated with or endorsed by Shopify. Product screens show demo data.';
export const EndScene: React.FC<SP & {words: {w: string; start: number}[]}> = ({f, dur, s0, words}) => {
  const L = useLayout();
  const mark = useMark();
  const url = Math.round(at(s0)(mark('url')));
  const head = words.filter((w) => w.start < mark('url') - 0.05);
  const lock = prog(f, url, url + 7, outExpo);
  const legal = prog(f, url + 24, url + 40);
  const out = prog(f, dur - 12, dur);
  return (
    <AbsoluteFill style={{opacity: 1 - out}}>
      <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', top: pick(L, -90, -170)}}>
        <p style={{margin: 0, fontFamily: SORA, fontWeight: 700, fontSize: pick(L, 100, 92), letterSpacing: '-0.045em', lineHeight: 1.04, color: C.porcelain, textAlign: 'center', maxWidth: pick(L, 1600, 940)}}>
          {head.map((w, i) => {
            const p = prog(f, at(s0)(w.start) - 2, at(s0)(w.start) + 4, outExpo);
            const last = i === head.length - 1;
            return (
              <span key={i} style={{display: 'inline-block', whiteSpace: 'pre', opacity: clamp01(p * 3), transform: `scale(${lerp(1.35, 1, p)})`, filter: p < 0.98 ? `blur(${(1 - p) * 8}px)` : undefined}}>
                {last ? w.w.replace(/\.$/, '') : w.w}
                {last && <i style={{display: 'inline-block', width: '0.19em', height: '0.19em', marginLeft: '0.05em', borderRadius: '50%', background: C.yellow}} />}
                {last ? '' : ' '}
              </span>
            );
          })}
        </p>
        <div style={{marginTop: pick(L, 64, 86), display: 'flex', flexDirection: 'column', alignItems: 'center', gap: pick(L, 28, 34), opacity: clamp01(lock * 2), transform: `scale(${lerp(1.4, 1, lock)})`}}>
          <BrandMark size={pick(L, 104, 112)} />
          <div
            style={{
              fontFamily: SORA,
              fontWeight: 700,
              fontSize: pick(L, 64, 70),
              letterSpacing: '-0.035em',
              color: C.porcelain,
              padding: pick(L, '16px 42px', '18px 46px'),
              borderRadius: 999,
              background: 'rgba(64,85,232,0.2)',
              border: '1px solid rgba(100,118,255,0.55)',
              boxShadow: `0 0 ${60 + 60 * Math.exp(-Math.max(0, f - url) / 8)}px rgba(64,85,232,0.45)`,
            }}
          >
            manasites.com
          </div>
        </div>
      </AbsoluteFill>
      <div style={{position: 'absolute', left: pick(L, 200, 90), right: pick(L, 200, 90), top: pick(L, 976, 1400), textAlign: 'center', fontFamily: INTER, fontWeight: 400, fontSize: pick(L, 18, 22), lineHeight: 1.5, color: 'rgba(245,244,239,0.5)', opacity: legal}}>
        {LEGAL}
      </div>
    </AbsoluteFill>
  );
};

// ---------- teaser: one fast flow for the teaser line ----------
export const TeaserFlowScene: React.FC<SP> = ({f, dur, s0}) => {
  const L = useLayout();
  const mark = useMark();
  const edit = Math.round(at(s0)(mark('editAt')));
  const check = Math.round(at(s0)(mark('checkAt')));
  const ff = check - 15;
  const heroBox = pick(L, fit({...L.stage, y: L.stage.y - 20, h: L.stage.h + 40}, 2400 / 1392), {x: 0, y: 250, w: 1080, h: 900});
  const editBox = pick(L, fit({...L.stage, y: L.stage.y - 30, h: L.stage.h + 60}, 1560 / 1230), {x: 0, y: 240, w: 1080, h: 900});
  const cmpBox: Box = pick(L, fit(L.stage, 2560 / 1419, 1620, 800), {x: 54, y: 270, w: 972, h: 880});
  if (f < edit) {
    const c = ramp(f, [[0, 2.2], [12, 0.6]], 6);
    return (
      <AbsoluteFill style={{transform: `scale(${punch(f, [0, 15, 30])})`}}>
        <div style={{...boxStyle(heroBox), ...feather(62)}}>
          <Shot src={seqSrc('cap/landing/hero-explode', clamp01(c / 40))} w={heroBox.w} h={heroBox.h} keys={pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 1}], [{f: 0, cx: 0.5, cy: 0.5, vw: 0.6}, {f: 45, cx: 0.55, cy: 0.5, vw: 0.58}])} frame={f} />
        </div>
      </AbsoluteFill>
    );
  }
  if (f < ff) {
    const g = f - edit;
    return (
      <AbsoluteFill style={{transform: `scale(${lerp(1.12, 1, prog(g, 0, 7, outExpo)) * punch(g, [15])})`}}>
        <div style={{...boxStyle(editBox), ...feather(64)}}>
          <Shot src={seqSrc('cap/landing/story-rebuild', clamp01(ramp(g, [[0, 1.5]]) / 40))} w={editBox.w} h={editBox.h} keys={pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 1}], [{f: 0, cx: 0.5, cy: 0.5, vw: 0.94}])} frame={g} />
        </div>
      </AbsoluteFill>
    );
  }
  if (f < check) {
    const box: Box = pick(L, {x: 180, y: 150, w: 1560, h: 660}, {x: 54, y: 330, w: 972, h: 760});
    return (
      <AbsoluteFill>
        <MapFF f={(f - ff) * 4} dur={60} cuts={[8, 30, 45]} box={box} />
        <SpeedLines f={f} amount={0.9} />
      </AbsoluteFill>
    );
  }
  const g = f - check;
  const r2 = 15;
  return (
    <AbsoluteFill style={{transform: `scale(${punch(g, [0, r2], 0.045)})`}}>
      <Window box={cmpBox} bar={0} radius={20} glow={0.45}>
        {(w, h) => (
          <Shot
            src={g < r2 ? 'cap/landing/compare-side-r1.png' : 'cap/landing/compare-side-r2.png'}
            w={w}
            h={h}
            keys={g < r2 ? SIDE_KEYS(L, 15) : pick(L, [{f: 0, cx: 0.62, cy: 0.42, vw: 0.74}, {f: 15, cx: 0.7, cy: 0.38, vw: 0.6}], [{f: 0, cx: 0.85, cy: 0.3, vw: 0.42}, {f: 15, cx: 0.85, cy: 0.26, vw: 0.38}])}
            frame={g < r2 ? g : g - r2}
            bg="#0E1016"
          />
        )}
      </Window>
    </AbsoluteFill>
  );
};

export const MonoTag: React.FC<{children: React.ReactNode}> = ({children}) => <span style={{fontFamily: MONO, color: C.slate}}>{children}</span>;
export {hash};

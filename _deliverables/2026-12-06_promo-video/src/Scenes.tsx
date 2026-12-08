// The shots. One idea per shot; every scene works in both layouts (16:9 and a recomposed 9:16).
// Scene times come from the voice timeline: `cue(line, word)` returns when a word is heard, so a new
// voice take re-times the cuts by itself.
import React, {createContext, useContext} from 'react';
import {AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {BrandMark, C, INTER, LOCK_PATHS, M_PATH, MONO, SORA, Wordmark} from './brand';
import type {Line} from './Captions';
import {
  Box,
  Chip,
  Cursor,
  FPS,
  Focus,
  Key,
  Phone,
  Reveal,
  SHADOW,
  Shot,
  Window,
  camAt,
  clamp01,
  ease,
  easeOut,
  fit,
  img,
  pick,
  project,
  sec,
  seqSrc,
  useLayout,
  viewOf,
} from './kit';

// ---------- timeline access ----------
export const LinesCtx = createContext<Line[]>([]);
const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, '');
/** Seconds at which `word` (n-th match) of line `id` starts; falls back to the line start. */
export const useCue = () => {
  const lines = useContext(LinesCtx);
  return (id: string, word?: string, n = 0): number => {
    const line = lines.find((l) => l.id === id);
    if (!line) return 0;
    if (!word) return line.start;
    const hits = line.words.filter((w) => norm(w.w) === norm(word));
    return (hits[n] ?? hits[0] ?? line.words[0]).start;
  };
};
export type SceneProps = {from: number; to: number};
const useLocal = (from: number) => {
  const frame = useCurrentFrame();
  return {frame, at: (s: number) => sec(s - from)};
};

const feather = (inner = 58): React.CSSProperties => ({
  WebkitMaskImage: `radial-gradient(ellipse 72% 70% at 50% 48%, #000 ${inner}%, transparent 100%)`,
  maskImage: `radial-gradient(ellipse 72% 70% at 50% 48%, #000 ${inner}%, transparent 100%)`,
});

// ---------- 1. The AI-built site (hook) ----------
export const SiteScene: React.FC<SceneProps & {hook2: number}> = ({from, to, hook2}) => {
  const L = useLayout();
  const {frame, at} = useLocal(from);
  const dur = sec(to - from);
  const box: Box = pick(L, fit(L.stage, 1.62, 1340, 800), {x: 100, y: 268, w: 880, h: 880});
  const recede = ease(frame, at(hook2) - 6, at(hook2) + 16);
  const keys: Key[] = [
    {f: 0, cx: 0.5, cy: 0, vw: 1},
    {f: at(hook2), cx: 0.5, cy: pick(L, 0.36, 0.3), vw: pick(L, 0.92, 1)},
    {f: dur, cx: 0.5, cy: 0.5, vw: 0.9},
  ];
  const tilt = {rx: ease(frame, 0, at(hook2), 7, 2) + recede * 6, ry: ease(frame, 0, at(hook2), -9, -2)};
  return (
    <Reveal dur={dur} lift={40}>
      <AbsoluteFill
        style={{
          transform: `scale(${1 - recede * 0.12}) translateY(${recede * -20}px)`,
          filter: recede > 0.01 ? `blur(${recede * 12}px) brightness(${1 - recede * 0.55})` : undefined,
        }}
      >
        <Window box={box} title="aurelune.com" tilt={tilt} bar={pick(L, 40, 44)}>
          {(w, h) => <Shot src="cap/site/home.webp" w={w} h={h} keys={keys} frame={frame} />}
        </Window>
      </AbsoluteFill>
    </Reveal>
  );
};

// ---------- 2. The logo ----------
export const LogoScene: React.FC<SceneProps> = ({from, to}) => {
  const L = useLayout();
  const {fps} = useVideoConfig();
  const {frame, at} = useLocal(from);
  const cue = useCue();
  const dur = sec(to - from);
  const meetAt = at(cue('meet', 'Meet'));
  const nameAt = at(cue('meet', 'Manasites.'));
  const draw = ease(frame, 4, 30);
  const fill = ease(frame, 22, 36);
  const dot = spring({frame: frame - 30, fps, config: {damping: 12, stiffness: 180, mass: 0.6}});
  const lock = spring({frame: frame - 32, fps, config: {damping: 16, stiffness: 160}});
  const lockFade = 1 - ease(frame, 52, 66);
  const word = spring({frame: frame - nameAt + 2, fps, config: {damping: 200}, durationInFrames: 24});
  const meet = easeOut(frame, meetAt - 3, meetAt + 10) * (1 - ease(frame, nameAt + 18, nameAt + 30));
  const markW = pick(L, 230, 270);
  const markH = (markW * 48) / 78;
  const wordSize = pick(L, 132, 128);
  const lockup = L.vertical ? 'column' : 'row';
  return (
    <Reveal dur={dur} inFrames={10} outFrames={12} lift={0}>
      <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', top: pick(L, 0, -120)}}>
        <div
          style={{
            fontFamily: INTER,
            fontWeight: 500,
            fontSize: pick(L, 40, 46),
            color: C.slate,
            letterSpacing: '-0.01em',
            marginBottom: pick(L, 34, 48),
            opacity: meet,
            transform: `translateY(${(1 - meet) * 14}px)`,
            filter: meet < 0.99 ? `blur(${(1 - meet) * 8}px)` : undefined,
          }}
        >
          Meet
        </div>
        <div style={{display: 'flex', flexDirection: lockup, alignItems: 'center', gap: pick(L, 46, 56)}}>
          <svg width={markW} height={markH} viewBox="0 0 78 48" style={{overflow: 'visible'}}>
            <path
              d={M_PATH}
              fill={C.porcelain}
              fillOpacity={fill}
              stroke={C.porcelain}
              strokeWidth={0.7}
              strokeOpacity={1 - fill * 0.9}
              pathLength={1}
              strokeDasharray={1}
              strokeDashoffset={1 - draw}
            />
            <circle cx="70" cy="40" r={6 * Math.max(0, dot)} fill={C.yellow} />
            <g
              stroke={C.yellow}
              strokeWidth={0.9}
              fill="none"
              opacity={clamp01(lock) * lockFade}
              style={{transformOrigin: '70px 40px', transform: `scale(${1.9 - 0.9 * lock})`}}
            >
              {LOCK_PATHS.map((d) => (
                <path key={d} d={d} />
              ))}
            </g>
          </svg>
          <div
            style={{
              opacity: clamp01(word * 1.3),
              transform: `translateX(${L.vertical ? 0 : (1 - word) * -30}px) translateY(${L.vertical ? (1 - word) * 20 : 0}px)`,
              filter: word < 0.99 ? `blur(${(1 - word) * 14}px)` : undefined,
            }}
          >
            <Wordmark size={wordSize} style={{letterSpacing: `${-0.035 + (1 - word) * 0.12}em`}} />
          </div>
        </div>
      </AbsoluteFill>
    </Reveal>
  );
};

// ---------- 3. Bring in your site (New build, step 1) ----------
export const BringScene: React.FC<SceneProps> = ({from, to}) => {
  const L = useLayout();
  const {frame, at} = useLocal(from);
  const cue = useCue();
  const dur = sec(to - from);
  const pasteAt = at(cue('bring', 'Paste'));
  const filesAt = at(cue('bring', 'project'));
  const bar = 36;
  const box: Box = pick(L, fit(L.stage, 1.53, 1500, 800), {x: 54, y: 280, w: 972, h: 860});
  const keys: Key[] = pick(L, [
    {f: 0, cx: 0.5, cy: 0.5, vw: 1},
    {f: pasteAt - 4, cx: 0.58, cy: 0.58, vw: 0.7},
    {f: filesAt - 6, cx: 0.58, cy: 0.62, vw: 0.7},
  ], [
    {f: 0, cx: 0.56, cy: 0.5, vw: 0.7},
    {f: pasteAt - 4, cx: 0.59, cy: 0.6, vw: 0.62},
    {f: filesAt - 6, cx: 0.59, cy: 0.72, vw: 0.62},
  ]);
  const W = box.w;
  const H = box.h - bar;
  const v = viewOf(2880, 1800, W, H, camAt(keys, frame));
  const link = 'https://aurelune.com';
  const typeStart = pasteAt + 6;
  const typed = Math.round(clamp01((frame - typeStart) / 24) * link.length);
  const inputFocus = ease(frame, pasteAt - 2, pasteAt + 6) * (1 - ease(frame, filesAt - 10, filesAt));
  const dropFocus = ease(frame, filesAt - 2, filesAt + 8);
  const c0 = project(v, 2350, 1560);
  const c1 = project(v, 1450, 1114);
  const c2 = project(v, 1690, 1470);
  return (
    <Reveal dur={dur}>
      <Window box={box} bar={bar} title="New build" dark={false} tilt={{rx: ease(frame, 0, 30, 5, 0), ry: 0}}>
        {(w, h) => (
          <>
            <Shot src="cap/app/new-step1.png" w={w} h={h} keys={keys} frame={frame}>
              <div style={{position: 'absolute', left: 846, top: 1080, width: 1684, height: 64, background: '#fff'}} />
              <div
                style={{
                  position: 'absolute',
                  left: 870,
                  top: 1080,
                  height: 64,
                  display: 'flex',
                  alignItems: 'center',
                  fontFamily: INTER,
                  fontSize: 32,
                  color: C.ink,
                }}
              >
                {link.slice(0, typed)}
                {frame >= pasteAt && frame < filesAt && Math.floor(frame / 15) % 2 === 0 && (
                  <span style={{width: 3, height: 38, background: C.blue, marginLeft: 2}} />
                )}
              </div>
              <Focus x={840} y={1074} w={1696} h={77} p={inputFocus} radius={14} width={6} />
              <Focus x={839} y={1309} w={1697} h={339} p={dropFocus} radius={18} width={6} />
            </Shot>
            <Cursor
              frame={frame}
              appear={6}
              size={pick(L, 34, 40)}
              keys={[
                {f: 0, x: c0.x, y: c0.y},
                {f: 8, x: c0.x, y: c0.y},
                {f: pasteAt - 2, x: c1.x, y: c1.y},
                {f: filesAt - 14, x: c1.x, y: c1.y},
                {f: filesAt - 2, x: c2.x, y: c2.y},
              ]}
              clicks={[pasteAt, filesAt]}
            />
          </>
        )}
      </Window>
    </Reveal>
  );
};

// ---------- 4. The AI engine plans pages, then sections ----------
export const PlanScene: React.FC<SceneProps> = ({from, to}) => {
  const L = useLayout();
  const {frame, at} = useLocal(from);
  const cue = useCue();
  const dur = sec(to - from);
  const cut = at(cue('plan', 'and')) - 3;
  const pPages = ease(frame, 0, cut + 4, 0, 1);
  const pSections = ease(frame, cut, dur - 2, 0, 1);
  const swap = ease(frame, cut - 5, cut + 7);
  const storyBox = pick(L, fit(L.stage, 1560 / 1230, 1100, 860), {x: 20, y: 250, w: 1040, h: 820});
  const heroBox = pick(L, fit({...L.stage, y: L.stage.y - 20, h: L.stage.h + 40}, 2400 / 1392), {x: 0, y: 250, w: 1080, h: 900});
  const heroKeys: Key[] = pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 1}, {f: dur, cx: 0.52, cy: 0.5, vw: 0.92}], [
    {f: 0, cx: 0.5, cy: 0.5, vw: 0.6},
    {f: dur, cx: 0.56, cy: 0.5, vw: 0.6},
  ]);
  return (
    <Reveal dur={dur} noIn={false}>
      <div style={{position: 'absolute', ...boxStyle(storyBox), opacity: 1 - swap, filter: swap > 0.01 ? `blur(${swap * 10}px)` : undefined, ...feather(60)}}>
        <Shot src={seqSrc('cap/landing/story-measure', pPages)} w={storyBox.w} h={storyBox.h} keys={[{f: 0, cx: 0.47, cy: 0.42, vw: 0.78}, {f: cut, cx: 0.47, cy: 0.42, vw: 0.7}]} frame={frame} />
      </div>
      <div style={{position: 'absolute', ...boxStyle(heroBox), opacity: swap, filter: swap < 0.99 ? `blur(${(1 - swap) * 10}px)` : undefined, ...feather(62)}}>
        <Shot src={seqSrc('cap/landing/hero-explode', pSections)} w={heroBox.w} h={heroBox.h} keys={heroKeys} frame={frame} />
      </div>
    </Reveal>
  );
};
const boxStyle = (b: Box): React.CSSProperties => ({left: b.x, top: b.y, width: b.w, height: b.h});

// ---------- 5. The build map (not live yet: labelled "coming soon") ----------
export const MapScene: React.FC<SceneProps> = ({from, to}) => {
  const L = useLayout();
  const {frame} = useLocal(from);
  const dur = sec(to - from);
  const bar = 0;
  const box: Box = pick(L, {x: 210, y: 130, w: 1500, h: 680}, {x: 54, y: 330, w: 972, h: 720});
  const keys: Key[] = pick(L, [
    {f: 0, cx: 0.5, cy: 0.5, vw: 0.78},
    {f: dur, cx: 0.36, cy: 0.45, vw: 0.68},
  ], [
    {f: 0, cx: 0.3, cy: 0.5, vw: 0.38},
    {f: dur, cx: 0.6, cy: 0.5, vw: 0.36},
  ]);
  const blink = Math.floor(frame / 9) % 2 === 0 ? 1 : 0.25;
  const chip = easeOut(frame, 8, 26);
  return (
    <Reveal dur={dur}>
      <div style={{position: 'absolute', left: box.x, top: box.y - pick(L, 64, 74), opacity: chip, transform: `translateY(${(1 - chip) * 10}px)`}}>
        <Chip size={pick(L, 19, 24)}>
          Build map <span style={{color: C.yellow}}>· coming soon</span>
        </Chip>
      </div>
      <Window box={box} bar={bar} radius={18} glow={0.5}>
        {(w, h) => (
          <Shot src="cap/app/map-building.png" w={w} h={h} keys={keys} frame={frame} bg="#09090B">
            {[
              [1404, 372],
              [1768, 372],
            ].map(([x, y]) => (
              <div key={x} style={{position: 'absolute', left: x, top: y, width: 14, height: 28, background: C.yellow, opacity: blink, boxShadow: `0 0 18px ${C.yellow}`}} />
            ))}
          </Shot>
        )}
      </Window>
    </Reveal>
  );
};

// ---------- 6. Checked against the original, then fixed round after round ----------
export const MatchScene: React.FC<SceneProps> = ({from, to}) => {
  const L = useLayout();
  const {frame, at} = useLocal(from);
  const cue = useCue();
  const dur = sec(to - from);
  const toDiff = at(cue('check', 'section'));
  const toR2 = at(cue('fix', 'automatically'));
  const toR3 = at(cue('fix', 'after'));
  const box: Box = pick(L, fit(L.stage, 2560 / 1419, 1620, 800), {x: 54, y: 270, w: 972, h: 880});
  const shots: {src: string; a: number; b: number; keys: Key[]}[] = [
    {
      src: 'cap/landing/compare-side-r1.png',
      a: -99,
      b: toDiff,
      keys: pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 1}, {f: toDiff, cx: 0.4, cy: 0.5, vw: 0.86}], [
        {f: 0, cx: 0.33, cy: 0.5, vw: 0.66},
        {f: toDiff, cx: 0.33, cy: 0.42, vw: 0.6},
      ]),
    },
    {
      src: 'cap/landing/compare-diff-r1.png',
      a: toDiff,
      b: toR2,
      keys: pick(L, [{f: toDiff, cx: 0.5, cy: 0.3, vw: 0.98}, {f: toR2, cx: 0.62, cy: 0.3, vw: 0.8}], [
        {f: toDiff, cx: 0.36, cy: 0.42, vw: 0.6},
        {f: toR2 - 18, cx: 0.36, cy: 0.42, vw: 0.6},
        {f: toR2, cx: 0.84, cy: 0.3, vw: 0.42},
      ]),
    },
    {
      src: 'cap/landing/compare-side-r2.png',
      a: toR2,
      b: toR3,
      keys: pick(L, [{f: toR2, cx: 0.66, cy: 0.42, vw: 0.72}, {f: toR3, cx: 0.7, cy: 0.42, vw: 0.66}], [
        {f: toR2, cx: 0.85, cy: 0.34, vw: 0.4},
        {f: toR3, cx: 0.85, cy: 0.34, vw: 0.38},
      ]),
    },
    {
      src: 'cap/landing/compare-side-r3.png',
      a: toR3,
      b: 9999,
      keys: pick(L, [{f: toR3, cx: 0.7, cy: 0.42, vw: 0.66}, {f: dur, cx: 0.5, cy: 0.5, vw: 0.96}], [
        {f: toR3, cx: 0.85, cy: 0.34, vw: 0.38},
        {f: dur, cx: 0.85, cy: 0.36, vw: 0.42},
      ]),
    },
  ];
  return (
    <Reveal dur={dur}>
      <Window box={box} bar={0} radius={20} glow={0.4}>
        {(w, h) => (
          <AbsoluteFill style={{background: '#0E1016'}}>
            {shots.map((s) => {
              const op = ease(frame, s.a - 4, s.a + 6) * (1 - ease(frame, s.b - 4, s.b + 6));
              if (op <= 0.001) return null;
              return (
                <AbsoluteFill key={s.src} style={{opacity: op}}>
                  <Shot src={s.src} w={w} h={h} keys={s.keys} frame={frame} bg="#0E1016" />
                </AbsoluteFill>
              );
            })}
          </AbsoluteFill>
        )}
      </Window>
    </Reveal>
  );
};

// ---------- 7. A real Shopify theme, in the theme editor ----------
export const ThemeScene: React.FC<SceneProps> = ({from, to}) => {
  const L = useLayout();
  const {frame, at} = useLocal(from);
  const cue = useCue();
  const dur = sec(to - from);
  const cut = at(cue('theme', 'Native')) - 4;
  const pDock = ease(frame, 0, cut + 2, 0.05, 1);
  const pEdit = ease(frame, cut, at(cue('theme', 'No')) + 4, 0, 1);
  const swap = ease(frame, cut - 5, cut + 7);
  const dockBox = pick(L, fit({...L.stage, y: L.stage.y - 20, h: L.stage.h + 40}, 2400 / 1392), {x: 0, y: 250, w: 1080, h: 900});
  const editBox = pick(L, fit({...L.stage, y: L.stage.y - 30, h: L.stage.h + 60}, 1560 / 1230), {x: 0, y: 240, w: 1080, h: 900});
  const dockKeys: Key[] = pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 0.86}, {f: cut, cx: 0.48, cy: 0.5, vw: 0.76}], [
    {f: 0, cx: 0.54, cy: 0.5, vw: 0.68},
    {f: cut, cx: 0.54, cy: 0.5, vw: 0.64},
  ]);
  const editKeys: Key[] = pick(L, [
    {f: cut, cx: 0.5, cy: 0.5, vw: 1},
    {f: dur, cx: 0.55, cy: 0.5, vw: 0.86},
  ], [
    {f: cut, cx: 0.5, cy: 0.5, vw: 0.94},
    {f: dur, cx: 0.52, cy: 0.5, vw: 0.88},
  ]);
  return (
    <Reveal dur={dur}>
      <div style={{position: 'absolute', ...boxStyle(dockBox), opacity: 1 - swap, filter: swap > 0.01 ? `blur(${swap * 10}px)` : undefined, ...feather(62)}}>
        <Shot src={seqSrc('cap/landing/hero-dock', pDock)} w={dockBox.w} h={dockBox.h} keys={dockKeys} frame={frame} />
      </div>
      <div style={{position: 'absolute', ...boxStyle(editBox), opacity: swap, filter: swap < 0.99 ? `blur(${(1 - swap) * 10}px)` : undefined, ...feather(64)}}>
        <Shot src={seqSrc('cap/landing/story-rebuild', pEdit)} w={editBox.w} h={editBox.h} keys={editKeys} frame={frame} />
      </div>
    </Reveal>
  );
};

// ---------- 8. It lands as a draft ----------
export const DraftScene: React.FC<SceneProps> = ({from, to}) => {
  const L = useLayout();
  const {frame, at} = useLocal(from);
  const cue = useCue();
  const dur = sec(to - from);
  const draftAt = at(cue('draft', 'draft'));
  const liveAt = at(cue('draft', 'live'));
  const box: Box = pick(L, fit(L.stage, 980 / 620, 1060, 700), fit(L.stage, 980 / 620, 972, 760));
  const s = box.w / 980;
  const draftP = ease(frame, draftAt - 2, draftAt + 8) * (1 - ease(frame, liveAt - 8, liveAt));
  const liveP = ease(frame, liveAt - 2, liveAt + 8);
  const tilt = {rx: ease(frame, 0, dur, 8, 2), ry: ease(frame, 0, dur, 10, -4)};
  return (
    <Reveal dur={dur}>
      <div style={{position: 'absolute', ...boxStyle(box), perspective: 2000}}>
        <div style={{width: '100%', height: '100%', borderRadius: 24 * s, overflow: 'hidden', boxShadow: SHADOW, transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`, background: '#fff'}}>
          <div style={{position: 'absolute', left: 0, top: 0, width: 980, height: 620, transform: `scale(${s})`, transformOrigin: '0 0'}}>
            <Img src={staticFile('cap/landing/lib.png')} style={{width: 980, height: 620, display: 'block'}} />
            <Focus x={44} y={268} w={892} h={162} p={draftP} radius={22} width={5} />
            <Focus x={44} y={104} w={892} h={158} p={liveP} radius={22} width={5} color="#7FA81E" />
          </div>
        </div>
      </div>
    </Reveal>
  );
};

// ---------- 9. Montage ----------
/** Download as a zip, or build it in your store. */
export const DeliveryScene: React.FC<SceneProps> = ({from, to}) => {
  const L = useLayout();
  const {frame, at} = useLocal(from);
  const cue = useCue();
  const dur = sec(to - from);
  const storeAt = at(cue('mont1', 'store'));
  const box: Box = pick(L, fit(L.stage, 1800 / 720, 1560, 700), {x: 54, y: 380, w: 972, h: 620});
  const keys: Key[] = pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 1.07}, {f: dur, cx: 0.5, cy: 0.5, vw: 1.0}], [
    {f: 0, cx: 0.27, cy: 0.55, vw: 0.56},
    {f: storeAt - 8, cx: 0.27, cy: 0.55, vw: 0.56},
    {f: storeAt + 10, cx: 0.74, cy: 0.55, vw: 0.56},
  ]);
  const zipP = ease(frame, 6, 16) * (1 - ease(frame, storeAt - 6, storeAt + 2));
  const storeP = ease(frame, storeAt - 2, storeAt + 10);
  return (
    <Reveal dur={dur}>
      <Window box={box} bar={0} dark={false} radius={22} glow={0.3}>
        {(w, h) => (
          <Shot src="cap/crop/delivery.png" w={w} h={h} keys={keys} frame={frame} bg="#fff">
            <Focus x={48} y={150} w={836} h={540} p={zipP} radius={26} width={6} />
            <Focus x={910} y={150} w={840} h={540} p={storeP} radius={26} width={6} />
          </Shot>
        )}
      </Window>
    </Reveal>
  );
};

/** What you get: the theme, plus pages and menus (setup pack or set up in the store). */
export const GetScene: React.FC<SceneProps> = ({from, to}) => {
  const L = useLayout();
  const {frame} = useLocal(from);
  const dur = sec(to - from);
  const kitBox: Box = {x: 330, y: 70, w: 780, h: 780 * (1583 / 1521)};
  const getBox: Box = pick(L, {x: 1140, y: 90, w: 470, h: 470 * (920 / 570)}, fit({x: 54, y: 270, w: 972, h: 880}, 570 / 920, 600, 880));
  const rise = easeOut(frame, 4, 30);
  return (
    <Reveal dur={dur}>
      {!L.vertical && (
        <div style={{position: 'absolute', ...boxStyle({...kitBox, h: 770}), borderRadius: 22, overflow: 'hidden', boxShadow: SHADOW, transform: `translateY(${(1 - rise) * 30}px)`}}>
          <Shot src="cap/landing/kit.png" w={kitBox.w} h={770} keys={[{f: 0, cx: 0.5, cy: 0.4, vw: 1}, {f: dur, cx: 0.5, cy: 0.45, vw: 0.95}]} frame={frame} />
        </div>
      )}
      <div style={{position: 'absolute', ...boxStyle(getBox), borderRadius: 24, overflow: 'hidden', boxShadow: SHADOW, background: '#fff', transform: `translateY(${(1 - rise) * 60}px)`}}>
        <Shot src="cap/crop/whatyouget.png" w={getBox.w} h={getBox.h} keys={[{f: 0, cx: 0.5, cy: 0.5, vw: 1}]} frame={frame} bg="#fff" />
      </div>
    </Reveal>
  );
};

/** Compare: the original and the draft, split. */
export const CompareScene: React.FC<SceneProps> = ({from, to}) => {
  const L = useLayout();
  const {frame} = useLocal(from);
  const dur = sec(to - from);
  const box: Box = pick(L, fit(L.stage, 2560 / 1733, 1300, 800), {x: 54, y: 280, w: 972, h: 860});
  const keys: Key[] = pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 1}, {f: dur, cx: 0.42, cy: 0.5, vw: 0.82}], [
    {f: 0, cx: 0.33, cy: 0.5, vw: 0.6},
    {f: dur, cx: 0.33, cy: 0.5, vw: 0.52},
  ]);
  return (
    <Reveal dur={dur}>
      <Window box={box} bar={0} radius={20}>
        {(w, h) => <Shot src="cap/landing/compare-overlay-r3.png" w={w} h={h} keys={keys} frame={frame} bg="#0E1016" />}
      </Window>
    </Reveal>
  );
};

/** Live code: the code window, written line by line. */
export const CodeScene: React.FC<SceneProps> = ({from, to}) => {
  const L = useLayout();
  const {frame} = useLocal(from);
  const dur = sec(to - from);
  const box: Box = pick(L, fit(L.stage, 2686 / 1100, 1560, 700), {x: 54, y: 330, w: 972, h: 760});
  const keys: Key[] = pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 1}, {f: dur, cx: 0.45, cy: 0.5, vw: 0.88}], [
    {f: 0, cx: 0.3, cy: 0.5, vw: 0.54},
    {f: dur, cx: 0.32, cy: 0.48, vw: 0.5},
  ]);
  const lines = 17;
  const shown = clamp01((frame - 4) / (dur * 0.72)) * lines;
  const line = Math.floor(shown);
  const top = 236 + line * 40.2;
  return (
    <Reveal dur={dur}>
      <Window box={box} bar={0} dark={false} radius={22} glow={0.45}>
        {(w, h) => (
          <Shot src="cap/crop/livecode.png" w={w} h={h} keys={keys} frame={frame} bg="#F4F3EE">
            {line < lines && <div style={{position: 'absolute', left: 430, top: top + 40, width: 2220, height: 1060 - top, background: 'rgb(15,27,37)'}} />}
            {line < lines && (
              <div style={{position: 'absolute', left: 430 + (shown - line) * 900, top: top + 8, width: 1800, height: 34, background: 'rgb(15,27,37)'}} />
            )}
            {line < lines && <div style={{position: 'absolute', left: 430 + (shown - line) * 900, top: top + 8, width: 16, height: 30, background: C.yellow, opacity: 0.9}} />}
          </Shot>
        )}
      </Window>
    </Reveal>
  );
};

/** The build card's menu: pause, resume, rebuild, stop. */
export const MenuScene: React.FC<SceneProps> = ({from, to}) => {
  const L = useLayout();
  const {frame, at} = useLocal(from);
  const cue = useCue();
  const dur = sec(to - from);
  const clickAt = Math.max(8, at(cue('mont2', 'Pause')) + 1);
  const box: Box = pick(L, fit(L.stage, 1.6, 1400, 800), {x: 54, y: 280, w: 972, h: 860});
  const keys: Key[] = pick(L, [
    {f: 0, cx: 0.5, cy: 0.5, vw: 1},
    {f: clickAt, cx: 0.37, cy: 0.64, vw: 0.62},
    {f: dur, cx: 0.37, cy: 0.7, vw: 0.56},
  ], [
    {f: 0, cx: 0.27, cy: 0.55, vw: 0.5},
    {f: clickAt, cx: 0.33, cy: 0.66, vw: 0.42},
    {f: dur, cx: 0.34, cy: 0.72, vw: 0.38},
  ]);
  const v = viewOf(2880, 1800, box.w, box.h, camAt(keys, frame));
  const open = frame >= clickAt + 2;
  const menuIn = easeOut(frame, clickAt + 2, clickAt + 12);
  const k0 = project(v, 1480, 1330);
  const k1 = project(v, 1219, 1156);
  return (
    <Reveal dur={dur}>
      <Window box={box} bar={0} dark={false} radius={20}>
        {(w, h) => (
          <>
            <Shot src="cap/app/builds-light.png" w={w} h={h} keys={keys} frame={frame}>
              {open && (
                <div style={{position: 'absolute', left: 0, top: 0, opacity: menuIn}}>
                  <div style={{position: 'absolute', left: 864, top: 1190, width: 400, height: 530, overflow: 'hidden', transformOrigin: '360px 0', transform: `scale(${0.96 + 0.04 * menuIn})`}}>
                    <Img src={staticFile('cap/app/builds-menu.png')} style={{position: 'absolute', left: -864, top: -1190, width: 2880, height: 1800}} />
                  </div>
                </div>
              )}
              <Focus x={872} y={1198} w={384} h={510} p={ease(frame, clickAt + 14, clickAt + 26)} radius={22} width={5} />
            </Shot>
            <Cursor frame={frame} appear={2} size={pick(L, 34, 40)} keys={[{f: 0, x: k0.x, y: k0.y}, {f: clickAt - 2, x: k1.x, y: k1.y}]} clicks={[clickAt]} />
          </>
        )}
      </Window>
    </Reveal>
  );
};

/** On the web (dark mode shown). */
export const WebScene: React.FC<SceneProps> = ({from, to}) => {
  const L = useLayout();
  const {frame} = useLocal(from);
  const dur = sec(to - from);
  const box: Box = pick(L, fit(L.stage, 1.58, 1340, 800), {x: 54, y: 300, w: 972, h: 820});
  const keys: Key[] = pick(L, [{f: 0, cx: 0.5, cy: 0.5, vw: 1}, {f: dur, cx: 0.5, cy: 0.5, vw: 0.97}], [
    {f: 0, cx: 0.4, cy: 0.42, vw: 0.6},
    {f: dur, cx: 0.4, cy: 0.42, vw: 0.54},
  ]);
  return (
    <Reveal dur={dur} inFrames={14} outFrames={8}>
      <Window box={box} bar={36} title="Manasites" radius={18}>
        {(w, h) => <Shot src="cap/app/builds-dark.png" w={w} h={h} keys={keys} frame={frame} />}
      </Window>
    </Reveal>
  );
};

/** On your phone. */
export const PhoneScene: React.FC<SceneProps> = ({from, to}) => {
  const L = useLayout();
  const {frame} = useLocal(from);
  const dur = sec(to - from);
  const h = pick(L, 800, 900);
  const w = h * (390 / 844) + 2 * Math.round(h * (390 / 844) * 0.035);
  const box: Box = {x: (L.W - w) / 2, y: pick(L, 52, 258), w, h};
  return (
    <Reveal dur={dur} inFrames={14} outFrames={8} lift={60}>
      <Phone box={box} tilt={{rx: ease(frame, 0, dur, 6, 0), ry: ease(frame, 0, dur, -14, -4)}}>
        {(sw, sh) => (
          <div style={{width: sw, height: sh, background: 'rgb(244,242,239)', paddingTop: sh * 0.06, boxSizing: 'border-box'}}>
            <Shot src="cap/app/phone-builds.png" w={sw} h={sh * 0.94} keys={[{f: 0, cx: 0.5, cy: 0, vw: 1}, {f: dur, cx: 0.5, cy: 0.1, vw: 1}]} frame={frame} />
          </div>
        )}
      </Phone>
    </Reveal>
  );
};

/** The desktop app for agencies: a text tile (no OS logos). */
export const DesktopScene: React.FC<SceneProps> = ({from, to}) => {
  const L = useLayout();
  const {frame} = useLocal(from);
  const dur = sec(to - from);
  const box: Box = pick(L, {x: 460, y: 200, w: 1000, h: 520}, {x: 90, y: 400, w: 900, h: 640});
  const p = easeOut(frame, 0, 20);
  return (
    <Reveal dur={dur} inFrames={14}>
      <div
        style={{
          position: 'absolute',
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
        <div style={{fontFamily: SORA, fontWeight: 600, fontSize: pick(L, 86, 92), letterSpacing: '-0.04em', color: C.porcelain, lineHeight: 1, transform: `translateY(${(1 - p) * 16}px)`}}>
          Desktop app
        </div>
        <div style={{fontFamily: INTER, fontWeight: 500, fontSize: pick(L, 34, 40), color: C.slate}}>For agencies</div>
        <div style={{display: 'flex', gap: 14, marginTop: 8, flexWrap: 'wrap'}}>
          <Chip size={pick(L, 20, 24)}>Windows</Chip>
          <Chip size={pick(L, 20, 24)}>Mac · beta</Chip>
        </div>
      </div>
    </Reveal>
  );
};

/** A wall of the other real features, pulling back into the end card. */
const WALL: {src: string; label: string; cx: number; cy: number; vw: number}[] = [
  {src: 'cap/app/signin.png', label: 'Sign in with an email code', cx: 0.6, cy: 0.45, vw: 0.62},
  {src: 'cap/landing/compare-diff-r3.png', label: 'Numbered differences', cx: 0.5, cy: 0.4, vw: 1},
  {src: 'cap/app/panel-dark.png', label: 'Dark mode', cx: 0.5, cy: 0.45, vw: 1},
  {src: 'cap/app/stores.png', label: 'Connect a store', cx: 0.45, cy: 0.42, vw: 0.8},
  {src: 'cap/landing/kit.png', label: 'Sections and blocks', cx: 0.5, cy: 0.4, vw: 1},
  {src: 'cap/app/map-done.png', label: 'Build map · coming soon', cx: 0.5, cy: 0.5, vw: 1},
  {src: 'cap/landing/compare-diff-r3.png', label: 'Match report', cx: 0.85, cy: 0.35, vw: 0.42},
  {src: 'cap/app/panel-whatnext.png', label: 'Draft-first, publish when ready', cx: 0.5, cy: 0.5, vw: 1},
  {src: 'cap/app/builds-light.png', label: 'Rebuild, pause or stop', cx: 0.3, cy: 0.5, vw: 0.6},
];
export const WallScene: React.FC<SceneProps> = ({from, to}) => {
  const L = useLayout();
  const {frame} = useLocal(from);
  const dur = sec(to - from);
  const cols = 3;
  const tw = pick(L, 520, 330);
  const th = pick(L, 300, 300);
  const gap = pick(L, 36, 26);
  const gw = cols * tw + (cols - 1) * gap;
  const gh = 3 * th + 2 * gap;
  const zoom = ease(frame, 0, dur, pick(L, 1.18, 1.12), pick(L, 0.98, 0.95));
  const rot = ease(frame, 0, dur, 14, 6);
  const cy = pick(L, 470, 700);
  return (
    <Reveal dur={dur} inFrames={12} outFrames={12}>
      <div style={{position: 'absolute', left: L.W / 2 - gw / 2, top: cy - gh / 2, width: gw, height: gh, perspective: 2400}}>
        <div style={{width: '100%', height: '100%', transform: `scale(${zoom}) rotateX(${rot}deg)`, transformStyle: 'preserve-3d'}}>
          {WALL.map((t, i) => {
            const col = i % cols;
            const row = Math.floor(i / cols);
            const p = easeOut(frame, i * 1.6, i * 1.6 + 12);
            return (
              <div
                key={i}
                style={{
                  position: 'absolute',
                  left: col * (tw + gap),
                  top: row * (th + gap),
                  width: tw,
                  height: th,
                  borderRadius: 16,
                  overflow: 'hidden',
                  boxShadow: SHADOW,
                  opacity: p,
                  transform: `translateY(${(1 - p) * 40}px)`,
                  background: '#111',
                }}
              >
                <Shot src={t.src} w={tw} h={th} keys={[{f: 0, cx: t.cx, cy: t.cy, vw: t.vw}]} frame={frame} />
                <div style={{position: 'absolute', left: 12, bottom: 12, right: 12}}>
                  <Chip size={pick(L, 15, 15)} style={{textTransform: 'none', letterSpacing: '0.01em', fontFamily: INTER, fontWeight: 600, whiteSpace: 'normal'}}>
                    {t.label}
                  </Chip>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Reveal>
  );
};

// ---------- 10. End card ----------
const LEGAL =
  'Shopify is a trademark of Shopify Inc. Windows is a trademark of Microsoft Corporation. Mac is a trademark of Apple Inc. ' +
  'Manasites is an independent product, not affiliated with or endorsed by Shopify. Product screens show demo data.';
export const EndScene: React.FC<SceneProps> = ({from, to}) => {
  const L = useLayout();
  const {fps} = useVideoConfig();
  const {frame, at} = useLocal(from);
  const cue = useCue();
  const lines = useContext(LinesCtx);
  const cta = lines.find((l) => l.id === 'cta');
  const dur = sec(to - from);
  const urlAt = at(cue('cta', 'Manasites'));
  const headWords = (cta?.words ?? []).filter((w) => w.start < cue('cta', 'Manasites'));
  const lock = spring({frame: frame - urlAt + 4, fps, config: {damping: 200}, durationInFrames: 26});
  const head = 1 - ease(frame, urlAt - 2, urlAt + 12) * 0.0;
  const legal = ease(frame, urlAt + 30, urlAt + 50);
  const out = ease(frame, dur - 14, dur);
  const t = (frame + sec(from)) / FPS;
  return (
    <AbsoluteFill style={{opacity: 1 - out}}>
      <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', top: pick(L, -90, -170)}}>
        <p
          style={{
            margin: 0,
            fontFamily: SORA,
            fontWeight: 600,
            fontSize: pick(L, 92, 88),
            letterSpacing: '-0.04em',
            lineHeight: 1.04,
            color: C.porcelain,
            textAlign: 'center',
            maxWidth: pick(L, 1500, 900),
            opacity: head,
          }}
        >
          {headWords.map((w, i) => {
            const p = clamp01((t + 0.07 - w.start) / 0.3);
            const e = 1 - Math.pow(1 - p, 3);
            const last = i === headWords.length - 1;
            return (
              <span key={i} style={{display: 'inline-block', whiteSpace: 'pre', opacity: e, transform: `translateY(${(1 - e) * 24}px)`, filter: e < 0.99 ? `blur(${(1 - e) * 10}px)` : undefined}}>
                {last ? w.w.replace(/\.$/, '') : w.w}
                {last && <i style={{display: 'inline-block', width: '0.2em', height: '0.2em', marginLeft: '0.06em', borderRadius: '50%', background: C.yellow}} />}
                {last ? '' : ' '}
              </span>
            );
          })}
        </p>
        <div
          style={{
            marginTop: pick(L, 70, 90),
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: pick(L, 30, 36),
            opacity: clamp01(lock * 1.3),
            transform: `translateY(${(1 - lock) * 30}px)`,
            filter: lock < 0.99 ? `blur(${(1 - lock) * 12}px)` : undefined,
          }}
        >
          <div style={{display: 'flex', alignItems: 'center', gap: 28}}>
            <BrandMark size={pick(L, 104, 112)} />
          </div>
          <div
            style={{
              fontFamily: SORA,
              fontWeight: 600,
              fontSize: pick(L, 60, 68),
              letterSpacing: '-0.03em',
              color: C.porcelain,
              padding: pick(L, '16px 40px', '18px 44px'),
              borderRadius: 999,
              background: 'rgba(64,85,232,0.16)',
              border: '1px solid rgba(100,118,255,0.45)',
              boxShadow: '0 0 80px rgba(64,85,232,0.35)',
            }}
          >
            manasites.com
          </div>
        </div>
      </AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          left: pick(L, 200, 90),
          right: pick(L, 200, 90),
          top: pick(L, 976, 1400),
          textAlign: 'center',
          fontFamily: INTER,
          fontWeight: 400,
          fontSize: pick(L, 18, 22),
          lineHeight: 1.5,
          color: 'rgba(245,244,239,0.5)',
          opacity: legal,
        }}
      >
        {LEGAL}
      </div>
    </AbsoluteFill>
  );
};

// ---------- teaser: one combined shot for the teaser line ----------
export const TeaserFlowScene: React.FC<SceneProps> = ({from, to}) => {
  const L = useLayout();
  const {frame, at} = useLocal(from);
  const cue = useCue();
  const dur = sec(to - from);
  const a = at(cue('teaser', 'editable')) - 4;
  const b = at(cue('teaser', 'checked')) - 4;
  const heroBox = {x: 0, y: 250, w: 1080, h: 900};
  const p1 = ease(frame, 0, a + 4, 0, 1);
  const p2 = ease(frame, a, b + 4, 0, 1);
  const s1 = ease(frame, a - 5, a + 7);
  const s2 = ease(frame, b - 5, b + 7);
  const box3: Box = {x: 54, y: 270, w: 972, h: 880};
  return (
    <Reveal dur={dur}>
      <div style={{position: 'absolute', ...boxStyle(heroBox), opacity: 1 - s1, ...feather(62)}}>
        <Shot src={seqSrc('cap/landing/hero-explode', p1)} w={heroBox.w} h={heroBox.h} keys={[{f: 0, cx: 0.5, cy: 0.5, vw: 0.6}, {f: a, cx: 0.55, cy: 0.5, vw: 0.6}]} frame={frame} />
      </div>
      <div style={{position: 'absolute', ...boxStyle(heroBox), opacity: s1 * (1 - s2), ...feather(64)}}>
        <Shot src={seqSrc('cap/landing/story-rebuild', p2)} w={heroBox.w} h={heroBox.h} keys={[{f: a, cx: 0.5, cy: 0.5, vw: 0.94}, {f: b, cx: 0.52, cy: 0.5, vw: 0.88}]} frame={frame} />
      </div>
      <div style={{position: 'absolute', ...boxStyle(box3), opacity: s2, borderRadius: 20, overflow: 'hidden', boxShadow: SHADOW}}>
        <Shot src="cap/landing/compare-side-r3.png" w={box3.w} h={box3.h} keys={[{f: b, cx: 0.33, cy: 0.5, vw: 0.62}, {f: dur - 30, cx: 0.33, cy: 0.5, vw: 0.62}, {f: dur, cx: 0.85, cy: 0.34, vw: 0.42}]} frame={frame} bg="#0E1016" />
      </div>
    </Reveal>
  );
};

export const MonoLabel: React.FC<{children: React.ReactNode}> = ({children}) => (
  <span style={{fontFamily: MONO, color: C.slate}}>{children}</span>
);
export {interpolate};

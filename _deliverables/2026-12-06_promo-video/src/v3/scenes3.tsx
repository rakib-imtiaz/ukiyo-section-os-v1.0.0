// v3 shots: the web app in its clean look (captures in public/cap/v3, sample builds, scripts/capture-v3.mjs)
// plus the landing visuals of v2 (the AI-built Aurelune site, the theme editor, compare, the themes card).
// 16:9 shows the screens as cards on onyx. 9:16 fills the whole 1080 x 1920 frame: phone captures and
// "cover" crops (no empty bands); the captions sit on their own onyx plate.
// Each scene gets its frame `f` (0 at its cut), its length `dur` and its start time `s0` in seconds.
import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import {INTER, LOCK_PATHS, M_PATH, MONO, SORA} from '../brand';
import {Box, Key, camAt, clamp01, fit, pick, project, useLayout, viewOf} from '../kit';
import {FPS, SpeedLines, Streak, inExpo, inOut, lerp, outExpo, prog, ramp, useMark, useTL} from '../v2/core';
import {CKey, Card, Chip3, Cover, Cursor3, K, Phone3, Ring, Shot3, Slam3, coverKeys, seq3, seqN, size3} from './kit3';

export type SP = {f: number; dur: number; s0: number};
const at = (s0: number) => (s: number) => (s - s0) * FPS;
const boxStyle = (b: Box): React.CSSProperties => ({position: 'absolute', left: b.x, top: b.y, width: b.w, height: b.h});
const feather = (inner = 60): React.CSSProperties => ({
  WebkitMaskImage: `radial-gradient(ellipse 72% 70% at 50% 48%, #000 ${inner}%, transparent 100%)`,
  maskImage: `radial-gradient(ellipse 72% 70% at 50% 48%, #000 ${inner}%, transparent 100%)`,
});
const punch = (f: number, beats: number[], amt = 0.035) => beats.reduce((s, b) => (f >= b ? s + amt * Math.exp(-(f - b) / 3.2) : s), 1);
const snaps = (pos: [number, number, number, number][], snap = 6): Key[] => {
  const out: Key[] = [];
  pos.forEach(([f, cx, cy, vw], i) => {
    if (i > 0) out.push({...out[out.length - 1], f: f - snap});
    out.push({f, cx, cy, vw});
  });
  return out;
};
const csnaps = (pos: [number, number, number, number][], snap = 6): CKey[] => {
  const out: CKey[] = [];
  pos.forEach(([f, cx, cy, z], i) => {
    if (i > 0) out.push({...out[out.length - 1], f: f - snap});
    out.push({f, cx, cy, z});
  });
  return out;
};
const springy = (t: number, freq = 2.1, damp = 0.42) => {
  if (t <= 0) return 0;
  const w = 2 * Math.PI * freq;
  const s = t / FPS;
  const wd = w * Math.sqrt(1 - damp * damp);
  return 1 - Math.exp(-damp * w * s) * (Math.cos(wd * s) + ((damp * w) / wd) * Math.sin(wd * s));
};
/** Camera view (for cursor positions) of a cover shot of the whole frame. */
const coverView = (src: string, W: number, H: number, keys: CKey[], f: number) => {
  const [iw, ih] = size3(src);
  return viewOf(iw, ih, W, H, camAt(coverKeys(src, W, H, keys), f));
};
const cardView = (src: string, w: number, h: number, keys: Key[], f: number) => {
  const [iw, ih] = size3(src);
  return viewOf(iw, ih, w, h, camAt(keys, f));
};
const wordStart = (tl: ReturnType<typeof useTL>, id: string, word: string, fallback: number) => {
  const line = tl.lines.find((l) => l.id === id);
  const w = line?.words.find((x) => x.w.toLowerCase().replace(/[^a-z']/g, '') === word);
  return w ? w.start : fallback;
};

// ---------- fixed spots in the captures (image pixels, from public/cap/v3/rects.json) ----------
const HOME = {live: {x: 264, y: 973, w: 2352, h: 284}, gold: {x: 264, y: 1585, w: 2352, h: 146}, building: {x: 1960, y: 398, w: 660, h: 88}, needs: {x: 1960, y: 577, w: 660, h: 88}};
const ROW_AT = {x: 252, y: 1573}; // row-r*.png (the Golden Crumb row with 6 px padding) inside home-*.png
const ROW_RING = {x: 1940, y: 1612, w: 334, h: 104};
const PROW_RING = {x: 236, y: 1196, w: 350, h: 104};
const PHONE_COUNTS = {building: {x: 262, y: 1125, w: 218, h: 250}, needs: {x: 691, y: 1125, w: 218, h: 250}};
const NEW1 = {link: {x: 590, y: 1053, w: 1700, h: 80}, drop: {x: 590, y: 1287, w: 1700, h: 345}};
const PNEW1 = {link: {x: 123, y: 1767, w: 924, h: 120}, drop: {x: 123, y: 2182, w: 924, h: 639}};
const DELIV = [{x: 590, y: 770, w: 838, h: 526}, {x: 1452, y: 770, w: 838, h: 526}];
const PDELIV = [{x: 123, y: 1412, w: 924, h: 914}, {x: 123, y: 2362, w: 924, h: 851}];
const MENU = {box: {x: 1976, y: 416, w: 384, h: 508}, dots: {x: 2324, y: 372}, pause: {x: 1992, y: 672, w: 352, h: 76}};
// compare (landing, 2560 x 1419): the original page and the Shopify draft page, side by side
const SIDE = {orig: 0.182, draft: 0.524, cy: 0.42};

// ---------- 9:16 helpers ----------
/** Two crops stacked: the original on top, the Shopify draft under it (a side-by-side compare, upright). */
const Stacked: React.FC<{src: string; f: number; z?: number; dz?: number}> = ({src, f, z = 1.9, dz = 0.06}) => {
  const top: Box = {x: 0, y: 0, w: 1080, h: 958};
  const bot: Box = {x: 0, y: 962, w: 1080, h: 958};
  const k = (cx: number): CKey[] => [{f: 0, cx, cy: SIDE.cy, z}, {f: 45, cx, cy: SIDE.cy + 0.02, z: z * (1 + dz)}];
  return (
    <AbsoluteFill style={{background: K.onyx}}>
      <Cover src={src} box={top} keys={k(SIDE.orig)} frame={f} bg="#0E1016" />
      <Cover src={src} box={bot} keys={k(SIDE.draft)} frame={f} bg="#0E1016" />
      <div style={{position: 'absolute', left: 0, top: 957, width: 1080, height: 6, background: K.lime}} />
      <div style={{position: 'absolute', left: 44, top: 236}}>
        <Chip3 size={24}>Original</Chip3>
      </div>
      <div style={{position: 'absolute', left: 44, top: 1000}}>
        <Chip3 tone="lime" size={24}>Shopify draft</Chip3>
      </div>
    </AbsoluteFill>
  );
};
const Typing: React.FC<{r: Box; text: string; f: number; from: number; to: number; caret?: boolean}> = ({r, text, f, from, to, caret = true}) => {
  const n = Math.round(clamp01((f - from) / Math.max(1, to - from)) * text.length);
  const inset = Math.round(r.h * 0.06);
  return (
    <>
      <div style={{position: 'absolute', left: r.x + inset, top: r.y + inset, width: r.w - 2 * inset, height: r.h - 2 * inset, background: '#fff', borderRadius: r.h * 0.12}} />
      <div style={{position: 'absolute', left: r.x + r.h * 0.24, top: r.y, height: r.h, display: 'flex', alignItems: 'center', fontFamily: INTER, fontSize: r.h * 0.4, color: K.ink}}>
        {text.slice(0, n)}
        {caret && f >= from - 4 && f < to + 14 && Math.floor(f / 6) % 2 === 0 && <span style={{width: r.h * 0.035, height: r.h * 0.5, background: K.ink, marginLeft: 2}} />}
      </div>
    </>
  );
};

// ---------- hook B: before / after snap ----------
export const HookB3: React.FC<{f: number}> = ({f}) => {
  const L = useLayout();
  const snap = 45;
  const slamBox: Box = pick(L, {x: 80, y: 860, w: 1760, h: 200}, L.caption);
  const size = pick(L, 120, 92);
  if (f < snap) {
    const pull = prog(f, snap - 7, snap, inExpo);
    const fid = 'hookb3-streak';
    return (
      <AbsoluteFill>
        <AbsoluteFill style={{transform: `scale(${1 + pull * 0.9})`, filter: pull > 0.05 ? `url(#${fid})` : undefined, opacity: 1 - pull * 0.3}}>
          <Streak id={fid} x={pull * 8} y={pull * 30} />
          {L.vertical ? (
            <Cover src="cap/site/home.webp" keys={[{f: 0, cx: 0.5, cy: 0.0, z: 1.0}, {f: snap, cx: 0.5, cy: 0.1, z: 1.08}]} frame={f * 0.6} />
          ) : (
            <Card box={{x: 250, y: 60, w: 1420, h: 780}} bar={40} title="aurelune.com" light={false} tilt={{rx: lerp(5, 2, f / snap), ry: lerp(-8, -3, f / snap)}}>
              {(w, h) => <Shot3 src="cap/site/home.webp" w={w} h={h} keys={[{f: 0, cx: 0.5, cy: 0.02, vw: 1}, {f: snap, cx: 0.5, cy: 0.12, vw: 0.88}]} frame={f * 0.6} />}
            </Card>
          )}
        </AbsoluteFill>
        <Slam3 text="Your AI-built site." f={f} hold={snap} size={size} box={slamBox} plate={L.vertical} out={false} />
      </AbsoluteFill>
    );
  }
  const g = f - snap;
  const dock = clamp01(0.5 + g / 18);
  const edit = prog(g, 22, 26);
  const z0 = lerp(1.25, 1, prog(g, 0, 8, outExpo));
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{transform: `scale(${z0})`}}>
        <AbsoluteFill style={{opacity: 1 - edit}}>
          {L.vertical ? (
            <Cover src={seq3('cap/landing/hero-dock', dock)} keys={[{f: 0, cx: 0.44, cy: 0.5, z: 1.34}, {f: 45, cx: 0.5, cy: 0.5, z: 1.42}]} frame={g} bg="#0E1016" />
          ) : (
            <Shot3 src={seq3('cap/landing/hero-dock', dock)} w={1920} h={1080} keys={[{f: 0, cx: 0.5, cy: 0.5, vw: 0.8}, {f: 45, cx: 0.5, cy: 0.5, vw: 0.72}]} frame={g} bg="#0E1016" />
          )}
        </AbsoluteFill>
        {edit > 0 && (
          <AbsoluteFill style={{opacity: edit}}>
            {L.vertical ? (
              <Cover src={seq3('cap/landing/story-rebuild', clamp01((g - 22) / 20))} keys={[{f: 0, cx: 0.66, cy: 0.48, z: 1.55}, {f: 45, cx: 0.7, cy: 0.48, z: 1.6}]} frame={g} bg="#F4F3EE" />
            ) : (
              <Shot3 src={seq3('cap/landing/story-rebuild', clamp01((g - 22) / 20))} w={1920} h={1080} keys={[{f: 0, cx: 0.5, cy: 0.5, vw: 0.95}]} frame={g} bg="#F4F3EE" />
            )}
          </AbsoluteFill>
        )}
      </AbsoluteFill>
      <Slam3 text="A real Shopify theme." f={g} hold={90 - snap} size={size} box={slamBox} plate out={false} />
    </AbsoluteFill>
  );
};

// ---------- open: the AI-built site ----------
export const OpenScene: React.FC<SP> = ({f, dur}) => {
  const L = useLayout();
  const s = punch(f, [0, 15, 30]);
  if (L.vertical) {
    return (
      <AbsoluteFill style={{transform: `scale(${s})`}}>
        <Cover src="cap/site/home.webp" keys={csnaps([[0, 0.5, 0.0, 1.0], [15, 0.5, 0.3, 1.06], [30, 0.42, 0.6, 1.14]])} frame={f} />
      </AbsoluteFill>
    );
  }
  const box = fit(L.stage, 1.62, 1340, 800);
  return (
    <AbsoluteFill style={{transform: `scale(${s})`}}>
      <Card box={box} title="aurelune.com" bar={40} light={false} tilt={{rx: lerp(6, 1, clamp01(f / dur)), ry: lerp(-7, -2, clamp01(f / dur))}}>
        {(w, h) => <Shot3 src="cap/site/home.webp" w={w} h={h} keys={snaps([[0, 0.5, 0, 1], [15, 0.5, 0.3, 0.86], [30, 0.42, 0.6, 0.74]])} frame={f} />}
      </Card>
    </AbsoluteFill>
  );
};

// ---------- need: the site docks into the theme editor, slowing into the drop ----------
export const NeedScene: React.FC<SP> = ({f, dur}) => {
  const L = useLayout();
  const c = ramp(f, [[0, 1.4], [dur - 22, 0.22]], 8);
  const p = clamp01(c / 62);
  const tense = prog(f, dur - 15, dur, inExpo);
  const src = seq3('cap/landing/hero-dock', p);
  return (
    <AbsoluteFill style={{transform: `scale(${1 + tense * 0.07})`, filter: tense > 0.01 ? `brightness(${1 - tense * 0.35})` : undefined}}>
      {L.vertical ? (
        <Cover src={src} keys={[{f: 0, cx: 0.42, cy: 0.5, z: 1.34}, {f: 70, cx: 0.58, cy: 0.5, z: 1.42}]} frame={c} bg="#0E1016" />
      ) : (
        <div style={{...boxStyle(fit({...L.stage, y: L.stage.y - 20, h: L.stage.h + 40}, 2400 / 1392)), ...feather(62)}}>
          <Shot3 src={src} w={fit({...L.stage, y: L.stage.y - 20, h: L.stage.h + 40}, 2400 / 1392).w} h={fit({...L.stage, y: L.stage.y - 20, h: L.stage.h + 40}, 2400 / 1392).h} keys={[{f: 0, cx: 0.5, cy: 0.5, vw: 0.9}, {f: 70, cx: 0.48, cy: 0.5, vw: 0.72}]} frame={c} />
        </div>
      )}
    </AbsoluteFill>
  );
};

// ---------- logo: slams in on the drop ----------
export const LogoScene: React.FC<SP> = ({f, dur, s0}) => {
  const L = useLayout();
  const mark = useMark();
  const name = at(s0)(mark('nameAt'));
  const c = ramp(f, [[0, 1], [12, 0.25], [dur - 15, 1.9]], 6);
  const slam = prog(f, 0, 7, outExpo);
  const dot = springy(c - 9, 2.0, 0.32);
  const lock = springy(c - 16, 1.6, 0.6);
  const word = prog(f, name - 2, name + 5, outExpo);
  const markW = pick(L, 230, 300);
  const markH = (markW * 48) / 78;
  const glow = 0.1 + 0.1 * Math.exp(-Math.max(0, f) / 10);
  return (
    <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', top: pick(L, 0, -60)}}>
      <div style={{position: 'absolute', width: pick(L, 1100, 1000), height: pick(L, 500, 900), background: `radial-gradient(closest-side, rgba(217,242,74,${glow}), transparent)`, filter: 'blur(50px)'}} />
      <div style={{fontFamily: INTER, fontWeight: 600, fontSize: pick(L, 40, 50), color: K.muted, marginBottom: pick(L, 30, 54), opacity: slam}}>Meet</div>
      <div style={{display: 'flex', flexDirection: L.vertical ? 'column' : 'row', alignItems: 'center', gap: pick(L, 46, 70), transform: `scale(${lerp(1.5, 1, slam) * (1 + 0.02 * Math.sin(c / 9))})`}}>
        <svg width={markW} height={markH} viewBox="0 0 78 48" style={{overflow: 'visible'}}>
          <path d={M_PATH} fill={K.white} />
          <circle cx="70" cy={40 - (1 - Math.min(1, dot)) * 34} r={6 * clamp01(dot * 3)} fill={K.lime} />
          <g stroke={K.lime} strokeWidth={0.9} fill="none" opacity={clamp01(lock * 1.4) * (1 - prog(c, 40, 52))} style={{transformOrigin: '70px 40px', transform: `scale(${1.9 - 0.9 * lock})`}}>
            {LOCK_PATHS.map((d) => (
              <path key={d} d={d} />
            ))}
          </g>
        </svg>
        <div style={{opacity: word, transform: `translateX(${L.vertical ? 0 : (1 - word) * 160}px) translateY(${L.vertical ? (1 - word) * 60 : 0}px)`, filter: word < 0.98 ? `blur(${(1 - word) * 14}px)` : undefined}}>
          <span style={{fontFamily: SORA, fontWeight: 600, fontSize: pick(L, 132, 150), letterSpacing: '-0.035em', color: K.white, lineHeight: 1, display: 'inline-flex', alignItems: 'baseline'}}>
            manasites
            <i style={{display: 'inline-block', width: '0.27em', height: '0.27em', marginLeft: '0.1em', borderRadius: '50%', background: K.lime}} />
          </span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ---------- bring: New build, paste the link, add the files ----------
export const BringScene: React.FC<SP> = ({f}) => {
  const L = useLayout();
  const link = 'https://aurelune.com';
  const inputP = prog(f, 2, 8) * (1 - prog(f, 26, 30));
  const dropP = prog(f, 30, 36, outExpo);
  if (L.vertical) {
    const src = 'cap/v3/pnew-step1-empty.png';
    const keys = csnaps([[0, 0.5, 0.4, 1.0], [8, 0.5, 0.5, 1.08], [30, 0.5, 0.66, 1.08]]);
    const v = coverView(src, L.W, L.H, keys, f);
    const c0 = project(v, 1100, 2900);
    const c1 = project(v, 700, 1830);
    const c2 = project(v, 620, 2420);
    return (
      <AbsoluteFill style={{transform: `scale(${punch(f, [0, 30])})`}}>
        <Cover src={src} keys={keys} frame={f}>
          <Typing r={PNEW1.link} text={link} f={f} from={6} to={15} />
          <Ring {...PNEW1.link} p={inputP} radius={22} width={8} />
          <Ring {...PNEW1.drop} p={dropP} radius={26} width={8} />
        </Cover>
        <Cursor3 frame={f} size={52} keys={[{f: -4, x: c0.x, y: c0.y}, {f: 1, x: c1.x, y: c1.y}, {f: 22, x: c1.x, y: c1.y}, {f: 29, x: c2.x, y: c2.y}]} clicks={[2, 30]} />
      </AbsoluteFill>
    );
  }
  const src = 'cap/v3/new-step1-empty.png';
  const box = fit(L.stage, 1.62, 1500, 800);
  const bar = 36;
  const keys = snaps([[0, 0.5, 0.47, 0.86], [8, 0.5, 0.55, 0.62], [30, 0.5, 0.66, 0.62]]);
  const v = cardView(src, box.w, box.h - bar, keys, f);
  const c0 = project(v, 2400, 1700);
  const c1 = project(v, 1450, 1093);
  const c2 = project(v, 1400, 1460);
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [0, 30])})`}}>
      <Card box={box} bar={bar} title="Manasites">
        {(w, h) => (
          <>
            <Shot3 src={src} w={w} h={h} keys={keys} frame={f} bg="#fff">
              <Typing r={NEW1.link} text={link} f={f} from={6} to={15} />
              <Ring {...NEW1.link} p={inputP} radius={16} width={6} />
              <Ring {...NEW1.drop} p={dropP} radius={20} width={6} />
            </Shot3>
            <Cursor3 frame={f} size={40} keys={[{f: -4, x: c0.x, y: c0.y}, {f: 1, x: c1.x, y: c1.y}, {f: 22, x: c1.x, y: c1.y}, {f: 29, x: c2.x, y: c2.y}]} clicks={[2, 30]} />
          </>
        )}
      </Card>
    </AbsoluteFill>
  );
};

// ---------- plan: every page, then every section ----------
export const PlanScene: React.FC<SP> = ({f, s0}) => {
  const L = useLayout();
  const mark = useMark();
  const cut = Math.round(at(s0)(mark('sectionsAt')));
  if (f < cut) {
    const p = clamp01(ramp(f, [[0, 1.5]]) / (cut * 1.1));
    const src = seq3('cap/landing/story-measure', p);
    if (L.vertical) {
      return (
        <AbsoluteFill style={{transform: `scale(${punch(f, [0, 30])})`}}>
          <Cover src={src} keys={[{f: 0, cx: 0.47, cy: 0.42, z: 1.0}, {f: cut, cx: 0.47, cy: 0.42, z: 1.1}]} frame={f} bg="#0E1016" />
        </AbsoluteFill>
      );
    }
    const box = fit(L.stage, 1560 / 1230, 1100, 860);
    return (
      <AbsoluteFill style={{transform: `scale(${punch(f, [0, 30])})`}}>
        <div style={{...boxStyle(box), ...feather(60)}}>
          <Shot3 src={src} w={box.w} h={box.h} keys={[{f: 0, cx: 0.47, cy: 0.42, vw: 0.8}, {f: cut, cx: 0.47, cy: 0.42, vw: 0.68}]} frame={f} />
        </div>
      </AbsoluteFill>
    );
  }
  const g = f - cut;
  const c = ramp(g, [[0, 2.6], [9, 0.45]], 6);
  const src = seq3('cap/landing/hero-explode', clamp01(c / 33));
  const s = lerp(1.14, 1, prog(g, 0, 7, outExpo));
  if (L.vertical) {
    return (
      <AbsoluteFill style={{transform: `scale(${s})`}}>
        <Cover src={src} keys={[{f: 0, cx: 0.5, cy: 0.5, z: 1.0}, {f: 40, cx: 0.52, cy: 0.5, z: 1.06}]} frame={c} bg="#0E1016" />
      </AbsoluteFill>
    );
  }
  const box = fit({...L.stage, y: L.stage.y - 20, h: L.stage.h + 40}, 2400 / 1392);
  return (
    <AbsoluteFill style={{transform: `scale(${s})`}}>
      <div style={{...boxStyle(box), ...feather(62)}}>
        <Shot3 src={src} w={box.w} h={box.h} keys={[{f: 0, cx: 0.5, cy: 0.5, vw: 1}, {f: 40, cx: 0.52, cy: 0.5, vw: 0.9}]} frame={c} />
      </div>
    </AbsoluteFill>
  );
};

// ---------- cells: "Building now", one cell per page, in fast forward ----------
/** Pages done at frame f: 0 -> 12 across the shot (eased). */
const pagesAt = (f: number, from: number, to: number) => Math.round(12 * inOut(clamp01((f - from) / Math.max(1, to - from))));
export const CellsScene: React.FC<SP & {from?: number; to?: number; chip?: boolean}> = ({f, dur, from = 4, to, chip = true}) => {
  const L = useLayout();
  const end = to ?? dur - 8;
  const k = pagesAt(f, from, end);
  let last = -100;
  for (let t = Math.floor(f); t >= Math.max(0, f - 12); t -= 1) {
    if (pagesAt(t, from, end) !== k) {
      last = t + 1;
      break;
    }
  }
  const kick = Math.exp(-Math.max(0, f - last) / 2.5);
  const chips = chip && (
    <div style={{position: 'absolute', left: 0, right: 0, top: pick(L, 22, 150), display: 'flex', justifyContent: 'center', gap: 14, opacity: prog(f, 0, 5)}}>
      <Chip3 tone="lime" size={pick(L, 20, 26)}>▶▶ Timelapse</Chip3>
    </div>
  );
  if (L.vertical) {
    return (
      <AbsoluteFill>
        <Cover src={seqN('cap/v3/pcells', k)} keys={[{f: 0, cx: 0.5, cy: 0.41, z: 1.0}, {f: 26, cx: 0.5, cy: 0.3, z: 1.14}]} frame={f}>
          <div style={{position: 'absolute', left: 99, top: 566, width: 972, height: 32, borderRadius: 10, boxShadow: `0 0 ${30 + kick * 50}px rgba(217,242,74,${0.25 + kick * 0.5})`, opacity: k < 12 ? 1 : 0.4}} />
        </Cover>
        {chips}
      </AbsoluteFill>
    );
  }
  const box: Box = {x: L.stage.x, y: L.stage.y + 34, w: L.stage.w, h: L.stage.h - 34};
  return (
    <AbsoluteFill>
      <Card box={box} radius={18}>
        {(w, h) => (
          <Shot3 src="cap/v3/home-light.png" w={w} h={h} keys={[{f: 0, cx: 0.5, cy: 0.4, vw: 1}, {f: 28, cx: 0.5, cy: 0.463, vw: 0.86}, {f: dur, cx: 0.5, cy: 0.463, vw: 0.83}]} frame={f} bg="#fff">
            <Img src={staticFile(seqN('cap/v3/cells', k))} style={{position: 'absolute', left: HOME.live.x, top: HOME.live.y, width: HOME.live.w, height: HOME.live.h}} />
            <div style={{position: 'absolute', left: 602, top: 1137, width: 1456, height: 24, borderRadius: 8, boxShadow: `0 0 ${24 + kick * 40}px rgba(217,242,74,${0.2 + kick * 0.5})`}} />
          </Shot3>
        )}
      </Card>
      {chips}
    </AbsoluteFill>
  );
};

// ---------- match: checked against the original (compare, round 1, then the numbered differences) ----------
export const MatchScene: React.FC<SP> = ({f, dur, s0}) => {
  const L = useLayout();
  const mark = useMark();
  const toDiff = Math.round(at(s0)(mark('diffAt')));
  const s = punch(f, [0, toDiff], 0.045);
  if (L.vertical) {
    return (
      <AbsoluteFill style={{transform: `scale(${s})`}}>
        {f < toDiff ? (
          <Stacked src="cap/landing/compare-side-r1.png" f={f} />
        ) : (
          <Cover src="cap/landing/compare-diff-r1.png" keys={[{f: 0, cx: 0.354, cy: 0.4, z: 1.0}, {f: dur - toDiff, cx: 0.354, cy: 0.55, z: 1.08}]} frame={f - toDiff} bg="#0E1016" />
        )}
      </AbsoluteFill>
    );
  }
  const box = fit(L.stage, 2560 / 1419, 1620, 800);
  const side = f < toDiff;
  const keys: Key[] = side
    ? [{f: 0, cx: 0.5, cy: 0.5, vw: 1}, {f: toDiff, cx: 0.44, cy: 0.5, vw: 0.9}]
    : [{f: 0, cx: 0.5, cy: 0.3, vw: 0.98}, {f: dur - toDiff, cx: 0.6, cy: 0.3, vw: 0.8}];
  return (
    <AbsoluteFill style={{transform: `scale(${s})`}}>
      <Card box={box} light={false} radius={20}>
        {(w, h) => <Shot3 src={side ? 'cap/landing/compare-side-r1.png' : 'cap/landing/compare-diff-r1.png'} w={w} h={h} keys={keys} frame={side ? f : f - toDiff} bg="#0E1016" />}
      </Card>
    </AbsoluteFill>
  );
};

// ---------- rounds: the build's match climbs 85 -> 91 -> 94 % and meets the goal ----------
/** The Golden Crumb row on Builds. r2 at frame `r2`, the goal is met at frame `hit` (slow motion into it). */
const RoundsView: React.FC<{f: number; dur: number; r2: number; hit: number}> = ({f, dur, r2, hit}) => {
  const L = useLayout();
  const state = f < r2 ? 'r1' : f < hit ? 'r2' : 'r3';
  const c = ramp(f, [[0, 1], [hit - 12, 0.35], [hit + 2, 0.25], [hit + 16, 1.6]], 6);
  const C = (x: number) => ramp(x, [[0, 1], [hit - 12, 0.35], [hit + 2, 0.25], [hit + 16, 1.6]], 6);
  const ring = prog(f, hit, hit + 5, outExpo) * (1 - prog(f, dur - 6, dur));
  if (L.vertical) {
    const keys: CKey[] = [
      {f: 0, cx: 0.5, cy: 0.41, z: 1.0},
      {f: C(Math.max(1, r2)), cx: 0.42, cy: 0.5, z: 1.35},
      {f: C(hit), cx: 0.36, cy: 0.49, z: 1.9},
      {f: C(hit + 12), cx: 0.36, cy: 0.49, z: 2.0},
      {f: C(hit + 30), cx: 0.45, cy: 0.46, z: 1.3},
    ];
    return (
      <Cover src={`cap/v3/prow-${state}.png`} keys={keys} frame={c}>
        <Ring {...PROW_RING} p={ring} radius={26} width={8} />
      </Cover>
    );
  }
  const box: Box = {x: L.stage.x, y: L.stage.y, w: L.stage.w, h: L.stage.h};
  const keys: Key[] = [
    {f: 0, cx: 0.5, cy: 0.69, vw: 0.9},
    {f: C(Math.max(1, r2)), cx: 0.66, cy: 0.68, vw: 0.5},
    {f: C(hit), cx: 0.71, cy: 0.677, vw: 0.3},
    {f: C(hit + 12), cx: 0.71, cy: 0.677, vw: 0.28},
    {f: C(hit + 30), cx: 0.6, cy: 0.66, vw: 0.62},
  ];
  return (
    <Card box={box} radius={18}>
      {(w, h) => (
        <Shot3 src="cap/v3/home-light.png" w={w} h={h} keys={keys} frame={c} bg="#fff">
          <Img src={staticFile(`cap/v3/row-${state}.png`)} style={{position: 'absolute', left: ROW_AT.x, top: ROW_AT.y, width: 2376, height: 170}} />
          <Ring {...ROW_RING} p={ring} radius={18} width={6} />
        </Shot3>
      )}
    </Card>
  );
};
export const RoundsScene: React.FC<SP> = ({f, dur, s0}) => {
  const mark = useMark();
  const r2 = Math.round(at(s0)(mark('r2At')));
  const hit = Math.round(at(s0)(mark('target')));
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [r2], 0.03)})`}}>
      <RoundsView f={f} dur={dur} r2={r2} hit={hit} />
    </AbsoluteFill>
  );
};
/** Teaser: round 2, then the goal is met at frame hitAt. */
export const TargetScene3: React.FC<SP & {hitAt?: number}> = ({f, dur, hitAt = 15}) => <RoundsView f={f + 40} dur={dur + 40} r2={0} hit={hitAt + 40} />;

// ---------- theme: a real Shopify theme in the theme editor; "No code." ----------
export const ThemeScene: React.FC<SP> = ({f, dur, s0}) => {
  const L = useLayout();
  const mark = useMark();
  const native = Math.round(at(s0)(mark('nativeAt')));
  const noCode = Math.round(at(s0)(mark('noCodeAt')));
  const slam = (
    <Slam3 text="No code." f={f - noCode} hold={dur - noCode + 6} size={pick(L, 190, 170)} box={pick(L, {x: 0, y: 200, w: 1920, h: 520}, {x: 40, y: 640, w: 1000, h: 480})} plate={L.vertical} out={false} />
  );
  if (f < native) {
    const p = clamp01(ramp(f, [[0, 1.7]]) / 52);
    const src = seq3('cap/landing/hero-dock', p);
    if (L.vertical) {
      return (
        <AbsoluteFill style={{transform: `scale(${punch(f, [0, 15, 30])})`}}>
          <Cover src={src} keys={[{f: 0, cx: 0.42, cy: 0.5, z: 1.34}, {f: native, cx: 0.58, cy: 0.5, z: 1.4}]} frame={f} bg="#0E1016" />
        </AbsoluteFill>
      );
    }
    const box = fit({...L.stage, y: L.stage.y - 20, h: L.stage.h + 40}, 2400 / 1392);
    return (
      <AbsoluteFill style={{transform: `scale(${punch(f, [0, 15, 30])})`}}>
        <div style={{...boxStyle(box), ...feather(62)}}>
          <Shot3 src={src} w={box.w} h={box.h} keys={[{f: 0, cx: 0.5, cy: 0.5, vw: 0.86}, {f: native, cx: 0.48, cy: 0.5, vw: 0.74}]} frame={f} />
        </div>
      </AbsoluteFill>
    );
  }
  const g = f - native;
  const p = clamp01(g / Math.max(1, noCode - native - 4));
  const dim = prog(f - noCode, 0, 5, outExpo);
  const src = seq3('cap/landing/story-rebuild', p);
  const wrap: React.CSSProperties = {transform: `scale(${lerp(1.12, 1, prog(g, 0, 7, outExpo)) * (1 + dim * 0.05)})`, filter: dim > 0.01 ? `brightness(${1 - dim * 0.5}) blur(${dim * 5}px)` : undefined};
  if (L.vertical) {
    return (
      <AbsoluteFill>
        <AbsoluteFill style={wrap}>
          <Cover src={src} keys={[{f: 0, cx: 0.245, cy: 0.48, z: 1.55}, {f: 30, cx: 0.66, cy: 0.48, z: 1.55}, {f: 80, cx: 0.7, cy: 0.48, z: 1.62}]} frame={g} bg="#F4F3EE" />
        </AbsoluteFill>
        {slam}
      </AbsoluteFill>
    );
  }
  const box = fit({...L.stage, y: L.stage.y - 30, h: L.stage.h + 60}, 1560 / 1230);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={wrap}>
        <div style={{...boxStyle(box), ...feather(64)}}>
          <Shot3 src={src} w={box.w} h={box.h} keys={[{f: 0, cx: 0.5, cy: 0.5, vw: 1}, {f: 80, cx: 0.55, cy: 0.5, vw: 0.86}]} frame={g} />
        </div>
      </AbsoluteFill>
      {slam}
    </AbsoluteFill>
  );
};

// ---------- draft: the draft row drops in slow motion and lands on the beat ----------
const ThemesCard: React.FC<{f: number; dur: number; land: number; live: number; box: Box}> = ({f, dur, land, live, box}) => {
  const s = box.w / 980;
  let y: number;
  if (f < land - 22) y = lerp(-420, -70, prog(f, land - 30, land - 22, outExpo));
  else if (f < land - 3) y = lerp(-70, -26, prog(f, land - 22, land - 3, (x) => x));
  else y = lerp(-26, 0, prog(f, land - 3, land, inExpo));
  const shown = f >= land - 30;
  const squash = f >= land ? 1 + 0.03 * Math.exp(-(f - land) / 3) : 1;
  const draftP = prog(f, land, land + 5, outExpo) * (1 - prog(f, live - 6, live));
  const liveP = prog(f, live, live + 6, outExpo);
  const tilt = {rx: lerp(8, 2, clamp01(f / dur)), ry: lerp(9, -4, clamp01(f / dur))};
  return (
    <div style={{...boxStyle(box), perspective: 2000}}>
      <div style={{width: '100%', height: '100%', borderRadius: 24 * s, overflow: 'visible', transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`}}>
        <div style={{position: 'absolute', inset: 0, borderRadius: 24 * s, overflow: 'hidden', boxShadow: '0 40px 110px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.08)', background: '#fff'}}>
          <div style={{position: 'absolute', left: 0, top: 0, width: 980, height: 620, transform: `scale(${s})`, transformOrigin: '0 0'}}>
            <Img src={staticFile('cap/landing/lib.png')} style={{width: 980, height: 620, display: 'block'}} />
            <div style={{position: 'absolute', left: 38, top: 262, width: 904, height: 176, background: '#fff', opacity: f < land ? 1 : 0}} />
            <Ring x={44} y={104} w={892} h={158} p={liveP} radius={22} width={5} color="#2BB673" />
          </div>
        </div>
        {shown && (
          <div style={{position: 'absolute', left: 0, top: 0, width: 980, height: 620, transform: `scale(${s})`, transformOrigin: '0 0', pointerEvents: 'none'}}>
            <div style={{position: 'absolute', left: 38, top: 262, width: 904, height: 176, overflow: 'hidden', borderRadius: 22, transform: `translateY(${y}px) scale(${squash})`, boxShadow: f < land ? `0 ${30 + -y * 0.2}px ${60 + -y * 0.2}px rgba(0,0,0,${0.35 * clamp01(-y / 60)})` : undefined}}>
              <Img src={staticFile('cap/landing/lib.png')} style={{position: 'absolute', left: -38, top: -262, width: 980, height: 620}} />
            </div>
            <Ring x={44} y={268} w={892} h={162} p={draftP} radius={22} width={5} />
          </div>
        )}
      </div>
    </div>
  );
};
export const DraftScene: React.FC<SP> = ({f, dur, s0}) => {
  const L = useLayout();
  const mark = useMark();
  const land = Math.round(at(s0)(mark('draftLand')));
  const live = Math.round(at(s0)(mark('liveAt')));
  if (L.vertical) {
    // behind the card: the draft theme open in the theme editor ("Draft theme"), dimmed
    return (
      <AbsoluteFill style={{transform: `scale(${punch(f, [land, live], 0.03)})`}}>
        <AbsoluteFill style={{filter: 'brightness(0.58) blur(3px)'}}>
          <Cover src={seq3('cap/landing/story-rebuild', 1)} keys={[{f: 0, cx: 0.72, cy: 0.48, z: 1.6}, {f: dur, cx: 0.68, cy: 0.48, z: 1.7}]} frame={f} bg="#F4F3EE" />
        </AbsoluteFill>
        <ThemesCard f={f} dur={dur} land={land} live={live} box={{x: 30, y: 380, w: 1020, h: 645}} />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [land, live], 0.03)})`}}>
      <ThemesCard f={f} dur={dur} land={land} live={live} box={fit(L.stage, 980 / 620, 1060, 700)} />
    </AbsoluteFill>
  );
};

// ---------- delivery: download a zip, or build it in your store ----------
export const DeliveryScene: React.FC<SP> = ({f, s0}) => {
  const L = useLayout();
  const mark = useMark();
  const store = Math.round(at(s0)(mark('storeAt')));
  const zipP = prog(f, 3, 9, outExpo) * (1 - prog(f, store - 4, store));
  const storeP = prog(f, store, store + 6, outExpo);
  const tagAt = store + 15;
  const tag = prog(f, tagAt, tagAt + 6, outExpo);
  const chip = f >= tagAt && (
    <div style={{position: 'absolute', left: 0, right: 0, top: pick(L, 22, 150), display: 'flex', justifyContent: 'center', opacity: tag, transform: `scale(${lerp(1.3, 1, tag)})`}}>
      <Chip3 tone="lime" size={pick(L, 30, 36)} style={{textTransform: 'none', letterSpacing: 0, fontFamily: SORA, fontWeight: 700}}>
        Pages and menus set up
      </Chip3>
    </div>
  );
  if (L.vertical) {
    return (
      <AbsoluteFill style={{transform: `scale(${punch(f, [0, store, tagAt])})`}}>
        <Cover src="cap/v3/pnew-delivery.png" keys={csnaps([[0, 0.5, 0.47, 1.0], [store, 0.5, 0.71, 1.0]])} frame={f}>
          <Ring {...PDELIV[0]} p={zipP} radius={34} width={9} />
          <Ring {...PDELIV[1]} p={storeP} radius={34} width={9} />
        </Cover>
        {chip}
      </AbsoluteFill>
    );
  }
  const box = fit({...L.stage, h: L.stage.h - 60}, 1.62, 1500, 740);
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [0, store, tagAt])})`}}>
      <Card box={box} bar={36} title="Manasites">
        {(w, h) => (
          <Shot3 src="cap/v3/new-delivery.png" w={w} h={h} keys={[{f: 0, cx: 0.5, cy: 0.56, vw: 0.72}, {f: 70, cx: 0.5, cy: 0.575, vw: 0.66}]} frame={f} bg="#fff">
            <Ring {...DELIV[0]} p={zipP} radius={28} width={7} />
            <Ring {...DELIV[1]} p={storeP} radius={28} width={7} />
          </Shot3>
        )}
      </Card>
      {chip}
    </AbsoluteFill>
  );
};

// ---------- home: what is running, what needs you ----------
export const HomeScene: React.FC<SP> = ({f, dur, s0}) => {
  const L = useLayout();
  const tl = useTL();
  const run = Math.round(at(s0)(wordStart(tl, 'home', 'running', s0 + 0.5)));
  const need = Math.round(at(s0)(wordStart(tl, 'home', 'needs', s0 + 1.3)));
  const pRun = prog(f, run, run + 5, outExpo) * (1 - prog(f, need - 3, need));
  const pNeed = prog(f, need, need + 5, outExpo);
  if (L.vertical) {
    return (
      <AbsoluteFill style={{transform: `scale(${punch(f, [0, run, need], 0.025)})`}}>
        <Cover src="cap/v3/phone-light.png" keys={[{f: 0, cx: 0.5, cy: 0.38, z: 1.0}, {f: dur, cx: 0.5, cy: 0.42, z: 1.06}]} frame={f}>
          <Ring {...PHONE_COUNTS.building} p={pRun} radius={26} width={8} />
          <Ring {...PHONE_COUNTS.needs} p={pNeed} radius={26} width={8} />
        </Cover>
      </AbsoluteFill>
    );
  }
  const box = fit(L.stage, 1.62, 1500, 800);
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [0, run, need], 0.025)})`}}>
      <Card box={box} bar={36} title="Manasites">
        {(w, h) => (
          <Shot3 src="cap/v3/home-light.png" w={w} h={h} keys={[{f: 0, cx: 0.5, cy: 0.22, vw: 0.9}, {f: dur, cx: 0.52, cy: 0.22, vw: 0.84}]} frame={f} bg="#fff">
            <Ring {...HOME.building} p={pRun} radius={16} width={6} />
            <Ring {...HOME.needs} p={pNeed} radius={16} width={6} />
          </Shot3>
        )}
      </Card>
    </AbsoluteFill>
  );
};

// ---------- compare side by side (round 3) ----------
export const CompareScene: React.FC<SP> = ({f}) => {
  const L = useLayout();
  if (L.vertical) {
    return (
      <AbsoluteFill style={{transform: `scale(${punch(f, [0, 15, 30])})`}}>
        <Stacked src="cap/landing/compare-side-r3.png" f={f} z={1.85} />
      </AbsoluteFill>
    );
  }
  const box = fit(L.stage, 1720 / 1180, 1180, 800);
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [0, 15, 30])})`}}>
      <Card box={box} light={false} radius={20}>
        {(w, h) => <Shot3 src="cap/landing/compare-side-r3.png" w={w} h={h} keys={snaps([[0, 0.355, 0.55, 0.7], [15, 0.34, 0.55, 0.68], [30, 0.37, 0.55, 0.66]])} frame={f} bg="#0E1016" />}
      </Card>
    </AbsoluteFill>
  );
};

// ---------- live code: the theme files being written (masks reveal the lines in fast forward) ----------
const CODE = {top: 114, pitch: 39.9, x: 455, bottom: 792, lines: 17};
const CodeMask: React.FC<{shown: number}> = ({shown}) => {
  const line = Math.floor(shown);
  if (line >= CODE.lines) return null;
  const top = CODE.top + line * CODE.pitch;
  const part = shown - line;
  return (
    <>
      <div style={{position: 'absolute', left: CODE.x, top: top + CODE.pitch, width: 2638 - CODE.x, height: CODE.bottom - top - CODE.pitch, background: 'rgb(15,27,37)'}} />
      <div style={{position: 'absolute', left: CODE.x + 20 + part * 700, top: top + 4, width: 2000, height: CODE.pitch - 6, background: 'rgb(15,27,37)'}} />
      <div style={{position: 'absolute', left: CODE.x + 20 + part * 700, top: top + 6, width: 14, height: CODE.pitch - 12, background: K.lime}} />
    </>
  );
};
export const CodeScene: React.FC<SP> = ({f, dur}) => {
  const L = useLayout();
  const shown = clamp01(ramp(f, [[0, 2.2]]) / (dur * 1.5)) * CODE.lines;
  const src = 'cap/v3/livecode-win.png';
  if (L.vertical) {
    return (
      <AbsoluteFill style={{transform: `scale(${punch(f, [0, 15, 30])})`}}>
        <Cover src={src} keys={[{f: 0, cx: 0.27, cy: 0.42, z: 1.0}, {f: dur, cx: 0.29, cy: 0.42, z: 1.06}]} frame={f} bg="rgb(11,16,32)">
          <CodeMask shown={shown} />
        </Cover>
        <SpeedLines f={f} amount={0.4} />
      </AbsoluteFill>
    );
  }
  const box = fit(L.stage, 2638 / 975, 1620, 700);
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [0, 15, 30])})`}}>
      <Card box={box} light={false} radius={22}>
        {(w, h) => (
          <Shot3 src={src} w={w} h={h} keys={[{f: 0, cx: 0.33, cy: 0.45, vw: 0.64}, {f: dur, cx: 0.34, cy: 0.45, vw: 0.6}]} frame={f} bg="rgb(11,16,32)">
            <CodeMask shown={shown} />
          </Shot3>
        )}
      </Card>
      <SpeedLines f={f} amount={0.4} />
    </AbsoluteFill>
  );
};

// ---------- menu: "Pause any time." (the row menu of the running build) ----------
export const MenuScene: React.FC<SP> = ({f}) => {
  const L = useLayout();
  const click = 5;
  const g = Math.min(f, click + 14); // the camera stops dead after the menu opens
  const menuIn = prog(f, click + 1, click + 7, outExpo);
  const pause = prog(f, click + 8, click + 14, outExpo);
  const overlay = (
    <>
      {f >= click + 1 && (
        <div style={{position: 'absolute', left: MENU.box.x - 30, top: MENU.box.y - 10, width: MENU.box.w + 60, height: MENU.box.h + 60, overflow: 'hidden', opacity: menuIn, transformOrigin: `${MENU.box.w}px 0`, transform: `scale(${0.9 + 0.1 * menuIn})`}}>
          <Img src={staticFile('cap/v3/menu-light.png')} style={{position: 'absolute', left: -(MENU.box.x - 30), top: -(MENU.box.y - 10), width: 2400, height: 1044}} />
        </div>
      )}
      <Ring {...MENU.pause} p={pause} radius={14} width={6} />
    </>
  );
  if (L.vertical) {
    const keys: CKey[] = [{f: 0, cx: 0.86, cy: 0.42, z: 1.0}, {f: click, cx: 0.88, cy: 0.5, z: 1.08}, {f: click + 14, cx: 0.88, cy: 0.56, z: 1.14}];
    const v = coverView('cap/v3/menu-closed.png', L.W, L.H, keys, g);
    const k0 = project(v, 2200, 900);
    const k1 = project(v, MENU.dots.x, MENU.dots.y);
    return (
      <AbsoluteFill style={{transform: `scale(${punch(f, [click + 1])})`}}>
        <Cover src="cap/v3/menu-closed.png" keys={keys} frame={g} bg="#fff">
          {overlay}
        </Cover>
        <Cursor3 frame={f} appear={-4} size={56} keys={[{f: -4, x: k0.x, y: k0.y}, {f: click - 1, x: k1.x, y: k1.y}]} clicks={[click]} />
      </AbsoluteFill>
    );
  }
  const box = fit(L.stage, 2400 / 1044, 1620, 760);
  const keys: Key[] = [{f: 0, cx: 0.55, cy: 0.45, vw: 0.95}, {f: click, cx: 0.74, cy: 0.55, vw: 0.6}, {f: click + 14, cx: 0.77, cy: 0.6, vw: 0.52}];
  const v = cardView('cap/v3/menu-closed.png', box.w, box.h, keys, g);
  const k0 = project(v, 1700, 800);
  const k1 = project(v, MENU.dots.x, MENU.dots.y);
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [click + 1])})`}}>
      <Card box={box} radius={20}>
        {(w, h) => (
          <>
            <Shot3 src="cap/v3/menu-closed.png" w={w} h={h} keys={keys} frame={g} bg="#fff">
              {overlay}
            </Shot3>
            <Cursor3 frame={f} appear={-4} size={40} keys={[{f: -4, x: k0.x, y: k0.y}, {f: click - 1, x: k1.x, y: k1.y}]} clicks={[click]} />
          </>
        )}
      </Card>
    </AbsoluteFill>
  );
};

// ---------- on the web, your phone, or the desktop app ----------
export const WebScene: React.FC<SP> = ({f, dur}) => {
  const L = useLayout();
  if (L.vertical) {
    return (
      <AbsoluteFill style={{transform: `scale(${punch(f, [0])})`}}>
        <Cover src="cap/v3/home-dark.png" keys={[{f: 0, cx: 0.3, cy: 0.2, z: 1.0}, {f: dur, cx: 0.32, cy: 0.22, z: 1.06}]} frame={f} bg={K.onyx} />
      </AbsoluteFill>
    );
  }
  const box = fit(L.stage, 1.58, 1340, 800);
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [0])})`}}>
      <Card box={box} bar={36} title="Manasites" light={false}>
        {(w, h) => <Shot3 src="cap/v3/home-dark.png" w={w} h={h} keys={[{f: 0, cx: 0.5, cy: 0.3, vw: 1}, {f: dur, cx: 0.5, cy: 0.3, vw: 0.94}]} frame={f} bg={K.onyx} />}
      </Card>
    </AbsoluteFill>
  );
};
export const PhoneScene: React.FC<SP> = ({f, dur}) => {
  const L = useLayout();
  const h = pick(L, 800, 1640);
  const bezel = Math.round(h * (1170 / 2532) * 0.035);
  const w = h * (1170 / 2532) + 2 * bezel;
  const box: Box = {x: (L.W - w) / 2, y: pick(L, 40, 140), w, h};
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [0])})`}}>
      <Phone3 box={box} tilt={{rx: lerp(6, 0, clamp01(f / dur)), ry: lerp(-14, -5, clamp01(f / dur))}}>
        {(sw, sh) => <Shot3 src="cap/v3/phone-dark.png" w={sw} h={sh} keys={[{f: 0, cx: 0.5, cy: 0, vw: 1}, {f: dur, cx: 0.5, cy: 0.04, vw: 1}]} frame={f} bg={K.onyx} />}
      </Phone3>
    </AbsoluteFill>
  );
};
export const DesktopScene: React.FC<SP> = ({f}) => {
  const L = useLayout();
  const box: Box = pick(L, {x: 460, y: 190, w: 1000, h: 540}, {x: 60, y: 150, w: 960, h: 1620});
  const p = prog(f, 0, 8, outExpo);
  return (
    <AbsoluteFill style={{transform: `scale(${punch(f, [0, 15, 30])})`}}>
      <div
        style={{
          ...boxStyle(box),
          borderRadius: 32,
          background: `linear-gradient(160deg, ${K.onyx3} 0%, ${K.onyx2} 100%)`,
          boxShadow: '0 40px 110px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.06), 0 0 0 1px rgba(243,243,241,0.08)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: pick(L, 'center', 'flex-start'),
          padding: pick(L, '0 84px', '230px 80px 0'),
          gap: pick(L, 22, 34),
        }}
      >
        <svg width={pick(L, 96, 130)} height={(pick(L, 96, 130) * 48) / 78} viewBox="0 0 78 48">
          <path d={M_PATH} fill={K.white} />
          <circle cx="70" cy="40" r="6" fill={K.lime} />
        </svg>
        <div style={{fontFamily: SORA, fontWeight: 700, fontSize: pick(L, 92, 120), letterSpacing: '-0.045em', color: K.white, lineHeight: 1, transform: `translateY(${(1 - p) * 24}px)`}}>Desktop app</div>
        <div style={{fontFamily: INTER, fontWeight: 500, fontSize: pick(L, 34, 46), color: K.muted}}>For agencies</div>
        <div style={{display: 'flex', gap: 14, marginTop: 8, flexWrap: 'wrap', ...(L.vertical ? {position: 'absolute', left: 80, bottom: 120} : {})}}>
          <Chip3 size={pick(L, 20, 28)}>Windows</Chip3>
          <Chip3 size={pick(L, 20, 28)}>Mac · beta</Chip3>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ---------- rapid feature beats: one real screen and one label per beat ----------
const WALL: {wide: string; tall: string; label: string; w: Key; t: CKey; dark?: boolean}[] = [
  {wide: 'cap/v3/signin.png', tall: 'cap/v3/psignin.png', label: 'Sign in with an email code', w: {f: 0, cx: 0.5, cy: 0.42, vw: 0.62}, t: {f: 0, cx: 0.5, cy: 0.36, z: 1.08}},
  {wide: 'cap/v3/stores-light.png', tall: 'cap/v3/pstores-light.png', label: 'Connect a store', w: {f: 0, cx: 0.5, cy: 0.4, vw: 0.8}, t: {f: 0, cx: 0.5, cy: 0.38, z: 1.04}},
  {wide: 'cap/landing/compare-diff-r3.png', tall: 'cap/landing/compare-diff-r3.png', label: 'Numbered differences', w: {f: 0, cx: 0.5, cy: 0.4, vw: 1}, t: {f: 0, cx: 0.354, cy: 0.5, z: 1.0}, dark: true},
  {wide: 'cap/v3/home-dark.png', tall: 'cap/v3/phone-dark.png', label: 'Dark mode', w: {f: 0, cx: 0.5, cy: 0.3, vw: 1}, t: {f: 0, cx: 0.5, cy: 0.38, z: 1.04}, dark: true},
];
export const WallScene: React.FC<SP> = ({f}) => {
  const L = useLayout();
  const i = Math.max(0, Math.min(WALL.length - 1, Math.floor(f / 15)));
  const t = WALL[i];
  const g = f - i * 15;
  const p = prog(g, 0, 5, outExpo);
  const label = <Slam3 text={t.label} f={g} hold={15} size={pick(L, 66, 72)} box={L.caption} plate={L.vertical} out={false} />;
  if (L.vertical) {
    return (
      <AbsoluteFill>
        <AbsoluteFill style={{transform: `scale(${lerp(1.1, 1, p)})`}}>
          <Cover src={t.tall} keys={[{...t.t, z: t.t.z * 1.06}, {...t.t, f: 15}]} frame={g} bg={t.dark ? '#0E1016' : '#fff'} />
        </AbsoluteFill>
        {label}
      </AbsoluteFill>
    );
  }
  const box = fit(L.stage, 1.6, 1340, 780);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{transform: `scale(${lerp(1.1, 1, p)})`}}>
        <Card box={box} radius={20} light={!t.dark}>
          {(w, h) => <Shot3 src={t.wide} w={w} h={h} keys={[{...t.w, vw: t.w.vw * 1.05}, {...t.w, f: 15}]} frame={g} bg={t.dark ? '#0E1016' : '#fff'} />}
        </Card>
      </AbsoluteFill>
      {label}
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
      <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', top: pick(L, -90, -140)}}>
        <p style={{margin: 0, fontFamily: SORA, fontWeight: 700, fontSize: pick(L, 100, 104), letterSpacing: '-0.045em', lineHeight: 1.04, color: K.white, textAlign: 'center', maxWidth: pick(L, 1600, 960)}}>
          {head.map((w, i) => {
            const p = prog(f, at(s0)(w.start) - 2, at(s0)(w.start) + 4, outExpo);
            const last = i === head.length - 1;
            return (
              <span key={i} style={{display: 'inline-block', whiteSpace: 'pre', opacity: clamp01(p * 3), transform: `scale(${lerp(1.35, 1, p)})`, filter: p < 0.98 ? `blur(${(1 - p) * 8}px)` : undefined}}>
                {last ? w.w.replace(/\.$/, '') : w.w}
                {last && <i style={{display: 'inline-block', width: '0.19em', height: '0.19em', marginLeft: '0.05em', borderRadius: '50%', background: K.lime}} />}
                {last ? '' : ' '}
              </span>
            );
          })}
        </p>
        <div style={{marginTop: pick(L, 64, 96), display: 'flex', flexDirection: 'column', alignItems: 'center', gap: pick(L, 28, 40), opacity: clamp01(lock * 2), transform: `scale(${lerp(1.4, 1, lock)})`}}>
          <svg width={pick(L, 104, 130)} height={(pick(L, 104, 130) * 48) / 78} viewBox="0 0 78 48">
            <path d={M_PATH} fill={K.white} />
            <circle cx="70" cy="40" r="6" fill={K.lime} />
          </svg>
          <div
            style={{
              fontFamily: SORA,
              fontWeight: 700,
              fontSize: pick(L, 64, 76),
              letterSpacing: '-0.035em',
              color: K.ink,
              padding: pick(L, '16px 44px', '20px 52px'),
              borderRadius: 999,
              background: K.lime,
              boxShadow: `0 0 ${40 + 60 * Math.exp(-Math.max(0, f - url) / 8)}px rgba(217,242,74,0.35)`,
            }}
          >
            manasites.com
          </div>
        </div>
      </AbsoluteFill>
      <div style={{position: 'absolute', left: pick(L, 200, 90), right: pick(L, 200, 90), top: pick(L, 976, 1420), textAlign: 'center', fontFamily: INTER, fontWeight: 400, fontSize: pick(L, 18, 22), lineHeight: 1.5, color: 'rgba(243,243,241,0.5)', opacity: legal}}>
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
  const ff = check - 18;
  if (f < edit) {
    const c = ramp(f, [[0, 2.2], [12, 0.6]], 6);
    const src = seq3('cap/landing/hero-explode', clamp01(c / 40));
    return (
      <AbsoluteFill style={{transform: `scale(${punch(f, [0, 15, 30])})`}}>
        {L.vertical ? (
          <Cover src={src} keys={[{f: 0, cx: 0.5, cy: 0.5, z: 1.0}, {f: 45, cx: 0.52, cy: 0.5, z: 1.05}]} frame={f} bg="#0E1016" />
        ) : (
          <Shot3 src={src} w={1920} h={1080} keys={[{f: 0, cx: 0.5, cy: 0.5, vw: 1}]} frame={f} bg="#0E1016" />
        )}
      </AbsoluteFill>
    );
  }
  if (f < ff) {
    const g = f - edit;
    const src = seq3('cap/landing/story-rebuild', clamp01(ramp(g, [[0, 1.5]]) / 40));
    return (
      <AbsoluteFill style={{transform: `scale(${lerp(1.12, 1, prog(g, 0, 7, outExpo)) * punch(g, [15])})`}}>
        {L.vertical ? (
          <Cover src={src} keys={[{f: 0, cx: 0.245, cy: 0.48, z: 1.55}, {f: 30, cx: 0.66, cy: 0.48, z: 1.55}]} frame={g} bg="#F4F3EE" />
        ) : (
          <Shot3 src={src} w={1920} h={1080} keys={[{f: 0, cx: 0.5, cy: 0.5, vw: 0.94}]} frame={g} bg="#F4F3EE" />
        )}
      </AbsoluteFill>
    );
  }
  if (f < check) {
    return <CellsScene f={f - ff} dur={check - ff} s0={s0} from={0} to={check - ff - 2} />;
  }
  const g = f - check;
  return (
    <AbsoluteFill style={{transform: `scale(${punch(g, [0], 0.045)})`}}>
      {L.vertical ? (
        <Stacked src="cap/landing/compare-side-r1.png" f={g} />
      ) : (
        <Shot3 src="cap/landing/compare-side-r1.png" w={1920} h={1080} keys={[{f: 0, cx: 0.5, cy: 0.5, vw: 1}]} frame={g} bg="#0E1016" />
      )}
    </AbsoluteFill>
  );
};

export const MonoTag: React.FC<{children: React.ReactNode}> = ({children}) => <span style={{fontFamily: MONO, color: K.muted}}>{children}</span>;

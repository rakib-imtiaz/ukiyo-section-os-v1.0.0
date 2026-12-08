// v2 cuts: the energetic film. One component for every v2 composition (16:9 main, three 9:16 hook
// variants, the 9:16 teaser). Video only; scripts/mux_v2.sh adds the audio.
import React from 'react';
import {AbsoluteFill, Sequence, useCurrentFrame} from 'remotion';
import {C} from '../brand';
import {LAYOUT_16x9, LAYOUT_9x16, LayoutCtx, useLayout} from '../kit';
import {CaptionsV2} from './CaptionsV2';
import {Clip, FPS, Flash, Hit, Hook, Impact, PRE, RGBSplit, SceneSpec, TLCtx, TimelineV2, f30, isWhip} from './core';
import {HookA, HookB, HookC} from './hooks';
import {
  BringScene,
  CodeScene,
  CompareScene,
  DeliveryScene,
  DesktopScene,
  DraftScene,
  EndScene,
  FFScene,
  LogoScene,
  MatchScene,
  MenuScene,
  NeedScene,
  OpenScene,
  PhoneScene,
  PlanScene,
  SP,
  TargetScene,
  TeaserFlowScene,
  ThemeScene,
  WallScene,
  WebScene,
} from './scenes';

const SCENES: Record<string, React.FC<SP>> = {
  open: OpenScene,
  need: NeedScene,
  logo: LogoScene,
  bring: BringScene,
  plan: PlanScene,
  ff: FFScene,
  match: MatchScene,
  target: TargetScene,
  theme: ThemeScene,
  draft: DraftScene,
  delivery: DeliveryScene,
  compare: CompareScene,
  code: CodeScene,
  menu: MenuScene,
  web: WebScene,
  phone: PhoneScene,
  desktop: DesktopScene,
  wall: WallScene,
  tflow: TeaserFlowScene,
};
const HOOKS: Record<Hook, React.FC<{f: number}>> = {a: HookA, b: HookB, c: HookC};
const RGB_AT: Record<Hook, number[]> = {a: [0], b: [1.5], c: [2.25]};

const Background: React.FC<{sections: [number, number, string][]}> = ({sections}) => {
  const frame = useCurrentFrame();
  const L = useLayout();
  const t = frame / FPS;
  // the glow breathes on every kick
  const sec = sections.find(([a, b]) => t >= a && t < b);
  const kicks = sec && ['full', 'ff', 'roll', 'half'].includes(sec[2]);
  const beatPos = frame % 15;
  const half = sec?.[2] === 'half' && Math.floor(frame / 15) % 2 === 1;
  const pulse = kicks && !half ? Math.exp(-beatPos / 4) : 0;
  const gx = 50 + Math.sin(t * 0.4) * 16;
  const gy = 38 + Math.cos(t * 0.33) * 10;
  const ff = sec?.[2] === 'ff' ? 1 : 0;
  return (
    <AbsoluteFill style={{background: C.bg}}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(${L.vertical ? '90% 50%' : '60% 70%'} at ${gx}% ${gy}%, rgba(64,85,232,${0.24 + pulse * 0.1}), transparent 70%),
            radial-gradient(${L.vertical ? '80% 40%' : '50% 60%'} at ${100 - gx}% 92%, rgba(64,85,232,${0.12 + pulse * 0.06}), transparent 70%)`,
        }}
      />
      <AbsoluteFill
        style={{
          backgroundImage:
            'linear-gradient(rgba(245,244,239,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(245,244,239,0.04) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
          backgroundPosition: `${(-frame * (1.2 + ff * 14)) % 64}px ${(frame * 0.6) % 64}px`,
          WebkitMaskImage: 'radial-gradient(ellipse 70% 60% at 50% 45%, #000 0%, transparent 80%)',
          maskImage: 'radial-gradient(ellipse 70% 60% at 50% 45%, #000 0%, transparent 80%)',
        }}
      />
    </AbsoluteFill>
  );
};

const HookLayer: React.FC<{hook: Hook}> = ({hook}) => {
  const f = useCurrentFrame();
  const H = HOOKS[hook];
  return <H f={f} />;
};

const SceneLayer: React.FC<{spec: SceneSpec; next: SceneSpec | null; words: {w: string; start: number}[]}> = ({spec, next, words}) => {
  const dur = f30(spec.to) - f30(spec.from);
  const Scene = SCENES[spec.id];
  return (
    <Clip id={spec.id} dur={dur} fxIn={spec.fx} fxOut={next ? next.fx : null}>
      {(f) => (spec.id === 'end' ? <EndScene f={f} dur={dur} s0={spec.from} words={words} /> : <Scene f={f} dur={dur} s0={spec.from} />)}
    </Clip>
  );
};

export const PromoV2: React.FC<{timeline: TimelineV2; vertical: boolean; hook: Hook}> = ({timeline: tl, vertical, hook}) => {
  const L = vertical ? LAYOUT_9x16 : LAYOUT_16x9;
  const hits: Hit[] = [...tl.hits, ...(tl.hookHits[hook] ?? [])];
  const flashes = [...new Set([...tl.flash, ...(tl.hookFlash[hook] ?? []), ...tl.scenes.filter((s) => s.fx === 'flash').map((s) => s.from)])];
  const rgb = [...RGB_AT[hook], tl.marks.drop];
  const cta = tl.lines.find((l) => l.id === 'cta');
  const hookEnd = f30(tl.marks.hookEnd);
  const skip: Record<string, string> = {meet: '*', cta: '*', theme: 'No'};
  return (
    <LayoutCtx.Provider value={L}>
      <TLCtx.Provider value={tl}>
        <AbsoluteFill style={{background: '#000', overflow: 'hidden'}}>
          <RGBSplit at={rgb}>
            <Background sections={tl.sections} />
            <Impact hits={hits}>
              <Sequence from={0} durationInFrames={hookEnd} name={`Hook ${hook.toUpperCase()}`}>
                <HookLayer hook={hook} />
              </Sequence>
              {tl.scenes.map((s, i) => {
                const next = tl.scenes[i + 1] ?? null;
                const pre = isWhip(s.fx) ? PRE : 0;
                const post = next && isWhip(next.fx) ? PRE : 0;
                const from = f30(s.from) - pre;
                const dur = f30(s.to) - f30(s.from) + pre + post;
                return (
                  <Sequence key={s.id} from={from} durationInFrames={dur} name={s.id}>
                    <SceneLayer spec={s} next={next} words={cta?.words ?? []} />
                  </Sequence>
                );
              })}
            </Impact>
          </RGBSplit>
          <CaptionsV2 lines={tl.lines} skip={skip} />
          <Flash times={flashes} />
          <AbsoluteFill style={{background: 'radial-gradient(ellipse 85% 85% at 50% 50%, transparent 58%, rgba(0,0,0,0.5) 100%)', pointerEvents: 'none'}} />
        </AbsoluteFill>
      </TLCtx.Provider>
    </LayoutCtx.Provider>
  );
};

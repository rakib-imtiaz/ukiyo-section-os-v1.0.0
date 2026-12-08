// v3 film: the clean web app (white + onyx, lime point). One component for the 16:9 main, the 9:16 main
// (hook B) and the 9:16 teaser. Video only; scripts/mux-v3.sh adds the audio.
// Reuses the v2 cut engine (Clip whips/punches, Impact, Flash, RGBSplit) from ../v2/core.
import React from 'react';
import {AbsoluteFill, Sequence, useCurrentFrame} from 'remotion';
import {LAYOUT_16x9, LAYOUT_9x16, LayoutCtx} from '../kit';
import {Clip, Flash, Hit, Impact, PRE, RGBSplit, SceneSpec, TLCtx, TimelineV2, f30, isWhip, useMark} from '../v2/core';
import {Captions3} from './Captions3';
import {Backdrop} from './kit3';
import {
  BringScene,
  CellsScene,
  CodeScene,
  CompareScene,
  DeliveryScene,
  DesktopScene,
  DraftScene,
  EndScene,
  HomeScene,
  HookB3,
  LogoScene,
  MatchScene,
  MenuScene,
  NeedScene,
  OpenScene,
  PhoneScene,
  PlanScene,
  RoundsScene,
  SP,
  TargetScene3,
  TeaserFlowScene,
  ThemeScene,
  WallScene,
  WebScene,
} from './scenes3';

/** Teaser: the goal is met on the "target" mark. */
const TeaserTarget: React.FC<SP> = (p) => {
  const mark = useMark();
  return <TargetScene3 {...p} hitAt={Math.round((mark('target') - p.s0) * 30)} />;
};

const SCENES: Record<string, React.FC<SP>> = {
  open: OpenScene,
  need: NeedScene,
  logo: LogoScene,
  bring: BringScene,
  plan: PlanScene,
  cells: CellsScene,
  match: MatchScene,
  rounds: RoundsScene,
  theme: ThemeScene,
  draft: DraftScene,
  delivery: DeliveryScene,
  home: HomeScene,
  compare: CompareScene,
  code: CodeScene,
  menu: MenuScene,
  web: WebScene,
  phone: PhoneScene,
  desktop: DesktopScene,
  wall: WallScene,
  tflow: TeaserFlowScene,
  target: TeaserTarget,
};

const BackLayer: React.FC = () => <Backdrop frame={useCurrentFrame()} />;
const HookLayer: React.FC = () => <HookB3 f={useCurrentFrame()} />;

const SceneLayer: React.FC<{spec: SceneSpec; next: SceneSpec | null; words: {w: string; start: number}[]}> = ({spec, next, words}) => {
  const dur = f30(spec.to) - f30(spec.from);
  const Scene = SCENES[spec.id];
  if (spec.id !== 'end' && !Scene) throw new Error(`No v3 scene ${spec.id}`);
  return (
    <Clip id={spec.id} dur={dur} fxIn={spec.fx} fxOut={next ? next.fx : null}>
      {(f) => (spec.id === 'end' ? <EndScene f={f} dur={dur} s0={spec.from} words={words} /> : <Scene f={f} dur={dur} s0={spec.from} />)}
    </Clip>
  );
};

export const PromoV3: React.FC<{timeline: TimelineV2; vertical: boolean}> = ({timeline: tl, vertical}) => {
  const L = vertical ? LAYOUT_9x16 : LAYOUT_16x9;
  const hits: Hit[] = [...tl.hits, ...(tl.hookHits.b ?? [])];
  const flashes = [...new Set([...tl.flash, ...(tl.hookFlash.b ?? []), ...tl.scenes.filter((s) => s.fx === 'flash').map((s) => s.from)])];
  const rgb = [1.5, tl.marks.drop];
  const cta = tl.lines.find((l) => l.id === 'cta');
  const hookEnd = f30(tl.marks.hookEnd);
  const skip: Record<string, string> = {meet: '*', cta: '*', theme: 'No'};
  return (
    <LayoutCtx.Provider value={L}>
      <TLCtx.Provider value={tl}>
        <AbsoluteFill style={{background: '#000', overflow: 'hidden'}}>
          <RGBSplit at={rgb}>
            <BackLayer />
            <Impact hits={hits}>
              <Sequence from={0} durationInFrames={hookEnd} name="Hook B">
                <HookLayer />
              </Sequence>
              {tl.scenes.map((s, i) => {
                const next = tl.scenes[i + 1] ?? null;
                const pre = isWhip(s.fx) ? PRE : 0;
                const post = next && isWhip(next.fx) ? PRE : 0;
                return (
                  <Sequence key={s.id} from={f30(s.from) - pre} durationInFrames={f30(s.to) - f30(s.from) + pre + post} name={s.id}>
                    <SceneLayer spec={s} next={next} words={cta?.words ?? []} />
                  </Sequence>
                );
              })}
            </Impact>
          </RGBSplit>
          <Captions3 lines={tl.lines} skip={skip} />
          <Flash times={flashes} />
          <AbsoluteFill style={{background: 'radial-gradient(ellipse 90% 90% at 50% 50%, transparent 62%, rgba(0,0,0,0.38) 100%)', pointerEvents: 'none'}} />
        </AbsoluteFill>
      </TLCtx.Provider>
    </LayoutCtx.Provider>
  );
};

// The cuts: the main film (16:9 and 9:16 from the same timeline) and the 9:16 teaser.
// Video only: the voice and music are muxed afterwards with ffmpeg (two mixes, one render).
import React from 'react';
import {AbsoluteFill, Sequence, useCurrentFrame} from 'remotion';
import {C} from './brand';
import {Captions, Line, Mode} from './Captions';
import {FPS, LAYOUT_16x9, LAYOUT_9x16, LayoutCtx, sec, useLayout} from './kit';
import {
  BringScene,
  CodeScene,
  CompareScene,
  DeliveryScene,
  DesktopScene,
  DraftScene,
  EndScene,
  GetScene,
  LinesCtx,
  LogoScene,
  MapScene,
  MatchScene,
  MenuScene,
  PhoneScene,
  PlanScene,
  SceneProps,
  SiteScene,
  TeaserFlowScene,
  ThemeScene,
  WallScene,
  WebScene,
} from './Scenes';

export type Timeline = {cut: string; fps: number; durationInFrames: number; duration: number; lines: Line[]};

const Background: React.FC = () => {
  const frame = useCurrentFrame();
  const L = useLayout();
  const t = frame / FPS;
  const gx = 50 + Math.sin(t * 0.21) * 14;
  const gy = 38 + Math.cos(t * 0.17) * 10;
  const hx = 50 - Math.sin(t * 0.13) * 22;
  return (
    <AbsoluteFill style={{background: C.bg}}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(${L.vertical ? '90% 50%' : '60% 70%'} at ${gx}% ${gy}%, rgba(64,85,232,0.22), transparent 70%),
            radial-gradient(${L.vertical ? '80% 40%' : '50% 60%'} at ${hx}% 92%, rgba(64,85,232,0.12), transparent 70%)`,
        }}
      />
      <AbsoluteFill
        style={{
          backgroundImage:
            'linear-gradient(rgba(245,244,239,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(245,244,239,0.035) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
          backgroundPosition: `${(t * 4) % 64}px ${(t * 2) % 64}px`,
          WebkitMaskImage: 'radial-gradient(ellipse 70% 60% at 50% 45%, #000 0%, transparent 80%)',
          maskImage: 'radial-gradient(ellipse 70% 60% at 50% 45%, #000 0%, transparent 80%)',
        }}
      />
      <AbsoluteFill style={{background: 'radial-gradient(ellipse 85% 85% at 50% 50%, transparent 55%, rgba(0,0,0,0.55) 100%)'}} />
    </AbsoluteFill>
  );
};

type Plan = {C: React.FC<SceneProps> | React.FC<SceneProps & {hook2: number}>; from: number; to: number; extra?: Record<string, number>}[];

const cueOf = (lines: Line[], id: string, word?: string, n = 0) => {
  const line = lines.find((l) => l.id === id)!;
  if (!word) return line.start;
  const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, '');
  const hits = line.words.filter((w) => norm(w.w) === norm(word));
  return (hits[n] ?? line.words[0]).start;
};
const endOf = (lines: Line[], id: string) => lines.find((l) => l.id === id)!.end;

const mainPlan = (lines: Line[], total: number): Plan => {
  const c = (id: string, w?: string, n = 0) => cueOf(lines, id, w, n);
  const split1 = c('mont1', 'with') - 0.12;
  const split2 = c('mont2', 'Watch') - 0.12;
  const split3 = c('mont2', 'Pause') - 0.25;
  const split4 = c('mont3', 'on', 1) - 0.06;
  const split5 = c('mont3', 'or') - 0.06;
  return [
    {C: SiteScene, from: 0, to: c('meet') - 0.35, extra: {hook2: c('hook2')}},
    {C: LogoScene, from: c('meet') - 0.45, to: c('bring') - 0.05},
    {C: BringScene, from: c('bring') - 0.2, to: c('plan') - 0.15},
    {C: PlanScene, from: c('plan') - 0.3, to: c('map') - 0.15},
    {C: MapScene, from: c('map') - 0.3, to: c('check') - 0.2},
    {C: MatchScene, from: c('check') - 0.35, to: c('theme') - 0.15},
    {C: ThemeScene, from: c('theme') - 0.35, to: c('draft') - 0.15},
    {C: DraftScene, from: c('draft') - 0.35, to: c('mont1') - 0.3},
    {C: DeliveryScene, from: c('mont1') - 0.5, to: split1 + 0.1},
    {C: GetScene, from: split1 - 0.1, to: c('mont2') - 0.05},
    {C: CompareScene, from: c('mont2') - 0.2, to: split2 + 0.1},
    {C: CodeScene, from: split2 - 0.1, to: split3 + 0.1},
    {C: MenuScene, from: split3 - 0.1, to: c('mont3') - 0.05},
    {C: WebScene, from: c('mont3') - 0.15, to: split4 + 0.08},
    {C: PhoneScene, from: split4 - 0.08, to: split5 + 0.08},
    {C: DesktopScene, from: split5 - 0.08, to: endOf(lines, 'mont3') + 0.25},
    {C: WallScene, from: endOf(lines, 'mont3') + 0.1, to: c('cta') + 0.3},
    {C: EndScene, from: c('cta') - 0.1, to: total},
  ];
};

const teaserPlan = (lines: Line[], total: number): Plan => {
  const c = (id: string, w?: string, n = 0) => cueOf(lines, id, w, n);
  return [
    {C: SiteScene, from: 0, to: c('meet') - 0.35, extra: {hook2: c('hook2')}},
    {C: LogoScene, from: c('meet') - 0.45, to: c('teaser') - 0.1},
    {C: TeaserFlowScene, from: c('teaser') - 0.25, to: c('cta') - 0.05},
    {C: EndScene, from: c('cta') - 0.1, to: total},
  ];
};

const MODES_MAIN: Record<string, Mode> = {hook2: 'hero', meet: 'none', cta: 'none'};

export const Promo: React.FC<{timeline: Timeline; vertical: boolean}> = ({timeline, vertical}) => {
  const L = vertical ? LAYOUT_9x16 : LAYOUT_16x9;
  const total = timeline.durationInFrames / FPS;
  const plan = timeline.cut === 'teaser' ? teaserPlan(timeline.lines, total) : mainPlan(timeline.lines, total);
  return (
    <LayoutCtx.Provider value={L}>
      <LinesCtx.Provider value={timeline.lines}>
        <AbsoluteFill style={{background: C.bg, overflow: 'hidden'}}>
          <Background />
          {plan.map(({C: Scene, from, to, extra}, i) => (
            <Sequence key={i} from={sec(from)} durationInFrames={Math.max(1, sec(to) - sec(from))} name={(Scene as React.FC).name}>
              <Scene from={from} to={to} hook2={extra?.hook2 ?? 0} />
            </Sequence>
          ))}
          <Captions lines={timeline.lines} modes={MODES_MAIN} />
        </AbsoluteFill>
      </LinesCtx.Provider>
    </LayoutCtx.Provider>
  );
};

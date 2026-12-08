import React from 'react';
import {Composition} from 'remotion';
import main from './data/main.json';
import teaser from './data/teaser.json';
import v2main from './data/v2-main.json';
import v2teaser from './data/v2-teaser.json';
import {Promo, Timeline} from './Promo';
import {PromoV2} from './v2/PromoV2';
import type {TimelineV2} from './v2/core';

const M = main as Timeline;
const T = teaser as Timeline;
const M2 = v2main as unknown as TimelineV2;
const T2 = v2teaser as unknown as TimelineV2;

export const RemotionRoot: React.FC = () => (
  <>
    {/* v1 (calm) */}
    <Composition id="Main16x9" component={Promo} durationInFrames={M.durationInFrames} fps={30} width={1920} height={1080} defaultProps={{timeline: M, vertical: false}} />
    <Composition id="Main9x16" component={Promo} durationInFrames={M.durationInFrames} fps={30} width={1080} height={1920} defaultProps={{timeline: M, vertical: true}} />
    <Composition id="Teaser9x16" component={Promo} durationInFrames={T.durationInFrames} fps={30} width={1080} height={1920} defaultProps={{timeline: T, vertical: true}} />
    {/* v2 (energetic, beat-cut) */}
    <Composition id="V2Main16x9" component={PromoV2} durationInFrames={M2.durationInFrames} fps={30} width={1920} height={1080} defaultProps={{timeline: M2, vertical: false, hook: 'a' as const}} />
    <Composition id="V2Main9x16HookA" component={PromoV2} durationInFrames={M2.durationInFrames} fps={30} width={1080} height={1920} defaultProps={{timeline: M2, vertical: true, hook: 'a' as const}} />
    <Composition id="V2Main9x16HookB" component={PromoV2} durationInFrames={M2.durationInFrames} fps={30} width={1080} height={1920} defaultProps={{timeline: M2, vertical: true, hook: 'b' as const}} />
    <Composition id="V2Main9x16HookC" component={PromoV2} durationInFrames={M2.durationInFrames} fps={30} width={1080} height={1920} defaultProps={{timeline: M2, vertical: true, hook: 'c' as const}} />
    <Composition id="V2Teaser9x16" component={PromoV2} durationInFrames={T2.durationInFrames} fps={30} width={1080} height={1920} defaultProps={{timeline: T2, vertical: true, hook: 'a' as const}} />
  </>
);

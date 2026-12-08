// v3 compositions (own entry point: src/v3/index.ts). v1/v2 stay in src/Root.tsx, unchanged.
import React from 'react';
import {Composition} from 'remotion';
import v3main from '../data/v3-main.json';
import v3teaser from '../data/v3-teaser.json';
import type {TimelineV2} from '../v2/core';
import {PromoV3} from './PromoV3';

const M = v3main as unknown as TimelineV2;
const T = v3teaser as unknown as TimelineV2;

export const RootV3: React.FC = () => (
  <>
    <Composition id="V3Main16x9" component={PromoV3} durationInFrames={M.durationInFrames} fps={30} width={1920} height={1080} defaultProps={{timeline: M, vertical: false}} />
    <Composition id="V3Main9x16HookB" component={PromoV3} durationInFrames={M.durationInFrames} fps={30} width={1080} height={1920} defaultProps={{timeline: M, vertical: true}} />
    <Composition id="V3Teaser9x16" component={PromoV3} durationInFrames={T.durationInFrames} fps={30} width={1080} height={1920} defaultProps={{timeline: T, vertical: true}} />
  </>
);

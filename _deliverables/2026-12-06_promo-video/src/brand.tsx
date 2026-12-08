// Manasites brand for the promo: colours from site/styles.css, the "m." mark from site/index.html,
// fonts from local files only (public/fonts: Sora, Inter, DM Mono; all SIL Open Font License).
import React from 'react';
import {continueRender, delayRender, staticFile} from 'remotion';

export const C = {
  blue: '#4055E8',
  blueHi: '#6476FF',
  yellow: '#D9F05B',
  ink: '#191B24',
  porcelain: '#F5F4EF',
  soft: '#E5E9FF',
  bg: '#0F1015',
  bgDeep: '#0A0B0F',
  slate: '#8C92A2',
  hair: 'rgba(245,244,239,0.10)',
};

export const SORA = "'Sora', 'Segoe UI', system-ui, sans-serif";
export const INTER = "'Inter', 'Segoe UI', system-ui, sans-serif";
export const MONO = "'DM Mono', ui-monospace, monospace";

const FONTS: [string, string, string][] = [
  ['Sora', 'fonts/sora-latin.woff2', '100 800'],
  ['Inter', 'fonts/inter-latin-400-normal.woff2', '400'],
  ['Inter', 'fonts/inter-latin-500-normal.woff2', '500'],
  ['Inter', 'fonts/inter-latin-600-normal.woff2', '600'],
  ['DM Mono', 'fonts/dm-mono-latin-500-normal.woff2', '500'],
];

// A slow load never blocks a frame: after 20 s the render goes on (a missing face would show in review).
if (typeof document !== 'undefined') {
  const handle = delayRender('Loading local fonts', {timeoutInMilliseconds: 90000, retries: 2});
  const giveUp = new Promise<void>((resolve) => setTimeout(resolve, 20000));
  Promise.race([
    Promise.all(
      FONTS.map(([family, file, weight]) =>
        new FontFace(family, `url(${staticFile(file)}) format('woff2')`, {weight}).load().then((face) => {
          (document.fonts as unknown as {add: (f: FontFace) => void}).add(face);
        }),
      ),
    ),
    giveUp,
  ])
    .catch(() => undefined)
    .then(() => continueRender(handle));
}

export const M_PATH =
  'M2 46V2H19A17 17 0 0 1 30 6.04A17 17 0 0 1 58 19V46H46V19A5 5 0 0 0 36 19V46H24V19A5 5 0 0 0 14 19V46Z';
export const LOCK_PATHS = ['M62 35.5V32H65.5', 'M74.5 32H78V35.5', 'M78 44.5V48H74.5', 'M65.5 48H62V44.5'];

/** The "m." mark, static. */
export const BrandMark: React.FC<{size?: number; color?: string}> = ({size = 78, color = C.porcelain}) => (
  <svg width={size} height={(size * 48) / 78} viewBox="0 0 78 48" style={{display: 'block', overflow: 'visible'}}>
    <path d={M_PATH} fill={color} />
    <circle cx="70" cy="40" r="6" fill={C.yellow} />
  </svg>
);

/** The word "manasites." with the round point. */
export const Wordmark: React.FC<{size?: number; color?: string; point?: string; style?: React.CSSProperties}> = ({
  size = 28,
  color = C.porcelain,
  point = C.yellow,
  style,
}) => (
  <span
    style={{
      fontFamily: SORA,
      fontWeight: 600,
      fontSize: size,
      letterSpacing: '-0.035em',
      color,
      lineHeight: 1,
      display: 'inline-flex',
      alignItems: 'baseline',
      ...style,
    }}
  >
    manasites
    <i
      style={{
        display: 'inline-block',
        width: '0.27em',
        height: '0.27em',
        marginLeft: '0.1em',
        borderRadius: '50%',
        background: point,
      }}
    />
  </span>
);

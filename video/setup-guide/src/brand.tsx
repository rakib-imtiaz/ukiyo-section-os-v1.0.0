// Manasites brand for the video. Same geometry and colours as src/brand/Logo.tsx (BrandMark) and
// src/matchmark.css (--mm-*): the "m." mark and the "manasites." wordmark in Sora.
import React from 'react';
import {continueRender, delayRender, staticFile} from 'remotion';

export const MM = {
  blue: '#4055E8',
  yellow: '#D9F05B',
  ink: '#191B24',
  porcelain: '#F5F4EF',
  white: '#FFFFFF',
  grey: '#D9DCE3',
  lineStrong: '#C5C9D2',
  slate: '#747B89',
  muted: '#5C6270',
  green: '#1E7A4F',
  greenBg: '#E3F2EA',
};

export const SORA = "'Sora','Segoe UI',system-ui,sans-serif";

// Load Sora (bundled in public/fonts) before any frame renders. A slow load never blocks the render:
// after 20 s it gives up and the text falls back to Segoe UI.
if (typeof document !== 'undefined') {
  const handle = delayRender('Loading Sora', {timeoutInMilliseconds: 60000, retries: 2});
  const face = new FontFace('Sora', `url(${staticFile('fonts/sora-latin.woff2')}) format('woff2')`, {
    weight: '100 800',
  });
  const done = () => continueRender(handle);
  const giveUp = new Promise<void>((resolve) => setTimeout(resolve, 20000));
  Promise.race([
    face.load().then((loaded) => {
      (document.fonts as unknown as {add: (font: FontFace) => void}).add(loaded);
    }),
    giveUp,
  ])
    .catch(() => undefined)
    .then(done);
}

const M_PATH =
  'M2 46V2H19A17 17 0 0 1 30 6.04A17 17 0 0 1 58 19V46H46V19A5 5 0 0 0 36 19V46H24V19A5 5 0 0 0 14 19V46Z';

/** The "m." icon: m in `color`, the point in Signal Yellow (for dark surfaces). */
export const BrandMark: React.FC<{size?: number; color?: string}> = ({size = 78, color = MM.porcelain}) => (
  <svg width={size} height={Math.round((size * 48) / 78)} viewBox="0 0 78 48">
    <path d={M_PATH} fill={color} />
    <circle cx="70" cy="40" r="6" fill={MM.yellow} />
  </svg>
);

/** The word "manasites." with the round point (yellow on dark, ink on light). */
export const Wordmark: React.FC<{size?: number; color?: string; point?: string}> = ({
  size = 28,
  color = MM.porcelain,
  point = MM.yellow,
}) => (
  <span
    style={{
      fontFamily: SORA,
      fontWeight: 600,
      fontSize: Math.round(size * 0.92),
      letterSpacing: '-0.035em',
      color,
      lineHeight: 1,
      display: 'inline-flex',
      alignItems: 'baseline',
    }}
  >
    manasites
    <i
      style={{
        display: 'inline-block',
        width: '0.27em',
        height: '0.27em',
        marginLeft: '0.12em',
        borderRadius: '50%',
        background: point,
      }}
    />
  </span>
);

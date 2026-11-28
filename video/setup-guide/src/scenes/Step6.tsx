import React from 'react';
import {
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {C, FAKE_CLIENT_ID, FAKE_SECRET, FONT, MONO} from '../theme';
import {
  Browser,
  Caption,
  Check,
  Cursor,
  DashShell,
  FadeIn,
  Panel,
  SideItem,
  StepHeader,
} from '../ui';
import {MM, SORA, Wordmark} from '../brand';

// Centre of the "Test & connect" button (measured from a rendered still).
const BTN = {x: 961, y: 726};

// ---------------------------------------------------------------------------
// Phase A — Dev Dashboard Settings tab (dark)
// ---------------------------------------------------------------------------
const CredRow: React.FC<{
  label: string;
  value: string;
  masked?: boolean;
  revealAt?: number;
  copiedAt?: number;
  eye?: boolean;
}> = ({label, value, masked, revealAt = 0, copiedAt, eye}) => {
  const frame = useCurrentFrame();
  const revealed = !masked || frame >= revealAt;
  const copied = copiedAt !== undefined && frame >= copiedAt;
  return (
    <div style={{marginTop: 22}}>
      <div style={{fontSize: 15, fontWeight: 650, color: C.dim}}>{label}</div>
      <div
        style={{
          marginTop: 10,
          height: 50,
          borderRadius: 10,
          background: C.panel,
          border: `1px solid ${C.border}`,
          display: 'flex',
          alignItems: 'center',
          padding: '0 16px',
          gap: 14,
        }}
      >
        <span
          style={{
            flex: 1,
            fontFamily: MONO,
            fontSize: 16.5,
            color: revealed ? C.text : C.faint,
            letterSpacing: revealed ? 0.5 : 3,
          }}
        >
          {revealed ? value : '••••••••••••••••••••••••••••••••'}
        </span>
        {eye ? (
          <svg width="20" height="20" viewBox="0 0 24 24">
            <path
              d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"
              fill="none"
              stroke={revealed ? C.green : C.dim}
              strokeWidth="2"
            />
            <circle
              cx="12"
              cy="12"
              r="3"
              fill="none"
              stroke={revealed ? C.green : C.dim}
              strokeWidth="2"
            />
          </svg>
        ) : null}
        <div style={{position: 'relative'}}>
          <svg width="18" height="18" viewBox="0 0 24 24">
            <rect x="8" y="8" width="12" height="12" rx="2" fill="none" stroke={C.dim} strokeWidth="2" />
            <path d="M5 15V5a1 1 0 0 1 1-1h10" fill="none" stroke={C.dim} strokeWidth="2" />
          </svg>
          {copied ? (
            <div
              style={{
                position: 'absolute',
                right: -8,
                top: -34,
                background: '#12261a',
                border: `1px solid ${C.success}`,
                color: C.success,
                borderRadius: 7,
                padding: '3px 10px',
                fontSize: 12.5,
                fontWeight: 700,
                fontFamily: FONT,
              }}
            >
              Copied
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

const SettingsPhase: React.FC = () => (
  <>
    <Browser url="dev.shopify.com/dashboard/apps/manasites/settings">
      <DashShell
        sidebar={
          <>
            <SideItem label="Manasites" boxed icon="grid" />
            <SideItem label="Monitoring" />
            <SideItem label="Logs" />
            <SideItem label="Versions" />
            <SideItem label="Settings" active />
          </>
        }
      >
        <div style={{padding: '24px 40px', fontFamily: FONT}}>
          <div style={{fontSize: 24, fontWeight: 750, color: C.text}}>Settings</div>
          <div
            style={{
              marginTop: 18,
              borderRadius: 12,
              border: `1px solid ${C.border}`,
              background: C.surface,
              padding: '20px 26px 28px',
            }}
          >
            <div style={{fontSize: 17, fontWeight: 750, color: C.text}}>
              Client credentials
            </div>
            <div style={{marginTop: 6, fontSize: 14, color: C.faint}}>
              Use these to connect your app to this store.
            </div>
            <CredRow label="Client ID" value={FAKE_CLIENT_ID} copiedAt={165} />
            <CredRow
              label="Client secret"
              value={FAKE_SECRET}
              masked
              revealAt={98}
              eye
              copiedAt={999999}
            />
          </div>
        </div>
      </DashShell>
    </Browser>
    <Cursor
      path={[
        {f: 30, x: 1350, y: 960},
        {f: 85, x: 1722, y: 546},
        {f: 140, x: 1758, y: 444},
      ]}
      clicks={[98, 165]}
    />
    <Caption text="Settings → copy the Client ID and Client secret" from={16} />
  </>
);

// ---------------------------------------------------------------------------
// Phase B — paste the keys into Manasites. One neutral card that fits both versions (web app and
// desktop app): styled like the web app's Stores page, step 2 "Paste the two keys" and step 3 "Connect".
// Colours and the wordmark come from ../brand (same as src/matchmark.css).
// ---------------------------------------------------------------------------
const WIN = {left: 540, top: 120, width: 1310, height: 800, bar: 66};
const CARD = {width: 780, pad: 34};
const CARD_LEFT = WIN.left + (WIN.width - CARD.width) / 2; // 805

const Paste: React.FC<{value: string; at: number; secret?: boolean}> = ({value, at, secret}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const s = spring({frame: frame - at, fps, config: {damping: 16, stiffness: 220, mass: 0.6}});
  const flash = interpolate(frame, [at, at + 20], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  if (frame < at) return null;
  return (
    <span
      style={{
        display: 'inline-block',
        fontFamily: MONO,
        fontSize: 16,
        color: MM.ink,
        letterSpacing: secret ? 2 : 0.3,
        transform: `scale(${0.96 + 0.04 * Math.min(s, 1)})`,
        transformOrigin: 'left center',
        background: `rgba(64,85,232,${0.16 * flash})`,
        borderRadius: 4,
        padding: '1px 4px',
      }}
    >
      {secret ? '•'.repeat(value.length) : value}
    </span>
  );
};

const KeyIcon: React.FC = () => (
  <svg width="17" height="17" viewBox="0 0 24 24">
    <circle cx="8" cy="15" r="4.5" fill="none" stroke={MM.slate} strokeWidth="2" />
    <path d="M11.2 11.8L20 3M16.5 6.5l2.5 2.5M14.5 8.5l2 2" fill="none" stroke={MM.slate} strokeWidth="2" strokeLinecap="round" />
  </svg>
);
const ShieldIcon: React.FC = () => (
  <svg width="17" height="17" viewBox="0 0 24 24">
    <path d="M12 3l8 3v6c0 4.6-3.4 8.2-8 9-4.6-.8-8-4.4-8-9V6z" fill="none" stroke={MM.slate} strokeWidth="2" strokeLinejoin="round" />
    <path d="M8.5 12l2.5 2.5 4.5-5" fill="none" stroke={MM.slate} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const Num: React.FC<{n: number}> = ({n}) => (
  <div
    style={{
      width: 32,
      height: 32,
      borderRadius: 16,
      flex: 'none',
      background: MM.blue,
      color: MM.white,
      fontSize: 15,
      fontWeight: 700,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    {n}
  </div>
);

const KeyField: React.FC<{
  label: string;
  icon: React.ReactNode;
  value: string;
  at: number;
  secret?: boolean;
  placeholder: string;
}> = ({label, icon, value, at, secret, placeholder}) => {
  const frame = useCurrentFrame();
  const filled = frame >= at;
  return (
    <div style={{marginTop: 16}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 8, fontSize: 14.5, fontWeight: 650, color: MM.ink}}>
        {icon}
        {label}
      </div>
      <div
        style={{
          marginTop: 8,
          height: 46,
          borderRadius: 10,
          border: `1.5px solid ${filled ? MM.blue : MM.lineStrong}`,
          boxShadow: filled ? '0 0 0 4px rgba(64,85,232,0.12)' : 'none',
          background: MM.white,
          display: 'flex',
          alignItems: 'center',
          padding: '0 12px',
        }}
      >
        {filled ? (
          <Paste value={value} at={at} secret={secret} />
        ) : (
          <span style={{fontFamily: MONO, fontSize: 15, color: '#A3A9B6'}}>{placeholder}</span>
        )}
      </div>
    </div>
  );
};

const ManasitesPhase: React.FC = () => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [0, 14], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const testing = frame >= 100 && frame < 135;
  const connected = frame >= 135;
  const spinner = ((frame * 18) % 360).toFixed(0);
  const press =
    frame >= 95 && frame <= 103 ? 1 - 0.06 * Math.sin(((frame - 95) / 8) * Math.PI) : 1;
  return (
    <div style={{opacity: o, fontFamily: FONT}}>
      {/* App window (light, Manasites colours) */}
      <div
        style={{
          position: 'absolute',
          left: WIN.left,
          top: WIN.top,
          width: WIN.width,
          height: WIN.height,
          borderRadius: 16,
          background: MM.porcelain,
          border: `1px solid ${MM.grey}`,
          boxShadow: '0 34px 90px rgba(0,0,0,0.55)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            height: WIN.bar,
            borderBottom: `1px solid ${MM.grey}`,
            background: MM.white,
            display: 'flex',
            alignItems: 'center',
            padding: '0 30px',
          }}
        >
          <Wordmark size={26} color={MM.ink} point={MM.ink} />
          <span style={{marginLeft: 'auto', fontSize: 15, fontWeight: 600, color: MM.muted}}>
            Stores
          </span>
        </div>
        {/* Card */}
        <div
          style={{
            position: 'absolute',
            left: CARD_LEFT - WIN.left,
            top: WIN.bar + 30,
            width: CARD.width,
            borderRadius: 14,
            background: MM.white,
            border: `1px solid ${MM.grey}`,
            boxShadow: '0 10px 30px -16px rgba(25,27,36,.35), 0 1px 2px rgba(25,27,36,.06)',
            padding: `28px ${CARD.pad}px 30px`,
          }}
        >
          <div style={{fontFamily: SORA, fontSize: 25, fontWeight: 600, color: MM.ink, letterSpacing: -0.4}}>
            Connect your store
          </div>
          <div style={{marginTop: 8, fontSize: 15, fontWeight: 500, color: MM.muted, lineHeight: 1.5}}>
            Manasites builds your new theme in your store as a draft. Your current theme
            stays live until you publish the new one.
          </div>
          {/* Step 2 */}
          <div style={{marginTop: 26, display: 'flex', gap: 16}}>
            <Num n={2} />
            <div style={{flex: 1}}>
              <div style={{fontSize: 18, fontWeight: 700, color: MM.ink, lineHeight: '32px'}}>
                Paste the two keys
              </div>
              <div style={{fontSize: 14.5, fontWeight: 500, color: MM.muted}}>
                In Shopify, open the app&apos;s Settings page. Copy the Client ID and the Client secret.
              </div>
              <KeyField label="Client ID" icon={<KeyIcon />} value={FAKE_CLIENT_ID} at={35} placeholder="186c0a1b…" />
              <KeyField label="Client Secret" icon={<ShieldIcon />} value={FAKE_SECRET} at={58} secret placeholder="shpss_…" />
              <div style={{marginTop: 8, fontSize: 13, fontWeight: 500, color: MM.muted}}>
                Stored encrypted. Manasites never shows it again — not even to you.
              </div>
            </div>
          </div>
          {/* Step 3 */}
          <div style={{marginTop: 26, display: 'flex', gap: 16}}>
            <Num n={3} />
            <div style={{flex: 1}}>
              <div style={{fontSize: 18, fontWeight: 700, color: MM.ink, lineHeight: '32px'}}>
                Connect
              </div>
              <div style={{fontSize: 14.5, fontWeight: 500, color: MM.muted}}>
                Manasites tests the keys with Shopify, then saves them.
              </div>
              <div style={{marginTop: 14, display: 'flex', alignItems: 'center', gap: 14}}>
                <div
                  style={{
                    flex: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 9,
                    height: 42,
                    padding: '0 20px',
                    borderRadius: 9,
                    background: MM.blue,
                    color: MM.white,
                    fontSize: 15,
                    fontWeight: 650,
                    transform: `scale(${press})`,
                  }}
                >
                  {testing ? (
                    <svg width="15" height="15" viewBox="0 0 24 24" style={{transform: `rotate(${spinner}deg)`}}>
                      <path d="M12 3a9 9 0 1 1-9 9" fill="none" stroke={MM.white} strokeWidth="3" strokeLinecap="round" />
                    </svg>
                  ) : null}
                  {testing ? 'Testing with Shopify…' : 'Test & connect'}
                </div>
                {connected ? (
                  <FadeIn
                    from={135}
                    style={{
                      flex: 1,
                      borderRadius: 10,
                      background: MM.greenBg,
                      border: '1.5px solid rgba(30,122,79,0.35)',
                      padding: '10px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 9,
                      fontSize: 13.5,
                      fontWeight: 650,
                      color: MM.green,
                    }}
                  >
                    <Check size={16} color={MM.green} />
                    Connected — Manasites can build themes in this store.
                  </FadeIn>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
      <Cursor
        path={[
          {f: 20, x: 1550, y: 950},
          {f: 80, x: BTN.x, y: BTN.y},
          {f: 92, x: BTN.x + 2, y: BTN.y - 2},
        ]}
        clicks={[95]}
      />
      <Caption text="Paste the Client ID and Client secret into Manasites" from={12} />
    </div>
  );
};

export const Step6: React.FC<{duration: number}> = ({duration}) => {
  return (
    <Panel duration={duration}>
      <StepHeader
        n={9}
        title="Copy the credentials"
        sub="Copy the Client ID and Client secret, then paste them into Manasites."
      />
      <Sequence durationInFrames={195}>
        <SettingsPhase />
      </Sequence>
      <Sequence from={195}>
        <ManasitesPhase />
      </Sequence>
    </Panel>
  );
};

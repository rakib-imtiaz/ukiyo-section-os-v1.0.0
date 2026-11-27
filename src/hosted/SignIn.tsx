// Hosted sign-in: email → 6-digit code → in. The account lives in ThemeBot Cloud; a new email gets
// an account at its first sign-in. Same look as the desktop's start screen (the .ob-* styles).
import { useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { AlertCircle, ArrowLeft, Info, Loader, Lock, Mail, RefreshCw, Sparkles } from 'lucide-react';
import { HostedError, hostedApi } from './api';
import { BrandAside, FormBrand } from '../brand/Logo';
import { motionOff } from '../motion';

const EMAIL_KEY = 'themebot-hosted-email';

/** Change the step with a short crossfade of the form side (View Transitions; matchmark.css). Browsers
 *  without it, and reduced motion, just change it. */
function crossfade(update: () => void) {
  const doc = document as Document & { startViewTransition?: (callback: () => void) => unknown };
  if (typeof doc.startViewTransition !== 'function' || motionOff()) { update(); return; }
  try { doc.startViewTransition(() => flushSync(update)); } catch { update(); }
}

/** The server's words, except when the account service is down (that text still names the old brand). */
const problem = (caught: unknown, fallback: string) => {
  if (caught instanceof HostedError && (caught.code === 'OFFLINE' || caught.code === 'NOT_CONFIGURED')) return 'Manasites can’t reach its account service right now. Try again in a moment.';
  return caught instanceof Error ? caught.message : fallback;
};

export function HostedSignIn({ demo, notice, onSignedIn }: { demo: boolean; notice?: string | null; onSignedIn: () => void }) {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState(() => { try { return localStorage.getItem(EMAIL_KEY) ?? ''; } catch { return ''; } });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(notice ?? '');
  const [sentTo, setSentTo] = useState('');
  // After the first step change the entrance animation is not replayed; the steps crossfade instead.
  const [swapped, setSwapped] = useState(false);
  const go = (next: 'email' | 'code', extra?: () => void) => crossfade(() => { extra?.(); setSwapped(true); setStep(next); });
  const theme = document.documentElement.getAttribute('data-app-theme') === 'dark' ? 'dark' : 'light';

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) { setError('Enter your email address.'); return; }
    setBusy(true); setError('');
    try {
      await hostedApi.startSignIn(address);
      try { localStorage.setItem(EMAIL_KEY, address); } catch { /* remembered for this visit only */ }
      go('code', () => { setSentTo(address); setCode(''); });
    } catch (caught) { setError(problem(caught, 'Could not send the code.')); }
    finally { setBusy(false); }
  };

  const verify = async (event?: FormEvent) => {
    event?.preventDefault();
    const digits = code.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(digits)) { setError('The code is the 6 digits from the email.'); return; }
    setBusy(true); setError('');
    try { await hostedApi.verifySignIn(sentTo, digits); onSignedIn(); }
    catch (caught) { setError(problem(caught, 'Could not sign in.')); }
    finally { setBusy(false); }
  };

  return (
    <div className="ob-root factory-root" data-theme={theme} data-swapped={swapped ? '' : undefined}>
      <div className="ob-shell">
        <BrandAside title="Your website, as a Shopify theme." line="Sign in, connect your store, and Manasites builds it." />
        <div className="ob-main">
          <FormBrand />

          {step === 'email' ? (
            <form key="email" className="ob-panel" onSubmit={(event) => void send(event)} aria-label="Sign in">
              <h2>Sign in to Manasites</h2>
              <p>Enter your email and we’ll send you a 6-digit code. New here? The same code creates your account.</p>
              <label className="ob-field"><span>Email</span>
                <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" autoComplete="email" autoFocus />
              </label>
              <button type="submit" className="ob-btn ob-btn--accent ob-btn--lg" disabled={busy}>{busy ? <Loader className="spin" size={16} /> : <Mail size={16} />} Email me a code</button>
            </form>
          ) : (
            <form key="code" className="ob-panel" onSubmit={(event) => void verify(event)} aria-label="Enter your code">
              <h2>Check your email</h2>
              <p>We sent a 6-digit code to <b>{sentTo}</b>. It works for 10 minutes.</p>
              <label className="ob-field"><span>Code</span>
                <input value={code} onChange={(event) => setCode(event.target.value.replace(/[^\d\s]/g, '').slice(0, 7))} placeholder="123456" inputMode="numeric" autoComplete="one-time-code" autoFocus aria-label="6-digit code" />
              </label>
              <button type="submit" className="ob-btn ob-btn--accent ob-btn--lg" disabled={busy}>{busy ? <Loader className="spin" size={16} /> : <Lock size={16} />} Sign in</button>
              <div className="ob-row">
                <button type="button" className="ob-btn ob-btn--ghost" onClick={() => go('email', () => setError(''))} disabled={busy}><ArrowLeft size={15} /> Different email</button>
                <button type="button" className="ob-btn ob-btn--ghost" onClick={() => void send()} disabled={busy}><RefreshCw size={14} /> Send a new code</button>
              </div>
            </form>
          )}

          {demo && <div className="ob-hint"><span><Info size={15} /> Local demo: no email is sent — the code is printed in the terminal running <code>npm run hosted:dev</code>.</span></div>}
          {error && <div className="ob-error" role="alert"><AlertCircle size={14} /> {error}</div>}
          <div className="ob-foot"><Lock size={13} /> Your store keys are stored encrypted and never shown again.</div>
        </div>
      </div>
    </div>
  );
}

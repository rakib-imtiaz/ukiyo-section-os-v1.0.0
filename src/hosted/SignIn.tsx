// Hosted sign-in: email → 6-digit code → in. The account lives in ThemeBot Cloud; a new email gets
// an account at its first sign-in. Same look as the desktop's start screen (the .ob-* styles).
// An invite code (from the owner's Admin console) is optional: "Have an invite code?" opens a field,
// filled in from a #signin?code=MS-… link, checked as it is typed and sent with both steps.
import { useEffect, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Info, Loader, Lock, Mail, RefreshCw, Ticket, XCircle } from 'lucide-react';
import { HostedError, hostedApi, type InviteCheck } from './api';
import { inviteCheckText, inviteCodeComplete, inviteCodeFromHash, tidyInviteCode } from './invite';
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

  // The invite code: from the link, or typed after "Have an invite code?".
  const [invite, setInvite] = useState(() => inviteCodeFromHash(window.location.hash) ?? '');
  const [inviteOpen, setInviteOpen] = useState(() => Boolean(invite));
  const [check, setCheck] = useState<{ code: string; result: InviteCheck | null } | null>(null);
  useEffect(() => {
    if (!inviteOpen || !inviteCodeComplete(invite)) { setCheck(null); return undefined; }
    const code = tidyInviteCode(invite);
    let live = true;
    setCheck({ code, result: null });
    const timer = window.setTimeout(() => {
      hostedApi.checkInvite(code).then((result) => { if (live) setCheck({ code, result }); }).catch(() => { if (live) setCheck(null); });
    }, 350);
    return () => { live = false; window.clearTimeout(timer); };
  }, [invite, inviteOpen]);
  const checked = check?.result ? inviteCheckText(check.result) : null;
  // A code the check refused isn't sent (signing in still works); one that couldn't be checked is.
  const refused = check?.result && !check.result.ok && check.result.reason !== 'rate_limited';
  const inviteToSend = inviteOpen && invite.trim() && !refused ? tidyInviteCode(invite) : null;

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) { setError('Enter your email address.'); return; }
    setBusy(true); setError('');
    try {
      await hostedApi.startSignIn(address, inviteToSend);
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
    try {
      await hostedApi.verifySignIn(sentTo, digits, inviteToSend);
      // The invite link has done its job: the address shows the app's first page, not the code.
      if (/^#\/?signin/i.test(window.location.hash)) window.history.replaceState(null, '', '#builds');
      onSignedIn();
    }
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
              {inviteOpen ? (
                <div className="ob-invite">
                  <label className="ob-field"><span>Invite code</span>
                    <input value={invite} onChange={(event) => setInvite(event.target.value.toUpperCase())} onBlur={() => setInvite((value) => (value.trim() ? tidyInviteCode(value) : value))}
                      placeholder="MS-XXXX-XXXX" autoComplete="off" spellCheck={false} maxLength={32} aria-describedby="ob-invite-state" className="ob-invite__input" />
                  </label>
                  <p id="ob-invite-state" className="ob-invite__state" data-state={checked ? (checked.ok ? 'ok' : 'bad') : 'idle'} aria-live="polite">
                    {check && !check.result ? <><Loader className="spin" size={13} /> Checking the code…</>
                      : checked ? (checked.ok ? <><CheckCircle2 size={14} /> Valid: {checked.text}. It applies when you sign in.</> : <><XCircle size={14} /> {checked.text}</>)
                      : invite.trim() ? 'Codes look like MS-XXXX-XXXX.' : 'Paste the code from your invite.'}
                  </p>
                </div>
              ) : (
                <button type="button" className="ob-linkbtn" onClick={() => setInviteOpen(true)}><Ticket size={14} /> Have an invite code?</button>
              )}
              <button type="submit" className="ob-btn ob-btn--accent ob-btn--lg" disabled={busy}>{busy ? <Loader className="spin" size={16} /> : <Mail size={16} />} Email me a code</button>
            </form>
          ) : (
            <form key="code" className="ob-panel" onSubmit={(event) => void verify(event)} aria-label="Enter your code">
              <h2>Check your email</h2>
              <p>We sent a 6-digit code to <b>{sentTo}</b>. It works for 10 minutes.{inviteToSend ? <> Your invite code <b className="mm-mono">{inviteToSend}</b> applies when you sign in.</> : null}</p>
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

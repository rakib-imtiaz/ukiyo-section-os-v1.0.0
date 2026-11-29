// Hosted sign-in: email → 6-digit code → in. The account lives in Manasites Cloud. Two paths on one
// page: "Sign in" and "Create an account" (signup.ts). "Create an account" shows what the sign-up mode
// allows (open: the starting credit; invite: an invite code is needed; closed: ask for an invite),
// asked from the server (GET /api/hosted/signup-info), never hard-coded. Direct links:
// /?signup=1 and #signup open "Create an account".
// An invite code (from the owner's Admin console) is optional on "Sign in": "Have an invite code?"
// opens a field, filled in from a #signin?code=MS-… link, checked as it is typed and sent with both steps.
// "Continue with Google" shows only when the server has its Google keys (google.ts).
// Same look as the desktop's start screen (the .ob-* styles).
import { useEffect, useState, type FormEvent, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { AlertCircle, CheckCircle2, Info, Loader, Lock, Mail, RefreshCw, Ticket, UserPlus, XCircle } from 'lucide-react';
import { HostedError, hostedApi, type InviteCheck, type SignupInfo } from './api';
import { suggestEmail } from './emailTypo';
import { inviteCheckText, inviteCodeComplete, inviteCodeFromHash, tidyInviteCode } from './invite';
import { googleFailureFromHash, googleFailureIsSignup, googleFailureText, googleStartUrl, signupCopy, wantsSignup, type SignInPath } from './signup';
import { BrandAside, FormBrand } from '../brand/Logo';
import { motionOff } from '../motion';
import './signup.css';

const EMAIL_KEY = 'manasites-hosted-email';
/** The "Keep me signed in on this device" box: on by default; the last choice on this browser is kept. */
const REMEMBER_KEY = 'manasites-hosted-remember';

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

/** Google's "G" (its sign-in button guidelines ask for it). */
function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden className="su-google__mark">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export function HostedSignIn({ demo, notice, onSignedIn }: { demo: boolean; notice?: string | null; onSignedIn: () => void }) {
  // Google came back without signing in: say why (and show "Create an account" when it was about signing up).
  const [googleFailure] = useState(() => googleFailureFromHash(window.location.hash));
  const [path, setPath] = useState<SignInPath>(() => (wantsSignup(window.location.search, window.location.hash) || (googleFailure && googleFailureIsSignup(googleFailure)) ? 'signup' : 'signin'));
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState(() => { try { return localStorage.getItem(EMAIL_KEY) ?? ''; } catch { return ''; } });
  const [code, setCode] = useState('');
  // A likely slip in the address ("gmai.com"): a one-tap fix under the field. Never blocks sending.
  const typo = suggestEmail(email);
  // The Cloud's "can't send email to this domain", shown under the field while that address is in it.
  const [domainError, setDomainError] = useState<{ email: string; message: string } | null>(null);
  const domainProblem = domainError && domainError.email === email.trim() ? domainError.message : null;
  const [remember, setRemember] = useState(() => { try { return localStorage.getItem(REMEMBER_KEY) !== '0'; } catch { return true; } });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(notice ?? (googleFailure ? googleFailureText(googleFailure) : ''));
  const [sentTo, setSentTo] = useState('');
  const sentTypo = suggestEmail(sentTo);
  // After the first step change the entrance animation is not replayed; the steps crossfade instead.
  const [swapped, setSwapped] = useState(false);
  const go = (next: 'email' | 'code', extra?: () => void) => crossfade(() => { extra?.(); setSwapped(true); setStep(next); });
  const theme = document.documentElement.getAttribute('data-app-theme') === 'dark' ? 'dark' : 'light';

  // The sign-up mode and the starting credit, from the server.
  const [info, setInfo] = useState<SignupInfo | null>(null);
  useEffect(() => {
    let live = true;
    hostedApi.signupInfo().then((answer) => { if (live) setInfo(answer); }).catch(() => { /* neutral copy */ });
    return () => { live = false; };
  }, []);
  const signingUp = path === 'signup';
  const closed = signingUp && info?.mode === 'closed';
  const inviteRequired = signingUp && info?.mode === 'invite';

  // The invite code: from the link, or typed after "Have an invite code?" (always shown when sign-up needs one).
  const [invite, setInvite] = useState(() => inviteCodeFromHash(window.location.hash) ?? '');
  const [inviteAsked, setInviteAsked] = useState(() => Boolean(invite));
  const inviteOpen = inviteAsked || inviteRequired;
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

  const switchPath = (next: SignInPath) => crossfade(() => {
    setSwapped(true); setPath(next); setError('');
    // The address says which path is open (and drops ?signup=1 when going back to Sign in).
    try { window.history.replaceState(null, '', `${window.location.pathname}${next === 'signup' ? '#signup' : '#signin'}`); } catch { /* fine */ }
  });

  /** to: send to this address instead of the field's (the "Did you mean …?" fix on the code step). */
  const send = async (event?: FormEvent, to?: string) => {
    event?.preventDefault();
    const address = (to ?? email).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) { setError('Enter your email address.'); return; }
    if (inviteRequired && !inviteToSend) { setError(invite.trim() ? 'That invite code can’t be used. Check it, or ask for a new one.' : 'Enter your invite code.'); return; }
    setBusy(true); setError('');
    try {
      await hostedApi.startSignIn(address, inviteToSend);
      try { localStorage.setItem(EMAIL_KEY, address); } catch { /* remembered for this visit only */ }
      if (to) setEmail(address);
      go('code', () => { setSentTo(address); setCode(''); });
    } catch (caught) {
      // "We can't send email to @gmai.com" (the Cloud's domain check) goes under the field, next to the fix.
      if (caught instanceof HostedError && caught.code === 'BAD_EMAIL_DOMAIN') { if (to) go('email', () => setEmail(address)); setDomainError({ email: address, message: caught.message }); }
      else setError(problem(caught, 'Could not send the code.'));
    }
    finally { setBusy(false); }
  };

  const verify = async (event?: FormEvent) => {
    event?.preventDefault();
    const digits = code.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(digits)) { setError('The code is the 6 digits from the email.'); return; }
    setBusy(true); setError('');
    try {
      try { localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0'); } catch { /* this visit only */ }
      await hostedApi.verifySignIn(sentTo, digits, inviteToSend, remember);
      // The sign-in / sign-up link has done its job: the address shows the app's first page.
      if (/^#\/?sign(?:in|up)/i.test(window.location.hash) || window.location.search) window.history.replaceState(null, '', `${window.location.pathname}#builds`);
      onSignedIn();
    }
    catch (caught) { setError(problem(caught, 'Could not sign in.')); }
    finally { setBusy(false); }
  };

  // In invite mode Google needs the code first (the server carries it through Google and back).
  const startGoogle = (event: MouseEvent<HTMLAnchorElement>) => {
    if (inviteRequired && !inviteToSend) { event.preventDefault(); setError('Enter your invite code first, then continue with Google.'); }
  };
  const copy = signupCopy(info);

  const inviteField = (
    <div className="ob-invite">
      <label className="ob-field"><span>Invite code</span>
        <input value={invite} onChange={(event) => setInvite(event.target.value.toUpperCase())} onBlur={() => setInvite((value) => (value.trim() ? tidyInviteCode(value) : value))}
          placeholder="MS-XXXX-XXXX" autoComplete="off" spellCheck={false} maxLength={32} aria-describedby="ob-invite-state" className="ob-invite__input" required={inviteRequired} />
      </label>
      <p id="ob-invite-state" className="ob-invite__state" data-state={checked ? (checked.ok ? 'ok' : 'bad') : 'idle'} aria-live="polite">
        {check && !check.result ? <><Loader className="spin" size={13} /> Checking the code…</>
          : checked ? (checked.ok ? <><CheckCircle2 size={14} /> Valid: {checked.text}. It applies when you sign in.</> : <><XCircle size={14} /> {checked.text}</>)
          : invite.trim() ? 'Codes look like MS-XXXX-XXXX.' : 'Paste the code from your invite.'}
      </p>
    </div>
  );

  return (
    <div className="ob-root factory-root" data-theme={theme} data-swapped={swapped ? '' : undefined}>
      <div className="ob-shell">
        <BrandAside title="Your website, as a Shopify theme." line="Sign in, give Manasites your website, and download the theme. Or connect your store and Manasites builds it there." />
        <div className="ob-main">
          <FormBrand />

          {step === 'email' && (
            <div className="su-tabs" role="tablist" aria-label="Sign in or create an account">
              <button type="button" role="tab" id="su-tab-signin" aria-selected={!signingUp} aria-controls="su-panel" className="su-tab" onClick={() => { if (signingUp) switchPath('signin'); }}>Sign in</button>
              <button type="button" role="tab" id="su-tab-signup" aria-selected={signingUp} aria-controls="su-panel" className="su-tab" onClick={() => { if (!signingUp) switchPath('signup'); }}>Create account</button>
            </div>
          )}

          {step === 'email' && closed ? (
            <div key="closed" id="su-panel" role="tabpanel" aria-labelledby="su-tab-signup" className="ob-panel">
              <h2>{copy.title}</h2>
              <p>{copy.line}</p>
              {info?.supportEmail && <p className="su-ask">Ask for an invite: <a href={`mailto:${info.supportEmail}?subject=${encodeURIComponent('Manasites invite')}`}>{info.supportEmail}</a></p>}
              <button type="button" className="ob-btn ob-btn--accent ob-btn--lg" onClick={() => switchPath('signin')}><Lock size={16} /> Sign in instead</button>
            </div>
          ) : step === 'email' ? (
            <form key={`email-${path}`} id="su-panel" role="tabpanel" aria-labelledby={signingUp ? 'su-tab-signup' : 'su-tab-signin'} className="ob-panel" onSubmit={(event) => void send(event)}>
              <h2>{signingUp ? copy.title : 'Sign in to Manasites'}</h2>
              <p>{signingUp ? copy.line : 'Enter your email and we’ll send you a 6-digit code.'}</p>
              {info?.google && (
                <>
                  <a className="ob-btn ob-btn--lg su-google" href={googleStartUrl(inviteToSend)} onClick={startGoogle} aria-disabled={inviteRequired && !inviteToSend ? true : undefined}>
                    <GoogleMark /> Continue with Google
                  </a>
                  <div className="su-or" role="separator"><span>or use your email</span></div>
                </>
              )}
              <label className="ob-field"><span>Email</span>
                <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" autoComplete="email" autoFocus aria-describedby={typo ? 'su-typo' : undefined} />
              </label>
              {domainProblem && <p className="su-field-error" role="alert">{domainProblem}</p>}
              {typo && <button type="button" id="su-typo" className="su-typo" onClick={() => setEmail(typo)}>Did you mean <b>{typo}</b>?</button>}
              {inviteOpen ? inviteField : (
                <button type="button" className="ob-linkbtn" onClick={() => setInviteAsked(true)}><Ticket size={14} /> Have an invite code?</button>
              )}
              <button type="submit" className="ob-btn ob-btn--accent ob-btn--lg" disabled={busy}>{busy ? <Loader className="spin" size={16} /> : signingUp ? <UserPlus size={16} /> : <Mail size={16} />} {signingUp ? 'Create my account' : 'Email me a code'}</button>
              {signingUp
                ? <p className="su-switch">Already have an account? <button type="button" className="ob-linkbtn su-switch__btn" onClick={() => switchPath('signin')}>Sign in</button></p>
                : <p className="su-switch">New here? <button type="button" className="ob-linkbtn su-switch__btn" onClick={() => switchPath('signup')}>Create an account</button></p>}
            </form>
          ) : (
            <form key="code" className="ob-panel" onSubmit={(event) => void verify(event)} aria-label="Enter your code">
              <h2>Check your email</h2>
              <p>We sent a 6-digit code to <b>{sentTo}</b>. It works for 10 minutes.{inviteToSend ? <> Your invite code <b className="mm-mono">{inviteToSend}</b> applies when you sign in.</> : null}</p>
              <p className="su-wrong">
                <button type="button" className="su-wrong__btn" onClick={() => go('email', () => setError(''))} disabled={busy}>Wrong email? Change it</button>
                {sentTypo && <> · <button type="button" className="su-wrong__btn" onClick={() => void send(undefined, sentTypo)} disabled={busy}>Did you mean <b>{sentTypo}</b>? Send the code there</button></>}
              </p>
              <label className="ob-field"><span>Code</span>
                <input value={code} onChange={(event) => setCode(event.target.value.replace(/[^\d\s]/g, '').slice(0, 7))} placeholder="123456" inputMode="numeric" autoComplete="one-time-code" autoFocus aria-label="6-digit code" />
              </label>
              <label className="su-remember">
                <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
                <span><b>Keep me signed in on this device</b><small>{remember ? 'You stay signed in here for months while you use Manasites.' : 'You are signed out when you close the browser.'} Untick it on a shared computer.</small></span>
              </label>
              <button type="submit" className="ob-btn ob-btn--accent ob-btn--lg" disabled={busy}>{busy ? <Loader className="spin" size={16} /> : <Lock size={16} />} {signingUp ? 'Continue' : 'Sign in'}</button>
              <div className="ob-row su-code-row">
                <button type="button" className="ob-btn ob-btn--ghost" onClick={() => void send()} disabled={busy}><RefreshCw size={14} /> Send a new code</button>
              </div>
            </form>
          )}

          {demo && <div className="ob-hint"><span><Info size={15} /> Local demo: no email is sent — the code is printed in the terminal running <code>npm run hosted:dev</code>.</span></div>}
          {error && <div className="ob-error" role="alert"><AlertCircle size={14} /> {error}</div>}
          <div className="ob-foot"><Lock size={13} /> If you connect a store, its keys are stored encrypted and never shown again.</div>
        </div>
      </div>
    </div>
  );
}

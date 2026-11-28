// The sign-in page's two paths (SignIn.tsx): "Sign in" and "Create an account". Kept apart from the
// page so the words and the link rules can be tested (tests/hosted-ui.test.ts).
//
// Links that open "Create an account" directly: https://app.manasites.com/?signup=1 and …/#signup
// (the landing page links to the first).
import type { SignupInfo } from './api';
import { money } from './mode';

export type SignInPath = 'signin' | 'signup';

/** True when the address asks for "Create an account": ?signup=1 (or ?signup) or #signup. */
export function wantsSignup(search: string, hash: string): boolean {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const flag = params.get('signup');
  if (flag !== null && flag !== '0' && flag.toLowerCase() !== 'false') return true;
  return /^#\/?signup(?:$|[?&/])/i.test(hash);
}

/** Why "Continue with Google" came back without signing in (#signin?google=<reason>), or null. */
export function googleFailureFromHash(hash: string): string | null {
  const match = /^#\/?sign(?:in|up)\?(.*)$/i.exec(hash);
  return match ? new URLSearchParams(match[1]).get('google') : null;
}

const GOOGLE_FAILURES: Record<string, string> = {
  cancelled: 'Google sign-in was cancelled.',
  expired: 'That Google sign-in took too long. Try again.',
  failed: 'Google sign-in didn’t work. Try again, or use your email.',
  invite: 'New accounts need an invite code right now. Enter it under “Create an account”, then continue with Google.',
  invite_invalid: 'That invite code can’t be used. Check it, or ask for a new one.',
  closed: 'Sign-ups are closed right now. Ask for an invite.',
  inactive: 'This Manasites account is not active.',
  unavailable: 'Manasites can’t reach its account service right now. Try again in a moment.',
};
export const googleFailureText = (reason: string) => GOOGLE_FAILURES[reason] ?? GOOGLE_FAILURES.failed;
/** A Google failure that is about signing up shows the "Create an account" path. */
export const googleFailureIsSignup = (reason: string) => reason === 'invite' || reason === 'invite_invalid' || reason === 'closed';

/** The heading and the line under it on "Create an account", for the sign-up mode in force. */
export function signupCopy(info: SignupInfo | null): { title: string; line: string } {
  const credit = info?.creditsUsd && info.creditsUsd > 0 ? money(info.creditsUsd) : null;
  if (info?.mode === 'closed') return { title: 'Sign-ups are closed', line: 'Sign-ups are closed right now. Ask for an invite. Already have an account? Sign in.' };
  if (info?.mode === 'invite') {
    return { title: 'Create your account', line: `New accounts need an invite code right now.${credit ? ` With a valid code you get ${credit} free credit to try a build.` : ''} We’ll email you a 6-digit code to finish.` };
  }
  if (info?.mode === 'open') {
    return { title: 'Create your account', line: `${credit ? `Get ${credit} free credit to try a build. ` : ''}Enter your email and we’ll send you a 6-digit code. No password.` };
  }
  return { title: 'Create your account', line: 'Enter your email and we’ll send you a 6-digit code. The code creates your account.' };
}

/** Where "Continue with Google" starts (a full page load: the server sends the browser on to Google). */
export const googleStartUrl = (invite: string | null) => `/api/hosted/auth/google/start${invite ? `?invite=${encodeURIComponent(invite)}` : ''}`;

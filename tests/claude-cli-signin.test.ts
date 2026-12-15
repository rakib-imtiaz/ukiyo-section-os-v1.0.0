// The CLI sign-in on a Mac (2026-12-15): the app said "You're already signed in to the Claude CLI" on
// every Mac, and a failed "Use my Claude CLI login" showed only "Choose how to connect Claude to this app."
import { describe, expect, it } from 'vitest';
import { cliFailureText, cliSignInState } from '../server/claude-connect';

const noFile = () => false;
const file = () => true;

describe('cliSignInState', () => {
  it('a credentials file counts as found on every system', () => {
    expect(cliSignInState('win32', () => null, file)).toBe('found');
    expect(cliSignInState('darwin', () => false, file)).toBe('found');
    expect(cliSignInState('linux', () => null, file)).toBe('found');
  });

  it('Windows and Linux without the file: none (the Keychain is never asked)', () => {
    let asked = 0;
    const keychain = () => { asked += 1; return true; };
    expect(cliSignInState('win32', keychain, noFile)).toBe('none');
    expect(cliSignInState('linux', keychain, noFile)).toBe('none');
    expect(asked).toBe(0);
  });

  it('a Mac with the Keychain item: found', () => {
    expect(cliSignInState('darwin', () => true, noFile)).toBe('found');
  });

  it('a Mac where the Keychain says no, or cannot tell: maybe (the button stays, the words change)', () => {
    expect(cliSignInState('darwin', () => false, noFile)).toBe('maybe');
    expect(cliSignInState('darwin', () => null, noFile)).toBe('maybe');
  });
});

describe('cliFailureText', () => {
  it("gives the check's own words and the next step", () => {
    const text = cliFailureText('Invalid API key · Please run /login', 'darwin');
    expect(text).toContain('did not work');
    expect(text).toContain('The check said: “Invalid API key · Please run /login”');
    expect(text).toContain('Open Terminal, run "claude" and sign in');
    expect(text).not.toContain('`');
    expect(text).not.toContain('Choose how to connect');
  });

  it('says "a terminal" off the Mac and skips an empty reason', () => {
    const text = cliFailureText('  ', 'win32');
    expect(text).toContain('Open a terminal');
    expect(text).not.toContain('The check said');
  });
});

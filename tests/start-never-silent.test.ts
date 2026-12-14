// Owner 2026-12-15: "i was clicking that damn start building button, it wasn't starting". The form had
// reopened on the review screen after the app restarted, the Client Secret was empty (it is never kept in
// a saved draft), and Start building only opened "Advanced settings". Rule: when something is missing,
// the form takes you there, marks it and says what (like the store password box).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const wizard = readFileSync('src/factory/NewJobWizard.tsx', 'utf8');
const trySubmit = wizard.slice(wizard.indexOf('const trySubmit = () => {'), wizard.indexOf('// The options stay open while something in them needs fixing.'));

describe('Start building never fails silently', () => {
  it('a draft with typed keys reopens on the keys screen, with a note to paste the secret again', () => {
    expect(wizard).toContain("const secretAgain = !download && Boolean(stored?.clientId) && !stored?.savedStoreId && (stored?.step ?? 0) >= 1;");
    expect(wizard).toMatch(/useState\(\(\) => \(download \? 2 : hosted && stored\?\.savedStoreId && stored\.step === 1 \? 0 : secretAgain \? 1 : stored\?\.step \?\? 0\)\)/);
    expect(wizard).toContain("help={secretAgain && !clientSecret ? 'Paste it again: Manasites never keeps the secret in a saved form, so it is empty after the app restarts.' : undefined}");
    // The secret is still never written into the draft.
    const draft = wizard.slice(wizard.indexOf('const draft: WizardDraft = {'), wizard.indexOf('localStorage.setItem(DRAFT_KEY'));
    expect(draft).not.toContain('clientSecret');
    expect(draft).not.toContain('storefrontPassword');
  });

  it('missing keys: goes to the keys screen, shows the boxes, marks them and says why', () => {
    expect(trySubmit).toMatch(/if \(!step2Ready\) \{\s*setAttempted\(true\); keysGuide\.showKeys\(\); setStep\(1\);/);
    expect(trySubmit).toContain("title: 'Paste the Client Secret again'");
    expect(wizard).toContain("window.requestAnimationFrame(() => secretBox.current?.querySelector('input')?.focus())");
  });

  it('store details, website files and build options each get a message too', () => {
    expect(trySubmit).toContain("if (!step1Ready) { setAttempted(true); setStep(0); toast.push({ title: 'Check the store details'");
    expect(trySubmit).toContain("title: 'The website files have a problem'");
    expect(trySubmit).toContain("title: 'Still checking the website files'");
    expect(trySubmit).toContain("title: 'Check the build options'");
  });

  it('no early return without a message or a jump', () => {
    // Every `return` in trySubmit comes after a toast, a jump to a screen, or the rights box mark.
    const returns = trySubmit.split('return;').slice(0, -1);
    expect(returns.length).toBeGreaterThanOrEqual(6);
    for (const before of returns) expect(before.slice(-400)).toMatch(/toast\.push|setStep\(|setRightsAsk\(true\)|setBudgetOpen\(true\)/);
  });

  it('the rights box: Start stays pressable and points at the box instead of being greyed out', () => {
    expect(wizard).toContain('<Button size="lg" className="bd-go" {...startClick} disabled={busy}>');
    expect(wizard).not.toContain("disabled={busy || !rightsOk}");
    expect(wizard).toContain('{rightsAsk && !rightsOk && <p id="rv-rights-ask" className="rv-rights__ask" role="alert">Tick this box to start the build.</p>}');
    expect(readFileSync('src/factory/review-step.css', 'utf8')).toContain('.rv-rights.is-ask {');
  });
});

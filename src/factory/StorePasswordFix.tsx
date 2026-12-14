// A build whose check saw only the store's password page (server: needsStorePassword in
// server/factory/customer-text.ts). The customer types the store password here; it is saved on the
// build and its saved store (POST /jobs/:id/storefront-password), then the check runs again (free).
import { useState, type FormEvent } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';

/** Shown when a build step (not only the check) stopped at the store's password page. Desktop only: the
 *  web version gets the same words from the server (customer-text.ts STORE_PASSWORD_RESUME_TEXT). */
export const STORE_PASSWORD_RESUME_TEXT = 'The build could not open your store: it asks visitors for a password. Enter the store password below, then press Save and resume. Everything built so far is kept.';

/** onSave answers with a problem to show under the field (the password stays typed), or nothing. */
export function StorePasswordFix({ busy, onSave, actionLabel = 'Save and run check' }: { busy: boolean; onSave: (password: string) => Promise<string | null | void>; actionLabel?: string }) {
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  // What went wrong, right here next to the field (owner 2026-12-15: a toast in the corner said
  // "Enter the store password on the build page" while he was on it).
  const [problem, setProblem] = useState<string | null>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const value = password.trim();
    if (!value || saving) return;
    setSaving(true);
    setProblem(null);
    try {
      const answer = await onSave(value);
      if (answer) setProblem(answer); else setPassword('');
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'The password was not saved. Try again.');
    } finally { setSaving(false); }
  };
  return (
    <form className="mt-3 flex flex-col gap-2" onSubmit={(event) => void submit(event)}>
      <label className="text-[13px] font-semibold text-foreground" htmlFor="store-password-fix">Store password</label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id="store-password-fix"
          type="password"
          autoComplete="off"
          maxLength={100}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="h-10 min-w-0 flex-1 basis-56 rounded-lg border border-border bg-background px-3 text-[14px] font-medium text-foreground"
          placeholder="The password visitors type to open your store"
        />
        {/* Never squeezed: on a narrow screen it goes under the field (2026-12-15: at 390 px it showed "and",
            because glass.css gives .jd-btn "flex: 1" on phones; the inline style wins over it). */}
        <button type="submit" className="jd-btn jd-btn--primary whitespace-nowrap" style={{ flex: '0 0 auto' }} disabled={busy || saving || !password.trim()}>
          {saving ? <Loader2 className="animate-spin" /> : <KeyRound />} {actionLabel}
        </button>
      </div>
      {problem && <p role="alert" data-testid="store-password-problem" className="text-[13px] font-semibold leading-5 text-destructive">{problem}</p>}
      <p className="text-[12.5px] font-medium leading-5 text-muted-foreground">
        Find it in Shopify: Online Store → Preferences → Password protection. It is used only to open the store’s pages for the build and its checks.
      </p>
    </form>
  );
}

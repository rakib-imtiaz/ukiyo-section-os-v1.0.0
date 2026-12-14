// A build whose check saw only the store's password page (server: needsStorePassword in
// server/factory/customer-text.ts). The customer types the store password here; it is saved on the
// build and its saved store (POST /jobs/:id/storefront-password), then the check runs again (free).
import { useState, type FormEvent } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';

/** Shown when a build step (not only the check) stopped at the store's password page. Desktop only: the
 *  web version gets the same words from the server (customer-text.ts STORE_PASSWORD_RESUME_TEXT). */
export const STORE_PASSWORD_RESUME_TEXT = 'The build could not open your store: it asks visitors for a password. Enter the store password below, then press Save and resume. Everything built so far is kept.';

export function StorePasswordFix({ busy, onSave, actionLabel = 'Save and run check' }: { busy: boolean; onSave: (password: string) => Promise<void>; actionLabel?: string }) {
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const value = password.trim();
    if (!value || saving) return;
    setSaving(true);
    try { await onSave(value); setPassword(''); } finally { setSaving(false); }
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
        <button type="submit" className="jd-btn jd-btn--primary" disabled={busy || saving || !password.trim()}>
          {saving ? <Loader2 className="animate-spin" /> : <KeyRound />} {actionLabel}
        </button>
      </div>
      <p className="text-[12.5px] font-medium leading-5 text-muted-foreground">
        Find it in Shopify: Online Store → Preferences → Password protection. It is used only to open the store’s pages for the build and its checks.
      </p>
    </form>
  );
}

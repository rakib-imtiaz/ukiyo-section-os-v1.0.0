// The Profile page (desktop app; owner 2026-12-15: "take out the name from this, and make a separate
// profile page, which can be accessed when user clicks on the 'A'"). The rail's bottom shows only the
// round initial (DesktopRail.tsx); it opens this page (#profile). What the old account
// menu held is here: who is signed in, the plan, Online / Offline, and Sign out of this computer. The
// White / Dark switch is in Settings → General only (one place for it).
// Styles: the AI engine page's card (engine/engine.css, ae-), the Settings rows (settings/settings.css),
// and profile.css (pf-).
import { LogOut } from 'lucide-react';
import { breakable } from '../hosted/EmailLines';
import { planName } from '../rail/account';
import { Group, Row } from '../settings/SettingsLayout';
import '../engine/engine.css';
import '../settings/settings.css';
import './profile.css';

export interface ProfileAccount { email: string; plan: string | null; offline: boolean }

/** The round initial: the e-mail's first letter, in capitals. */
export const initialOf = (email: string | null | undefined) => (email ?? '').trim().charAt(0).toUpperCase() || '?';

/** account null: a copy without a Manasites account (developer copies). onSignOut null: apps before
 *  1.0.12 have no sign-out call (Help → Sign out of this PC still works there). */
export function ProfilePage({ account, onSignOut }: { account: ProfileAccount | null; onSignOut: (() => void) | null }) {
  if (!account) {
    return (
      <div className="glass-page ae-page pf-page">
        <div className="glass-heading"><div><h2>Profile</h2><p>This copy of Manasites is not signed in to an account.</p></div></div>
      </div>
    );
  }
  const plan = planName(account.plan);
  return (
    <div className="glass-page ae-page pf-page">
      <div className="glass-heading"><div><h2>Profile</h2><p>The Manasites account this computer is signed in with.</p></div></div>
      <section className={`ae-card pf-card ${account.offline ? 'is-paused' : 'is-ok'}`} aria-label="Signed in as">
        <span className="pf-avatar" aria-hidden>{initialOf(account.email)}<i /></span>
        <div className="ae-card__main">
          <p className="ae-kicker">Signed in as</p>
          <h3 className="pf-email" data-testid="profile-email">{breakable(account.email)}</h3>
          <p className="pf-meta">
            {plan && <span className="pf-plan">{plan}</span>}
            <span className={`ae-status ${account.offline ? 'is-warn' : 'is-ok'}`} title={account.offline ? 'Manasites can’t reach its servers right now. New builds start again as soon as it is back online.' : undefined}>
              <i aria-hidden />{account.offline ? 'Offline' : 'Online'}
            </span>
          </p>
        </div>
      </section>
      <div className="pf-body">
        <Group title="This computer">
          <Row title="Sign out"
            help="Frees this computer’s seat, so you can use Manasites on another computer. Running builds pause first and carry on the next time you sign in here."
            control={onSignOut
              ? <button type="button" className="st-btn st-btn--danger" onClick={onSignOut}><LogOut aria-hidden /> Sign out of this computer</button>
              : <span className="st-row__help">Use Help → Sign out of this PC.</span>} />
        </Group>
      </div>
    </div>
  );
}

// Provider rows on the AI engine page: sign-ins and API keys. These are the only places (with the
// "Claude Code" engine name) where a provider's own name shows; everything else says "AI engine".
// Moved from the old pop-up (EngineCard.tsx, gone 2026-12-13); every action works as before.
import { useEffect, useRef, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { BRAND_ICONS } from '../brandIcons';
import { money, post, type AccountStatus, type EngineId, type KeyStatus } from './engineData';

// Simple tiles with the provider's initials for providers without a drawn mark.
const LOGO: Partial<Record<EngineId, string>> = { openrouter: 'OR', openai: 'AI', gemini: 'G', kimi: 'K', glm: 'GLM', meta: 'M', deepseek: 'DS', qwen: 'Q', mistral: 'M' };

export function EngineLogo({ id }: { id: EngineId }) {
  const brand = BRAND_ICONS[id];
  if (brand) return <span className="ae-logo" aria-hidden><svg viewBox="0 0 24 24"><path d={brand[1]} fill={brand[0]} fillRule={id === 'openai' ? 'evenodd' : undefined} /></svg></span>;
  return <span className="ae-logo is-text" aria-hidden>{LOGO[id] ?? id.slice(0, 2).toUpperCase()}</span>;
}

function Status({ tone, children }: { tone: 'ok' | 'off' | 'warn' | 'idle'; children: React.ReactNode }) {
  return <span className={`ae-status is-${tone}`}><i aria-hidden />{children}</span>;
}

/** One provider's API key: add (checked with the provider first), status, replace, remove. Never shows the key.
 *  open: a number that changes when the status card's "Add API key" asks for this row's form. */
export function KeyRow({ status, onChange, open = 0 }: { status: KeyStatus; onChange: () => void; open?: number }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) { setEditing(true); row.current?.querySelector('input')?.focus(); } }, [open]);
  const save = async () => {
    setBusy(true); setError('');
    try { await post(`/api/factory/engines/keys/${status.provider}`, { key: value }); setValue(''); setEditing(false); onChange(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not save the key.'); }
    finally { setBusy(false); }
  };
  const remove = async () => { setBusy(true); await post(`/api/factory/engines/keys/${status.provider}`, undefined, 'DELETE').catch(() => undefined); setBusy(false); onChange(); };
  const detail = !status.hasKey ? status.hint
    : status.verified === false ? status.note
    : <>Key ••••{status.last4}{status.note ? ` · ${status.note.replace(/^Saved\s*—?\s*/, '')}` : ''}{status.usageUsd != null ? ` · ${money(status.usageUsd)} used${status.limitUsd != null ? ` of ${money(status.limitUsd)}` : ''}` : ''}{status.freeTier ? ' · free tier' : ''}</>;
  return (
    <div className="ae-prov" ref={row}>
      <EngineLogo id={status.engine} />
      <div className="ae-prov__text">
        <b title={status.name}>{status.name}</b>
        <small>{detail}</small>
      </div>
      <span className="ae-prov__state">{!status.hasKey ? <Status tone="idle">No key</Status> : status.verified === false ? <Status tone="off">Not accepted</Status> : status.verified ? <Status tone="ok">Works</Status> : <Status tone="warn">Not checked</Status>}</span>
      <div className="ae-prov__act">
        {!editing && (status.hasKey
          ? <><button type="button" className="st-btn" onClick={() => setEditing(true)} disabled={busy}>Replace</button><button type="button" className="st-btn st-btn--danger" onClick={() => void remove()} disabled={busy}>Remove</button></>
          : <button type="button" className="st-btn" onClick={() => setEditing(true)}>Add key</button>)}
      </div>
      {editing && (
        <form className="ae-keyform" onSubmit={(event) => { event.preventDefault(); if (value.trim()) void save(); }}>
          <input type="password" autoComplete="off" spellCheck={false} placeholder={`Paste your ${status.name} API key`} value={value} onChange={(event) => setValue(event.target.value)} aria-label={`${status.name} API key`} autoFocus />
          <button type="submit" className="st-btn st-btn--main" disabled={busy || !value.trim()}>{busy ? <LoaderCircle className="spin" size={14} /> : 'Save'}</button>
          <button type="button" className="st-btn" onClick={() => { setEditing(false); setValue(''); setError(''); }}>Cancel</button>
        </form>
      )}
      {error && <p className="ae-prov__error" role="alert">{error}</p>}
    </div>
  );
}

/** A sign-in that exists (or could exist) on this computer. Claude Code: Manasites' own sign-in. Others:
 *  the provider's own app; when it is already signed in, one click links it. */
export function AccountRow({ status, onChange }: { status: AccountStatus; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const act = async (fn: () => Promise<void>) => { setBusy(true); setError(''); try { await fn(); onChange(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Something went wrong.'); } finally { setBusy(false); } };
  const claude = status.provider === 'claude';
  const detail = status.linked ? <>Signed in{status.account ? ` · ${status.account}` : ''}{status.plan ? ` · ${status.plan} plan` : ''}</>
    : status.detected ? <>Signed in on this computer{status.account ? ` · ${status.account}` : ''}. Ready to use.</>
    : status.signInHelp;
  return (
    <div className="ae-prov">
      <EngineLogo id={status.provider} />
      <div className="ae-prov__text">
        <b>{status.name} <em>via {status.via}</em></b>
        <small title={status.account ?? undefined}>{detail}</small>
      </div>
      <span className="ae-prov__state">{status.linked ? <Status tone="ok">Signed in</Status> : status.detected ? <Status tone="warn">Not linked</Status> : <Status tone="idle">Not signed in</Status>}</span>
      <div className="ae-prov__act">
        {claude ? (
          status.linked
            ? <><button type="button" className="st-btn" disabled={busy} onClick={() => void act(() => post('/api/claude/login'))}>Switch</button><button type="button" className="st-btn st-btn--danger" disabled={busy} onClick={() => setConfirming(true)}>Sign out</button></>
            : <button type="button" className="st-btn st-btn--main" disabled={busy} onClick={() => void act(() => post('/api/claude/login'))}>{busy ? <LoaderCircle className="spin" size={14} /> : 'Sign in'}</button>
        ) : status.linked
          ? <button type="button" className="st-btn st-btn--danger" disabled={busy} onClick={() => void act(() => post(`/api/factory/engines/accounts/${status.provider}/link`, { on: false }))}>Unlink</button>
          : status.detected
            ? <button type="button" className="st-btn st-btn--main" disabled={busy} onClick={() => void act(() => post(`/api/factory/engines/accounts/${status.provider}/link`, { on: true }))}>{busy ? <LoaderCircle className="spin" size={14} /> : 'Use this sign-in'}</button>
            : null}
      </div>
      {confirming && (
        <div className="ae-confirm" role="alert">
          <span>Sign out of {status.via} on this computer? Builds can’t start until you sign in again.</span>
          <button type="button" className="st-btn st-btn--danger" disabled={busy} onClick={() => void act(async () => { await post('/api/claude/disconnect'); window.location.reload(); })}>Sign out</button>
          <button type="button" className="st-btn" onClick={() => setConfirming(false)}>Cancel</button>
        </div>
      )}
      {error && <p className="ae-prov__error" role="alert">{error}</p>}
    </div>
  );
}

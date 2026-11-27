// Admin settings: the installer download links (the "Send the installers" message uses them), the
// minimum desktop app version, the credit markup, and the sign-up mode (shown, set on the server).
// Data: GET/PUT /api/hosted/admin/downloads, GET/POST /api/hosted/admin/settings.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import { Button, Field, Input } from '../../factory/ui';
import { adminApi, downloadsOf, type AdminSettings, type Downloads } from './api';
import { LoadError, PageHeader, Panel, Pill, RowsSkeleton, Spin, useRun } from './parts';

const PLATFORMS = [
  { key: 'windows', label: 'Windows', hint: 'https://…/Manasites-Setup-1.4.0.exe' },
  { key: 'macArm', label: 'Mac, Apple silicon (M1 or newer)', hint: 'https://…/Manasites-1.4.0-arm64.dmg' },
  { key: 'macIntel', label: 'Mac, Intel', hint: 'https://…/Manasites-1.4.0-x64.dmg' },
] as const;

export function AdminSettingsPage() {
  return (
    <div className="adm-page">
      <PageHeader title="Settings" sentence="The installer links you send to customers, and the rules for the desktop app and web builds." />
      <DownloadsPanel />
      <ServicePanel />
    </div>
  );
}

const validUrl = (url: string) => url.trim() === '' || /^https:\/\/[^\s]+$/.test(url.trim());

function DownloadsPanel() {
  const [form, setForm] = useState<Downloads | null>(null);
  const [saved, setSaved] = useState<string>('');
  const [error, setError] = useState<unknown>(null);
  const { busy, run } = useRun();
  const load = useCallback(async () => {
    try { const value = downloadsOf(await adminApi.downloads()); setForm(value); setSaved(JSON.stringify(value)); setError(null); } catch (caught) { setError(caught); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (error) return <Panel title="Download links"><LoadError what="The download links" error={error} onRetry={() => void load()} /></Panel>;
  if (!form) return <Panel title="Download links"><RowsSkeleton rows={3} /></Panel>;
  const setLink = (key: 'windows' | 'macArm' | 'macIntel', part: 'url' | 'version') => (event: { target: { value: string } }) => setForm((current) => current && ({ ...current, [key]: { ...current[key], [part]: event.target.value } }));
  const valid = PLATFORMS.every((platform) => validUrl(form[platform.key].url));
  const dirty = JSON.stringify(form) !== saved;
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    const clean: Downloads = { ...form, windows: { url: form.windows.url.trim(), version: form.windows.version.trim() }, macArm: { url: form.macArm.url.trim(), version: form.macArm.version.trim() }, macIntel: { url: form.macIntel.url.trim(), version: form.macIntel.version.trim() }, note: form.note.trim() };
    if (await run('downloads', () => adminApi.saveDownloads(clean), 'Download links saved')) { setForm(clean); setSaved(JSON.stringify(clean)); }
  };
  return (
    <Panel title="Download links" sub="Paste the installer links (https). Each customer's page turns them into a message you can copy and send.">
      <form className="flex flex-col gap-4" onSubmit={(event) => void save(event)}>
        {PLATFORMS.map((platform) => (
          <div key={platform.key} className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px]">
            <Field label={platform.label} error={validUrl(form[platform.key].url) ? null : 'A full https:// link, or empty.'}><Input value={form[platform.key].url} onChange={setLink(platform.key, 'url')} placeholder={platform.hint} inputMode="url" spellCheck={false} /></Field>
            <Field label="Version"><Input value={form[platform.key].version} onChange={setLink(platform.key, 'version')} placeholder="1.4.0" spellCheck={false} /></Field>
          </div>
        ))}
        <Field label="Extra line for the message (optional)" help="Added to every installers message, for example how to open the app on a Mac the first time."><Input value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} maxLength={400} /></Field>
        <div><Button type="submit" disabled={!dirty || !valid || busy === 'downloads'}>{busy === 'downloads' ? <Spin /> : <Save />} Save links</Button></div>
      </form>
    </Panel>
  );
}

function ServicePanel() {
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [version, setVersion] = useState('');
  const [markup, setMarkup] = useState('');
  const { busy, run } = useRun();
  const load = useCallback(async () => {
    try {
      const value = await adminApi.settings();
      setSettings(value); setError(null);
      setVersion(value.minAppVersion ?? ''); setMarkup(value.creditMarkup == null ? '' : String(value.creditMarkup));
    } catch (caught) { setError(caught); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (error) return <Panel title="Desktop app and web builds"><LoadError what="The settings" error={error} onRetry={() => void load()} /></Panel>;
  if (!settings) return <Panel title="Desktop app and web builds"><RowsSkeleton rows={3} /></Panel>;
  const versionOk = version.trim() === '' || /^\d+\.\d+\.\d+$/.test(version.trim());
  const markupValue = Number(markup);
  const markupOk = markup.trim() === '' || (Number.isFinite(markupValue) && markupValue >= 1 && markupValue <= 20);
  const dirty = version.trim() !== (settings.minAppVersion ?? '') || markup.trim() !== (settings.creditMarkup == null ? '' : String(settings.creditMarkup));
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!versionOk || !markupOk) return;
    const body: { minAppVersion?: string; creditMarkup?: number } = {};
    if (version.trim() && version.trim() !== settings.minAppVersion) body.minAppVersion = version.trim();
    if (markup.trim() && markupValue !== settings.creditMarkup) body.creditMarkup = markupValue;
    const answer = await run('settings', () => adminApi.saveSettings(body), 'Settings saved');
    if (answer) { setSettings({ ...settings, ...answer }); }
  };
  const signup = typeof settings.webSignup === 'string' ? settings.webSignup : null;
  return (
    <Panel title="Desktop app and web builds" sub="Changes apply to every customer at their next check.">
      <form className="flex flex-col gap-4" onSubmit={(event) => void save(event)}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Minimum app version" help="Older desktop apps are asked to update before they sign in." error={versionOk ? null : 'Like 1.4.0.'}><Input value={version} onChange={(event) => setVersion(event.target.value)} placeholder="1.4.0" spellCheck={false} /></Field>
          <Field label="Credit markup" help="A web build charges the AI engine's cost times this (1 to 20)." error={markupOk ? null : 'A number from 1 to 20.'}><Input type="number" min={1} max={20} step={0.1} value={markup} onChange={(event) => setMarkup(event.target.value)} /></Field>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="adm-field-label">Web sign-up</span>
          {signup ? <Pill tone={signup === 'open' ? 'ok' : 'neutral'}>{signup === 'open' ? 'Open to anyone' : signup === 'closed' ? 'Invite codes only' : signup}</Pill> : <span className="adm-muted text-[13.5px]">Shown when the account service reports it</span>}
          <span className="adm-muted text-[13px]">Set on the server (CLOUD_WEB_SIGNUP).</span>
        </div>
        <div><Button type="submit" disabled={!dirty || !versionOk || !markupOk || busy === 'settings'}>{busy === 'settings' ? <Spin /> : <Save />} Save settings</Button></div>
      </form>
    </Panel>
  );
}

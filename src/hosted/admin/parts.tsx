// The Admin console's shared pieces, in the Matchmark style: page header (H1 + count pill + one
// sentence + one primary action), status pills (a dot and a word), callouts, left-aligned empty
// states, the dense staff table box (scrolls sideways inside itself, never the page), paging,
// search + filter chips with counts, dialogs, confirm (with a typed check), copy buttons.
// Pattern source: the Manahouse Agency console (components/mh/system.jsx, admin/paging.jsx,
// agency/parts.jsx), in Manasites colours.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Clock, Copy, MoreHorizontal, RotateCw, Search, X } from 'lucide-react';
import { Button, Input, Skeleton, Spinner, usePresence, useToast } from '../../factory/ui';
import { cn } from '../../lib/utils';
import { HostedError } from '../api';
import type { ListParams, Paged } from './api';

/* ---------- Words and numbers ---------- */

/** "$1,250.00" from cents. Unknown is "—", never "$0". */
export const centsText = (cents: number | null | undefined, currency = 'usd') => {
  if (cents == null || !Number.isFinite(cents)) return '—';
  try { return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: (currency || 'usd').toUpperCase() }); } catch { return `$${(cents / 100).toFixed(2)}`; }
};
export const usdText = (usd: number | null | undefined) => (usd == null || !Number.isFinite(usd) ? '—' : usd.toLocaleString('en-US', { style: 'currency', currency: 'USD' }));
const toDate = (value: string | number | null | undefined) => {
  if (value == null || value === '') return null;
  const date = new Date(typeof value === 'number' ? value : value);
  return Number.isNaN(date.getTime()) ? null : date;
};
export const dateText = (value: string | number | null | undefined) => toDate(value)?.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) ?? '—';
export const dateTimeText = (value: string | number | null | undefined) => toDate(value)?.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) ?? '—';
/** "3 min ago", "yesterday", "Nov 2". */
export function agoText(value: string | number | null | undefined) {
  const date = toDate(value);
  if (!date) return '—';
  const seconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (seconds < 0) return dateText(value);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} h ago`;
  if (seconds < 2 * 86_400) return 'yesterday';
  if (seconds < 7 * 86_400) return `${Math.floor(seconds / 86_400)} days ago`;
  return dateText(value);
}
export const plural = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`;
/** The message a caught error carries, in owner words. */
export const errorText = (error: unknown, fallback = 'Something went wrong. Try again.') => (error instanceof Error && error.message ? error.message : fallback);
export const notReady = (error: unknown) => error instanceof HostedError && (error.code === 'ADMIN_NOT_READY' || error.code === 'ADMIN_NOT_CONFIGURED');

/* ---------- Status ---------- */

export type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral' | 'match';
/** A pill with a dot AND a word: status is never colour alone. `match` (yellow) is for matched / selected only. */
export const Pill = ({ tone = 'neutral', children, title, className }: { tone?: Tone; children: ReactNode; title?: string; className?: string }) => (
  <span className={cn('adm-pill', className)} data-tone={tone} title={title}><i aria-hidden />{children}</span>
);

export const Callout = ({ tone = 'info', title, children, action, role }: { tone?: Tone; title?: ReactNode; children?: ReactNode; action?: ReactNode; role?: string }) => (
  <div className="adm-callout" data-tone={tone} role={role}>
    <div className="min-w-0 flex-1">
      {title && <p className="adm-callout__title">{title}</p>}
      {children && <div className="adm-callout__body">{children}</div>}
    </div>
    {action}
  </div>
);

/** Empty state: what will be here, why it is empty now, one next action. Left-aligned, words only. */
export const Empty = ({ title, why, action, icon }: { title: string; why?: ReactNode; action?: ReactNode; icon?: ReactNode }) => (
  <div className="adm-empty">
    {icon && <span className="adm-empty__icon" aria-hidden>{icon}</span>}
    <p className="adm-empty__title">{title}</p>
    {why && <p className="adm-empty__why">{why}</p>}
    {action && <div className="mt-1">{action}</div>}
  </div>
);

/** A section that didn't load: what happened and "Try again". The Cloud half not being there yet is calm, not red. */
export function LoadError({ what, error, onRetry }: { what: string; error: unknown; onRetry?: () => void }) {
  if (error instanceof HostedError && error.code === 'ADMIN_NOT_READY') {
    return <Empty icon={<Clock />} title="Not switched on yet" why={`${what} needs the newest account service. Nothing is wrong with your customers.`} />;
  }
  if (error instanceof HostedError && error.code === 'ADMIN_NOT_CONFIGURED') {
    return <Callout tone="warn" title="The admin console isn't connected yet">The web app server needs the account service's admin token (MANASITES_CLOUD_ADMIN_TOKEN). Nothing is wrong with your customers.</Callout>;
  }
  return (
    <Callout tone="danger" role="alert" title={`${what} didn't load.`}
      action={onRetry && <Button size="sm" variant="outline" onClick={onRetry}><RotateCw /> Try again</Button>}>
      {errorText(error, 'Check your connection, then try again.')}
    </Callout>
  );
}

/* ---------- Layout ---------- */

/** Title + count pill + one sentence + at most one primary action (and quiet extras). */
export const PageHeader = ({ title, count, countTone = 'neutral', sentence, actions, pill }: { title: ReactNode; count?: number | null; countTone?: Tone; sentence?: ReactNode; actions?: ReactNode; pill?: ReactNode }) => (
  <header className="adm-head">
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="adm-h1">{title}</h1>
        {count != null && <Pill tone={countTone}>{count.toLocaleString('en-US')}</Pill>}
        {pill}
      </div>
      {sentence && <p className="adm-sentence">{sentence}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </header>
);

export const Panel = ({ title, sub, right, children, className }: { title?: ReactNode; sub?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={cn('adm-panel', className)}>
    {(title || right) && (
      <div className="adm-panel__head">
        <div className="min-w-0">
          {title && <h2 className="adm-h2">{title}</h2>}
          {sub && <p className="adm-panel__sub">{sub}</p>}
        </div>
        {right}
      </div>
    )}
    {children}
  </section>
);

/** Field above answer, hairline-divided: the customer page's facts strip and the Home KPIs. */
export const Facts = ({ cells }: { cells: Array<{ label: string; value: ReactNode; sub?: ReactNode }> }) => (
  <dl className="adm-facts">
    {cells.map((cell) => (
      <div key={cell.label} className="adm-facts__cell">
        <dt className="adm-label">{cell.label}</dt>
        <dd className="adm-facts__value">{cell.value}</dd>
        {cell.sub && <dd className="adm-facts__sub">{cell.sub}</dd>}
      </div>
    ))}
  </dl>
);

/** The box a staff table scrolls in: sideways inside itself, never the page. The first (key) column
 *  stays put while the rest scrolls. On a phone (admin.css, ≤ 640 px) each row becomes a stacked card:
 *  the first cell on top, then "LABEL value" lines, with labels copied from the table head here.
 *  `phone="scroll"` keeps the sideways-scrolling table on a phone instead. */
export function TableScroll({ children, stickyMenu, phone = 'stack' }: { children: ReactNode; stickyMenu?: boolean; phone?: 'stack' | 'scroll' }) {
  const ref = useRef<HTMLDivElement>(null);
  // Every render (new rows come with new children): label each cell with its column's heading.
  useLayoutEffect(() => {
    const table = ref.current?.querySelector('table');
    if (!table) return;
    const heads = [...table.querySelectorAll<HTMLTableCellElement>('thead tr:first-child > th')].map((th) => (th.classList.contains('adm-menu-col') ? '' : (th.textContent ?? '').replace(/\s+/g, ' ').trim()));
    for (const row of table.querySelectorAll<HTMLTableRowElement>('tbody > tr')) {
      let column = 0;
      for (const cell of row.cells) {
        const label = cell.colSpan === 1 ? heads[column] ?? '' : '';
        if (cell.getAttribute('data-label') !== label) cell.setAttribute('data-label', label);
        column += cell.colSpan;
      }
    }
  });
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const update = () => {
      if (element.scrollLeft + element.clientWidth < element.scrollWidth - 1) element.setAttribute('data-more-end', ''); else element.removeAttribute('data-more-end');
      if (element.scrollLeft > 0) element.setAttribute('data-scrolled', ''); else element.removeAttribute('data-scrolled');
    };
    update();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    observer?.observe(element);
    if (element.firstElementChild) observer?.observe(element.firstElementChild);
    element.addEventListener('scroll', update, { passive: true });
    return () => { observer?.disconnect(); element.removeEventListener('scroll', update); };
  }, []);
  return <div ref={ref} className="adm-scroll" data-sticky-menu={stickyMenu || undefined} data-stack={phone === 'stack' || undefined}>{children}</div>;
}

/** Loading rows for a table or a list, in the table's own rhythm. */
export const RowsSkeleton = ({ rows = 5, label = 'Loading' }: { rows?: number; label?: string }) => (
  <div className="flex flex-col gap-2 py-2" role="status" aria-label={label}>
    {Array.from({ length: rows }, (_, index) => <Skeleton key={index} className="h-8 w-full" />)}
  </div>
);

/* ---------- Lists: paging, search, chips ---------- */

export const PAGE_SIZE = 50;

export function useDebounced<T>(value: T, ms = 300) {
  const [current, setCurrent] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setCurrent(value), ms); return () => clearTimeout(timer); }, [value, ms]);
  return current;
}

/** One paged list. Changing `params` starts again at the first page. goTo(n) shows page n; more() appends. */
export function usePaged<T>(fetcher: (params: ListParams) => Promise<Paged<T>>, params: ListParams, limit = PAGE_SIZE) {
  const [state, setState] = useState<{ items: T[] | null; total: number; counts: Record<string, number>; error: unknown }>({ items: null, total: 0, counts: {}, error: null });
  const [busy, setBusy] = useState(false);
  const [offset, setOffset] = useState(0);
  const seq = useRef(0);
  const call = useRef(fetcher);
  call.current = fetcher;
  const key = JSON.stringify(params);
  const load = useCallback(async (at: number, append: boolean) => {
    const id = ++seq.current;
    setBusy(true);
    try {
      const answer = await call.current({ ...(JSON.parse(key) as ListParams), limit, offset: at });
      if (id !== seq.current) return;
      setState((current) => ({ items: append ? [...(current.items ?? []), ...(answer.items ?? [])] : answer.items ?? [], total: answer.total ?? (answer.items ?? []).length, counts: answer.counts ?? {}, error: null }));
    } catch (error) {
      if (id === seq.current) setState((current) => ({ ...current, items: current.items ?? [], error }));
    } finally { if (id === seq.current) setBusy(false); }
  }, [key, limit]);
  useEffect(() => { setOffset(0); void load(0, false); }, [load]);
  const goTo = useCallback((page: number) => { const at = Math.max(0, (page - 1) * limit); setOffset(at); void load(at, false); }, [load, limit]);
  const reload = useCallback(() => load(offset, false), [load, offset]);
  const shown = state.items?.length ?? 0;
  const more = useCallback(() => { void load(shown, true); }, [load, shown]);
  return { ...state, busy, goTo, reload, more, page: Math.floor(offset / limit) + 1, pageSize: limit };
}

/** "1–50 of 1,024" with Previous / Next; only when there is more than one page. */
export function Pager({ page, pageSize, total, onPage, busy }: { page: number; pageSize: number; total: number; onPage: (page: number) => void; busy?: boolean }) {
  if (total <= pageSize) return null;
  const last = Math.max(1, Math.ceil(total / pageSize));
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav className="adm-pager" aria-label="Pages">
      <p className="adm-num" aria-live="polite">{from.toLocaleString('en-US')}–{to.toLocaleString('en-US')} of {total.toLocaleString('en-US')}</p>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={() => onPage(page - 1)} disabled={busy || page <= 1} aria-label="Previous page"><ChevronLeft /> Previous</Button>
        <Button size="sm" variant="outline" onClick={() => onPage(page + 1)} disabled={busy || page >= last} aria-label="Next page">Next <ChevronRight /></Button>
      </div>
    </nav>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <label className="adm-search">
      <Search className="adm-search__icon" aria-hidden />
      <input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} aria-label={placeholder} autoComplete="off" spellCheck={false} />
      {value && <button type="button" onClick={() => onChange('')} aria-label="Clear the search"><X aria-hidden /></button>}
    </label>
  );
}

/** Filter chips with counts from the server. The picked chip is the one "selected" mark (yellow). */
export function Chips({ chips, value, onChange, counts }: { chips: Array<{ id: string; label: string }>; value: string; onChange: (id: string) => void; counts?: Record<string, number> }) {
  return (
    <div className="adm-chips" role="group" aria-label="Filter">
      {chips.map((chip) => (
        <button key={chip.id} type="button" className="adm-chip" aria-pressed={value === chip.id} onClick={() => onChange(chip.id)}>
          {chip.label}{counts?.[chip.id] != null && <span className="adm-chip__n">{counts[chip.id].toLocaleString('en-US')}</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------- Dialogs ---------- */

/** A dialog for a short form. Escape and the backdrop close it unless it is busy. */
export function Modal({ open, onClose, title, description, children, busy, wide }: { open: boolean; onClose: () => void; title: string; description?: ReactNode; children: ReactNode; busy?: boolean; wide?: boolean }) {
  const { mounted, state } = usePresence(open, 240);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);
  useEffect(() => { if (open && mounted) requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('input, select, textarea, button')?.focus()); }, [open, mounted]);
  if (!mounted) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="dialog-overlay absolute inset-0" data-state={state} onClick={() => { if (!busy) onClose(); }} aria-hidden />
      <div ref={panel} role="dialog" aria-modal="true" aria-label={title} data-state={state}
        className={cn('dialog-panel adm-modal relative z-10 w-full rounded-xl border border-border bg-card shadow-2xl', wide ? 'max-w-[600px]' : 'max-w-[480px]')}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="adm-h2">{title}</h2>
            {description && <p className="adm-panel__sub mt-1">{description}</p>}
          </div>
          <button type="button" className="adm-icon-btn" onClick={onClose} disabled={busy} aria-label="Close"><X aria-hidden /></button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

interface ConfirmOptions { title: string; body?: ReactNode; confirmLabel?: string; destructive?: boolean; /** The person must type this (an email) to confirm. */ typed?: string }
const ConfirmContext = createContext<(options: ConfirmOptions) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmContext);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const [typed, setTyped] = useState('');
  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => { setTyped(''); setRequest({ ...options, resolve }); }), []);
  const close = (ok: boolean) => { request?.resolve(ok); setRequest(null); };
  const matches = !request?.typed || typed.trim().toLowerCase() === request.typed.trim().toLowerCase();
  const submit = (event: FormEvent) => { event.preventDefault(); if (matches) close(true); };
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal open={Boolean(request)} onClose={() => close(false)} title={request?.title ?? ''}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          {request?.body && <div className="adm-body-text">{request.body}</div>}
          {request?.typed && (
            <label className="flex flex-col gap-2">
              <span className="adm-field-label">Type <b className="mm-mono">{request.typed}</b> to confirm</span>
              <Input value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" spellCheck={false} aria-label="Type the email to confirm" />
            </label>
          )}
          <div className="flex justify-end gap-2.5">
            <Button variant="outline" onClick={() => close(false)}>Cancel</Button>
            <Button type="submit" variant={request?.destructive ? 'destructive' : 'default'} disabled={!matches}>{request?.confirmLabel ?? 'Continue'}</Button>
          </div>
        </form>
      </Modal>
    </ConfirmContext.Provider>
  );
}

/* ---------- Copy, CSV, running actions ---------- */

export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const area = document.createElement('textarea');
    area.value = text; area.setAttribute('readonly', ''); area.style.position = 'fixed'; area.style.opacity = '0';
    document.body.appendChild(area); area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    area.remove();
    return ok;
  }
}

export function CopyButton({ text, label = 'Copy', done = 'Copied', size = 'sm', variant = 'outline', className }: { text: string; label?: string; done?: string; size?: 'sm' | 'default'; variant?: 'outline' | 'default' | 'ghost'; className?: string }) {
  const toast = useToast();
  return (
    <Button size={size} variant={variant} className={className} onClick={async () => { toast.push(await copyText(text) ? { title: done, variant: 'success' } : { title: 'Could not copy', detail: 'Select the text and copy it by hand.', variant: 'warning' }); }}>
      <Copy /> {label}
    </Button>
  );
}

/** Builds a CSV in the browser (rows already fetched) and saves it. */
export function saveCsv(name: string, header: string[], rows: Array<Array<unknown>>) {
  const cell = (value: unknown) => { const text = value == null ? '' : String(value); return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text; };
  const csv = [header.map(cell).join(','), ...rows.map((row) => row.map(cell).join(','))].join('\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  link.download = `manasites-${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}

/** Every row of a paged list (200 a call), for an export. */
export async function fetchAll<T>(fetcher: (params: ListParams) => Promise<Paged<T>>, params: ListParams, cap = 5000): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; offset < cap; offset += 200) {
    const page = await fetcher({ ...params, limit: 200, offset });
    rows.push(...(page.items ?? []));
    if (!page.items?.length || rows.length >= (page.total ?? 0)) break;
  }
  return rows;
}

/** Runs one action at a time with a toast for the result; `busy` names the running one. */
export function useRun() {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(async <T,>(key: string, action: () => Promise<T>, success?: string | ((answer: T) => string)): Promise<T | null> => {
    setBusy(key);
    try {
      const answer = await action();
      if (success) toast.push({ title: typeof success === 'function' ? success(answer) : success, variant: 'success' });
      return answer;
    } catch (error) {
      toast.push({ title: 'That didn’t work', detail: errorText(error), variant: 'destructive' });
      return null;
    } finally { setBusy(null); }
  }, [toast]);
  return useMemo(() => ({ busy, run }), [busy, run]);
}

export const Spin = () => <Spinner className="size-4 text-current" />;

/* ---------- Row menu ---------- */

export interface MenuItem { label: string; onSelect: () => void; icon?: ReactNode; destructive?: boolean; disabled?: boolean; divider?: boolean }

/** The "…" menu at the end of a table row. It opens in a layer above the page (fixed, beside its
 *  button), so the table's own sideways-scrolling box never cuts it off. */
export function RowMenu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ top: number; right: number; up: boolean } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open || !button.current) return;
    const rect = button.current.getBoundingClientRect();
    const up = rect.bottom + 48 * items.length + 16 > window.innerHeight && rect.top > 48 * items.length + 16;
    setPlace({ top: up ? rect.top - 4 : rect.bottom + 4, right: Math.max(8, window.innerWidth - rect.right), up });
  }, [open, items.length]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event: Event) => { if (!menu.current?.contains(event.target as Node) && !button.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    const onScroll = () => setOpen(false);
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScroll);
    document.addEventListener('scroll', onScroll, true);
    requestAnimationFrame(() => menu.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus());
    return () => { window.removeEventListener('mousedown', close); window.removeEventListener('keydown', onKey); window.removeEventListener('resize', onScroll); document.removeEventListener('scroll', onScroll, true); };
  }, [open]);
  const onMenuKey = (event: React.KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const buttons = [...(menu.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(index + (event.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length]?.focus();
  };
  return (
    <>
      <button ref={button} type="button" className="adm-icon-btn" aria-haspopup="menu" aria-expanded={open} aria-label={label} onClick={() => setOpen((value) => !value)}>
        <MoreHorizontal aria-hidden />
      </button>
      {open && place && createPortal(
        <div ref={menu} role="menu" aria-label={label} className="adm-menu" onKeyDown={onMenuKey}
          style={{ top: place.top, right: place.right, transform: place.up ? 'translateY(-100%)' : undefined }}>
          {items.map((item) => (
            <div key={item.label}>
              {item.divider && <div className="adm-menu__line" role="separator" />}
              <button type="button" role="menuitem" disabled={item.disabled} data-destructive={item.destructive || undefined}
                onClick={() => { setOpen(false); item.onSelect(); }}>{item.icon}{item.label}</button>
            </div>
          ))}
        </div>, document.body)}
    </>
  );
}

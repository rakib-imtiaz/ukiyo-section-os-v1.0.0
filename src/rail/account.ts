// Small helpers for the side rail's account chip and Stores item (owner notes 2026-12-13: one account
// menu; Stores with its count). Shared by the web rail (hosted/WorkspaceRail.tsx) and the desktop rail
// (DesktopRail.tsx).
import { useEffect, useState } from 'react';
import { api } from '../factory/api';

// The Cloud keeps plan ids ('desktop_agency'); people see the name.
const PLAN_NAMES: Record<string, string> = { desktop_solo: 'Solo', desktop_studio: 'Studio', desktop_agency: 'Agency', web: 'Web' };

/** "Agency plan"; null when the account has no plan. */
export function planName(plan: string | null | undefined): string | null {
  const id = plan?.trim();
  if (!id) return null;
  const name = PLAN_NAMES[id] ?? id.replace(/[_-]+/g, ' ').replace(/^\w/, (letter) => letter.toUpperCase());
  return `${name} plan`;
}

/** The number beside "Stores": none for 0 (or not known yet), "99+" past 99. */
export const storeCountText = (count: number | null | undefined) => (count == null || count <= 0 ? null : count > 99 ? '99+' : String(count));

/** The Stores pages say how many stores they show (event 'manasites:stores', detail: the count). */
export const announceStoreCount = (count: number) => {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('manasites:stores', { detail: count }));
};

/** How many stores this account has, for the rail. Read again when the open page changes and every
 *  minute while the window is in view; a Stores page that loads its list updates it at once. */
export function useStoreCount(page: unknown): number | null {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => { if (!document.hidden) void api.listStores().then(({ stores }) => { if (live) setCount(stores.length); }).catch(() => {}); };
    const onCount = (event: Event) => { const next = (event as CustomEvent<number>).detail; if (live && typeof next === 'number') setCount(next); };
    read();
    const timer = window.setInterval(read, 60_000);
    window.addEventListener('manasites:stores', onCount);
    return () => { live = false; window.clearInterval(timer); window.removeEventListener('manasites:stores', onCount); };
  }, [page]);
  return count;
}

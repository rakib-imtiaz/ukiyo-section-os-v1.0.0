// Copy text to the clipboard, the same way on the web and in the desktop app (owner 2026-12-13: "Copy
// the list" copied nothing in the desktop app, yet the button said "Copied").
//
// The desktop app refuses every browser permission request (desktop/main.ts), and the web clipboard
// call fails with it. There, the text goes through the app's own clipboard bridge (write only; the page
// can never read the clipboard). In a browser: the clipboard API, then the old select-and-copy way.
// Resolves to true only when the text really reached the clipboard, so a button says "Copied" only then.
import { desktopBridge } from './desktop-bridge';

export async function copyText(text: string): Promise<boolean> {
  if (desktopBridge?.copyText) {
    try { if (await desktopBridge.copyText(text)) return true; } catch { /* fall through to the web ways */ }
  }
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* blocked: try the old way */ }
  if (typeof document === 'undefined') return false;
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  area.remove();
  return ok;
}

/** "Press Ctrl+C" (⌘C on a Mac): what to tell the user when copying failed and the text is selected. */
export function copyKeyHint(): string {
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
  return mac ? 'Press ⌘C to copy' : 'Press Ctrl+C to copy';
}

/** Selects the text of an element, so the user can copy it by hand. */
export function selectText(element: HTMLElement | null): void {
  if (!element || typeof window === 'undefined') return;
  const range = document.createRange();
  range.selectNodeContents(element);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

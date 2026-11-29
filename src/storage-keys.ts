// Browser storage keys: "manasites-…" since the rename (2026-11-29). They were "themebot-…" (and
// "vibeport-…"). moveOldStorageKeys runs once on load, before any screen reads a key: it copies each
// old key to its new name (unless the new one is already set), then deletes the old key.

export const NEW_STORAGE_PREFIX = 'manasites-';
export const OLD_STORAGE_PREFIXES = ['themebot-', 'vibeport-'] as const;

type KeyStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

/** Moves old-prefixed keys to the new prefix in one store. Returns the number of keys moved. */
export function moveOldStorageKeys(store: KeyStore): number {
  const oldKeys: string[] = [];
  for (let index = 0; index < store.length; index++) {
    const key = store.key(index);
    if (key && OLD_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix))) oldKeys.push(key);
  }
  let moved = 0;
  for (const oldKey of oldKeys) {
    const prefix = OLD_STORAGE_PREFIXES.find((candidate) => oldKey.startsWith(candidate))!;
    const newKey = `${NEW_STORAGE_PREFIX}${oldKey.slice(prefix.length)}`;
    const value = store.getItem(oldKey);
    if (value !== null && store.getItem(newKey) === null) { store.setItem(newKey, value); moved++; }
    store.removeItem(oldKey);
  }
  return moved;
}

/** Both stores of this page; storage that is off (private mode, blocked site data) is skipped. */
export function moveAllOldStorageKeys() {
  for (const pick of [() => window.localStorage, () => window.sessionStorage]) {
    try { moveOldStorageKeys(pick()); } catch { /* storage unavailable: nothing to move */ }
  }
}

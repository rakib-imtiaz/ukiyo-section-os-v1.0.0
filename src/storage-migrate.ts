// Side-effect module, imported first by main.tsx: moves old storage keys before any module reads one.
import { moveAllOldStorageKeys } from './storage-keys';

if (typeof window !== 'undefined') moveAllOldStorageKeys();

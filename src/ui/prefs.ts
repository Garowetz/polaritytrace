import type { Fibre } from '../engine';

// Display preferences remembered in this browser only (localStorage). The link
// itself always lives in the URL, so a shared link still opens exactly as sent.
// Every read and write is guarded: in private browsing, with storage turned
// off or full, nothing is remembered and the site works as before.

export type Theme = 'light' | 'dark';

/** The part of the browser's Storage the site uses. */
export type PrefStore = Pick<Storage, 'getItem' | 'setItem'>;

const PREFIX = 'polarity-trace:';

function browserStore(): PrefStore | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null; // some browsers throw just for looking at localStorage
  }
}

export function readPref(key: string, store: PrefStore | null = browserStore()): string | null {
  try {
    return store?.getItem(PREFIX + key) ?? null;
  } catch {
    return null;
  }
}

export function writePref(key: string, value: string, store: PrefStore | null = browserStore()): void {
  try {
    store?.setItem(PREFIX + key, value);
  } catch {
    // Full or blocked: forget it quietly.
  }
}

/** Lab (dark) mode unless this browser last chose light. */
export const readTheme = (store?: PrefStore | null): Theme => (readPref('theme', store) === 'light' ? 'light' : 'dark');
export const writeTheme = (t: Theme, store?: PrefStore | null) => writePref('theme', t, store);

/** The fibre type this browser last used, or null if none (or unreadable). */
export function readFibre(store?: PrefStore | null): Fibre | null {
  const f = readPref('fibre', store);
  return f === 'SMF' || f === 'MMF' ? f : null;
}
export const writeFibre = (f: Fibre, store?: PrefStore | null) => writePref('fibre', f, store);

// "Last used" in the pickers: the last few parts this browser picked, newest
// first. Kept in localStorage only (nothing leaves the browser), and never part
// of the shared link. If storage is blocked (private mode, full), the list is
// simply empty.

import type { TileGroup } from "./Picker";

const KEY = "polaritytrace.lastUsed.";
export const LAST_USED_MAX = 3;

/** Put id first, drop any older copy, keep at most max. */
export function pushRecent(
  list: readonly string[],
  id: string,
  max = LAST_USED_MAX,
): string[] {
  return [id, ...list.filter((x) => x !== id)].slice(0, max);
}

type Store = Pick<Storage, "getItem" | "setItem">;

function store(): Store | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/** The ids last picked in this picker, newest first. */
export function readRecent(
  picker: string,
  s: Store | undefined = store(),
): string[] {
  try {
    const v: unknown = JSON.parse(s?.getItem(KEY + picker) ?? "[]");
    return Array.isArray(v)
      ? v
          .filter((x): x is string => typeof x === "string")
          .slice(0, LAST_USED_MAX)
      : [];
  } catch {
    return [];
  }
}

/** Remember a pick in this picker. */
export function rememberPick(
  picker: string,
  id: string,
  s: Store | undefined = store(),
): void {
  try {
    s?.setItem(
      KEY + picker,
      JSON.stringify(pushRecent(readRecent(picker, s), id)),
    );
  } catch {
    // Storage full or blocked: the list just doesn't update.
  }
}

/**
 * "Last used": copies of the tiles this browser picked most recently, newest
 * first. Built from the picker's own tiles, so a part the fibre type hides is
 * left out and one that can't go here stays greyed out. Empty groups don't show.
 */
export function lastUsedGroup(ids: string[], groups: TileGroup[]): TileGroup {
  const all = groups.flatMap((g) => g.tiles);
  return {
    title: "Last used",
    tiles: ids.flatMap((id) => all.find((x) => x.id === id) ?? []),
  };
}

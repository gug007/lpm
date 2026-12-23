import { readLocalJson } from "../localJson";

// Entries kept in localStorage by a key of their own, each with when it was last
// touched, so the ones left longest can go first.

export interface Kept {
  at: number;
}

/** What's saved under `key`, without the entries that have no `field`. */
export function readKept<T extends Kept>(key: string, field: Exclude<keyof T, "at">): Record<string, T> {
  const isEntry = (v: unknown): v is T =>
    !!v && typeof v === "object" && typeof (v as T).at === "number" && typeof (v as T)[field] === "object";
  return readLocalJson(
    key,
    (v) => (v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([, e]) => isEntry(e))) : undefined),
    {},
  );
}

/** The `count` of `entries` touched last. */
export function newest<T extends Kept>(entries: Record<string, T>, count: number): Record<string, T> {
  const latest = Object.entries(entries).sort(([, a], [, b]) => b.at - a.at);
  return Object.fromEntries(latest.slice(0, count));
}

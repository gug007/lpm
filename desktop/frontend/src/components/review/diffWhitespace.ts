import { create } from "zustand";
import { readLocalJson, writeLocalJson } from "../../localJson";

const KEY = "lpm-diff-hide-whitespace";

interface DiffWhitespaceStore {
  // Lines that differ only in the spaces around them show as unchanged, in every
  // diff and at the next start.
  hidden: boolean;
  setHidden: (hidden: boolean) => void;
}

export const useDiffWhitespace = create<DiffWhitespaceStore>((set) => ({
  hidden: readLocalJson(KEY, (value) => value === true, false),
  setHidden: (hidden) => {
    writeLocalJson(KEY, hidden);
    set({ hidden });
  },
}));

export const ONLY_WHITESPACE = "Only whitespace changed";

/** Whether two texts differ, and in nothing but the spaces around their lines. */
export function onlyWhitespaceChanged(before: string, after: string): boolean {
  if (before === after) return false;
  const a = before.split("\n");
  const b = after.split("\n");
  return a.length === b.length && a.every((line, i) => line.trim() === b[i].trim());
}

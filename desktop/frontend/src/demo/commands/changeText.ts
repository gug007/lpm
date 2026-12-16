import type { SeedChange } from "../seed/types";

export function lineCounts(c: SeedChange) {
  const before = c.original ? c.original.split("\n") : [];
  const after = c.modified ? c.modified.split("\n") : [];
  const had = new Set(before);
  const has = new Set(after);
  return { added: after.filter((l) => !had.has(l)).length, removed: before.filter((l) => !has.has(l)).length };
}

export function diff(c: SeedChange | undefined) {
  return { original: c?.original ?? "", modified: c?.modified ?? "", binary: false, tooLarge: false };
}

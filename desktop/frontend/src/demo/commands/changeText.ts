import type { SeedChange } from "../seed/types";

const PICTURE = "data:image/";

/** Whether a sample file is a picture, which is kept as the data URL that draws it. */
export const isPicture = (text: string | undefined) => !!text?.startsWith(PICTURE);

export function lineCounts(c: SeedChange) {
  if (isPicture(c.original) || isPicture(c.modified)) return { added: 0, removed: 0 };
  const before = c.original ? c.original.split("\n") : [];
  const after = c.modified ? c.modified.split("\n") : [];
  const had = new Set(before);
  const has = new Set(after);
  return { added: after.filter((l) => !had.has(l)).length, removed: before.filter((l) => !has.has(l)).length };
}

export function diff(c: Pick<SeedChange, "original" | "modified"> | undefined) {
  if (isPicture(c?.original) || isPicture(c?.modified)) return { original: "", modified: "", binary: true, tooLarge: false };
  return { original: c?.original ?? "", modified: c?.modified ?? "", binary: false, tooLarge: false };
}

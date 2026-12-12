// How many files' editor models the stack keeps beyond those with an editor,
// nearest the view first. Without a cap, a skim through a big review holds two
// models for every file it passed.
export const KEPT_ENTRIES = 40;

// Of the files whose models could go, the ones to let go so that `keep` stay:
// the farthest from row `center`.
export function entriesToEvict(
  paths: readonly string[],
  indexOf: (path: string) => number,
  center: number,
  keep = KEPT_ENTRIES,
): string[] {
  if (paths.length <= keep) return [];
  const distance = (path: string) => {
    const i = indexOf(path);
    return i < 0 ? Number.POSITIVE_INFINITY : Math.abs(i - center);
  };
  return [...paths].sort((a, b) => distance(b) - distance(a)).slice(0, paths.length - keep);
}

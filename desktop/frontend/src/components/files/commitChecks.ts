import { checkState, type CheckState } from "../ChangedFilesTree";
import { ancestorsOf } from "./treeModel";

// The commit checkbox of every row in the changes rail: a file is in, out
// or in with only `partial` changes, a folder is all, some or none of what's beneath it.
export function selectionChecks(
  paths: readonly string[],
  selected: ReadonlySet<string>,
  partial: ReadonlySet<string> = new Set(),
): ReadonlyMap<string, CheckState> {
  const checks = new Map<string, CheckState>();
  const folders = new Map<string, { selected: number; total: number; partial: boolean }>();
  for (const path of paths) {
    const on = selected.has(path);
    const some = on && partial.has(path);
    checks.set(path, some ? "some" : on ? "all" : "none");
    for (const dir of ancestorsOf(path)) {
      const count = folders.get(dir) ?? { selected: 0, total: 0, partial: false };
      count.total++;
      if (on) count.selected++;
      if (some) count.partial = true;
      folders.set(dir, count);
    }
  }
  for (const [dir, count] of folders) {
    checks.set(dir, count.partial ? "some" : checkState(count.selected, count.total));
  }
  return checks;
}

// The changed files at `path` or anywhere beneath it.
export function changedUnder(paths: readonly string[], path: string): string[] {
  const prefix = `${path}/`;
  return paths.filter((p) => p === path || p.startsWith(prefix));
}

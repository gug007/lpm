export interface DiscardTarget {
  // The file, or the folder as the list names it.
  path: string;
  isDir: boolean;
  // The changed files the discard restores: one file, or every changed file
  // under a folder, since git only knows how to undo paths it tracks.
  paths: string[];
  // How many of them the last commit doesn't have, so discarding deletes them.
  added: number;
}

// A rename's new file goes too, but its old one comes back, so it is no delete.
const NEW_FILE = new Set(["added", "untracked"]);

export const isNewFile = (file: { status: string }) => NEW_FILE.has(file.status);

/** What a discard of `count` files does to the `added` ones among them. */
export function newFilesText(count: number, added: number): string {
  if (added === 0) return "";
  if (added < count) return `${added} of them ${added === 1 ? "is new and" : "are new and"} will be deleted. `;
  if (added === 1) return "It is new and will be deleted. ";
  return `${added === 2 ? "Both" : `All ${added}`} are new and will be deleted. `;
}

export function discardTarget(
  path: string,
  isDir: boolean,
  files: readonly { path: string; status: string }[],
): DiscardTarget {
  return {
    path,
    isDir,
    paths: files.map((f) => f.path),
    added: files.filter(isNewFile).length,
  };
}

export const deletesFile = (target: DiscardTarget) => !target.isDir && target.added > 0;

/** What the toast says once it's done. */
export function discardedText(target: DiscardTarget): string {
  if (deletesFile(target)) return `Deleted ${target.path}`;
  return target.paths.length === 1
    ? `Discarded changes to ${target.path}`
    : `Discarded changes to ${target.paths.length} files in ${target.path}`;
}

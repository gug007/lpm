import { readFileChanges, type FileParts, type PickedParts } from "../../commitParts";
import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import type { SeedChange } from "../seed/types";
import { isPicture } from "./changeText";
import { projectAt } from "./state";
import { unifiedHunks } from "./unifiedDiff";

function changeOf(cwd: unknown, path: unknown): SeedChange | undefined {
  return projectAt(String(cwd))?.git.changes.find((c) => c.path === path);
}

function patch(change: SeedChange): string {
  if (isPicture(change.original) || isPicture(change.modified)) return `Binary files a/${change.path} and b/${change.path} differ`;
  return unifiedHunks(change.original, change.modified);
}

/** Stands for the two versions, as git's ids do. */
function stamp(change: SeedChange): string {
  const id = (text: string) => [...text].reduce((hash, c) => (hash * 33 + c.charCodeAt(0)) >>> 0, 5381).toString(16);
  return `${id(change.original)}:${id(change.modified)}`;
}

function fileParts(change: SeedChange | undefined): FileParts | null {
  if (change?.status !== "modified" || isPicture(change.modified)) return null;
  const diff = patch(change);
  let parts = 0;
  let open = false;
  for (const line of diff.split("\n")) {
    const changed = /^[+-]/.test(line);
    if (changed && !open) parts++;
    open = changed;
  }
  return parts > 0 ? { stamp: stamp(change), diff, parts, modeChanged: false } : null;
}

/** HEAD's version of the file with the picked changes made. */
function withPicked(change: SeedChange, picked: number[]): string {
  const file = fileParts(change);
  const changes = (file && readFileChanges(file)?.changes) ?? [];
  const lines = change.original.split("\n");
  for (const i of [...picked].sort((a, b) => b - a)) {
    const { oldStart, removed, added } = changes[i];
    lines.splice(oldStart - 1, removed.length, ...added);
  }
  return lines.join("\n");
}

export const commitPartCommands: CommandMap = {
  git_diff: ({ cwd, files }) =>
    ((files as string[] | undefined) ?? [])
      .map((path) => changeOf(cwd, path))
      .map((change) => (change ? patch(change) : ""))
      .join(""),
  git_file_parts: ({ cwd, path }) => fileParts(changeOf(cwd, path)),
  git_commit_parts: ({ cwd, files, parts, amend }) => {
    const p = projectAt(String(cwd));
    if (!p) return null;
    for (const pick of (parts as PickedParts[] | undefined) ?? []) {
      const change = changeOf(cwd, pick.path);
      if (!change || stamp(change) !== pick.stamp) {
        throw `${pick.path} changed after you picked its changes. Check it again.`;
      }
      change.original = withPicked(change, pick.parts);
    }
    const whole = new Set((files as string[] | undefined) ?? []);
    p.git.changes = p.git.changes.filter((c) => !whole.has(c.path) && c.original !== c.modified);
    if (!amend) p.git.ahead += 1;
    emitEvent("git-changed", { path: p.root, files: null });
    return null;
  },
};

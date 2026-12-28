import type { CopyMerge, Merged } from "../../copyMerge";
import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import { project, type Project } from "./state";

// How many of a copy's commits its original has been given.
const mergedOf = new Map<string, number>();

function pairOf(name: unknown): { copy: Project; original: Project } {
  const copy = project(String(name));
  const original = copy?.parentName ? project(copy.parentName) : undefined;
  if (!copy || !original) throw new Error("This project isn't a copy.");
  return { copy, original };
}

/** A copy's commits that its original doesn't have. */
export function commitsOnlyIn(copy: Project): number {
  const original = copy.parentName ? project(copy.parentName) : undefined;
  const there = original?.git.branch === copy.git.branch ? original.git.ahead : 0;
  return Math.max(0, copy.git.ahead - Math.max(there, mergedOf.get(copy.name) ?? 0));
}

function preview({ name }: Record<string, unknown>): CopyMerge {
  const { copy, original } = pairOf(name);
  return {
    into: original.git.branch,
    commits: commitsOnlyIn(copy),
    uncommitted: copy.git.changes.length,
    open: false,
  };
}

function merge({ name }: Record<string, unknown>): Merged {
  const { copy, original } = pairOf(name);
  const edited = new Set([...copy.git.changes, ...original.git.changes].map((c) => c.path));
  for (const [path, text] of Object.entries(copy.files)) {
    if (!edited.has(path)) original.files[path] = text;
  }
  original.git.ahead += commitsOnlyIn(copy);
  mergedOf.set(copy.name, copy.git.ahead);
  for (const p of [copy, original]) emitEvent("git-changed", { path: p.root, files: null });
  return "merged";
}

export const copyMergeCommands: CommandMap = {
  copy_merge_preview: preview,
  copy_merge_into_original: merge,
};

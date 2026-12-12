import { findAction } from "./actionTree";
import { actionRunKey, type ActionRunMark } from "./store/actionRunMarks";
import type { ActionInfo } from "./types";

// What a finished to-do's review card shows of its run: the files it left
// changed and the last action run since it started.

export interface FileLines {
  path: string;
  added: number;
  removed: number;
}

export const SHOWN_FILES = 4;

// The most changed files first. A list one longer than `max` shows whole, since
// "… 1 more" takes the row the file would.
export function shownFiles(files: readonly FileLines[], max = SHOWN_FILES): { shown: FileLines[]; more: number } {
  const sorted = [...files].sort((a, b) => b.added + b.removed - (a.added + a.removed) || a.path.localeCompare(b.path));
  if (sorted.length <= max + 1) return { shown: sorted, more: 0 };
  return { shown: sorted.slice(0, max), more: sorted.length - max };
}

export function lineTotals(files: readonly FileLines[]): { added: number; removed: number } {
  return files.reduce((t, f) => ({ added: t.added + f.added, removed: t.removed + f.removed }), { added: 0, removed: 0 });
}

export interface RunOutcome {
  name: string;
  ok: boolean;
  at: number;
}

// The newest action run in `project` since `since`, as its button's mark keeps
// it: a pass for a minute, a failure until the action runs again.
export function lastRunSince(marks: Record<string, ActionRunMark>, project: string, since: number): RunOutcome | null {
  const prefix = actionRunKey(project, "");
  let last: RunOutcome | null = null;
  for (const [key, mark] of Object.entries(marks)) {
    if (!key.startsWith(prefix) || mark.at < since) continue;
    if (!last || mark.at > last.at) last = { name: key.slice(prefix.length), ok: mark.ok, at: mark.at };
  }
  return last;
}

export function actionLabel(actions: readonly ActionInfo[], name: string): string {
  return findAction(actions, name)?.label || name;
}

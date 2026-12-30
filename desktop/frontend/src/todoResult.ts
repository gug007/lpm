import { findAction } from "./actionTree";
import { actionRunKey, type ActionRunMark } from "./store/actionRunMarks";
import type { ActionInfo, PullRequestInfo } from "./types";

// What a finished to-do's review card shows of its run: the files it left
// changed and the last action run since it started.

export interface FileLines {
  path: string;
  added: number;
  removed: number;
}

/** What a run changed, and the files that were uncommitted as it began (todo_run_files.rs). */
export interface RunFiles {
  files: FileLines[];
  before: string[];
}

/** The uncommitted files a run changed apart from the others; all of them when
 *  nothing tells the two. `before`: the others were all changed before the run. */
export function splitFiles(
  files: readonly FileLines[],
  run: RunFiles | null,
): { own: FileLines[]; others: FileLines[]; before: boolean } {
  if (!run) return { own: [...files], others: [], before: false };
  const own = new Set(run.files.map((f) => f.path));
  const earlier = new Set(run.before);
  const others = files.filter((f) => !own.has(f.path));
  return { own: run.files, others, before: others.every((f) => earlier.has(f.path)) };
}

export interface GivenAnswer {
  text: string;
  at: number | null;
}

// The transcript's clock may run a little ahead of lpm's.
const AHEAD_MS = 5000;

/** The last of a chat's answers, newest first, that a run ending at `endedAt` gave. */
export function answerOfRun(given: readonly GivenAnswer[] | null, endedAt: number): string | null {
  const last = given?.find((a) => !endedAt || a.at === null || a.at <= endedAt + AHEAD_MS);
  return last?.text.trim() ? last.text : null;
}

/** "6 min", "2h 5m": how long a run took, or "" for one lpm didn't time. */
export function ranFor(ms: number): string {
  if (ms <= 0) return "";
  const mins = Math.max(1, Math.round(ms / 60_000));
  if (mins < 60) return `${mins} min`;
  return mins % 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins / 60}h`;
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

/** The pull request a finished run is in: the branch's open one, or the merged
 *  one that took what the run changed. */
export function prOfRun(
  pr: PullRequestInfo | null | undefined,
  files: readonly FileLines[] | null | undefined,
  run: RunFiles | null,
): PullRequestInfo | null {
  if (!pr) return null;
  if (pr.state === "OPEN") return pr;
  const took = pr.state === "MERGED" && pr.headMerged !== false && files?.length === 0;
  return took && run?.files.length !== 0 ? pr : null;
}

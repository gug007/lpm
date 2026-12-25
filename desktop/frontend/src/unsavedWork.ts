import {
  CopyOnlyHere,
  GitChangedFiles,
  GitCommitCount,
  GitDefaultBranch,
  GitStatus,
} from "../bridge/commands";
import { count } from "./count";
import { peerRawName } from "./peer/markers";
import type { ProjectInfo } from "./types";

// Work in a copy that exists nowhere else, so deleting the copy loses it.
export interface UnsavedWork {
  changed: number;
  untracked: number;
  // Those files, as Git lists them.
  changedPaths?: string[];
  untrackedPaths?: string[];
  unpushed: number;
  // The branch unpushed commits are counted against when the copy's branch has
  // no upstream; null when they are counted against the upstream.
  base: string | null;
  // The commits that go with the copy: on no remote and not in its original
  // (copy_only_here.rs). Unset when its computer can't tell, and `unpushed`
  // stands in.
  onlyHere?: OnlyHere;
}

export interface OnlyHere {
  commits: number;
  // Those of them that what's checked out doesn't have.
  offHead: number;
  // Stashes only the copy has. Unset, as is `head`, from a computer whose lpm
  // predates them.
  stashes?: number;
  // The commit checked out.
  head?: string;
}

export interface UnsavedLine {
  text: string;
  // The files it counts.
  paths?: string[];
}

interface StatusLike {
  isGitRepo?: boolean;
  branch?: string;
  hasUpstream?: boolean;
  ahead?: number;
  uncommitted?: number;
  // Git failed on it, though it has a repository.
  unreadable?: boolean;
}

interface ChangedFileLike {
  path: string;
  status: string;
}

// Null for a project that is no copy, or on a computer whose lpm predates it.
export async function loadOnlyHere(root: string): Promise<OnlyHere | null> {
  return ((await CopyOnlyHere(root).catch(() => null)) as OnlyHere | null) ?? null;
}

export async function loadUnsavedWork(root: string): Promise<UnsavedWork | null> {
  const status = (await GitStatus(root)) as StatusLike | null;
  if (status?.unreadable) throw new Error("couldn't read the repository");
  if (!status?.isGitRepo) return null;
  const [listed, onlyHere] = await Promise.all([GitChangedFiles(root), loadOnlyHere(root)]);
  const files = (listed ?? []) as ChangedFileLike[];
  // The list comes back empty when it can't be read, which must not pass for clean.
  if (files.length === 0 && (status.uncommitted ?? 0) > 0) throw new Error("couldn't list the changed files");
  const untrackedPaths = files.filter((f) => f.status === "untracked").map((f) => f.path);
  const changedPaths = [...new Set(files.filter((f) => f.status !== "untracked").map((f) => f.path))];
  const found = {
    changed: changedPaths.length,
    untracked: untrackedPaths.length,
    changedPaths,
    untrackedPaths,
    unpushed: 0,
    base: null,
  };
  if (onlyHere) return { ...found, onlyHere };
  if (status.hasUpstream) return { ...found, unpushed: status.ahead ?? 0 };
  const base = String((await GitDefaultBranch(root)) ?? "");
  if (!base || base === status.branch) return found;
  return { ...found, unpushed: Number(await GitCommitCount(root, base, "HEAD")) || 0, base };
}

// The commits checked out in the copy that would be lost: the ones a merged pull
// request can answer for.
export function headCommits({ onlyHere, unpushed }: UnsavedWork): number {
  return onlyHere ? onlyHere.commits - onlyHere.offHead : unpushed;
}

// Once its pull request has merged, commits a squash left off the base aren't lost.
export function withoutMerged(work: UnsavedWork): UnsavedWork {
  const { onlyHere } = work;
  return { ...work, unpushed: 0, onlyHere: onlyHere && { ...onlyHere, commits: onlyHere.offHead } };
}

// The commits nothing else has, said the same way wherever a delete is confirmed.
export function onlyHereText(work: UnsavedWork): string | null {
  const commits = work.onlyHere?.commits ?? 0;
  return commits > 0 ? `${count(commits, "commit", "commits")} found nowhere else` : null;
}

export function stashText(work: UnsavedWork): string | null {
  const stashes = work.onlyHere?.stashes ?? 0;
  return stashes > 0 ? count(stashes, "stash", "stashes") : null;
}

export function unsavedWorkLines(work: UnsavedWork): UnsavedLine[] {
  const lines: UnsavedLine[] = [];
  if (work.changed > 0) {
    lines.push({
      text: `${count(work.changed, "changed file", "changed files")} not committed`,
      paths: work.changedPaths,
    });
  }
  if (work.untracked > 0) {
    lines.push({ text: count(work.untracked, "untracked file", "untracked files"), paths: work.untrackedPaths });
  }
  const stashes = stashText(work);
  if (stashes) lines.push({ text: stashes });
  const onlyHere = onlyHereText(work);
  if (onlyHere) lines.push({ text: onlyHere });
  if (work.unpushed > 0) {
    const commits = count(work.unpushed, "commit", "commits");
    lines.push({ text: work.base ? `${commits} not on ${work.base}` : `${commits} not pushed` });
  }
  return lines;
}

// The branch lpm made for a worktree, deleted along with it.
export function worktreeBranch(project: Pick<ProjectInfo, "name" | "worktreeBranch">): string {
  return project.worktreeBranch ?? worktreeBranchName(peerRawName(project.name));
}

// Mirrors projects_crud.rs worktree_branch_name: the branch of a worktree whose
// project doesn't name one.
export function worktreeBranchName(name: string): string {
  let component = "";
  for (const ch of name) {
    const normalized = /^[A-Za-z0-9_-]$/.test(ch) ? ch : "-";
    if (normalized !== "-" || !component.endsWith("-")) component += normalized;
  }
  component = component.replace(/^-+|-+$/g, "");
  return `lpm/${component || "worktree"}`;
}

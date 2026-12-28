import { BranchPullRequest } from "../bridge/commands";
import { measureEach } from "./components/measureEach";
import { prWords } from "./gitForge";
import { unsavedWorkPills } from "./removalGroups";
import type { ProjectInfo, PullRequestInfo } from "./types";
import {
  branchCommits,
  headCommits,
  loadUnsavedWork,
  withBranchKept,
  withoutMerged,
  type UnsavedWork,
} from "./unsavedWork";

// Enough that a slow pull request lookup doesn't hold up the other copies.
export const CHECKS_AT_ONCE = 4;

// A look at a copy just before it's deleted.
export interface CopyCheck {
  // Null when its folder is no Git repository.
  work: UnsavedWork | null;
  // The merged pull request that has every commit checked out in the copy: null
  // when there is none or that can't be told, undefined while it's looked up.
  merged: Pick<PullRequestInfo, "number" | "host"> | null | undefined;
  // It couldn't be looked at, so nothing is known about its work.
  failed?: boolean;
}

async function mergedPullRequest(root: string): Promise<CopyCheck["merged"]> {
  const pr = (await BranchPullRequest(root).catch(() => null)) as PullRequestInfo | null;
  return pr?.state === "MERGED" && pr.headMerged ? { number: pr.number, host: pr.host } : null;
}

// `onWork` hears what's in the folder while the pull request is still looked up.
// `expectMerged` looks one up even when no commit would be lost.
export async function checkCopy(
  root: string,
  { expectMerged = false, onWork }: { expectMerged?: boolean; onWork?: (check: CopyCheck) => void } = {},
): Promise<CopyCheck> {
  let work: UnsavedWork | null;
  try {
    work = await loadUnsavedWork(root);
  } catch {
    return { work: null, merged: null, failed: true };
  }
  if (!work || (!expectMerged && headCommits(work) === 0)) return { work, merged: null };
  onWork?.({ work, merged: undefined });
  return { work, merged: await mergedPullRequest(root) };
}

export const isSettled = (check: CopyCheck | undefined): check is CopyCheck =>
  check !== undefined && check.merged !== undefined;

// What the delete would lose, as far as it's known: commits still being looked up
// are left out.
export function workAtRisk({ work, merged }: CopyCheck): UnsavedWork | null {
  return work && merged !== null ? withoutMerged(work) : work;
}

// The commits a worktree's branch would save if it stayed: all of them until a
// merged pull request is found to have them.
export function savedByBranch(check: CopyCheck | undefined): number {
  const work = check?.merged ? workAtRisk(check) : check?.work;
  return work ? branchCommits(work) : 0;
}

export const keepingBranch = (check: CopyCheck): CopyCheck => ({
  ...check,
  work: check.work && withBranchKept(check.work),
});

export function riskPills(check: CopyCheck): string[] {
  const work = workAtRisk(check);
  return work ? unsavedWorkPills(work) : [];
}

// Whether every commit, file and stash in the copy is known to be somewhere else.
// A computer whose lpm doesn't say which commit is checked out, or doesn't compare
// the files Git ignores, can't tell.
export function losesNothing(check: CopyCheck | undefined): boolean {
  const { head, ignored } = check?.work?.onlyHere ?? {};
  return isSettled(check) && !!head && !!ignored && riskPills(check).length === 0;
}

// The calm line in place of a warning about commits a merged pull request has.
export function mergedNote(check: CopyCheck): string | null {
  const { work, merged } = check;
  const commits = work ? headCommits(work) : 0;
  if (!merged || commits === 0) return null;
  const words = prWords(merged);
  const all = commits === 1 ? "its commit" : `all ${commits.toLocaleString()} commits`;
  const safe = losesNothing(check) ? " Nothing is lost." : "";
  return `${words.sentence} ${words.ref(merged.number)} is merged with ${all}.${safe}`;
}

export type CopyChecks = ReadonlyMap<string, CopyCheck>;

// Copies with work to lose first, then the ones that couldn't be looked at. The
// order holds still until every copy has been checked.
export function byRisk(copies: ProjectInfo[], checks: CopyChecks): { copies: ProjectInfo[]; checked: boolean } {
  if (!copies.every((p) => isSettled(checks.get(p.root)))) return { copies, checked: false };
  const groups: ProjectInfo[][] = [[], [], []];
  for (const copy of copies) {
    const check = checks.get(copy.root)!;
    groups[riskPills(check).length > 0 ? 0 : check.failed ? 1 : 2].push(copy);
  }
  return { copies: groups.flat(), checked: true };
}

// Whether nothing moved in these copies since they were checked.
export function unchangedSince(copies: ProjectInfo[], checks: CopyChecks): Promise<boolean> {
  return new Promise((resolve) => {
    let left = copies.length;
    if (left === 0) return resolve(true);
    const stop = measureEach(
      copies.map((p) => p.root),
      loadUnsavedWork,
      (root, now) => {
        const same = !!now && JSON.stringify(now) === JSON.stringify(checks.get(root)?.work);
        if (same && --left > 0) return;
        stop();
        resolve(same);
      },
      CHECKS_AT_ONCE,
    );
  });
}

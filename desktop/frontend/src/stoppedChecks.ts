import { fetchBranchCi } from "./branchCi";
import { checksSummary } from "./prChecks";
import { useAppStore } from "./store/app";
import { useBranchPr } from "./store/branchPr";
import { useCiFixLoops } from "./store/ciFixLoop";
import type { CiFixLoop } from "./types";

/** Reads the open pull request's checks at `path` again as lpm gives up on it,
 *  so its card doesn't show them as they were a poll ago. */
export async function rereadChecks(path: string): Promise<void> {
  const before = useBranchPr.getState().entries[path];
  if (before?.pr?.state !== "OPEN") return;
  const { pr, commit } = await fetchBranchCi(path);
  // Null is also GitHub not answering; and a newer lookup knows better.
  if (!pr || useBranchPr.getState().entries[path] !== before) return;
  useBranchPr.getState().setEntry(path, { branch: before.branch, pr, commit, checkedAt: Date.now() });
}

/** The same for a loop that stopped, noting checks that still run: they are
 *  the ones it gave up on, not a push made since. */
export async function settleStoppedLoop(loop: CiFixLoop): Promise<void> {
  const path = useAppStore.getState().projects.find((p) => p.name === loop.project)?.root;
  if (!path) return;
  await rereadChecks(path);
  const entry = useBranchPr.getState().entries[path];
  if (entry?.branch !== loop.branch || !entry.pr) return;
  if (checksSummary(entry.pr)?.verdict === "pending") useCiFixLoops.getState().leaveUnfinished(loop);
}

import { useEffect } from "react";
import { fetchBranchCi } from "../branchCi";
import { useBranchPr } from "../store/branchPr";
import type { PullRequestInfo } from "../types";
import { FRESH_MS } from "./useBranchPullRequest";

/** The branch's open pull request for something shown for a moment, as a menu:
 *  what is known at once, and asked again when that is older than `freshMs`.
 *  Null when it has none, undefined while nobody has looked. */
export function useOpenBranchPr(
  projectPath: string,
  branch: string,
  freshMs = FRESH_MS,
): PullRequestInfo | null | undefined {
  const entry = useBranchPr((s) => s.entries[projectPath]);
  useEffect(() => {
    if (!projectPath || !branch) return;
    const known = useBranchPr.getState().entries[projectPath];
    if (known?.branch === branch && Date.now() - known.checkedAt < freshMs) return;
    let live = true;
    void fetchBranchCi(projectPath).then((found) => {
      if (live) useBranchPr.getState().setEntry(projectPath, { branch, ...found, checkedAt: Date.now() });
    });
    return () => {
      live = false;
    };
  }, [projectPath, branch, freshMs]);
  if (!branch || entry?.branch !== branch) return undefined;
  return entry.pr?.state === "OPEN" ? entry.pr : null;
}

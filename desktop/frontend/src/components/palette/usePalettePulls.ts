import { useMemo } from "react";
import { forgeWords, useGitHost } from "../../gitForge";
import { POLL_MS } from "../../hooks/useBranchPullRequest";
import { useOpenBranchPr } from "../../hooks/useOpenBranchPr";
import type { GitState, PullsState } from "../../palette/sources/git";
import { reviewsWaiting } from "../../pulls";
import { usePulls } from "../../store/pulls";

// The branch's pull request, asked for only when the footer hasn't lately, and
// how many wait for a review as the Pull requests tab last read them.
export function usePalettePulls(project: string, root: string, git: GitState | null): PullsState | null {
  const hosted = !!root && !!git?.hasRemote;
  const pr = useOpenBranchPr(hosted ? root : "", git && !git.detached ? git.branch : "", POLL_MS);
  const host = useGitHost(root, hosted);
  const waiting = usePulls((s) => reviewsWaiting(s.projects[project]?.list));
  return useMemo(
    () => (hosted ? { words: forgeWords(pr?.host ?? host?.kind), pr, waiting } : null),
    [hosted, pr, host, waiting],
  );
}

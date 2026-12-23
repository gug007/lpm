import { branchStackLabel, type BranchChanges } from "./useBranchChanges";
import type { ReviewScope } from "./ReviewScopeSwitch";
import type { ChangedFile } from "./useChangedFiles";
import type { TurnChanges } from "./useLastTurn";

// What a read-only scope stacks: the files between two saved copies.
export interface ReviewStack {
  // A different one starts from the top; the same one moves on in place.
  id: string;
  label: string;
  base: string;
  head?: string;
  files: ChangedFile[];
}

/** Null while its scope has nothing to show. */
export function reviewStack(scope: ReviewScope, branch: BranchChanges, turn: TurnChanges): ReviewStack | null {
  if (scope === "branch" && branch.status === "ready" && branch.base) {
    const { rev, commits } = branch.base;
    return {
      id: `branch:${rev}:${commits}`,
      label: branchStackLabel(branch.base),
      base: rev,
      files: branch.files,
    };
  }
  if (scope === "turn" && turn.status === "ready" && turn.turn) {
    const { base, head, files } = turn.turn;
    return { id: `turn:${base}`, label: "Last turn", base, head, files };
  }
  return null;
}

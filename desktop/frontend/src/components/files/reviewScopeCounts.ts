import type { ReviewScope } from "./ReviewScopeSwitch";
import type { BranchChanges } from "./useBranchChanges";
import type { TurnChanges } from "./useLastTurn";

/** How many files each read-only scope holds, or null while that is unknown: a
 *  turn still going is counted only while it is followed. */
export function reviewScopeCounts(scope: ReviewScope, turn: TurnChanges, branch: BranchChanges) {
  const last = turn.status === "ready" ? turn.turn : null;
  return {
    turn: last && (scope === "turn" || !last.running) ? last.files.length : null,
    branch: branch.status === "ready" && branch.base ? branch.files.length : null,
  };
}

import { useMemo } from "react";
import { boardLaneOf, boardLanes, type LaneCards, type LaneGit } from "../boardLanes";
import type { BoardCard } from "../boardModel";
import { rowPr } from "../sidebarRowDetails";
import { doneIn, useBoardDone } from "../store/boardDone";
import { useBranchPr } from "../store/branchPr";
import { useCiFixLoops } from "../store/ciFixLoop";
import { useOriginStatus } from "../store/originStatus";
import { usePrMergeWatch } from "../store/prMergeWatch";
import { useRowStats } from "../store/rowStats";
import type { ProjectInfo } from "../types";
import { shippingStuck } from "./useStuckShipping";

const gitOf = (p: ProjectInfo): LaneGit => {
  const stats = useRowStats.getState().entries[p.root];
  const origin = useOriginStatus.getState().entries[p.root];
  return {
    pr: rowPr({ ci: useBranchPr.getState().entries[p.root], stats, origin }),
    files: stats?.files ?? 0,
    origin: origin?.status,
    stuck: shippingStuck(p),
  };
};

const doneOf = (card: BoardCard) => doneIn(useBoardDone.getState().marks, card);

/** The board's cards in lanes, each finished one placed by its branch's pull
 *  request, or by its checkout and the user's word, as the sidebar's rows know
 *  them. Reads nothing while the board shows its grid. */
export function useBoardLanes(cards: readonly BoardCard[], on: boolean): LaneCards[] {
  // Every card's lane as one string, worked out again on a write to any store a
  // lane reads, so a lookup that moves no card doesn't redraw the board.
  const placed = () => (on ? cards.map((c) => boardLaneOf(c.group, gitOf(c.project), doneOf(c))).join() : "");
  const byCi = useBranchPr(placed);
  const byStats = useRowStats(placed);
  const byOrigin = useOriginStatus(placed);
  const byDone = useBoardDone(placed);
  const byFixing = useCiFixLoops(placed);
  const byMerge = usePrMergeWatch(placed);
  return useMemo(
    () => (on ? boardLanes(cards, gitOf, doneOf) : []),
    [on, cards, byCi, byStats, byOrigin, byDone, byFixing, byMerge],
  );
}

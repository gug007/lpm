import { useMemo } from "react";
import { boardLaneOf, boardLanes, type LaneCards } from "../boardLanes";
import type { BoardCard } from "../boardModel";
import { rowPr } from "../sidebarRowDetails";
import { useBranchPr } from "../store/branchPr";
import { useOriginStatus } from "../store/originStatus";
import { useRowStats } from "../store/rowStats";
import type { ProjectInfo } from "../types";

const prOf = (p: ProjectInfo) =>
  rowPr({
    ci: useBranchPr.getState().entries[p.root],
    stats: useRowStats.getState().entries[p.root],
    origin: useOriginStatus.getState().entries[p.root],
  });

/** The board's cards in lanes, each finished one placed by its branch's pull
 *  request as the sidebar's rows know it. Reads nothing while the board shows
 *  its grid. */
export function useBoardLanes(cards: readonly BoardCard[], on: boolean): LaneCards[] {
  // Every card's lane as one string, worked out again on a write to any store a
  // lane reads, so a lookup that moves no card doesn't redraw the board.
  const placed = () => (on ? cards.map((c) => boardLaneOf(c.group, prOf(c.project))).join() : "");
  const byCi = useBranchPr(placed);
  const byStats = useRowStats(placed);
  const byOrigin = useOriginStatus(placed);
  return useMemo(() => (on ? boardLanes(cards, prOf) : []), [on, cards, byCi, byStats, byOrigin]);
}

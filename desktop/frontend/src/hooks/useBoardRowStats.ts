import { useEffect, useMemo, useRef, useState } from "react";
import type { BoardCard } from "../boardModel";
import { rowStatsWanted, type SidebarRowLayout } from "../sidebarRowLayout";
import { useEventListener } from "./useEventListener";
import { originRoots } from "./useOriginStatusPoller";
import { checkRowStats } from "./useRowStatsPoller";
import { useRowFetchLayout } from "./useSidebarRowLayout";
import { useSweep, type SweepTiming } from "./useSweep";

const SWEEP_TIMING: SweepTiming = { firstDelayMs: 0, everyMs: 60_000, focusThrottleMs: 15_000 };

/** What the agents in each checkout are doing, as one string to compare. */
function agentsByRoot(cards: readonly BoardCard[]): Map<string, string> {
  return new Map(
    originRoots(cards.map((c) => c.project)).map((root) => [
      root,
      cards
        .filter((c) => c.project.root === root && c.agent)
        .map((c) => `${c.agent!.key}:${c.agent!.state}`)
        .sort()
        .join("\n"),
    ]),
  );
}

/** Keeps the line counts of the checkouts on the board current while the
 *  cards show any: each one as soon as an agent in it starts, stops or asks,
 *  which is when they're read, and all of them once a minute, unless the
 *  sidebar's rows already ask. One checkout at a time, and none while the
 *  window is off screen. */
export function useBoardRowStats(cards: readonly BoardCard[], row: SidebarRowLayout): void {
  const layout = useRowFetchLayout();
  const wanted = rowStatsWanted(row);
  const sinceBranch = layout.changesSince === "branch";
  const agents = useMemo(() => agentsByRoot(cards), [cards]);
  // What each checkout's agents were doing when its lines were last read.
  const [read] = useState(() => new Map(agents));
  const busy = useRef(false);
  const latest = useRef({ agents, sinceBranch });
  latest.current = { agents, sinceBranch };

  const catchUp = async () => {
    if (busy.current || !wanted) return;
    busy.current = true;
    while (!document.hidden) {
      const due = [...latest.current.agents].find(([root, doing]) => read.get(root) !== doing);
      if (!due) break;
      read.set(...due);
      await checkRowStats(due[0], latest.current.sinceBranch);
    }
    busy.current = false;
  };

  useSweep(
    () => {
      read.clear();
      return catchUp();
    },
    wanted && !rowStatsWanted(layout),
    SWEEP_TIMING,
    [sinceBranch],
  );

  useEffect(() => {
    void catchUp();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agents, wanted]);
  useEventListener("visibilitychange", () => void catchUp(), document);
}

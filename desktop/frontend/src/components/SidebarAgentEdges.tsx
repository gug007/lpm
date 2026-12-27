import { useMemo, useState, type RefObject } from "react";
import { useAskDockFold } from "../askDockFold";
import { useAgentsOutOfView } from "../hooks/useAgentsOutOfView";
import { askDocks, LIST_ENDS, type SidebarAsk } from "../sidebarAskDock";
import { SidebarAgentEdge } from "./SidebarAgentEdge";
import type { SidebarAgentRowsProps } from "./SidebarAgentRows";
import { SidebarAskDock } from "./SidebarAskDock";
import { SidebarProblemDock } from "./SidebarProblemDock";

interface SidebarAgentEdgesProps {
  listRef: RefObject<HTMLElement | null>;
  /** The questions waiting in the list, longest wait first. */
  asks: readonly SidebarAsk[];
  /** The agents in it stopped on a problem, longest first. */
  problems: readonly SidebarAsk[];
  onOpenAgent: SidebarAgentRowsProps["onOpenAgent"];
}

/** What the ends of the project list say about the agents past them: a line
 *  with a piece per agent, and for one waiting on the user, its question,
 *  docked there to answer until its own row is back in view. With no question
 *  there, one that stopped on a problem is named instead. */
export function SidebarAgentEdges({ listRef, asks, problems, onOpenAgent }: SidebarAgentEdgesProps) {
  const measured = useMemo(() => [...asks, ...problems], [asks, problems]);
  const outOfView = useAgentsOutOfView(listRef, measured);
  const [current, setCurrent] = useState<string | null>(null);
  const { folded, setFolded } = useAskDockFold();
  const docks = askDocks(asks, outOfView.asks, current, folded);
  return LIST_ENDS.map((end) => {
    const dock = docks.find((d) => d.end === end);
    const stopped = problems.filter((problem) => outOfView.asks[end].includes(problem.id));
    // The dock speaks for those waiting.
    const agents = dock ? outOfView[end].filter((state) => state !== "needs-you") : outOfView[end];
    const docked = dock !== undefined || stopped.length > 0;
    const line = agents.length > 0 && (
      <SidebarAgentEdge key={end} end={end} agents={agents} width={outOfView.width} docked={docked} />
    );
    if (!dock) {
      if (stopped.length === 0) return line;
      return (
        <SidebarProblemDock
          key={end}
          end={end}
          problems={stopped}
          listRef={listRef}
          line={line}
          onOpenAgent={onOpenAgent}
        />
      );
    }
    return (
      <SidebarAskDock
        key={end}
        dock={{ ...dock, problems: stopped.length }}
        listRef={listRef}
        line={line}
        onNext={() => setCurrent(dock.next)}
        onFold={() => setFolded(true)}
        onUnfold={() => {
          setCurrent(dock.ask.id);
          setFolded(false);
        }}
        onOpenAgent={onOpenAgent}
      />
    );
  });
}

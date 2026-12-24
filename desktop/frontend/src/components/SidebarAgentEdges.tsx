import { useState, type RefObject } from "react";
import { useAskDockFold } from "../askDockFold";
import { useAgentsOutOfView } from "../hooks/useAgentsOutOfView";
import { askDocks, LIST_ENDS, type SidebarAsk } from "../sidebarAskDock";
import { SidebarAgentEdge } from "./SidebarAgentEdge";
import type { SidebarAgentRowsProps } from "./SidebarAgentRows";
import { SidebarAskDock } from "./SidebarAskDock";

interface SidebarAgentEdgesProps {
  listRef: RefObject<HTMLElement | null>;
  /** The questions waiting in the list, longest wait first. */
  asks: readonly SidebarAsk[];
  onOpenAgent: SidebarAgentRowsProps["onOpenAgent"];
}

/** What the ends of the project list say about the agents past them: a line
 *  with a piece per agent, and for one waiting on the user, its question,
 *  docked there to answer until its own row is back in view. */
export function SidebarAgentEdges({ listRef, asks, onOpenAgent }: SidebarAgentEdgesProps) {
  const outOfView = useAgentsOutOfView(listRef, asks);
  const [current, setCurrent] = useState<string | null>(null);
  const { folded, setFolded } = useAskDockFold();
  const docks = askDocks(asks, outOfView.asks, current, folded);
  return LIST_ENDS.map((end) => {
    const dock = docks.find((d) => d.end === end);
    // The dock speaks for those waiting.
    const agents = dock ? outOfView[end].filter((state) => state !== "needs-you") : outOfView[end];
    const line = agents.length > 0 && (
      <SidebarAgentEdge key={end} end={end} agents={agents} width={outOfView.width} docked={dock !== undefined} />
    );
    if (!dock) return line;
    return (
      <SidebarAskDock
        key={end}
        dock={dock}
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

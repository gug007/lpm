import { edgeLineRuns, type EdgeAgentState } from "../sidebarAgentEdges";
import type { ListEnd } from "../sidebarAskDock";

/** The line along one end of the project list: a piece per agent past it. Each
 *  state is one layer masked to its pieces, so they sweep or pulse together.
 *  With a question `docked` at that end, it runs along the dock's near side,
 *  where the rows now stop. */
export function SidebarAgentEdge({
  end,
  agents,
  width,
  docked = false,
}: {
  end: ListEnd;
  agents: EdgeAgentState[];
  width: number;
  docked?: boolean;
}) {
  const atTop = (end === "above") !== docked;
  return (
    <div aria-hidden data-edge={end} className={`sidebar-edge ${atTop ? "top-0" : "bottom-0"}`}>
      {edgeLineRuns(agents, width).map(({ tone, mask }) => (
        <span
          key={tone}
          className={`sidebar-edge-run sidebar-edge-${tone}`}
          style={{ maskImage: mask, WebkitMaskImage: mask }}
        />
      ))}
    </div>
  );
}

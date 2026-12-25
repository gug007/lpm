import type { SyntheticEvent } from "react";
import type { BoardLane } from "../../boardLanes";
import { useStuckShipping } from "../../hooks/useStuckShipping";
import type { ProjectInfo } from "../../types";
import { BoardLaneCleanUp } from "./BoardLaneCleanUp";
import { BoardLaneCommit } from "./BoardLaneCommit";
import { BoardLaneConflict } from "./BoardLaneConflict";
import { BoardLaneMerge } from "./BoardLaneMerge";
import { BoardLaneShip } from "./BoardLaneShip";

// A press here, or in a dialog it opens, doesn't open the card's chat.
const keep = (e: SyntheticEvent) => e.stopPropagation();

interface BoardLaneActionsProps {
  lane: BoardLane;
  cardKey: string;
  project: ProjectInfo;
  projectLabel: string;
  /** A finished card is there because its branch is stuck on a merge conflict. */
  conflict?: boolean;
}

/** The next step a card's lane asks for. An agent that needs the user has the
 *  card's own reply box, unless it's there because a merge or shipping got
 *  stuck, and one at work has nothing to do yet. */
export function BoardLaneActions({ lane, cardKey, project, projectLabel, conflict = false }: BoardLaneActionsProps) {
  const stuck = useStuckShipping(project);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5 px-3 pb-2.5 pt-0.5 empty:hidden" onClick={keep}>
      {conflict && <BoardLaneConflict project={project} />}
      {lane === "review" && <BoardLaneCommit project={project} projectLabel={projectLabel} />}
      {(lane === "ship" || (lane === "needs-you" && stuck)) && <BoardLaneMerge project={project} />}
      {lane === "ship" && <BoardLaneShip cardKey={cardKey} project={project} projectLabel={projectLabel} />}
      {lane === "done" && <BoardLaneCleanUp project={project} />}
    </div>
  );
}

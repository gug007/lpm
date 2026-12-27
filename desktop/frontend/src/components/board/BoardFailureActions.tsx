import type { TerminalTargetInfo } from "../../store/terminalTargets";
import type { ProjectInfo } from "../../types";
import { BoardCarryOnButton } from "./BoardCarryOnButton";
import { BoardLimitActions } from "./BoardLimitActions";

interface BoardFailureActionsProps {
  project: Pick<ProjectInfo, "name" | "isRemote">;
  target: TerminalTargetInfo;
  /** A plan's limit is what stopped it. */
  atLimit: boolean;
}

/** The ways on for an agent stopped on a problem. Trying again on an account at
 *  its limit only fails again, so that offers other ways. */
export function BoardFailureActions({ project, target, atLimit }: BoardFailureActionsProps) {
  return (
    <div className="flex flex-wrap items-center gap-1" onClick={(e) => e.stopPropagation()}>
      {atLimit ? (
        <BoardLimitActions project={project} target={target} />
      ) : (
        <BoardCarryOnButton project={project.name} target={target} />
      )}
    </div>
  );
}

import { isPlanLimitText } from "../../limitSwitchOffer";
import type { TerminalTargetInfo } from "../../store/terminalTargets";
import type { ProjectInfo } from "../../types";
import { BoardCarryOnButton } from "./BoardCarryOnButton";
import { BoardLimitActions } from "./BoardLimitActions";

interface BoardCardFailureProps {
  project: ProjectInfo;
  target: TerminalTargetInfo;
  /** What the agent says went wrong; absent when only its terminal says. */
  text?: string;
}

/** What stopped a card's agent and the ways on. Trying again on an account at
 *  its limit only fails again, so that offers other ways. */
export function BoardCardFailure({ project, target, text }: BoardCardFailureProps) {
  return (
    <div className="flex flex-col gap-1.5 border-t border-[var(--border)] px-3 py-2">
      <div
        title={text}
        className="line-clamp-4 break-words text-[11.5px] font-medium leading-snug text-[var(--accent-red-text)]"
      >
        {text ?? "The turn stopped on an error"}
      </div>
      {!target.ended && (
        <div className="flex flex-wrap items-center gap-1" onClick={(e) => e.stopPropagation()}>
          {text && isPlanLimitText(text) ? (
            <BoardLimitActions project={project} target={target} />
          ) : (
            <BoardCarryOnButton project={project.name} target={target} />
          )}
        </div>
      )}
    </div>
  );
}

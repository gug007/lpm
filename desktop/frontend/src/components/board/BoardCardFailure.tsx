import { isPlanLimitText } from "../../limitSwitchOffer";
import type { TerminalTargetInfo } from "../../store/terminalTargets";
import type { ProjectInfo } from "../../types";
import { BoardFailureActions } from "./BoardFailureActions";

interface BoardCardFailureProps {
  project: ProjectInfo;
  target: TerminalTargetInfo;
  /** What the agent says went wrong; absent when only its terminal says. */
  text?: string;
}

/** What stopped a card's agent and the ways on. */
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
        <BoardFailureActions project={project} target={target} atLimit={!!text && isPlanLimitText(text)} />
      )}
    </div>
  );
}

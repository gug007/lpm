import { PenLine } from "lucide-react";
import type { AgentDialogOption } from "../../agentDialog";
import { Tooltip } from "../ui/Tooltip";
import { HOVER, HOVER_SOLID, OFF, SOLID } from "./askOptionTone";

/** Joined to a permission prompt's yes or no: the same answer with words for the
 *  agent, as Tab amends it in the terminal. */
export function ConversationAskPen({
  box,
  on,
  writing,
  onPick,
}: {
  box: AgentDialogOption;
  /** The answer it's joined to is the one ↵ would pick. */
  on: boolean;
  writing: boolean;
  onPick: () => void;
}) {
  return (
    <Tooltip content={box.label} triggerClassName="-ml-px flex">
      <button
        type="button"
        aria-label={box.label}
        aria-pressed={writing}
        onClick={onPick}
        className={`flex w-8 items-center justify-center rounded-r-[9px] ${
          on ? `border-l border-black/20 ${SOLID} ${HOVER_SOLID}` : `text-[var(--text-secondary)] ${OFF} ${HOVER}`
        }`}
      >
        <PenLine size={13} aria-hidden="true" />
      </button>
    </Tooltip>
  );
}

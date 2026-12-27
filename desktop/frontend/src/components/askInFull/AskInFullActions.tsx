import { MessageSquare, SquareTerminal, X } from "lucide-react";
import { ASK_HEADER_BUTTON } from "../conversation/askHeaderButton";

interface AskInFullActionsProps {
  /** The agent's tab has a Chat view. */
  chat: boolean;
  onOpen: () => void;
  onClose: () => void;
}

/** At the end of the question's header: the way to its agent's tab, and out. */
export function AskInFullActions({ chat, onOpen, onClose }: AskInFullActionsProps) {
  const Icon = chat ? MessageSquare : SquareTerminal;
  return (
    <span className="ml-auto flex shrink-0 items-center">
      <button type="button" onClick={onOpen} className={`${ASK_HEADER_BUTTON} px-2`}>
        <Icon size={13} aria-hidden="true" />
        {chat ? "Open chat" : "Open tab"}
      </button>
      <button
        type="button"
        aria-label="Close"
        title="Close"
        onClick={onClose}
        className={`${ASK_HEADER_BUTTON} -mr-1 w-[26px] justify-center`}
      >
        <X size={14} aria-hidden="true" />
      </button>
    </span>
  );
}

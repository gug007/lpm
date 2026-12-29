import { SquareTerminal } from "lucide-react";
import type { ReactNode } from "react";
import { ASK_HEADER_BUTTON } from "./askHeaderButton";
import { ConversationAskWait } from "./ConversationAskWait";
import { ASK_DOT } from "./conversationScope";

// An agent that waits on something this view can't read: who, for how long, and
// the way to the terminal, which is where it's answered.
export function ConversationAskHeader({
  agent,
  since,
  actions,
  onShowTerminal,
}: {
  agent: string;
  since: number | null;
  /** In place of the way to the terminal. */
  actions?: ReactNode;
  onShowTerminal: () => void;
}) {
  return (
    <div className="flex min-h-[26px] items-center gap-2 text-xs">
      <span aria-hidden="true" className={ASK_DOT} />
      <span className="font-semibold text-[var(--accent-amber-text)]">{agent} needs you</span>
      {since !== null && <ConversationAskWait since={since} />}
      {actions ?? (
        <button type="button" onClick={onShowTerminal} className={`${ASK_HEADER_BUTTON} ml-auto px-2`}>
          <SquareTerminal size={13} aria-hidden="true" />
          Answer in terminal
        </button>
      )}
    </div>
  );
}

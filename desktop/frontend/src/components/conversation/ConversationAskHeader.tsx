import { SquareTerminal } from "lucide-react";
import { ConversationAskWait } from "./ConversationAskWait";
import { ASK_DOT } from "./conversationScope";

const BUTTON =
  "ml-auto inline-flex h-[26px] shrink-0 items-center gap-1.5 rounded-md px-2 font-medium text-[var(--text-secondary)] hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] hover:text-[var(--text-primary)]";

// Who is waiting and for how long, in the one amber the card keeps, with the
// way to the terminal for a question this view can't answer.
export function ConversationAskHeader({
  agent,
  asking,
  since,
  onShowTerminal,
}: {
  agent: string;
  /** A question is read off the screen; without one, the agent only needs you. */
  asking: boolean;
  since: number | null;
  onShowTerminal: () => void;
}) {
  return (
    <div className="flex min-h-[26px] items-center gap-2 text-xs">
      <span aria-hidden="true" className={ASK_DOT} />
      <span className="font-semibold text-[var(--accent-amber-text)]">
        {asking ? `${agent} is asking` : `${agent} needs you`}
      </span>
      {since !== null && <ConversationAskWait since={since} />}
      <button type="button" onClick={onShowTerminal} className={BUTTON}>
        <SquareTerminal size={13} aria-hidden="true" />
        Answer in terminal
      </button>
    </div>
  );
}

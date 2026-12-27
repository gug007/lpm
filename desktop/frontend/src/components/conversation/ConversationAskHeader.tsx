import { SquareTerminal } from "lucide-react";
import type { ReactNode } from "react";
import { ASK_HEADER_BUTTON } from "./askHeaderButton";
import { ConversationAskWait } from "./ConversationAskWait";
import { ASK_DOT } from "./conversationScope";

// Who is waiting and for how long, in the one amber the card keeps, with the
// way to the terminal for a question this view can't answer.
export function ConversationAskHeader({
  agent,
  asking,
  place,
  since,
  actions,
  onShowTerminal,
}: {
  agent: string;
  /** A question is read off the screen; without one, the agent only needs you. */
  asking: boolean;
  /** Which of several it wants answered this is: "1 of 3". */
  place?: string;
  since: number | null;
  /** In place of the way to the terminal. */
  actions?: ReactNode;
  onShowTerminal: () => void;
}) {
  return (
    <div className="flex min-h-[26px] items-center gap-2 text-xs">
      <span aria-hidden="true" className={ASK_DOT} />
      <span className="font-semibold text-[var(--accent-amber-text)]">
        {asking ? `${agent} is asking` : `${agent} needs you`}
      </span>
      {place && (
        <span className="inline-flex h-[18px] shrink-0 items-center rounded-full bg-[color-mix(in_srgb,var(--accent-amber)_16%,transparent)] px-[7px] font-semibold tabular-nums text-[var(--accent-amber-text)]">
          {place}
        </span>
      )}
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

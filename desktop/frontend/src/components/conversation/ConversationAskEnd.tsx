import { SquareTerminal } from "lucide-react";
import type { ReactNode } from "react";
import { Tooltip } from "../ui/Tooltip";
import { ASK_HEADER_BUTTON } from "./askHeaderButton";
import { ConversationAskWait } from "./ConversationAskWait";
import { ASK_DOT } from "./conversationScope";

/** At the end of a question card's first line: which of several it is, how long
 *  the agent has waited, in the one amber that line keeps, and the way to the
 *  terminal for a question this view can't answer. */
export function ConversationAskEnd({
  place,
  since,
  actions,
  onShowTerminal,
}: {
  /** Which of several it wants answered this is: "1 of 3". */
  place?: string;
  since: number | null;
  /** In place of the way to the terminal. */
  actions?: ReactNode;
  onShowTerminal: () => void;
}) {
  return (
    <div className="ml-auto flex h-[26px] shrink-0 items-center gap-2 text-xs">
      {place && (
        <span className="inline-flex h-[18px] shrink-0 items-center rounded-full bg-[color-mix(in_srgb,var(--accent-amber)_16%,transparent)] px-[7px] font-semibold tabular-nums text-[var(--accent-amber-text)]">
          {place}
        </span>
      )}
      <span aria-hidden="true" className={ASK_DOT} />
      {since !== null && <ConversationAskWait since={since} first />}
      {actions ?? (
        <Tooltip content="Answer in terminal">
          <button
            type="button"
            aria-label="Answer in terminal"
            onClick={onShowTerminal}
            className={`${ASK_HEADER_BUTTON} -ml-0.5 -mr-1 w-[26px] justify-center`}
          >
            <SquareTerminal size={14} aria-hidden="true" />
          </button>
        </Tooltip>
      )}
    </div>
  );
}

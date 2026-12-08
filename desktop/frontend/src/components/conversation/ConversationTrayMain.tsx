import { ChevronDown } from "lucide-react";
import { ROW_HOVER } from "./conversationScope";
import { ConversationStepClock } from "./ConversationStepClock";
import { TRAY_CURRENT, TRAY_LINE, TRAY_WIDE } from "./ConversationTrayRow";

const FOLD = `flex h-full shrink-0 items-center gap-2 px-3 text-[13px] outline-none ${ROW_HOVER} focus-visible:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)]`;

// The agents card's top line is main's, Claude itself, as the terminal lists
// it above its agents: filled while its chat is the one showing, with what it's
// at unless the chat says it. At its end how many agents work and are back, the time since the first
// was sent, and the arrow that folds the card. Clicking main goes back to its
// chat; the end folds.
export function ConversationTrayMain({
  step,
  tally,
  since,
  current,
  onMain,
  onFold,
}: {
  step?: string;
  tally: string;
  since?: number;
  current: boolean;
  onMain: () => void;
  onFold: () => void;
}) {
  return (
    <div className={`flex h-[26px] min-w-0 items-center ${current ? TRAY_CURRENT : ""}`}>
      <button
        type="button"
        data-tray-line
        aria-current={current || undefined}
        aria-label={step ? `main: ${step}` : "main"}
        onClick={onMain}
        className={`${TRAY_LINE} h-full flex-1`}
      >
        <span aria-hidden="true" className="flex w-3 shrink-0 justify-center text-[10px] text-[var(--text-secondary)]">
          {current ? "●" : "○"}
        </span>
        <span className={`shrink-0 text-[var(--text-primary)] ${current ? "font-semibold" : ""}`}>main</span>
        {step && <span className="min-w-0 flex-1 truncate text-[var(--text-muted)]">· {step}</span>}
      </button>
      <button type="button" data-tray-line aria-expanded="true" aria-label={`Fold the agents: ${tally}`} onClick={onFold} className={FOLD}>
        <span className={`${TRAY_WIDE} text-[var(--text-muted)]`}>{tally}</span>
        {since !== undefined && <ConversationStepClock since={since} className="text-xs" />}
        <ChevronDown size={14} aria-hidden="true" className="shrink-0 text-[var(--text-muted)]" />
      </button>
    </div>
  );
}

import { ChevronDown, SquareTerminal } from "lucide-react";
import { useNow } from "../../hooks/useNow";
import { shortDuration } from "../../jobsFormat";

const BUTTON =
  "ml-auto inline-flex h-[26px] shrink-0 items-center gap-1.5 rounded-md px-2 font-medium text-[var(--text-secondary)] hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] hover:text-[var(--text-primary)]";

// Who is waiting and for how long, in the one amber the card keeps, with the
// way to the terminal for a question this view can't answer, or, for one it
// can, its screen to look at.
export function ConversationAskHeader({
  agent,
  asking,
  since,
  onShowTerminal,
  screen,
}: {
  agent: string;
  /** A question is read off the screen; without one, the agent only needs you. */
  asking: boolean;
  since: number | null;
  onShowTerminal: () => void;
  /** The terminal's screen shown under the question, in place of the way there. */
  screen?: { open: boolean; onToggle: () => void };
}) {
  const now = useNow(since !== null, 1000);
  return (
    <div className="flex min-h-[26px] items-center gap-2 text-xs">
      <span
        aria-hidden="true"
        className="size-[7px] shrink-0 rounded-full bg-[var(--accent-amber)] shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent-amber)_18%,transparent)]"
      />
      <span className="font-semibold text-[var(--accent-amber-text)]">
        {asking ? `${agent} is asking` : `${agent} needs you`}
      </span>
      {since !== null && (
        <span className="tabular-nums text-[var(--text-muted)]">
          <span aria-hidden="true">· </span>
          waiting {shortDuration(now - since)}
        </span>
      )}
      {screen ? (
        <button type="button" aria-expanded={screen.open} onClick={screen.onToggle} className={BUTTON}>
          <SquareTerminal size={13} aria-hidden="true" />
          Terminal screen
          <ChevronDown
            size={12}
            aria-hidden="true"
            className={`transition-transform ${screen.open ? "rotate-180" : ""}`}
          />
        </button>
      ) : (
        <button type="button" onClick={onShowTerminal} className={BUTTON}>
          <SquareTerminal size={13} aria-hidden="true" />
          Answer in terminal
        </button>
      )}
    </div>
  );
}

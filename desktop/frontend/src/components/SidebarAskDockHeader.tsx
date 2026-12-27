import { ArrowDown, ArrowUp, ChevronRight, CircleAlert, Minus } from "lucide-react";
import { AGENT_STATE_TONE } from "../agentStatus";
import { problemsText, type AskDock } from "../sidebarAskDock";
import { MARK_SLOT } from "./AgentStateIcon";
import { SidebarAgentEnd } from "./SidebarAgentEnd";
import { END_BUTTON_CLASS } from "./sidebarRowClass";

interface SidebarAskDockHeaderProps {
  dock: AskDock;
  onReveal: (viaKeyboard: boolean) => void;
  onNext: () => void;
  onFold: () => void;
  onOpen: () => void;
}

const FOCUS_CLASS = "outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-cyan)]/60";

/** Who a docked question comes from: its project, with the way to it, and its
 *  agent's line, laid out as their rows in the list are. */
export function SidebarAskDockHeader({ dock, onReveal, onNext, onFold, onOpen }: SidebarAskDockHeaderProps) {
  const { ask, end, index, count, problems } = dock;
  const Arrow = end === "above" ? ArrowUp : ArrowDown;
  return (
    <>
      <div className="flex shrink-0 items-center gap-0.5 pt-1">
        <button
          type="button"
          onClick={(e) => onReveal(e.detail === 0)}
          title={`Show ${ask.label} in the list`}
          className={`flex min-w-0 flex-1 items-center gap-[9px] rounded-md py-1 pl-[9px] pr-2 text-left text-sm text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] ${FOCUS_CLASS}`}
        >
          <Arrow size={14} aria-hidden="true" className="shrink-0 text-[var(--accent-amber-text)]" />
          <span className="truncate">{ask.label}</span>
        </button>
        {!!problems && (
          <span
            title={problemsText(problems, end)}
            className="flex h-5 shrink-0 items-center gap-0.5 px-1 text-[11px] tabular-nums text-[var(--accent-red-text)]"
          >
            <CircleAlert size={11} aria-hidden="true" />
            {problems}
          </span>
        )}
        {count > 1 && (
          <button
            type="button"
            onClick={onNext}
            aria-label={`${index + 1} of ${count} waiting, show the next`}
            title="Next agent waiting for you"
            className={`flex h-5 shrink-0 items-center gap-0.5 rounded-md px-1 text-[11px] tabular-nums text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] ${FOCUS_CLASS}`}
          >
            {index + 1} of {count}
            <ChevronRight size={11} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={onFold}
          aria-label="Fold to one line"
          title="Fold to one line"
          className={END_BUTTON_CLASS}
        >
          <Minus size={12} aria-hidden="true" />
        </button>
      </div>
      <button
        type="button"
        onClick={onOpen}
        title={`${ask.agent.provider} in ${ask.label}`}
        className={`flex w-full shrink-0 items-center gap-2 rounded-md py-1 pl-2.5 pr-3 text-left text-[12px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] ${FOCUS_CLASS}`}
      >
        <span className={MARK_SLOT} />
        <span className={`min-w-0 flex-1 truncate ${AGENT_STATE_TONE["needs-you"]}`}>{ask.agent.title}</span>
        <SidebarAgentEnd agent={ask.agent} />
      </button>
    </>
  );
}

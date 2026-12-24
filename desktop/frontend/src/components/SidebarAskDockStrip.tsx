import { ArrowDown, ArrowUp } from "lucide-react";
import { AGENT_STATE_LABEL, AGENT_STATE_TONE } from "../agentStatus";
import type { AskDock } from "../sidebarAskDock";
import { SidebarAgentElapsed } from "./SidebarAgentElapsed";

interface SidebarAskDockStripProps {
  dock: AskDock;
  question?: string;
  onUnfold: () => void;
}

/** A docked question folded away: who waits and on what, a click from the whole
 *  of it. */
export function SidebarAskDockStrip({ dock, question, onUnfold }: SidebarAskDockStripProps) {
  const { ask, end, count } = dock;
  const Arrow = end === "above" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={onUnfold}
      title={question}
      className="my-1 flex w-full shrink-0 items-center gap-[9px] rounded-md py-1 pl-[9px] pr-3 text-left text-[12px] leading-[17px] text-[var(--text-muted)] outline-none transition-colors hover:bg-[var(--bg-hover)] focus-visible:ring-1 focus-visible:ring-[var(--accent-cyan)]/60"
    >
      <Arrow size={14} aria-hidden="true" className="shrink-0 text-[var(--accent-amber-text)]" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 gap-1">
          <span className="truncate font-medium text-[var(--text-primary)]">{ask.label}</span>
          <span className={`shrink-0 ${AGENT_STATE_TONE["needs-you"]}`}>
            {AGENT_STATE_LABEL["needs-you"].toLowerCase()}
          </span>
        </span>
        {question && <span className="truncate text-[11.5px] text-[var(--text-secondary)]">{question}</span>}
      </span>
      {count > 1 ? (
        <span className="shrink-0 text-[11px] tabular-nums" title={`${count - 1} more waiting`}>
          +{count - 1}
        </span>
      ) : (
        <SidebarAgentElapsed agent={ask.agent} />
      )}
    </button>
  );
}

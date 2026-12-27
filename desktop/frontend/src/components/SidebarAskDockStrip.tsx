import { AGENT_STATE_LABEL, AGENT_STATE_TONE } from "../agentStatus";
import { problemsText, type AskDock } from "../sidebarAskDock";
import { SidebarAgentElapsed } from "./SidebarAgentElapsed";
import { SidebarEdgeStrip } from "./SidebarEdgeStrip";

interface SidebarAskDockStripProps {
  dock: AskDock;
  question?: string;
  onUnfold: () => void;
}

/** A docked question folded away: who waits and on what, a click from the whole
 *  of it. */
export function SidebarAskDockStrip({ dock, question, onUnfold }: SidebarAskDockStripProps) {
  const { ask, end, count, problems = 0 } = dock;
  const rest = count - 1 + problems;
  const restText = [count > 1 && `${count - 1} more waiting`, problems > 0 && problemsText(problems, end)];
  return (
    <SidebarEdgeStrip end={end} tone="text-[var(--accent-amber-text)]" title={question} onClick={onUnfold}>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 gap-1">
          <span className="truncate font-medium text-[var(--text-primary)]">{ask.label}</span>
          <span className={`shrink-0 ${AGENT_STATE_TONE["needs-you"]}`}>
            {AGENT_STATE_LABEL["needs-you"].toLowerCase()}
          </span>
        </span>
        {question && <span className="truncate text-[11.5px] text-[var(--text-secondary)]">{question}</span>}
      </span>
      {rest > 0 ? (
        <span className="shrink-0 text-[11px] tabular-nums" title={restText.filter(Boolean).join("\n")}>
          +{rest}
        </span>
      ) : (
        <SidebarAgentElapsed agent={ask.agent} />
      )}
    </SidebarEdgeStrip>
  );
}

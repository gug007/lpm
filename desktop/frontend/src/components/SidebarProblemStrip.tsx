import { LIMIT_LABEL, LIMIT_TONE } from "../agentLimit";
import { AGENT_STATE_LABEL } from "../agentStatus";
import { agentName } from "../sidebarAgents";
import type { ListEnd, SidebarAsk } from "../sidebarAskDock";
import { AgentLimitChip } from "./AgentLimitChip";
import { SidebarAgentElapsed } from "./SidebarAgentElapsed";
import { SidebarEdgeStrip } from "./SidebarEdgeStrip";

interface SidebarProblemStripProps {
  end: ListEnd;
  problem: SidebarAsk;
  /** How many more stopped past the same end. */
  more: number;
  onOpen: () => void;
}

/** An agent that stopped on a problem past an end of the project list: which
 *  one, where and how long ago, a click from its tab. */
export function SidebarProblemStrip({ end, problem, more, onOpen }: SidebarProblemStripProps) {
  const { agent, label } = problem;
  const tone = agent.limit ? LIMIT_TONE : "text-[var(--accent-red-text)]";
  const word = agent.limit ? LIMIT_LABEL : AGENT_STATE_LABEL.error;
  return (
    <SidebarEdgeStrip end={end} tone={tone} title={`${word} — ${agentName(agent)} in ${label}`} onClick={onOpen}>
      <span className="flex min-w-0 flex-1 gap-1">
        <span className="min-w-0 truncate font-medium text-[var(--text-primary)]">{agentName(agent)}</span>
        {!agent.limit && <span className={`shrink-0 ${tone}`}>{word.toLowerCase()}</span>}
        <span className="min-w-0 truncate">in {label}</span>
      </span>
      {more > 0 && (
        <span className="shrink-0 text-[11px] tabular-nums" title={`${more} more stopped`}>
          +{more}
        </span>
      )}
      {agent.limit ? (
        <AgentLimitChip limit={agent.limit} />
      ) : (
        <span className="flex shrink-0 text-[11px]">
          <SidebarAgentElapsed agent={agent} />
        </span>
      )}
    </SidebarEdgeStrip>
  );
}

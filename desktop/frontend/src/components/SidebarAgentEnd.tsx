import type { SidebarAgentRow } from "../sidebarAgents";
import { AgentLimitChip } from "./AgentLimitChip";
import { AgentScheduledChip } from "./AgentScheduledChip";
import { AgentShellChip } from "./AgentShellChip";
import { AgentStateIcon } from "./AgentStateIcon";
import { SidebarAgentElapsed } from "./SidebarAgentElapsed";

/** What an agent's line ends with, beside a name that wears its state: a mark
 *  and how long it took, or what a paused one waits on and for how long. A
 *  finished one that will start again by itself says that instead of its mark,
 *  and one whose plan ran out counts down to its reset. */
export function SidebarAgentEnd({ agent, className = "" }: { agent: SidebarAgentRow; className?: string }) {
  if (agent.limit && agent.state === "error") return <AgentLimitChip limit={agent.limit} className={className} />;
  return (
    <>
      {agent.pause ? (
        <AgentShellChip pause={agent.pause} className={className} />
      ) : agent.scheduled ? (
        <AgentScheduledChip className={className} />
      ) : (
        <span className={`flex shrink-0 ${className}`}>
          <AgentStateIcon state={agent.state} muted={agent.seenAt !== undefined} />
        </span>
      )}
      {/* Holds a sliver of room even with no clock, so buttons that take its
          place never sit over the name. */}
      <span className={`min-w-1.5 ${className}`}>
        <SidebarAgentElapsed agent={agent} />
      </span>
    </>
  );
}

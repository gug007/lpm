import type { PlannedMove } from "../agentMovePlan";
import { MoveAgentRow } from "./MoveAgentRow";

interface MoveAgentsListProps {
  agents: PlannedMove[];
  // Unticked: they could go, and stay.
  kept: ReadonlySet<string>;
  onKeep: (terminalId: string, stays: boolean) => void;
}

// The agents a move would take, then the ones that stay and why.
export function MoveAgentsList({ agents, kept, onKeep }: MoveAgentsListProps) {
  return (
    <ul className="mt-3 max-h-[40vh] divide-y divide-[var(--border)] overflow-y-auto rounded-lg border border-[var(--border)]">
      {agents.map((agent) => (
        <MoveAgentRow
          key={agent.terminalId}
          agent={agent}
          ticked={!kept.has(agent.terminalId)}
          onTick={(on) => onKeep(agent.terminalId, !on)}
        />
      ))}
    </ul>
  );
}

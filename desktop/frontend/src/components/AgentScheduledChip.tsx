import { Clock } from "lucide-react";
import { SCHEDULED_LABEL } from "../openAgentLines";
import { AGENT_CHIP } from "./agentChip";

/** In place of a finished agent's check while it has something scheduled: it
 *  will start on it by itself. */
export function AgentScheduledChip({ className = "" }: { className?: string }) {
  return (
    <span
      data-agent-scheduled=""
      className={`${AGENT_CHIP} bg-[color-mix(in_srgb,var(--accent-cyan)_14%,transparent)] text-[var(--accent-cyan-text)] ${className}`}
    >
      <Clock size={10} aria-hidden="true" />
      {SCHEDULED_LABEL}
    </span>
  );
}

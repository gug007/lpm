import { Hourglass } from "lucide-react";
import { limitIsOver, type AgentLimit } from "../agentLimit";
import { limitWords } from "../agentLimitNote";
import { useNow } from "../hooks/useNow";
import { AGENT_CHIP } from "./agentChip";

/** In place of a stopped agent's mark and clock when its plan ran out: how long
 *  until it resets, then that the agent can go on. */
export function AgentLimitChip({ limit, className = "" }: { limit: AgentLimit; className?: string }) {
  const now = useNow(limit.resetsAt > 0, 60_000);
  const over = limitIsOver(limit, now);
  return (
    <span
      data-agent-limit=""
      className={`${AGENT_CHIP} tabular-nums ${
        over
          ? "bg-[color-mix(in_srgb,var(--accent-green)_16%,transparent)] text-[var(--accent-green-text)]"
          : "bg-[color-mix(in_srgb,var(--accent-amber)_16%,transparent)] text-[var(--accent-amber-text)]"
      } ${className}`}
    >
      <Hourglass size={10} aria-hidden="true" />
      {limitWords(limit, now)}
    </span>
  );
}

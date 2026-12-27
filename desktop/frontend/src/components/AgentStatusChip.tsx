import { PAUSED_LABEL, PAUSED_TONE, shellsLabel } from "../agentPause";
import { AGENT_STATE_LABEL, AGENT_STATE_TONE } from "../agentStatus";
import { formatDuration } from "../jobsFormat";
import { useSecondsClock } from "../hooks/useSecondsClock";
import type { PaneAgentStatus } from "../hooks/usePaneStatus";
import { AgentStateDot } from "./AgentStateDot";

/** "● Working  2m 30s" — what the agent in a terminal is doing, and how long it
 *  has been doing it; "● Paused  1 shell" while it sits waiting on one. Ticks
 *  off the shared seconds clock, so only this label re-renders. */
export function AgentStatusChip({
  status,
  className = "",
  mutedClassName = "text-[var(--composer-fg-muted)]",
  showElapsed = true,
}: {
  status: PaneAgentStatus;
  className?: string;
  mutedClassName?: string;
  showElapsed?: boolean;
}) {
  const { pause } = status;
  const frozen = status.until !== undefined;
  const now = useSecondsClock(frozen || !showElapsed || !!pause);
  const label = pause ? PAUSED_LABEL : AGENT_STATE_LABEL[status.state];
  const elapsed = !showElapsed
    ? null
    : pause
      ? shellsLabel(pause)
      : status.since === null
        ? null
        : formatDuration(Math.max(0, (status.until ?? now) - status.since) / 1000);

  return (
    <span
      className={`flex min-w-0 items-center gap-1.5 text-[11px] font-medium ${className}`}
    >
      <AgentStateDot status={status} />
      <span className={`truncate ${pause ? PAUSED_TONE : AGENT_STATE_TONE[status.state]}`}>{label}</span>
      {elapsed !== null && (
        <span className={`shrink-0 tabular-nums ${mutedClassName}`}>
          {frozen ? `took ${elapsed}` : elapsed}
        </span>
      )}
    </span>
  );
}

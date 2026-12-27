import { PAUSED_LABEL, PAUSED_TONE, shellsLabel } from "../agentPause";
import { AGENT_STATE_LABEL, AGENT_STATE_TONE } from "../agentStatus";
import { useSecondsClock } from "../hooks/useSecondsClock";
import type { PaneAgentStatus } from "../hooks/usePaneStatus";
import { shortDuration } from "../jobsFormat";
import { AgentStateDot } from "./AgentStateDot";

/** "Needs you · 4m": what a tab's agent is doing and for how long, at the end of
 *  a row that lists the tab. A finish the user has `seen` drops the color, as it
 *  does in the sidebar. */
export function TabAgentState({
  status,
  seen = false,
  dot = false,
  className = "",
}: {
  status: PaneAgentStatus;
  seen?: boolean;
  dot?: boolean;
  className?: string;
}) {
  const { pause } = status;
  const now = useSecondsClock(status.until !== undefined || !!pause);
  const time = pause
    ? shellsLabel(pause)
    : status.since === null
      ? null
      : shortDuration((status.until ?? now) - status.since);
  const tone = seen ? "text-[var(--text-muted)]" : pause ? PAUSED_TONE : AGENT_STATE_TONE[status.state];
  const label = pause ? PAUSED_LABEL : AGENT_STATE_LABEL[status.state];
  return (
    <span className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap tabular-nums ${className}`}>
      {dot && <AgentStateDot status={status} muted={seen} />}
      <span className={tone}>{time === null ? label : `${label}${dot ? " " : " · "}${time}`}</span>
    </span>
  );
}

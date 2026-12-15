import { PAUSED_LABEL, PAUSED_TONE, shellsLabel } from "../agentPause";
import { AGENT_STATE_LABEL, AGENT_STATE_TONE } from "../agentStatus";
import { formatDuration } from "../jobsFormat";
import { useSecondsClock } from "../hooks/useSecondsClock";
import type { PaneAgentStatus } from "../hooks/usePaneStatus";
import { ShimmerIcon } from "./ShimmerIcon";

// The dot carries the same animation as the text (AGENT_STATE_TONE) but cannot
// share the class: the text span paints its gradient through
// `-webkit-text-fill-color: transparent`, which a nested dot would inherit, so
// the dot sits outside it and cycles the palette as a working tab's icon does.
const DOT: Record<PaneAgentStatus["state"], string> = {
  working: "",
  "needs-you": "sidebar-waiting bg-current",
  error: "bg-[var(--accent-red)]",
  done: "bg-[var(--accent-blue)]",
};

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
  const shimmer = !pause && status.state === "working";
  const dot = pause ? "bg-[var(--accent-violet)]" : DOT[status.state];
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
      {shimmer ? (
        <ShimmerIcon className="shrink-0">
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
        </ShimmerIcon>
      ) : (
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
      )}
      <span className={`truncate ${pause ? PAUSED_TONE : AGENT_STATE_TONE[status.state]}`}>{label}</span>
      {elapsed !== null && (
        <span className={`shrink-0 tabular-nums ${mutedClassName}`}>
          {frozen ? `took ${elapsed}` : elapsed}
        </span>
      )}
    </span>
  );
}

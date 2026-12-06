import { useSecondsClock } from "../../hooks/useSecondsClock";
import { formatDuration } from "../../jobsFormat";

// How long a step has been running, counted from when the agent started it.
export function ConversationStepClock({ since, className = "ml-auto" }: { since: number; className?: string }) {
  useSecondsClock();
  return (
    <span className={`${className} shrink-0 tabular-nums text-[var(--text-muted)]`}>
      {formatDuration(Math.max(0, Math.floor((Date.now() - since) / 1000)))}
    </span>
  );
}

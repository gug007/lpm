import { useNow } from "../../hooks/useNow";
import { formatDuration } from "../../jobsFormat";

// How long a command has been running, counted from when the agent started it.
export function ConversationStepClock({ since }: { since: number }) {
  const now = useNow(true, 1000);
  return (
    <span className="ml-auto shrink-0 tabular-nums text-[var(--text-muted)]">
      {formatDuration(Math.floor((now - since) / 1000))}
    </span>
  );
}

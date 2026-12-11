import { useNow } from "../../hooks/useNow";
import { shortDuration } from "../../jobsFormat";

// How long the agent has waited on an answer, ticking.
export function ConversationAskWait({ since }: { since: number }) {
  const now = useNow(true, 1000);
  return (
    <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
      <span aria-hidden="true">· </span>
      waiting {shortDuration(now - since)}
    </span>
  );
}

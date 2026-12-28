import { useNow } from "../../hooks/useNow";
import { shortDuration } from "../../jobsFormat";

// How long the agent has waited on an answer, ticking. `first`, with nothing
// before it to part it from, and on a narrow card only the time.
export function ConversationAskWait({ since, first = false }: { since: number; first?: boolean }) {
  const now = useNow(true, 1000);
  return (
    <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
      {!first && <span aria-hidden="true">· </span>}
      <span className={first ? "@max-sm:sr-only" : undefined}>waiting </span>
      {shortDuration(now - since)}
    </span>
  );
}

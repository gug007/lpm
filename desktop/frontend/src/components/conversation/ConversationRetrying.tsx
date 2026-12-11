import type { AgentSessionProvider } from "../../agentSession";
import type { HeldRetry } from "../../conversation/agentHeld";
import { formatDuration } from "../../jobsFormat";
import { AgentGlyph } from "../terminal/AgentGlyph";

// The agent can't get its answer and tries again by itself: why, when it next
// does, and how many tries it has left before the turn stops.
export function ConversationRetrying({ agent, held }: { agent: AgentSessionProvider; held: HeldRetry }) {
  return (
    <p className="flex min-w-0 items-center gap-2 text-[13px]">
      <AgentGlyph agent={agent} size={12} />
      <span className="shrink-0 font-semibold text-[var(--accent-amber-text)]">Retrying</span>
      <span className="min-w-0 truncate text-[var(--text-secondary)]" title={held.reason}>
        {held.reason}
      </span>
      <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
        <span aria-hidden="true">· </span>
        {held.secs > 0 ? `in ${formatDuration(held.secs)}` : "now"}
      </span>
      <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
        <span aria-hidden="true">· </span>
        attempt {held.attempt} of {held.of}
      </span>
    </p>
  );
}

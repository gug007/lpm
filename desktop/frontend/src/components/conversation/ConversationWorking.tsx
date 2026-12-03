import { formatDuration } from "../../jobsFormat";
import { PAUSED_LABEL, PAUSED_TONE, shellsLabel } from "../../agentPause";
import type { AgentSessionProvider } from "../../agentSession";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";
import { useNow } from "../../hooks/useNow";
import { AgentGlyph } from "../terminal/AgentGlyph";

// The agent at work, and for how long, under its newest entry: its mark turns
// while it works and stands still while it's paused.
export function ConversationWorking({ status, agent }: { status: PaneAgentStatus; agent: AgentSessionProvider }) {
  const now = useNow(status.since !== null, 1000);
  const elapsed = status.since !== null ? formatDuration(Math.floor((now - status.since) / 1000)) : null;
  if (status.pause) {
    return (
      <p className="flex items-center gap-2 text-[13px]">
        <AgentGlyph agent={agent} size={14} />
        <span className={`font-semibold ${PAUSED_TONE}`}>{PAUSED_LABEL}</span>
        <span className="text-[var(--text-muted)]">{shellsLabel(status.pause)}</span>
      </p>
    );
  }
  return (
    <p className="flex items-center gap-2 text-[13px]">
      <span className="flex motion-safe:animate-[spin_2.4s_linear_infinite]">
        <AgentGlyph agent={agent} size={14} />
      </span>
      <span className="sidebar-shimmer font-semibold">Working</span>
      {elapsed && <span className="tabular-nums text-[var(--text-muted)]">{elapsed}</span>}
    </p>
  );
}

import { formatDuration } from "../../jobsFormat";
import { PAUSED_LABEL, PAUSED_TONE, shellsLabel } from "../../agentPause";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";
import { useNow } from "../../hooks/useNow";

// The agent at work, and for how long, under its newest entry.
export function ConversationWorking({ status }: { status: PaneAgentStatus }) {
  const now = useNow(status.since !== null, 1000);
  const elapsed = status.since !== null ? formatDuration(Math.floor((now - status.since) / 1000)) : null;
  if (status.pause) {
    return (
      <p className="flex items-center gap-2 text-[13px]">
        <span className={`font-semibold ${PAUSED_TONE}`}>{PAUSED_LABEL}</span>
        <span className="text-[var(--text-muted)]">{shellsLabel(status.pause)}</span>
      </p>
    );
  }
  return (
    <p className="flex items-center gap-2 text-[13px]">
      <span className="sidebar-shimmer font-semibold">Working</span>
      {elapsed && <span className="tabular-nums text-[var(--text-muted)]">{elapsed}</span>}
    </p>
  );
}

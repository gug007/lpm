import type { WorkingActivity } from "../../conversation/activity";
import { formatDuration } from "../../jobsFormat";
import { PAUSED_LABEL, PAUSED_TONE, shellsLabel } from "../../agentPause";
import type { AgentSessionProvider } from "../../agentSession";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";
import { useNow } from "../../hooks/useNow";
import { AgentGlyph } from "../terminal/AgentGlyph";
import { MONO } from "./conversationScope";

// The agent at work under its newest entry: what it's at ("Reading page.tsx")
// and for how long. Its mark breathes while it works and stands still while
// it's paused.
export function ConversationWorking({
  status,
  agent,
  activity,
}: {
  status: PaneAgentStatus;
  agent: AgentSessionProvider;
  activity: WorkingActivity | null;
}) {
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
    <p className="flex min-w-0 items-center gap-2 text-[13px]">
      <span className="flex shrink-0 motion-safe:animate-[conversation-breathe_1.8s_ease-in-out_infinite]">
        <AgentGlyph agent={agent} size={14} />
      </span>
      <span className="conversation-sheen shrink-0 font-semibold">{activity?.verb ?? "Working"}</span>
      {activity?.subject && (
        <span className={`min-w-0 truncate text-[var(--text-muted)] ${activity.code ? MONO : ""}`}>
          {activity.subject}
        </span>
      )}
      {elapsed && (
        <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
          <span aria-hidden="true">· </span>
          {elapsed}
        </span>
      )}
    </p>
  );
}

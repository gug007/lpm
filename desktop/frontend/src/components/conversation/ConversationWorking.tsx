import { useLayoutEffect, useRef } from "react";
import type { WorkingActivity } from "../../conversation/activity";
import { tokensLabel } from "../../conversation/replyMeta";
import { useAgentHeld } from "../../conversation/useAgentHeld";
import { formatDuration } from "../../jobsFormat";
import { PAUSED_LABEL, PAUSED_TONE, shellsLabel } from "../../agentPause";
import type { AgentSessionProvider } from "../../agentSession";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";
import { useNow } from "../../hooks/useNow";
import { AgentGlyph } from "../terminal/AgentGlyph";
import { ConversationRetrying } from "./ConversationRetrying";
import { MONO } from "./conversationScope";

// When the first letter lights: its peak meets the mark's full breath.
const WAVE_START_S = 0.65;
const WAVE_STEP_S = 0.06;

// The agent at work under its newest entry: what it's at ("Reading page.tsx"),
// for how long and what it has written so far, as the terminal's line says.
// Its mark breathes while it works, a wave runs through the verb's letters each
// time the mark reaches full size, and both stand still while it's paused.
export function ConversationWorking({
  status,
  agent,
  activity,
  tokens,
  terminalId,
}: {
  status: PaneAgentStatus;
  agent: AgentSessionProvider;
  activity: WorkingActivity | null;
  tokens?: number;
  /** The tab's terminal while the chat shows: only its screen tells of a failed request tried again. */
  terminalId?: string;
}) {
  const waiting = !activity || activity.verb === "Thinking";
  const held = useAgentHeld(terminalId, agent === "claude" && waiting && !status.pause);
  const now = useNow(status.since !== null, 1000);
  const elapsed = status.since !== null ? formatDuration(Math.floor((now - status.since) / 1000)) : null;
  const verb = activity?.verb ?? "Working";
  const paused = Boolean(status.pause);
  const line = useRef<HTMLParagraphElement>(null);
  // Every animation on the line keeps the page's clock, so a letter added when
  // the verb changes, or a line shown again after a pause, ripples in step
  // with the breath.
  useLayoutEffect(() => {
    for (const animation of line.current?.getAnimations?.({ subtree: true }) ?? []) {
      animation.startTime = 0;
    }
  }, [verb, paused, held]);
  if (status.pause) {
    return (
      <p className="flex items-center gap-2 text-[13px]">
        <AgentGlyph agent={agent} size={12} />
        <span className={`font-semibold ${PAUSED_TONE}`}>{PAUSED_LABEL}</span>
        <span className="text-[var(--text-muted)]">{shellsLabel(status.pause)}</span>
      </p>
    );
  }
  if (held?.kind === "retry") return <ConversationRetrying agent={agent} held={held} />;
  return (
    <p ref={line} className="flex min-w-0 items-center gap-2 text-[13px]">
      <span className="flex shrink-0 motion-safe:animate-[conversation-breathe_1.8s_ease-in-out_infinite]">
        <AgentGlyph agent={agent} size={12} />
      </span>
      <span className="shrink-0 font-semibold">
        <span className="sr-only">{verb}</span>
        <span aria-hidden="true">
          {Array.from(verb, (letter, i) => (
            <span
              key={i}
              className="conversation-wave"
              style={{ animationDelay: `${(WAVE_START_S + i * WAVE_STEP_S).toFixed(2)}s` }}
            >
              {letter}
            </span>
          ))}
        </span>
      </span>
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
      {tokens !== undefined && (
        <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
          <span aria-hidden="true">· ↓ </span>
          {tokensLabel(tokens)}
        </span>
      )}
    </p>
  );
}

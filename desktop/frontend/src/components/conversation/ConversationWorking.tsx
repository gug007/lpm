import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { WorkingActivity } from "../../conversation/activity";
import { tokensLabel } from "../../conversation/replyMeta";
import { useAgentHeld } from "../../conversation/useAgentHeld";
import { PAUSED_LABEL, PAUSED_TONE, shellsLabel } from "../../agentPause";
import type { AgentSessionProvider } from "../../agentSession";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";
import { AgentGlyph } from "../terminal/AgentGlyph";
import { ConversationRetrying } from "./ConversationRetrying";
import { ConversationStepClock } from "./ConversationStepClock";
import { MONO } from "./conversationScope";

// When the first letter lights: its peak meets the mark's full breath.
const WAVE_START_S = 0.65;
const WAVE_STEP_S = 0.06;

// The agent at work under its newest entry: what it's at ("Reading page.tsx"),
// for how long and what it has written so far, as the terminal's line says. A
// command has a time of its own on its row, so the turn's says that it's that.
// Its mark breathes while it works, a wave runs through the verb's letters each
// time the mark reaches full size, and both stand still while it's paused.
export function ConversationWorking({
  status,
  agent,
  activity,
  tokens,
  terminalId,
  covered,
}: {
  status: PaneAgentStatus;
  agent: AgentSessionProvider;
  activity: WorkingActivity | null;
  tokens?: number;
  /** The tab's terminal while the chat shows: only its screen tells of a failed request tried again. */
  terminalId?: string;
  /** Under an open subagent's chat, where it can't be seen. */
  covered?: boolean;
}) {
  const waiting = !activity || activity.verb === "Thinking";
  const held = useAgentHeld(terminalId, agent === "claude" && waiting && !status.pause);
  const verb = activity?.verb ?? "Working";
  const paused = Boolean(status.pause);
  const [line, setLine] = useState<HTMLParagraphElement | null>(null);
  const onScreen = useRef(true);
  const under = useRef(false);
  // Every animation on the line keeps the page's clock, so a letter added when
  // the verb changes, or a line shown again after a pause or a scroll away,
  // ripples in step with the breath. Scrolled out of sight, under a subagent's
  // chat or with the window hidden, they hold still.
  const sync = () => {
    const seen = onScreen.current && !under.current && !document.hidden;
    for (const animation of line?.getAnimations?.({ subtree: true }) ?? []) {
      if (seen) animation.startTime = 0;
      else animation.pause();
    }
  };
  useLayoutEffect(() => {
    under.current = Boolean(covered);
    sync();
  }, [line, verb, paused, held, covered]);
  useEffect(() => {
    if (!line) return;
    document.addEventListener("visibilitychange", sync);
    const io =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver((entries) => {
            onScreen.current = entries[entries.length - 1].isIntersecting;
            sync();
          });
    io?.observe(line);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      io?.disconnect();
    };
  }, [line]);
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
    <p ref={setLine} className="flex min-w-0 items-center gap-2 text-[13px]">
      <span className="flex shrink-0 motion-safe:animate-[conversation-breathe_1.8s_ease-in-out_infinite]">
        <AgentGlyph agent={agent} size={12} />
      </span>
      <span className="shrink-0 font-semibold">
        <span className="sr-only">{verb}</span>
        <span aria-hidden="true">
          {Array.from(verb, (letter, i) => (
            <span key={i} className="conversation-wave">
              {letter}
              <span
                className="conversation-wave-lit"
                style={{ animationDelay: `${(WAVE_START_S + i * WAVE_STEP_S).toFixed(2)}s` }}
              >
                {letter}
              </span>
            </span>
          ))}
        </span>
      </span>
      {activity?.subject && (
        <span className={`min-w-0 truncate text-[var(--text-muted)] ${activity.code ? MONO : ""}`}>
          {activity.subject}
        </span>
      )}
      {status.since !== null && (
        <ConversationStepClock
          since={status.since}
          covered={covered}
          lead={
            <>
              <span aria-hidden="true">· </span>
              {activity?.command && "turn "}
            </>
          }
        />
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

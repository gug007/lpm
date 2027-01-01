import { PAUSED_LABEL, PAUSED_TONE, shellsMore, wakesLabel, type AgentPause } from "../../agentPause";
import type { AgentSessionProvider } from "../../agentSession";
import { AgentGlyph } from "../terminal/AgentGlyph";
import { Tooltip } from "../ui/Tooltip";
import { MONO } from "./conversationScope";

// A turn that stopped beside background commands: what it waits on, and that
// nobody has to start it again. It stands still, as the agent does.
export function ConversationPaused({ agent, pause }: { agent: AgentSessionProvider; pause: AgentPause }) {
  const more = shellsMore(pause);
  const list = (
    <span className={`flex flex-col gap-1 ${MONO}`}>
      {pause.shells.map((shell, i) => (
        <span key={i} className="break-words">
          {shell}
        </span>
      ))}
    </span>
  );
  return (
    <div className="flex min-w-0 items-center gap-2 text-[13px]">
      <AgentGlyph agent={agent} size={12} />
      <span className={`shrink-0 font-semibold ${PAUSED_TONE}`}>{PAUSED_LABEL}</span>
      <Tooltip content={list} wide side="top" align="start" delay={150} triggerClassName="flex min-w-0 items-center gap-2">
        <span className={`min-w-0 truncate text-[var(--text-secondary)] ${MONO}`}>{pause.shells[0]}</span>
        {more && <span className="shrink-0 text-[var(--text-secondary)]">{more}</span>}
      </Tooltip>
      <span className="shrink-0 text-[var(--text-muted)]">
        <span aria-hidden="true">· </span>
        {wakesLabel(pause)}
      </span>
    </div>
  );
}

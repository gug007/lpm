import { count } from "../../count";
import { hasReported, type TrayAgent } from "../../conversation/agentsTray";
import { ConversationMark } from "./ConversationMark";
import { MONO } from "./conversationScope";
import { trayStep, trayTone } from "./ConversationTrayRow";
import { useAgentTime } from "./useAgentTime";

// Under an agent's own chat: what it's at while it works, or how it ended, its
// report with `main`, the agent that sent it off, once that has it.
export function ConversationAgentStatus({ agent, main }: { agent: TrayAgent; main: string }) {
  const { item, state } = agent;
  const time = useAgentTime(item, trayTone(state));
  const steps = item.agent?.steps;
  if (state === "working") {
    return (
      <p className="flex min-w-0 items-center gap-2 text-[13px]">
        <ConversationMark tone="running" />
        <span className="shrink-0 font-semibold">Working</span>
        {item.agent?.now && <span className={`min-w-0 truncate text-[var(--text-muted)] ${MONO}`}>{item.agent.now}</span>}
        {time && <span className="shrink-0 tabular-nums text-[var(--text-muted)]">· {time}</span>}
      </p>
    );
  }
  if (state === "failed") {
    return (
      <p className="flex min-w-0 items-center gap-2 text-[13px] text-[var(--accent-red-text)]">
        <ConversationMark tone="failed" />
        <span className="min-w-0 truncate">Failed{item.note ? ` · ${item.note}` : ""}</span>
      </p>
    );
  }
  if (state === "stopped") {
    return (
      <p className="flex min-w-0 items-center gap-2 text-[13px] text-[var(--text-muted)]">
        <ConversationMark tone="stopped" />
        <span className="min-w-0 truncate">{trayStep(agent)}</span>
      </p>
    );
  }
  const said = [
    time ? `Back after ${time}` : "Back",
    steps !== undefined && count(steps, "step", "steps"),
    hasReported(item) && `its report went to ${main}`,
  ];
  return (
    <p className="flex min-w-0 items-center gap-2 text-[13px] text-[var(--accent-green-text)]">
      <ConversationMark tone="done" />
      <span className="min-w-0 truncate">{said.filter(Boolean).join(" · ")}</span>
    </p>
  );
}

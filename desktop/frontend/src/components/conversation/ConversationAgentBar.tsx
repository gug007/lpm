import { ArrowLeft } from "lucide-react";
import { agentMeta, type TrayAgent } from "../../conversation/agentsTray";
import { trayTone } from "./ConversationTrayRow";
import { useAgentTime } from "./useAgentTime";

// Across the top of an agent's own chat: the way back to main, what the agent
// was asked, and its kind, time and steps.
export function ConversationAgentBar({ agent, onBack }: { agent: TrayAgent; onBack: () => void }) {
  const time = useAgentTime(agent.item, trayTone(agent.state));
  return (
    <div className="flex h-[38px] shrink-0 items-center gap-2.5 border-b border-[var(--border)] px-4 text-[13px]">
      <button
        type="button"
        onClick={onBack}
        className="flex h-[26px] shrink-0 items-center gap-1 rounded-md border border-[var(--border)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
      >
        <ArrowLeft size={12} aria-hidden="true" />
        main
      </button>
      <span className="min-w-0 shrink truncate font-semibold text-[var(--text-primary)]">{agent.name}</span>
      <span className="min-w-0 flex-1 truncate text-[var(--text-muted)]">· {agentMeta(agent.item, time)}</span>
      <span className="shrink-0 text-xs text-[var(--text-muted)]">Esc to go back</span>
    </div>
  );
}

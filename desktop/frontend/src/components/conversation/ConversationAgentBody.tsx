import { useContext } from "react";
import { agentMeta, hasChat } from "../../conversation/agentsTray";
import { plainText } from "../../conversation/plainText";
import type { ToolItem } from "../../conversation/types";
import { agentTone, ConversationMark } from "./ConversationMark";
import { ConversationStepDetail } from "./ConversationStepDetail";
import { ConversationScopeContext, LINK_BUTTON, MONO, useConversationState } from "./conversationScope";
import { useAgentTime } from "./useAgentTime";
import { useKept } from "./useKept";

// Under a subagent's name on its card: how long it took and the start of what
// it found. While it works, how long it has been at it, its steps so far and
// the newest of them, where the agent says.
export function ConversationAgentBody({ item }: { item: ToolItem }) {
  const live = useConversationState((state) => state.live);
  const revealed = useConversationState((state) => state.revealed);
  const openAgent = useContext(ConversationScopeContext)?.openAgent;
  const [open, setOpen] = useKept(`agent:${item.id}`);
  const run = item.agent ?? {};
  const tone = agentTone(item, live);
  const failed = item.state === "failed";
  const time = useAgentTime(item, tone);
  const report = run.report ? plainText(run.report) : "";
  return (
    <div className="-mt-0.5 flex min-w-0 flex-col gap-1 px-3 pb-2.5">
      <p className="flex min-w-0 items-center gap-1.5 text-xs text-[var(--text-muted)]">
        <ConversationMark tone={tone} />
        <span className="min-w-0">
          {agentMeta(item, time)}
          {item.note && <span className={failed ? "text-[var(--accent-red-text)]" : ""}> · {item.note}</span>}
        </span>
      </p>
      {tone === "running" && run.now && (
        <p className={`min-w-0 truncate text-[var(--text-secondary)] ${MONO}`}>{run.now}</p>
      )}
      {report && (
        <p className={`${revealed ? "" : "line-clamp-3"} select-text text-[13px] leading-[1.5] text-[var(--text-secondary)]`}>
          {report}
        </p>
      )}
      <div className="flex items-center gap-4">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={LINK_BUTTON}>
          {`${open ? "Hide" : "Show"} ${report ? "the full report" : "details"}`}
        </button>
        {openAgent && hasChat(item) && (
          <button type="button" onClick={() => openAgent(item.id)} className={LINK_BUTTON}>
            Open its chat
          </button>
        )}
      </div>
      {open && (
        <div className="-mx-3 -mb-2.5">
          <ConversationStepDetail item={item} />
        </div>
      )}
    </div>
  );
}

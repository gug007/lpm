import { memo, useContext } from "react";
import { count } from "../../count";
import { capitalized } from "../../generate";
import { hasChat } from "../../conversation/agentsTray";
import { firstSentence } from "../../conversation/plainText";
import type { ToolItem } from "../../conversation/types";
import { ConversationFoldRow } from "./ConversationFoldRow";
import { agentTone, ConversationMark } from "./ConversationMark";
import { ConversationStepDetail } from "./ConversationStepDetail";
import { ConversationScopeContext, FAILED_TINT, MONO, useConversationState } from "./conversationScope";
import { useAgentTime } from "./useAgentTime";
import { useKept } from "./useKept";

// One subagent among those sent off together: what it was asked, its kind,
// and while it works the step it's on, once it's back how many it took and the
// first thing it reports. It opens to what it was asked and what it found.
export const ConversationAgentRow = memo(function ConversationAgentRow({ item }: { item: ToolItem }) {
  const live = useConversationState((state) => state.live);
  const openAgent = useContext(ConversationScopeContext)?.openAgent;
  const [open, setOpen] = useKept(`agent:${item.id}`);
  const run = item.agent ?? {};
  const tone = agentTone(item, live);
  const time = useAgentTime(item, tone);
  const found = tone !== "running" && !open && run.report ? firstSentence(run.report) : "";
  const doing =
    tone === "running" ? run.now : run.steps !== undefined ? count(run.steps, "step", "steps") : undefined;
  return (
    <div className={item.state === "failed" ? FAILED_TINT : undefined}>
      <ConversationFoldRow
        open={open}
        onToggle={() => setOpen(!open)}
        aside={
          openAgent &&
          hasChat(item) && (
            <button
              type="button"
              onClick={() => openAgent(item.id)}
              title="Open this agent's chat"
              className="ml-1 h-6 shrink-0 rounded-md px-2 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              Open chat
            </button>
          )
        }
      >
        <ConversationMark tone={tone} />
        <span className="min-w-0 shrink truncate text-[var(--text-primary)]">{item.subject || item.verb}</span>
        {run.kind && <span className="shrink-0 text-[var(--text-muted)]">· {capitalized(run.kind)}</span>}
        {doing && (
          <span
            className={`min-w-0 flex-1 truncate text-[var(--text-muted)] ${tone === "running" ? MONO : ""}`}
          >
            · {doing}
          </span>
        )}
        {item.note && item.state === "failed" && (
          <span className="min-w-0 shrink truncate text-[var(--accent-red-text)]">· {item.note}</span>
        )}
        {time && <span className="ml-auto shrink-0 tabular-nums text-xs text-[var(--text-muted)]">{time}</span>}
      </ConversationFoldRow>
      {found && (
        <p title={found} className="-mt-[3px] select-text truncate pb-2 pl-8 pr-3 text-[12.5px] leading-4 text-[var(--text-secondary)]">
          {found}
        </p>
      )}
      {open && <ConversationStepDetail item={item} />}
    </div>
  );
});

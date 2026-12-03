import { Bot } from "lucide-react";
import { count } from "../../count";
import { capitalized } from "../../generate";
import { useNow } from "../../hooks/useNow";
import { formatDuration } from "../../jobsFormat";
import { plainText } from "../../conversation/plainText";
import type { ToolItem } from "../../conversation/types";
import { ConversationMark, markTone } from "./ConversationMark";
import { ConversationStepDetail } from "./ConversationStepDetail";
import { LINK_BUTTON, MONO, SURFACE, useConversationState } from "./conversationScope";
import { useKept } from "./useKept";

const kindLabel = (kind?: string) => (kind ? `${capitalized(kind)} agent` : "Agent");

// A subagent the agent sent off, on a card of its own: what it was asked, how
// long it took, and the start of what it found. While it works, how long it has
// been at it, its steps so far and the newest of them, where the agent says.
export function ConversationAgent({ item }: { item: ToolItem }) {
  const live = useConversationState((state) => state.live);
  const revealed = useConversationState((state) => state.revealed);
  const [open, setOpen] = useKept(`agent:${item.id}`);
  const run = item.agent ?? {};
  const tone = markTone(item.state, live);
  const failed = item.state === "failed";
  const now = useNow(tone === "running" && item.at !== undefined, 1000);
  const time =
    tone === "running"
      ? item.at !== undefined
        ? formatDuration(Math.max(0, Math.floor((now - item.at) / 1000)))
        : "Running"
      : tone === "stopped"
        ? "Stopped"
        : run.took !== undefined && formatDuration(run.took);
  const meta = [kindLabel(run.kind), time, run.steps !== undefined && count(run.steps, "step", "steps")].filter(Boolean);
  const report = run.report ? plainText(run.report) : "";
  return (
    <div
      className={`flex min-w-0 flex-col gap-1 rounded-xl px-3 py-2.5 ${SURFACE} ${
        failed ? "shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-red)_35%,transparent)]" : ""
      }`}
    >
      <div className="flex min-w-0 items-center gap-2 text-[13px]">
        <Bot size={14} aria-hidden="true" className="shrink-0 text-[var(--text-secondary)]" />
        <span className="min-w-0 flex-1 truncate font-semibold text-[var(--text-primary)]">{item.subject || item.verb}</span>
      </div>
      <p className="flex min-w-0 items-center gap-1.5 text-xs text-[var(--text-muted)]">
        <ConversationMark tone={tone} />
        <span className="min-w-0">
          {meta.join(" · ")}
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
      <button type="button" onClick={() => setOpen(!open)} className={`self-start ${LINK_BUTTON}`}>
        {`${open ? "Hide" : "Show"} ${report ? "the full report" : "details"}`}
      </button>
      {open && (
        <div className="-mx-3 -mb-2.5">
          <ConversationStepDetail item={item} />
        </div>
      )}
    </div>
  );
}

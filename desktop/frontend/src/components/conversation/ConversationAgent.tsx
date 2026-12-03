import { useState } from "react";
import { Bot } from "lucide-react";
import { count } from "../../count";
import { capitalized } from "../../generate";
import { formatDuration } from "../../jobsFormat";
import { plainText } from "../../conversation/plainText";
import type { ToolItem } from "../../conversation/types";
import { ConversationDot, dotTone } from "./ConversationDot";
import { ConversationStepDetail } from "./ConversationStepDetail";
import { LINK_BUTTON, SURFACE, useConversationState } from "./conversationScope";

const kindLabel = (kind?: string) => (kind ? `${capitalized(kind)} agent` : "Agent");

// A subagent the agent sent off, on a card of its own: what it was asked, how
// long it took, and the start of what it found.
export function ConversationAgent({ item }: { item: ToolItem }) {
  const { live } = useConversationState();
  const [open, setOpen] = useState(false);
  const run = item.agent ?? {};
  const tone = dotTone(item.state, live);
  const failed = item.state === "failed";
  const meta = [
    kindLabel(run.kind),
    tone === "running" ? "Running" : run.took !== undefined && formatDuration(run.took),
    run.steps !== undefined && count(run.steps, "step", "steps"),
  ].filter(Boolean);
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
        <ConversationDot tone={tone} />
        <span className="min-w-0">
          {meta.join(" · ")}
          {item.note && <span className={failed ? "text-[var(--accent-red-text)]" : ""}> · {item.note}</span>}
        </span>
      </p>
      {report && (
        <p className="line-clamp-3 select-text text-[13px] leading-[1.5] text-[var(--text-secondary)]">{report}</p>
      )}
      <button type="button" onClick={() => setOpen((was) => !was)} className={`self-start ${LINK_BUTTON}`}>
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

import { Clock } from "lucide-react";
import type { ReactNode } from "react";
import { providerMeta } from "../../agentStatus";
import { limitResetWords, limitTitle } from "../../conversation/planLimit";
import type { NoticeItem } from "../../conversation/types";
import { useNow } from "../../hooks/useNow";
import { useConversationScope } from "./conversationScope";

interface ConversationLimitedProps {
  item: NoticeItem;
  resetsAt: number | null;
  children?: ReactNode;
}

// A turn a plan's limit stopped: which limit, and when it resets where the agent
// says. Amber, as nothing failed: it goes on once there's room again.
export function ConversationLimited({ item, resetsAt, children }: ConversationLimitedProps) {
  const { session } = useConversationScope();
  const now = useNow(resetsAt !== null && resetsAt > Date.now(), 30_000);
  return (
    <div className="flex flex-col gap-1.5 rounded-[10px] bg-[color-mix(in_srgb,var(--accent-amber)_7%,transparent)] px-3 py-2.5 shadow-[inset_2px_0_0_var(--accent-amber)]">
      <p className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)]">
        <Clock size={14} aria-hidden="true" className="shrink-0 text-[var(--accent-amber-text)]" />
        {limitTitle(item.text)}
      </p>
      <p title={resetsAt === null ? undefined : item.text} className="select-text break-words text-[12.5px] text-[var(--text-secondary)]">
        {resetsAt === null
          ? item.text
          : `${limitResetWords(resetsAt, now)} ${providerMeta(session.provider).short} stopped before it was done.`}
      </p>
      {children}
    </div>
  );
}

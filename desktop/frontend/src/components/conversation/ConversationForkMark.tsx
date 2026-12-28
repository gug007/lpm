import { GitFork } from "lucide-react";
import type { ForkMark } from "../../conversation/forkMarks";
import { forkWhen } from "../../conversation/rowLabels";
import { useToday } from "../../hooks/useToday";
import { useConversationScope } from "./conversationScope";

// Where this chat and a fork of it part, with the way to the other one while
// its tab is open.
export function ConversationForkMark({ mark }: { mark: ForkMark }) {
  const { openTab } = useConversationScope();
  const today = useToday();
  const tab = mark.tab;
  const open = tab && openTab ? () => openTab(tab) : undefined;
  const lead = mark.kind === "from" ? "Forked from" : "Forked here into";
  return (
    <div
      role="separator"
      aria-label={`${lead} ${mark.label}`}
      className="flex items-center gap-2.5 text-[11.5px] text-[var(--text-muted)]"
    >
      <span className="h-px flex-1 bg-[var(--border)]" />
      <GitFork size={12} className="shrink-0" aria-hidden />
      <span className="min-w-0 truncate">
        {lead} <span className="font-semibold text-[var(--text-secondary)]">{mark.label}</span> · {forkWhen(mark.at, today)}
      </span>
      {open && (
        <button
          type="button"
          onClick={open}
          className="shrink-0 rounded px-1 font-medium text-[var(--accent-blue)] hover:underline focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--accent-blue)]"
        >
          {mark.kind === "from" ? "Open original" : "Open fork"}
        </button>
      )}
      <span className="h-px flex-1 bg-[var(--border)]" />
    </div>
  );
}

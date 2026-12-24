import { ChevronRight } from "lucide-react";
import { ConversationAskWait } from "./ConversationAskWait";
import { ASK_CARD, ASK_DOT } from "./conversationScope";

// The question folded to one line, out of the way of what's being read: a click
// brings it back with its answers.
export function ConversationAskQuestionFold({
  agent,
  question,
  since,
  onUnfold,
}: {
  agent: string;
  question: string;
  since: number | null;
  onUnfold: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded="false"
      aria-label={`Show ${agent}'s question: ${question}`}
      onClick={onUnfold}
      className={`flex h-[30px] w-full shrink-0 items-center gap-2 rounded-[12px] px-3 text-left text-xs hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] ${ASK_CARD}`}
    >
      <span aria-hidden="true" className={ASK_DOT} />
      <span className="min-w-0 truncate text-[13px] font-semibold text-[var(--text-primary)]">{question}</span>
      {since !== null && <ConversationAskWait since={since} />}
      <ChevronRight size={14} aria-hidden="true" className="ml-auto shrink-0 text-[var(--text-muted)]" />
    </button>
  );
}

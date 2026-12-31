import { useEffect, type ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { ConversationPromptBody } from "./ConversationPromptBody";
import { HAIRLINE, useFold } from "./conversationScope";
import type { WholePrompt } from "./useWholePrompt";

// Under a prompt shown in the person's own words: the line saying what else
// went with it, which opens and folds the whole message.
export function ConversationSentWith({
  id,
  label,
  whole,
  aside,
}: {
  id: string;
  label: string;
  whole: WholePrompt;
  aside?: ReactNode;
}) {
  const [open, toggle] = useFold(`sent:${id}`);
  const { text, load } = whole;
  useEffect(() => {
    if (open && text === null) void load();
  }, [open, text, load]);
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <>
      <div className="flex min-h-5 max-w-full items-center gap-1.5 pr-1">
        {aside}
        <button
          type="button"
          aria-expanded={open}
          onClick={toggle}
          className="flex min-w-0 items-center gap-1 rounded text-[11.5px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
        >
          <span className="truncate">{label}</span>
          <Chevron size={12} className="shrink-0" aria-hidden="true" />
        </button>
      </div>
      {open && text !== null && (
        <div
          className={`max-w-[82%] select-text rounded-[14px] border px-3.5 py-2.5 text-[12.5px] leading-[1.5] text-[var(--text-secondary)] ${HAIRLINE}`}
        >
          <ConversationPromptBody text={text} />
        </div>
      )}
    </>
  );
}

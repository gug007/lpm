import { memo } from "react";
import { Brain } from "lucide-react";
import type { ToolItem } from "../../conversation/types";
import { ConversationFoldRow } from "./ConversationFoldRow";
import { ConversationMarkdown } from "./ConversationMarkdown";
import { useKept } from "./useKept";

const LINE = "flex h-8 w-full min-w-0 items-center gap-2 px-3 text-[13px]";

// What the agent thought before it acted, quieter than its steps: "Thought for
// 31s", opening to the words when the transcript kept them.
export const ConversationThought = memo(function ConversationThought({ item }: { item: ToolItem }) {
  const [open, setOpen] = useKept(`thought:${item.id}`);
  const line = (
    <>
      {/* As wide as a step's dot, so the words line up with theirs. */}
      <span aria-hidden="true" className="flex w-[7px] shrink-0 justify-center">
        <Brain size={12} className="shrink-0 text-[var(--text-muted)]" />
      </span>
      <span className="min-w-0 truncate text-[var(--text-muted)]">{item.verb}</span>
    </>
  );
  if (!item.thinking) return <div className={LINE}>{line}</div>;
  return (
    <div>
      <ConversationFoldRow open={open} onToggle={() => setOpen(!open)}>
        {line}
      </ConversationFoldRow>
      {open && (
        <div className="mx-3 mb-3 border-l-2 border-[var(--border)] pl-3 text-[13px] text-[var(--text-secondary)]">
          <ConversationMarkdown text={item.thinking} />
        </div>
      )}
    </div>
  );
});

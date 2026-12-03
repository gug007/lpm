import { FileText, Loader2 } from "lucide-react";
import type { ToolItem } from "../../conversation/types";
import { ConversationPart } from "./ConversationPart";
import { PILL_BUTTON, useConversationScope } from "./conversationScope";
import { useStepParts } from "./useStepParts";

export function ConversationStepDetail({ item }: { item: ToolItem }) {
  const { openFile } = useConversationScope();
  const { parts, error } = useStepParts(item);

  return (
    <div className="flex min-w-0 flex-col gap-2 px-3 pb-3 pt-0.5">
      {error ? (
        <p className="text-xs text-[var(--accent-red-text)]">{error}</p>
      ) : parts === null ? (
        <p className="conversation-wait-in flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <Loader2 size={12} className="animate-spin" />
          Loading…
        </p>
      ) : parts.length === 0 && !item.path ? (
        <p className="text-xs text-[var(--text-muted)]">Nothing more to show.</p>
      ) : (
        parts.map((part, i) => <ConversationPart key={i} id={`${item.id}:${i}`} part={part} />)
      )}
      {item.path && (
        <div>
          <button
            type="button"
            onClick={() => openFile(item.path!)}
            className={PILL_BUTTON}
          >
            <FileText size={13} />
            Open file
          </button>
        </div>
      )}
    </div>
  );
}

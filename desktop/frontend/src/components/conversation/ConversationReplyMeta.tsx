import type { ReplyDetail } from "../../conversation/replyFooter";
import { metaParts, metaProviderOf, type ReplyMeta } from "../../conversation/replyMeta";
import { Tooltip } from "../ui/Tooltip";
import { useConversationScope } from "./conversationScope";

// Beside a finished turn's reply actions: the model and level that wrote it,
// the tokens it took and what they'd cost at API prices, and when it came,
// each as the reader has chosen to see it.
export function ConversationReplyMeta({ meta, shown }: { meta: ReplyMeta; shown: Record<ReplyDetail, boolean> }) {
  const { session } = useConversationScope();
  const parts = metaParts(metaProviderOf(session.provider), meta).filter((part) => shown[part.item]);
  if (parts.length === 0) return null;
  return (
    <p data-find-skip className="flex min-w-0 items-center gap-1.5 truncate text-[11.5px] text-[var(--text-muted)]">
      {parts.map((part, i) => (
        <span key={i} className="flex shrink-0 items-center gap-1.5 last:shrink">
          {i > 0 && <span aria-hidden="true">·</span>}
          {part.title ? (
            <Tooltip content={part.title} side="bottom" delay={400}>
              <span>{part.text}</span>
            </Tooltip>
          ) : (
            <span>{part.text}</span>
          )}
        </span>
      ))}
    </p>
  );
}

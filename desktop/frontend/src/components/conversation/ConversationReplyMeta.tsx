import { metaParts, type ReplyMeta } from "../../conversation/replyMeta";
import { Tooltip } from "../ui/Tooltip";
import { useConversationScope } from "./conversationScope";

// Beside a finished turn's reply actions: the model and level that wrote it,
// the tokens it took and what they'd cost at API prices, and when it came.
export function ConversationReplyMeta({ meta }: { meta: ReplyMeta }) {
  const { session } = useConversationScope();
  const provider = session.provider === "codex" ? "codex" : "claude";
  const parts = metaParts(provider, meta);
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

import { ChevronDown } from "lucide-react";
import type { ReplyDetail } from "../../conversation/replyFooter";
import { metaParts, metaProviderOf, type ReplyMeta } from "../../conversation/replyMeta";
import { LineCounts } from "../LineCounts";
import { Tooltip } from "../ui/Tooltip";
import { ConversationReplyDetails } from "./ConversationReplyDetails";
import { useConversationScope } from "./conversationScope";

// In a narrow column the model and level give up room, the model first; the
// short counts and the time keep theirs.
const GIVES: Partial<Record<ReplyDetail, string>> = { model: "shrink-[3]", effort: "shrink" };

// Beside a finished turn's reply actions, on one line: how long the turn took,
// unless its work line over the reply says so, the files it changed, which open their list, the model and level that wrote
// it, the tokens it took and what they'd cost at API prices, and when it came,
// each as the reader has chosen to see it. Pointing at the line shows it all.
export function ConversationReplyMeta({
  meta,
  shown,
  filesOpen,
  onFiles,
}: {
  meta: ReplyMeta;
  shown: Record<ReplyDetail, boolean>;
  filesOpen?: boolean;
  onFiles?: () => void;
}) {
  const { session } = useConversationScope();
  const provider = metaProviderOf(session.provider);
  const parts = metaParts(provider, meta).filter(
    (part) => shown[part.item] && !(part.item === "worked" && meta.workLine),
  );
  if (parts.length === 0) return null;
  return (
    <Tooltip
      content={<ConversationReplyDetails provider={provider} meta={meta} />}
      side="bottom"
      align="start"
      wide
      delay={500}
      triggerClassName="flex min-w-0"
    >
      <p data-find-skip className="flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-[11.5px] text-[var(--text-muted)]">
        {parts.map((part, i) => (
          <span
            key={part.item}
            className={`flex min-w-0 items-center gap-1.5 ${GIVES[part.item] ?? "shrink-0"}`}
          >
            {i > 0 && (
              <span aria-hidden="true" className="shrink-0">
                ·
              </span>
            )}
            {part.item === "files" && onFiles ? (
              <button
                type="button"
                aria-expanded={!!filesOpen}
                onClick={onFiles}
                className="-mx-1 flex h-5 items-center gap-1 rounded px-1 hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] hover:text-[var(--text-primary)]"
              >
                {part.text}
                {part.lines && <LineCounts {...part.lines} />}
                <ChevronDown size={11} aria-hidden="true" className={filesOpen ? "rotate-180" : ""} />
              </button>
            ) : (
              <span className="min-w-0 truncate">{part.text}</span>
            )}
          </span>
        ))}
      </p>
    </Tooltip>
  );
}

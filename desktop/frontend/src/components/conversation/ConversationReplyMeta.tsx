import type { ReplyDetail } from "../../conversation/replyFooter";
import { metaParts, metaProviderOf, type ReplyMeta } from "../../conversation/replyMeta";
import { ConversationReplyParts } from "./ConversationReplyParts";
import { ConversationUndoTurn } from "./ConversationUndoTurn";
import { useConversationScope } from "./conversationScope";

const UP_TO_FILES: readonly ReplyDetail[] = ["worked", "files"];

// Beside a finished turn's reply actions, on one line: how long the turn took,
// unless its work line over the reply says so, the files it changed, which open their list, the model and level that wrote
// it, the tokens it took and what they'd cost at API prices, and when it came,
// each as the reader has chosen to see it. Pointing at the line shows it all.
// Undo comes right after the files, the ones it takes back, and stays when
// every detail is turned off.
export function ConversationReplyMeta({
  meta,
  shown,
  filesOpen,
  filesId,
  onFiles,
}: {
  meta: ReplyMeta;
  shown: Record<ReplyDetail, boolean>;
  filesOpen?: boolean;
  /** The list's, once it's open. */
  filesId?: string;
  onFiles?: () => void;
}) {
  const { session, terminalId } = useConversationScope();
  const provider = metaProviderOf(session.provider);
  const parts = metaParts(provider, meta).filter(
    (part) => shown[part.item] && !(part.item === "worked" && meta.workLine),
  );
  const undo = terminalId ? meta.undo : undefined;
  const line = { provider, meta, filesOpen, filesId, onFiles };
  if (!undo) return parts.length > 0 ? <ConversationReplyParts {...line} parts={parts} /> : null;
  const before = parts.filter((part) => UP_TO_FILES.includes(part.item));
  const after = parts.filter((part) => !UP_TO_FILES.includes(part.item));
  return (
    <div className="-ml-1 flex min-w-0 items-center overflow-hidden pl-1">
      {before.length > 0 && <ConversationReplyParts {...line} parts={before} leads />}
      <ConversationUndoTurn undo={undo} inline afterFiles={before.at(-1)?.item === "files"} />
      {after.length > 0 && <ConversationReplyParts {...line} parts={after} follows />}
    </div>
  );
}

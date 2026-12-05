import { startsTurn } from "./teammates";
import type { ConversationItem, NoticeItem, NoticeKind } from "./types";

const OLDER: Record<string, NoticeKind> = {
  "Conversation compacted": "compacted",
  Interrupted: "interrupted",
};

/** What a notice says happened, read off its words from a host that doesn't say. */
export const noticeKind = (item: NoticeItem): NoticeKind | undefined => item.notice ?? OLDER[item.text];

/** How long each stopped turn ran before it was stopped, by its notice: seconds
 *  from its prompt, where both say when. */
export function stoppedAfter(items: ConversationItem[]): Map<string, number> {
  const after = new Map<string, number>();
  let asked: number | undefined;
  for (const item of items) {
    if (startsTurn(item)) asked = item.at;
    else if (item.kind === "notice" && noticeKind(item) === "interrupted" && asked && item.at) {
      after.set(item.id, Math.max(0, Math.round((item.at - asked) / 1000)));
    }
  }
  return after;
}

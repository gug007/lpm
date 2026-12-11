import { startsTurn } from "./teammates";
import type { ConversationItem, NoticeItem, NoticeKind } from "./types";

/** What an agent is told to pick up where it left off. */
export const CARRY_ON = "continue";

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

/** What the last turn failed with. Null when it didn't fail, or doesn't say. */
export function failureOf(items: readonly ConversationItem[]): NoticeItem | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (startsTurn(item)) return null;
    if (item.kind === "notice" && noticeKind(item) === "error") return item;
  }
  return null;
}

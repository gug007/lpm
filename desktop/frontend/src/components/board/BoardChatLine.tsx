import { memo } from "react";
import { entryLabel, plainText } from "../../conversation/plainText";
import type { ConversationItem } from "../../conversation/types";
import { ConversationMark, markTone } from "../conversation/ConversationMark";
import { BUBBLE } from "../conversation/conversationScope";

interface BoardChatLineProps {
  item: ConversationItem;
  /** The agent is at work, so a step still running spins. */
  live: boolean;
  /** The newest answer runs as long as the card has room, its end in view. */
  newest: boolean;
}

/** One entry of a card's chat in the fewest lines it reads in: a prompt in its
 *  bubble, an answer's words, a step on a line of its own. */
export const BoardChatLine = memo(function BoardChatLine({ item, live, newest }: BoardChatLineProps) {
  switch (item.kind) {
    case "prompt":
      return (
        <div
          className={`line-clamp-2 max-w-[85%] shrink-0 self-end break-words rounded-[9px] px-2 py-0.5 text-[var(--text-primary)] ${BUBBLE}`}
        >
          {plainText(item.text)}
        </div>
      );
    case "text":
      return (
        <div className={`shrink-0 break-words text-[var(--text-primary)] ${newest ? "" : "line-clamp-2"}`}>
          {plainText(item.text)}
        </div>
      );
    case "tool": {
      const tone = markTone(item.state, live, item.retried);
      return (
        <div className="flex min-w-0 shrink-0 items-center gap-1.5">
          <ConversationMark tone={tone} quiet />
          <span className="shrink-0 text-[var(--text-muted)]">
            {tone === "stopped" ? (item.past ?? item.verb) : item.verb}
          </span>
          {item.subject && (
            <span className={`min-w-0 truncate text-[var(--text-secondary)] ${item.code ? "font-mono text-[10.5px]" : ""}`}>
              {item.subject}
            </span>
          )}
        </div>
      );
    }
    case "notice":
      return (
        <div
          className={`shrink-0 truncate ${item.notice === "error" ? "text-[var(--accent-red-text)]" : "text-[var(--text-muted)]"}`}
        >
          {plainText(item.text)}
        </div>
      );
    default:
      return <div className="shrink-0 truncate text-[var(--text-muted)]">{entryLabel(item)}</div>;
  }
});

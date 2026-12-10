import { useMemo } from "react";
import type { AgentSessionRef } from "../../agentSession";
import { PREVIEW_SIZES } from "../../boardModel";
import { useConversationFeed } from "../../conversation/useConversationFeed";
import { useBoard } from "../../store/board";
import { BoardChatLine } from "./BoardChatLine";
import { PREVIEW_FADE, PREVIEW_FRAME, previewHeight } from "./BoardCardPreview";

const BOX = `${PREVIEW_FRAME} bg-[var(--bg-primary)] text-[11px]`;

interface BoardCardChatProps {
  project: string;
  session: AgentSessionRef;
  /** The agent is at work or waiting on a question, so its chat is read often. */
  live: boolean;
}

/** A card's agent's chat as its tab's Chat view reads it, newest at the
 *  bottom: what it was asked, each step it took and what it said. */
export function BoardCardChat({ project, session, live }: BoardCardChatProps) {
  const { rows } = PREVIEW_SIZES[useBoard((s) => s.size)];
  // Under a chat opened over the board, the cards stop reading.
  const active = useBoard((s) => s.chat === null);
  const { list } = useConversationFeed(project, session, { active, live });
  // No entry takes less than a line, so no more than these can show.
  const shown = useMemo(() => list.items.slice(-rows), [list.items, rows]);
  const height = previewHeight(rows);
  if (shown.length === 0) {
    return (
      <div style={{ height }} className={`${BOX} flex items-center justify-center text-[var(--text-muted)]`}>
        {list.loaded && (list.error ? "Couldn't read its chat" : "Nothing in its chat yet")}
      </div>
    );
  }
  return (
    <div style={{ height }} className={`${BOX} flex flex-col justify-end gap-1 ${PREVIEW_FADE}`}>
      {shown.map((item, i) => (
        <BoardChatLine key={item.id} item={item} live={live} newest={i === shown.length - 1} />
      ))}
    </div>
  );
}

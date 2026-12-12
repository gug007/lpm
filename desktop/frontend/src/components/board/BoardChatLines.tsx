import { useMemo } from "react";
import type { ConversationList } from "../../conversation/list";
import type { ConversationItem } from "../../conversation/types";
import { useBoard } from "../../store/board";
import { BoardChatLine } from "./BoardChatLine";
import { BoardCardPreview, PREVIEW_FADE, PREVIEW_FRAME, previewHeight } from "./BoardCardPreview";

const BOX = `${PREVIEW_FRAME} bg-[var(--bg-primary)] text-[11px]`;

interface BoardChatLinesProps {
  list: ConversationList;
  live: boolean;
  /** Its terminal, shown in place of a chat that can't be read. */
  fallbackTerminalId?: string;
  /** An entry the card shows elsewhere. */
  without?: ConversationItem | null;
}

/** The end of a chat, newest at the bottom, as tall as the board's previews. */
export function BoardChatLines({ list, live, without, fallbackTerminalId }: BoardChatLinesProps) {
  const rows = useBoard((s) => s.rows);
  // No entry takes less than a line, so no more than these can show.
  const shown = useMemo(
    () => (without ? list.items.filter((item) => item !== without) : list.items).slice(-rows),
    [list.items, rows, without],
  );
  const height = previewHeight(rows);
  if (shown.length === 0) {
    const empty = list.error ? "Couldn't read its chat" : list.loaded ? "Nothing in its chat yet" : "Loading chat…";
    if (fallbackTerminalId && list.error && !list.loaded) {
      return <BoardCardPreview terminalId={fallbackTerminalId} empty={empty} />;
    }
    return (
      <div style={{ height }} className={`${BOX} flex items-center justify-center text-[var(--text-muted)]`}>
        {empty}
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

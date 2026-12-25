import { useCallback, useEffect, type MouseEvent, type RefObject } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { HistoryMessage } from "../../store/messageHistory";
import { HistoryRow } from "./HistoryRow";
import { HISTORY_LIST_ID } from "./historyRowId";
import type { HistoryCursor } from "./useHistoryCursor";

interface HistoryListProps {
  scrollRef: RefObject<HTMLDivElement | null>;
  items: HistoryMessage[];
  cursor: HistoryCursor;
  hasMore: boolean;
  loadingMore: boolean;
  onMore: () => void;
  showProject: boolean;
  search: string;
  onPoint: (message: HistoryMessage, e: MouseEvent) => void;
  onPick: (message: HistoryMessage) => void;
  onSend?: (message: HistoryMessage) => void;
  onOpenFolderMenu: (message: HistoryMessage, anchor: DOMRect) => void;
  onSaveAsCommand: (text: string) => void;
  onDelete: (message: HistoryMessage) => void;
}

export function HistoryList({
  scrollRef,
  items,
  cursor,
  hasMore,
  loadingMore,
  onMore,
  ...row
}: HistoryListProps) {
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 48,
    // A row keeps its measured height as others come and go above it.
    getItemKey: useCallback((index: number) => items[index].id, [items]),
    // The list's own padding, below the last row.
    scrollPaddingEnd: 12,
    overscan: 8,
  });
  const virtualItems = virtualizer.getVirtualItems();

  // Load the next page when the last row scrolls into view.
  const last = virtualItems[virtualItems.length - 1];
  useEffect(() => {
    if (last && last.index >= items.length - 1 && hasMore && !loadingMore) onMore();
  }, [last, items.length, hasMore, loadingMore, onMore]);

  const { moved } = cursor;
  useEffect(() => {
    if (moved) virtualizer.scrollToIndex(moved.index);
  }, [moved, virtualizer]);

  return (
    <div
      id={HISTORY_LIST_ID}
      role="grid"
      aria-label="Messages"
      aria-rowcount={hasMore ? -1 : items.length}
      style={{ height: virtualizer.getTotalSize(), position: "relative" }}
    >
      {virtualItems.map((vi) => {
        const message = items[vi.index];
        return (
          <div
            key={message.id}
            data-index={vi.index}
            ref={virtualizer.measureElement}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              transform: `translateY(${vi.start}px)`,
            }}
          >
            <HistoryRow message={message} index={vi.index} active={vi.index === cursor.index} {...row} />
          </div>
        );
      })}
    </div>
  );
}

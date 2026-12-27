import { useCallback, useEffect, type RefObject } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { HistoryMessage } from "../../store/messageHistory";
import { HistoryRow, type HistoryRowHandlers } from "./HistoryRow";
import { HISTORY_LIST_ID } from "./historyRowId";
import type { HistoryCursor } from "./useHistoryCursor";

interface HistoryListProps extends HistoryRowHandlers {
  scrollRef: RefObject<HTMLDivElement | null>;
  items: HistoryMessage[];
  cursor: HistoryCursor;
  // The highlighted message is shown whole.
  open: boolean;
  // The message copied a moment ago.
  copiedId: string | null;
  hasMore: boolean;
  loadingMore: boolean;
  onMore: () => void;
  showProject: boolean;
  search: string;
}

export function HistoryList({
  scrollRef,
  items,
  cursor,
  open,
  copiedId,
  hasMore,
  loadingMore,
  onMore,
  onShowTab,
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
        const active = vi.index === cursor.index;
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
            <HistoryRow
              message={message}
              index={vi.index}
              active={active}
              open={active && open}
              copied={message.id === copiedId}
              onShowTab={active ? onShowTab : undefined}
              {...row}
            />
          </div>
        );
      })}
    </div>
  );
}

import { useEffect, useRef } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, RefObject } from "react";
import { isImeComposing } from "../../imeComposing";
import { hasPrimaryMod } from "../../keyEvents";
import type { HistoryMessage } from "../../store/messageHistory";
import type { HistoryCursor } from "./useHistoryCursor";
import type { HistoryReading } from "./useHistoryReading";

const PAGE_ROWS = 6;
const STEP: Record<string, number | undefined> = {
  ArrowDown: 1,
  ArrowUp: -1,
  PageDown: PAGE_ROWS,
  PageUp: -PAGE_ROWS,
};

interface HistoryKeysOptions {
  searchRef: RefObject<HTMLInputElement | null>;
  cursor: HistoryCursor;
  reading: HistoryReading;
  // The list on screen answers what is typed.
  settled: boolean;
  // Runs the search typed now rather than once typing pauses.
  searchNow: () => void;
  onPick: (message: HistoryMessage) => void;
  onCopy: (message: HistoryMessage) => void;
  // Shows the tab the highlighted message was sent in; absent once it's closed.
  onShowTab?: (message: HistoryMessage) => void;
  // A menu or a question over the panel has the keys.
  disabled: boolean;
}

const nothingSelected = (field: HTMLInputElement) => field.selectionStart === field.selectionEnd;
const caretAtEnd = (field: HTMLInputElement) => nothingSelected(field) && field.selectionEnd === field.value.length;

// ↑ ↓ ↵ and the rest from the search field, which keeps the focus throughout.
export function useHistoryKeys({
  searchRef,
  cursor,
  reading,
  settled,
  searchNow,
  onPick,
  onCopy,
  onShowTab,
  disabled,
}: HistoryKeysOptions) {
  // ↵ pressed before the list caught up with the search: it picks once it has,
  // never a row that only matched the words before.
  const pickOnceSettled = useRef(false);
  const { message } = cursor;

  useEffect(() => {
    if (!settled || !pickOnceSettled.current) return;
    pickOnceSettled.current = false;
    if (message) onPick(message);
  }, [settled, message, onPick]);

  return (e: ReactKeyboardEvent) => {
    const search = searchRef.current;
    const inSearch = e.target === search;
    if (inSearch) cursor.rest();
    pickOnceSettled.current = false;
    if (disabled || isImeComposing(e) || document.querySelector("[data-history-menu]")) return;
    const spend = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (search && inSearch && message && hasPrimaryMod(e) && !e.altKey && !e.shiftKey) {
      if (e.key === "Enter" && onShowTab) {
        spend();
        onShowTab(message);
      } else if (e.key.toLowerCase() === "c" && nothingSelected(search)) {
        spend();
        onCopy(message);
      }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    const step = STEP[e.key];
    if (step !== undefined) {
      if (!cursor.message || !(inSearch || (e.target as HTMLElement).closest("[data-history-row]"))) return;
      spend();
      search?.focus();
      cursor.move(step);
      return;
    }
    if (search && inSearch && message) {
      const opens = e.key === "ArrowRight" && reading.cut && !reading.open && caretAtEnd(search);
      const closes = e.key === "ArrowLeft" && reading.open;
      if (opens || closes) {
        spend();
        reading.show(message.id, opens);
        return;
      }
    }
    if (!inSearch || e.key !== "Enter") return;
    // Not only so the field does nothing with it: the prompt takes the focus as
    // the panel closes, and the same press would break a line there.
    spend();
    if (!settled) {
      pickOnceSettled.current = true;
      searchNow();
    } else if (cursor.message) onPick(cursor.message);
  };
}

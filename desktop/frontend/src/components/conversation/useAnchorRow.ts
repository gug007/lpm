import { useCallback, useRef } from "react";
import type { Virtualizer } from "@tanstack/react-virtual";
import type { ConversationRow } from "../../conversation/rows";
import { rowInstead } from "../../conversation/viewRows";

type RowList = Virtualizer<HTMLDivElement, HTMLDivElement>;

// Earlier entries going in keep the reader's place by the row at the top of the
// screen, which can go with them: a turn loaded partway folds its steps once its
// prompt is in. The next row on the screen that stayed keeps the place then, or
// the one the gone row is in now. Called before the list takes the new `rows`;
// what it returns is given the list.
export function useAnchorRow(rows: ConversationRow[], full: ConversationRow[]): (list: RowList) => void {
  const latest = useRef({ was: rows, rows, full });
  if (latest.current.rows !== rows) latest.current = { was: latest.current.rows, rows, full };
  const given = useRef<RowList | null>(null);

  return useCallback((list) => {
    if (given.current === list) return;
    given.current = list;
    const itemAt = list.getVirtualItemForOffset;
    list.getVirtualItemForOffset = (offset) => {
      const item = itemAt(offset);
      const { was, rows, full } = latest.current;
      if (!item || rows[item.index]?.id === item.key) return item;
      const ids = new Set(rows.map((row) => row.id));
      const items = list.measurementsCache;
      const end = offset + (list.scrollRect?.height ?? 0);
      for (let i = item.index; i < items.length && items[i].start < end; i++) {
        if (ids.has(String(items[i].key))) return items[i];
      }
      const key = rowInstead(String(item.key), was, full, rows);
      return key === undefined ? item : { ...item, key, start: offset };
    };
  }, []);
}

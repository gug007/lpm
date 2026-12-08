import { useLayoutEffect, useRef, type RefObject } from "react";
import type { ConversationRow } from "../../conversation/rows";

/** The runs of steps that folded since they were drawn, until the list takes their new height. */
export function useFoldedRows(rows: ConversationRow[]): RefObject<Set<string>> {
  const folded = useRef(new Set<string>());
  const open = useRef(new Set<string>());
  useLayoutEffect(() => {
    const now = new Set<string>();
    for (const row of rows) {
      if (row.kind !== "steps") continue;
      if (!row.over) now.add(row.id);
      else if (open.current.has(row.id)) folded.current.add(row.id);
    }
    open.current = now;
  }, [rows]);
  return folded;
}

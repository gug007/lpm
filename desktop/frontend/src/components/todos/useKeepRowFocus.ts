import { useLayoutEffect, useRef, type FocusEvent, type RefObject } from "react";
import type { Todo } from "../../todos";
import { focusRow, rowOf, rowsOf } from "./todoRows";

// A to-do that moves to another section gets a new row there, which takes the
// keyboard with it out of the list. Focus goes back to the to-do that had it.
export function useKeepRowFocus(listRef: RefObject<HTMLElement | null>, shown: Todo[]) {
  const held = useRef<string | null>(null);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || !held.current || document.activeElement !== document.body) return;
    focusRow(rowsOf(list).find((r) => r.dataset.todoId === held.current));
  }, [listRef, shown]);
  return {
    onFocus: (e: FocusEvent) => {
      held.current = rowOf(e.target)?.dataset.todoId ?? null;
    },
    onBlur: () => {
      held.current = null;
    },
  };
}

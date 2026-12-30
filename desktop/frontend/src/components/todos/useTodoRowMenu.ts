import { useState, type MouseEvent, type RefObject } from "react";
import type { Todo } from "../../todos";
import { focusRow, refocusAfter, rowsOf } from "./todoRows";

interface OpenMenu {
  id: string;
  x: number;
  y: number;
}

// The to-do whose menu is open and where, with the keyboard going back to its
// row, or to the one now in its place, once the menu is done with.
export function useTodoRowMenu(listRef: RefObject<HTMLElement | null>, shown: Todo[]) {
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const todo = menu ? shown.find((t) => t.id === menu.id) : undefined;
  const rowAt = (id: string) => listRef.current && rowsOf(listRef.current).find((r) => r.dataset.todoId === id);

  return {
    menu: menu && todo ? { ...menu, todo } : null,
    open: (of: Todo, e: MouseEvent<HTMLElement>) => {
      e.preventDefault();
      // The menu key has no pointer to open at.
      const box = e.currentTarget.getBoundingClientRect();
      const byKey = e.clientX === 0 && e.clientY === 0;
      setMenu({ id: of.id, x: byKey ? box.left + 50 : e.clientX, y: byKey ? box.bottom : e.clientY });
    },
    close: () => {
      if (menu) focusRow(rowAt(menu.id) ?? undefined);
      setMenu(null);
    },
    changed: (done: Promise<unknown>) => {
      const row = menu && rowAt(menu.id);
      if (listRef.current && row) refocusAfter(listRef.current, done, menu.id, rowsOf(listRef.current).indexOf(row));
    },
  };
}

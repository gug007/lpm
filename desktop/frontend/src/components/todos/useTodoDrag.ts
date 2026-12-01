import { useState, type PointerEvent, type RefObject } from "react";
import { moveAnchor, type Todo } from "../../todos";

export interface TodoDrag {
  id: string;
  // Where it started and the gap it would land in: 0 is above the first waiting to-do.
  from: number;
  slot: number;
}

// Dragging a waiting to-do by its grip: a line shows the gap it would land in
// and letting go puts it there. Escape, or the pointer going away, leaves it be.
export function useTodoDrag(listRef: RefObject<HTMLElement | null>, waiting: Todo[], onMove: (id: string, anchor: { before?: string; after?: string }) => void) {
  const [drag, setDrag] = useState<TodoDrag | null>(null);

  const start = (todo: Todo, e: PointerEvent<HTMLElement>) => {
    const list = listRef.current;
    if (e.button !== 0 || !list) return;
    e.preventDefault();
    const grip = e.currentTarget;
    grip.setPointerCapture(e.pointerId);
    const from = waiting.findIndex((t) => t.id === todo.id);
    // Each row's middle, measured once from the list's top: rows stay put while
    // the line moves, so a scroll during the drag is the only thing to follow.
    const top = list.getBoundingClientRect().top;
    const middles = waiting.map((t) => {
      const box = list.querySelector<HTMLElement>(`[data-todo-id="${CSS.escape(t.id)}"]`)?.getBoundingClientRect();
      return box ? box.top - top + box.height / 2 : Number.POSITIVE_INFINITY;
    });
    let slot = from;
    setDrag({ id: todo.id, from, slot });
    const onPointerMove = (ev: globalThis.PointerEvent) => {
      const y = ev.clientY - list.getBoundingClientRect().top;
      const at = middles.findIndex((m) => y < m);
      const next = at < 0 ? waiting.length : at;
      if (next === slot) return;
      slot = next;
      setDrag({ id: todo.id, from, slot });
    };
    const finish = (drop: boolean) => {
      grip.removeEventListener("pointermove", onPointerMove);
      grip.removeEventListener("pointerup", onUp);
      grip.removeEventListener("pointercancel", onCancel);
      document.removeEventListener("keydown", onKey, true);
      setDrag(null);
      const anchor = drop ? moveAnchor(waiting, todo.id, slot > from ? slot - 1 : slot) : null;
      if (anchor) onMove(todo.id, anchor);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      ev.stopPropagation();
      finish(false);
    };
    grip.addEventListener("pointermove", onPointerMove);
    grip.addEventListener("pointerup", onUp);
    grip.addEventListener("pointercancel", onCancel);
    document.addEventListener("keydown", onKey, true);
  };

  // Where the line goes for the row at `index` among the waiting ones: above
  // it, below it (the last one), or none.
  const lineAt = (index: number): "above" | "below" | null => {
    if (!drag || index < 0 || drag.slot === drag.from || drag.slot === drag.from + 1) return null;
    if (drag.slot === index) return "above";
    return drag.slot === waiting.length && index === waiting.length - 1 ? "below" : null;
  };

  return { drag, start, lineAt };
}

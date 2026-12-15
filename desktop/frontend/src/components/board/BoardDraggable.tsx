import type { PointerEvent, ReactNode } from "react";
import { useDraggable } from "@dnd-kit/core";
import type { BoardDrag } from "../../hooks/useBoardDrag";

interface BoardDraggableProps {
  id: string;
  drag: BoardDrag;
  disabled?: boolean;
  /** Said on hover: what a drag does. */
  hint?: string;
  children: ReactNode;
}

// A press in a field selects its text, and one in a dialog or menu the card
// opened is outside the card, though React sends it here.
function picksUp(e: PointerEvent<HTMLElement>): boolean {
  const target = e.target as Element;
  return e.currentTarget.contains(target) && !target.closest("input, textarea, select, [contenteditable]");
}

/** A card that can be picked up from anywhere on it. Without dnd-kit's own
 *  attributes, which would make it a button around the card's buttons. */
export function BoardDraggable({ id, drag, disabled = false, hint, children }: BoardDraggableProps) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id, data: drag, disabled });
  return (
    <div
      ref={setNodeRef}
      title={disabled ? undefined : hint}
      onPointerDown={(e) => picksUp(e) && listeners?.onPointerDown(e)}
      className={isDragging ? "opacity-40" : undefined}
    >
      {children}
    </div>
  );
}

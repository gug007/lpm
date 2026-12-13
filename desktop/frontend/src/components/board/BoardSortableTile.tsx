import type { ReactNode } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";

interface BoardSortableTileProps {
  id: string;
  /** Only a copy nested under its parent moves; the parent takes drops. */
  movable: boolean;
  /** The project's name over its first card; empty, though its room stays, over the rest. */
  label: string;
  children: ReactNode;
}

/** A card's place in its section, which a copy can be dragged out of and into
 *  another among its siblings. */
export function BoardSortableTile({ id, movable, label, children }: BoardSortableTileProps) {
  const reduceMotion = usePrefersReducedMotion();
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled: { draggable: !movable, droppable: false },
    transition: reduceMotion ? null : undefined,
  });
  return (
    <div
      ref={setNodeRef}
      {...(movable ? listeners : {})}
      style={{ transform: CSS.Translate.toString(transform), transition, zIndex: isDragging ? 10 : undefined }}
      className={`min-w-0 ${isDragging ? "opacity-80" : ""}`}
    >
      <div className="mb-1.5 h-4 truncate px-1 text-[11.5px] font-medium leading-4 text-[var(--text-muted)]">{label}</div>
      {children}
    </div>
  );
}

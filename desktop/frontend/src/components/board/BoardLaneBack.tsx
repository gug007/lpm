import type { ReactNode } from "react";
import { useDroppable } from "@dnd-kit/core";
import type { BoardColumn } from "../../boardLanes";

interface BoardLaneBackProps {
  lane: BoardColumn;
  at: number;
  /** What's being dragged can go here, and whether it's over it now. */
  drop: "here" | "over" | null;
  /** What a folded lane shows in place of its cards. */
  children?: ReactNode;
}

// Inside the lane, as the first row of the board touches its scroller's edge.
const RING = { here: "ring-1 ring-inset ring-[var(--text-muted)]", over: "ring-2 ring-inset ring-[var(--accent-blue)]" };

/** A lane's backdrop, the full height of the board, and where it takes a drop. */
export function BoardLaneBack({ lane, at, drop, children }: BoardLaneBackProps) {
  const { setNodeRef } = useDroppable({ id: lane });
  return (
    <div
      ref={setNodeRef}
      aria-hidden={children ? undefined : true}
      className={`self-stretch rounded-xl bg-[var(--bg-sidebar)] transition-shadow ${children ? "relative" : drop ? RING[drop] : ""}`}
      style={{ gridColumn: at, gridRow: 1 }}
    >
      {children}
      {children && drop && <span className={`pointer-events-none absolute inset-0 rounded-xl ${RING[drop]}`} />}
    </div>
  );
}

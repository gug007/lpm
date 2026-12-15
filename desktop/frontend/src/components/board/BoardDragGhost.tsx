import { todoTitle } from "../../todos";
import type { BoardDrag } from "../../hooks/useBoardDrag";

interface BoardDragGhostProps {
  drag: BoardDrag;
  projectLabel: string;
}

/** What follows the pointer: the project's name, and what it's about. */
export function BoardDragGhost({ drag, projectLabel }: BoardDragGhostProps) {
  const about = drag.kind === "todo" ? todoTitle(drag.todo.text) : drag.card.agent.title;
  return (
    <div className="flex rotate-2 flex-col gap-1 rounded-xl border border-[var(--text-muted)] bg-[var(--bg-secondary)] px-3 py-2.5 shadow-2xl">
      <span className="truncate text-[12.5px] font-medium text-[var(--text-primary)]">{projectLabel}</span>
      {about !== projectLabel && (
        <span className="line-clamp-2 text-[12px] leading-snug text-[var(--text-secondary)]">{about}</span>
      )}
    </div>
  );
}

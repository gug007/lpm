import type { SyntheticEvent } from "react";
import { GripVertical } from "lucide-react";
import { openTodosView } from "../../store/todos";
import type { Todo } from "../../todos";
import { TodoTitle } from "../todos/TodoTitle";
import { ON_CARD_HOVER_CLASS } from "./boardCardClass";
import { useProjectComputer } from "../../hooks/useProjectComputer";
import { BoardCardComputer } from "./BoardCardComputer";
import { BoardTodoRun } from "./BoardTodoRun";

const keep = (e: SyntheticEvent) => e.stopPropagation();

/** A to-do up next on the board: the project it's for, what it asks, and Run
 *  it. A click opens it in To-dos, to read and change. */
export function BoardTodoCard({ todo, projectLabel }: { todo: Todo; projectLabel: string }) {
  const open = () => openTodosView(todo.id);
  const computer = useProjectComputer(todo.project ?? "");
  return (
    <div
      onClick={open}
      className="group/card flex min-w-0 cursor-pointer flex-col gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] px-3 py-2.5 transition-colors hover:border-[var(--text-muted)]"
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[var(--text-primary)]">{projectLabel}</span>
        {computer && (
          <span className="flex min-w-0 text-[11px]">
            <BoardCardComputer computer={computer} />
          </span>
        )}
        <GripVertical size={12} aria-hidden className={`shrink-0 text-[var(--text-muted)] ${ON_CARD_HOVER_CLASS}`} />
      </div>
      <button
        type="button"
        className="line-clamp-3 rounded text-left text-[12.5px] leading-snug text-[var(--text-secondary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--text-muted)]"
      >
        <TodoTitle text={todo.text} />
      </button>
      <div className="flex pt-1" onClick={keep}>
        <BoardTodoRun todo={todo} />
      </div>
    </div>
  );
}

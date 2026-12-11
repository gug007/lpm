import type { RefObject } from "react";
import { Play } from "lucide-react";
import { useLastTodoAgent } from "../hooks/useLastTodoAgent";
import { plural } from "../projectArchive";
import { relativeTime } from "../relativeTime";
import { todoDay } from "../todoDay";
import { runTodo, setTodoStatus } from "../todoRun";
import { todoTitle, type Todo } from "../todos";
import { SidebarRowCard } from "./SidebarRowCard";
import { TodoDayMark } from "./todos/TodoDayMark";
import { TodoMark } from "./todos/TodoMark";
import { BTN_PRIMARY_TONE } from "./ui/buttons";
import { shortAgent } from "./todos/todoStyles";

const SHOWN = 6;

interface SidebarTodosCardProps {
  anchorRef: RefObject<HTMLElement | null>;
  projectLabel: string;
  todos: Todo[];
  onOpenTab: () => void;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onClose: () => void;
}

const STATE: Partial<Record<Todo["status"], { word: string; tone: string }>> = {
  review: { word: "Review", tone: "text-[var(--accent-blue)]" },
  running: { word: "Running", tone: "text-[var(--text-secondary)]" },
};

// The card beside a project's to-do count in the sidebar: its open to-dos, to
// tick or run from here, and the way to its To-dos tab.
export function SidebarTodosCard({ anchorRef, projectLabel, todos, onOpenTab, onPointerEnter, onPointerLeave, onClose }: SidebarTodosCardProps) {
  const agent = useLastTodoAgent();
  const more = todos.length - SHOWN;

  return (
    <SidebarRowCard
      anchorRef={anchorRef}
      measureKey={todos.length}
      ariaLabel={`${projectLabel} to-dos`}
      projectLabel={projectLabel}
      meta={<span className="text-[11px] text-[var(--text-muted)]">{plural(todos.length, "to-do")}</span>}
      action={{ label: "Open To-dos tab", run: onOpenTab }}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onClose={onClose}
    >
      {todos.slice(0, SHOWN).map((todo) => {
        const state = STATE[todo.status];
        const day = todoDay(todo);
        return (
          <div key={todo.id} className="group flex h-8 items-center gap-2 px-3 hover:bg-[var(--bg-hover)]">
            <TodoMark todo={todo} onToggle={() => void setTodoStatus(todo, "done")} />
            <span className="min-w-0 flex-1 truncate text-[12px] text-[var(--text-primary)]">{todoTitle(todo.text)}</span>
            {state ? (
              <span className={`shrink-0 text-[11px] ${state.tone}`}>{state.word}</span>
            ) : (
              <>
                <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-muted)] group-hover:hidden">
                  {day ? <TodoDayMark {...day} /> : relativeTime(Math.floor(todo.createdAt / 1000))}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    void runTodo(todo, agent);
                  }}
                  className={`${BTN_PRIMARY_TONE} hidden h-6 shrink-0 items-center gap-1 rounded-md px-2 text-[11px] font-medium group-hover:inline-flex`}
                >
                  <Play size={9} fill="currentColor" aria-hidden />
                  Run with {shortAgent(agent)}
                </button>
              </>
            )}
          </div>
        );
      })}
      {more > 0 && <span className="px-3 pt-1 text-[11px] text-[var(--text-muted)]">and {more} more</span>}
    </SidebarRowCard>
  );
}

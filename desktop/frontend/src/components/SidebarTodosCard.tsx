import { useLayoutEffect, useRef, useState, type RefObject, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { Play } from "lucide-react";
import { besideRow } from "../besideRow";
import { useDismissOnEscape } from "../hooks/useDismissOnEscape";
import { useLastTodoAgent } from "../hooks/useLastTodoAgent";
import { plural } from "../projectArchive";
import { relativeTime } from "../relativeTime";
import { runTodo, setTodoStatus } from "../todoRun";
import { todoTitle, type Todo } from "../todos";
import { TodoMark } from "./todos/TodoMark";
import { BTN_PRIMARY_TONE } from "./ui/buttons";
import { shortAgent } from "./todos/todoStyles";

const WIDTH = 300;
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
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const agent = useLastTodoAgent();

  useLayoutEffect(() => {
    const anchor = anchorRef.current?.getBoundingClientRect();
    const panel = ref.current;
    if (!anchor || !panel) return;
    setPos(besideRow(anchor, WIDTH, panel.offsetHeight, anchor.top - 10));
  }, [anchorRef, todos.length]);

  useDismissOnEscape(true, onClose);

  // Portaled, but React still bubbles its events to the row it belongs to.
  const stop = (e: SyntheticEvent) => e.stopPropagation();
  const more = todos.length - SHOWN;

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label={`${projectLabel} to-dos`}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onClick={stop}
      onDoubleClick={stop}
      onPointerDown={stop}
      onMouseDown={stop}
      onContextMenu={stop}
      style={{ top: pos?.top ?? 0, left: pos?.left ?? 0, width: WIDTH, visibility: pos ? "visible" : "hidden" }}
      className="tooltip-in fixed z-[9999] flex flex-col rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] py-2 text-left shadow-[0_1px_3px_rgba(0,0,0,0.12),0_12px_32px_rgba(0,0,0,0.24)]"
    >
      <div className="flex items-baseline gap-2 px-3 pb-1.5">
        <span className="min-w-0 truncate text-[12px] font-semibold text-[var(--text-primary)]">{projectLabel}</span>
        <span className="text-[11px] text-[var(--text-muted)]">{plural(todos.length, "to-do")}</span>
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenTab();
          }}
          className="ml-auto shrink-0 text-[11px] text-[var(--accent-blue)] hover:underline"
        >
          Open To-dos tab
        </button>
      </div>
      {todos.slice(0, SHOWN).map((todo) => {
        const state = STATE[todo.status];
        return (
          <div key={todo.id} className="group flex h-8 items-center gap-2 px-3 hover:bg-[var(--bg-hover)]">
            <TodoMark todo={todo} onToggle={() => void setTodoStatus(todo, "done")} />
            <span className="min-w-0 flex-1 truncate text-[12px] text-[var(--text-primary)]">{todoTitle(todo.text)}</span>
            {state ? (
              <span className={`shrink-0 text-[11px] ${state.tone}`}>{state.word}</span>
            ) : (
              <>
                <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-muted)] group-hover:hidden">
                  {relativeTime(Math.floor(todo.createdAt / 1000))}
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
    </div>,
    document.body,
  );
}

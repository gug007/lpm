import { useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { useLastTodoAgent } from "../../hooks/useLastTodoAgent";
import { toast } from "../../notifications/toast";
import { moveTodo } from "../../store/todos";
import { heldTodo } from "../../todoDay";
import { errorText } from "../../todoRun";
import { placedTodos, recentlyDone, todoSections, type Todo, type TodoScope } from "../../todos";
import { TodoKeyHints } from "./TodoKeyHints";
import { TodoPickBar } from "./TodoPickBar";
import { TodoRow } from "./TodoRow";
import { TODO_SECTION } from "./todoStyles";
import { useTodoDrag } from "./useTodoDrag";
import { useTodoListKeys } from "./useTodoListKeys";
import { useTodoPicks } from "./useTodoPicks";

interface TodoListProps {
  todos: Todo[];
  scope: TodoScope;
  // Each row names its project, for a list of more than one.
  showProjects: boolean;
  projectLabel: (name: string) => string;
  selectedId?: string | null;
  onOpen: (todo: Todo) => void;
  // Shown in place of the list when it has nothing in it.
  empty: ReactNode;
  // Where N and / take the keyboard: the add field and the search field.
  onNew?: () => void;
  onSearch?: () => void;
}

// What needs your review first, then what's running, then the next few to do
// and the rest for later, with the week's done ones folded away at the bottom.
export function TodoList({ todos, scope, showProjects, projectLabel, selectedId = null, onOpen, empty, onNew, onSearch }: TodoListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const [showDone, setShowDone] = useState(false);
  const agent = useLastTodoAgent();
  const scopeName = scope.kind === "project" ? scope.name : "";
  const { sections, done, waiting } = useMemo(
    () => ({ sections: todoSections(todos, scope), done: recentlyDone(todos, scope), waiting: placedTodos(todos, scope) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a project tab builds its scope inline
    [todos, scope.kind, scopeName],
  );
  const shown = useMemo(
    () => [...sections.flatMap((s) => s.items), ...(showDone ? done : [])],
    [sections, done, showDone],
  );
  const placeOf = useMemo(() => new Map(waiting.map((t, i) => [t.id, i])), [waiting]);
  const picks = useTodoPicks(shown);
  const drag = useTodoDrag(listRef, waiting, (id, anchor) => {
    void moveTodo(id, anchor).catch((e) => toast.error(`Couldn't move the to-do: ${errorText(e)}`));
  });
  const onKeyDown = useTodoListKeys({
    listRef,
    shown,
    waiting,
    agent,
    onOpen,
    onNew,
    onSearch,
    onClearPicks: () => {
      if (picks.picked.length === 0) return false;
      picks.clear();
      return true;
    },
  });
  const click = (todo: Todo, e: MouseEvent) => {
    if (!picks.click(todo, e)) onOpen(todo);
  };
  const row = (todo: Todo) => (
    <TodoRow
      key={todo.id}
      todo={todo}
      projectLabel={showProjects ? projectLabel(todo.project) : null}
      selected={todo.id === selectedId}
      picked={picks.isPicked(todo.id)}
      agent={agent}
      onClick={click}
      onGrab={todo.status === "todo" && !heldTodo(todo) ? drag.start : undefined}
      dragging={drag.drag?.id === todo.id}
      line={drag.lineAt(placeOf.get(todo.id) ?? -1)}
    />
  );
  return (
    <div ref={listRef} onKeyDown={onKeyDown} className="group/list @container/todos flex flex-col">
      {picks.picked.length > 0 && (
        <TodoPickBar picked={picks.picked} agent={agent} projectLabel={projectLabel} onClear={picks.clear} />
      )}
      {sections.length === 0 && (typeof empty === "string" ? <p className="px-2.5 py-6 text-[12px] text-[var(--text-muted)]">{empty}</p> : empty)}
      {sections.map((section) => (
        <section key={section.key} aria-label={section.label}>
          <h3 className={TODO_SECTION}>
            {section.label}
            <span className="font-normal text-[var(--text-muted)]">{section.items.length}</span>
          </h3>
          {section.items.map(row)}
        </section>
      ))}
      {done.length > 0 && (
        <section aria-label="Done this week">
          <button
            type="button"
            aria-expanded={showDone}
            onClick={() => setShowDone((on) => !on)}
            className={`${TODO_SECTION} w-full text-left text-[var(--text-muted)] hover:text-[var(--text-secondary)]`}
          >
            <ChevronRight size={12} className={`self-center transition-transform ${showDone ? "rotate-90" : ""}`} />
            Done this week
            <span className="font-normal">{done.length}</span>
          </button>
          {showDone && done.map(row)}
        </section>
      )}
      {shown.length > 0 && <TodoKeyHints search={!!onSearch} />}
    </div>
  );
}

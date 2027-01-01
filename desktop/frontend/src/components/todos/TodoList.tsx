import { useMemo, useRef, type MouseEvent, type ReactNode } from "react";
import { useLastTodoAgent } from "../../hooks/useLastTodoAgent";
import { useTodosAsking } from "../../hooks/useTodosAsking";
import { toast } from "../../notifications/toast";
import { moveTodo } from "../../store/todos";
import { heldTodo } from "../../todoDay";
import { errorText } from "../../todoRun";
import { doneTodos, placedTodos, todoSections, type Todo, type TodoScope } from "../../todos";
import { TodoDoneSection } from "./TodoDoneSection";
import { TodoKeyHints } from "./TodoKeyHints";
import { TodoPickBar } from "./TodoPickBar";
import { TodoRow } from "./TodoRow";
import { TodoRowMenu } from "./TodoRowMenu";
import { TODO_SECTION } from "./todoStyles";
import { useDoneFold } from "./useDoneFold";
import { useKeepRowFocus } from "./useKeepRowFocus";
import { useTodoDrag } from "./useTodoDrag";
import { useTodoListKeys } from "./useTodoListKeys";
import { useTodoPicks } from "./useTodoPicks";
import type { TodoProjectOption } from "./useTodoProjects";
import { useTodoRowMenu } from "./useTodoRowMenu";

interface TodoListProps {
  todos: Todo[];
  scope: TodoScope;
  // Each row names its project, for a list of more than one.
  showProjects: boolean;
  // The projects an Inbox one can be given.
  projects: TodoProjectOption[];
  projectLabel: (name: string) => string;
  selectedId?: string | null;
  onOpen: (todo: Todo) => void;
  // The to-dos are what a search found, done ones included.
  searching?: boolean;
  // Shown in place of the list when it has nothing in it.
  empty: ReactNode;
  // Where N and / take the keyboard: the add field and the search field.
  onNew?: () => void;
  onSearch?: () => void;
}

// What needs your answer first, then your review, then what's running, the next
// few to do and the rest for later, with the done ones folded away at the bottom:
// the week's, then those from before it once asked for.
export function TodoList({ todos, scope, showProjects, projects, projectLabel, selectedId = null, onOpen, searching = false, empty, onNew, onSearch }: TodoListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const [showWeek, toggleWeek] = useDoneFold(searching);
  const [showEarlier, toggleEarlier] = useDoneFold(searching);
  const agent = useLastTodoAgent();
  const asking = useTodosAsking(todos);
  const scopeName = scope.kind === "project" ? scope.name : "";
  const { sections, done, waiting } = useMemo(
    () => ({ sections: todoSections(todos, scope, asking), done: doneTodos(todos, scope), waiting: placedTodos(todos, scope) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a project tab builds its scope inline
    [todos, scope.kind, scopeName, asking],
  );
  // Past the week, the earlier ones wait behind a line at its end.
  const earlierListed = searching || done.week.length === 0 || (showWeek && showEarlier);
  const shown = useMemo(
    () => [
      ...sections.flatMap((s) => s.items),
      ...(showWeek ? done.week : []),
      ...(earlierListed && showEarlier ? done.earlier : []),
    ],
    [sections, done, showWeek, earlierListed, showEarlier],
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
  const keepFocus = useKeepRowFocus(listRef, shown);
  const rowMenu = useTodoRowMenu(listRef, shown);
  const click = (todo: Todo, e: MouseEvent) => {
    if (!picks.click(todo, e)) onOpen(todo);
  };
  const row = (todo: Todo) => (
    <TodoRow
      key={todo.id}
      todo={todo}
      showProject={showProjects}
      projects={projects}
      projectLabel={projectLabel}
      selected={todo.id === selectedId}
      picked={picks.isPicked(todo.id)}
      asks={asking.has(todo.id)}
      agent={agent}
      onClick={click}
      onMenu={rowMenu.open}
      menuOpen={rowMenu.menu?.id === todo.id}
      onGrab={todo.status === "todo" && !heldTodo(todo) ? drag.start : undefined}
      dragging={drag.drag?.id === todo.id}
      line={drag.lineAt(placeOf.get(todo.id) ?? -1)}
    />
  );
  const list = (
    <div ref={listRef} onKeyDown={onKeyDown} {...keepFocus} className="group/list @container/todos flex flex-col">
      {picks.picked.length > 0 && (
        <TodoPickBar
          picked={picks.picked}
          agent={agent}
          projects={projects}
          projectLabel={projectLabel}
          onClear={picks.clear}
        />
      )}
      {sections.length === 0 && !(searching && done.week.length + done.earlier.length > 0) && (typeof empty === "string" ? <p className="px-2.5 py-6 text-[12px] text-[var(--text-muted)]">{empty}</p> : empty)}
      {sections.map((section) => (
        <section key={section.key} aria-label={section.label}>
          <h3 className={TODO_SECTION}>
            {section.label}
            <span className="font-normal text-[var(--text-muted)]">{section.items.length}</span>
          </h3>
          {section.items.map(row)}
        </section>
      ))}
      {done.week.length > 0 && (
        <TodoDoneSection label="Done this week" count={done.week.length} open={showWeek} onToggle={toggleWeek}>
          {done.week.map(row)}
          {!earlierListed && done.earlier.length > 0 && (
            <button
              type="button"
              onClick={toggleEarlier}
              className="ml-[1.875rem] rounded px-1.5 py-1.5 text-left text-[12px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
            >
              Show {done.earlier.length} from earlier
            </button>
          )}
        </TodoDoneSection>
      )}
      {earlierListed && done.earlier.length > 0 && (
        <TodoDoneSection label="Done earlier" count={done.earlier.length} open={showEarlier} onToggle={toggleEarlier}>
          {done.earlier.map(row)}
        </TodoDoneSection>
      )}
      {shown.length > 0 && <TodoKeyHints search={!!onSearch} />}
    </div>
  );
  return (
    <>
      {list}
      {rowMenu.menu && (
        <TodoRowMenu
          key={rowMenu.menu.id}
          todo={rowMenu.menu.todo}
          x={rowMenu.menu.x}
          y={rowMenu.menu.y}
          first={waiting[0]}
          agent={agent}
          projects={projects}
          projectLabel={projectLabel}
          onOpen={onOpen}
          onClose={rowMenu.close}
          onChange={rowMenu.changed}
        />
      )}
    </>
  );
}

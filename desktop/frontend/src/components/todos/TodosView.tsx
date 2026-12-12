import { useMemo, useRef, useState } from "react";
import { AudioLines, Search } from "lucide-react";
import { selectTodo, useTodos } from "../../store/todos";
import { ALL_TODOS, openCount, todoProjects, type Todo, type TodoScope } from "../../todos";
import { GLOBAL_COLUMN, GLOBAL_SCROLL, GlobalPageHeader } from "../GlobalPageHeader";
import { TodoAddRow } from "./TodoAddRow";
import { TodoChips } from "./TodoChips";
import { TodoEmpty } from "./TodoEmpty";
import { TodoList } from "./TodoList";
import { TodoPanel } from "./TodoPanel";
import { useTodoProjects } from "./useTodoProjects";

function summary(todos: Todo[]): string {
  const open = openCount(todos);
  if (open === 0) return "Nothing to do";
  const projects = todoProjects(todos, []).length;
  return `${open} open${projects > 1 ? ` in ${projects} projects` : ""}`;
}

// Every to-do, each with its project: what needs your review, what's running,
// what's left. Pick one to read it, change it, or hand it to an agent.
export function TodosView() {
  const items = useTodos((s) => s.items);
  const selectedId = useTodos((s) => s.selected);
  const { options, label } = useTodoProjects();
  const [scope, setScope] = useState<TodoScope>(ALL_TODOS);
  const [query, setQuery] = useState("");
  const [addFocus, setAddFocus] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);

  const description = useMemo(() => summary(items), [items]);
  const projectOrder = useMemo(() => options.map((o) => o.name), [options]);
  const picker = useMemo(() => ({ projects: options, projectLabel: label }), [options, label]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((t) => t.text.toLowerCase().includes(q) || label(t.project).toLowerCase().includes(q));
  }, [items, query, label]);
  const selected = items.find((t) => t.id === selectedId) ?? null;
  const addFor = scope.kind === "project" ? scope.name : "";

  return (
    <div className="@container/todopage flex min-h-0 flex-1 gap-6">
      <div className={`flex min-w-0 flex-1 flex-col ${selected ? "@max-[40rem]/todopage:hidden" : ""}`}>
        <GlobalPageHeader
          title="To-dos"
          description={description}
          actions={
            <label className="flex h-8 w-56 items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg-secondary)] px-2 text-[12px] focus-within:border-[var(--text-muted)]">
              <Search size={13} className="shrink-0 text-[var(--text-muted)]" />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search to-dos"
                aria-label="Search to-dos"
                className="min-w-0 flex-1 bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
            </label>
          }
        />
        <div className={`mt-4 flex flex-col pb-2 ${GLOBAL_SCROLL}`}>
          <div className={`flex flex-[1_0_auto] flex-col gap-3 ${GLOBAL_COLUMN}`}>
            <TodoChips todos={items} scope={scope} onScope={setScope} projectOrder={projectOrder} projectLabel={label} />
            <TodoAddRow
              key={addFor}
              project={addFor}
              picker={picker}
              placeholder={"New to-do. The first line is its title, and @ picks the project.\nPress Return to save."}
              focusRequest={addFocus}
            />
            <TodoList
              todos={shown}
              scope={scope}
              showProjects={scope.kind === "all"}
              projectLabel={label}
              selectedId={selectedId}
              onOpen={(todo) => selectTodo(todo.id === selectedId ? null : todo.id)}
              empty={query ? "No to-do matches." : <TodoEmpty project={scope.kind === "project" ? label(scope.name) : null} />}
              onNew={() => setAddFocus((n) => n + 1)}
              onSearch={() => searchRef.current?.focus()}
            />
            <p className="mt-auto flex items-center gap-2 px-2.5 pt-4 text-[12px] text-[var(--text-muted)]">
              <AudioLines size={13} aria-hidden />
              Talk takes them too: “add a to-do for saas-app…”, “run the Stripe one with Codex”.
            </p>
          </div>
        </div>
      </div>
      {selected && (
        <TodoPanel key={selected.id} todo={selected} projects={options} projectLabel={label} onClose={() => selectTodo(null)} />
      )}
    </div>
  );
}

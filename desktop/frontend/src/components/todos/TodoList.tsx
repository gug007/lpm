import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { lastTodoAgent } from "../../todoRun";
import { recentlyDone, todoSections, type Todo, type TodoScope } from "../../todos";
import { TodoRow } from "./TodoRow";
import { TODO_SECTION } from "./todoStyles";

interface TodoListProps {
  todos: Todo[];
  scope: TodoScope;
  // Each row names its project, for a list of more than one.
  showProjects: boolean;
  projectLabel: (name: string) => string;
  selectedId?: string | null;
  onSelect: (todo: Todo) => void;
  empty: string;
}

// What needs your review first, then what's running, then what's left, with
// the week's done ones folded away at the bottom.
export function TodoList({ todos, scope, showProjects, projectLabel, selectedId = null, onSelect, empty }: TodoListProps) {
  const [showDone, setShowDone] = useState(false);
  const sections = todoSections(todos, scope);
  const done = recentlyDone(todos, scope);
  const agent = lastTodoAgent();
  const row = (todo: Todo) => (
    <TodoRow
      key={todo.id}
      todo={todo}
      projectLabel={showProjects ? projectLabel(todo.project) : null}
      selected={todo.id === selectedId}
      agent={agent}
      onSelect={onSelect}
    />
  );
  return (
    <div className="flex flex-col">
      {sections.length === 0 && <p className="px-2.5 py-6 text-[12px] text-[var(--text-muted)]">{empty}</p>}
      {sections.map((section) => (
        <section key={section.status} aria-label={section.label}>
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
    </div>
  );
}

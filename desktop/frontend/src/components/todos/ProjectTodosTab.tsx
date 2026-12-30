import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { openTodosView, useTodos } from "../../store/todos";
import { ALL_TODOS, openCount, type TodoScope } from "../../todos";
import { ICON_ACTION } from "../ui/buttons";
import { SegmentedControl } from "../ui/SegmentedControl";
import { TodoAddRow } from "./TodoAddRow";
import { TodoEmpty } from "./TodoEmpty";
import { TodoList } from "./TodoList";
import { TodoPanel } from "./TodoPanel";
import { useTodoProjects } from "./useTodoProjects";

interface ProjectTodosTabProps {
  projectName: string;
  projectLabel: string;
  visible: boolean;
}

// A project's to-dos in a tab of its own, beside its agents, with one switch
// to every project's. A to-do opens beside the list, or over it in a narrow pane.
export function ProjectTodosTab({ projectName, projectLabel, visible }: ProjectTodosTabProps) {
  const items = useTodos((s) => s.items);
  const { options, label } = useTodoProjects();
  const [all, setAll] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addFocus, setAddFocus] = useState(0);
  const own: TodoScope = { kind: "project", name: projectName };
  const scope = all ? ALL_TODOS : own;

  const selected = items.find((t) => t.id === selectedId) ?? null;
  const close = () => setSelectedId(null);

  return (
    <div className="@container/todopage flex min-h-0 flex-1 bg-[var(--bg-primary)]">
      <div className={`flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3 ${selected ? "@max-[40rem]/todopage:hidden" : ""}`}>
        <div className="flex items-center gap-2">
          <SegmentedControl
            value={all ? "all" : "project"}
            onChange={(v) => setAll(v === "all")}
            ariaLabel="Which to-dos"
            className="min-w-0 flex-1"
            fullWidth
            options={[
              { value: "project", label: `${projectLabel} · ${openCount(items, own)}` },
              { value: "all", label: `All projects · ${openCount(items)}` },
            ]}
          />
          <button
            type="button"
            onClick={() => openTodosView()}
            title="Open the To-dos page"
            aria-label="Open the To-dos page"
            className={ICON_ACTION}
          >
            <ExternalLink size={13} />
          </button>
        </div>
        <TodoAddRow project={projectName} placeholder={`What needs doing in ${projectLabel}?`} focusRequest={addFocus} />
        <TodoList
          todos={items}
          scope={scope}
          showProjects={all}
          projects={options}
          projectLabel={label}
          selectedId={selectedId}
          onOpen={(todo) => setSelectedId(todo.id === selectedId ? null : todo.id)}
          empty={<TodoEmpty project={all ? null : projectLabel} />}
          onNew={() => setAddFocus((n) => n + 1)}
        />
      </div>
      {selected && (
        <TodoPanel key={selected.id} todo={selected} projects={options} projectLabel={label} onClose={close} inTab visible={visible} />
      )}
    </div>
  );
}

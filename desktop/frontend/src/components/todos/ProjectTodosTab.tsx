import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { openTodosView, useTodos } from "../../store/todos";
import { ALL_TODOS, openCount, type TodoScope } from "../../todos";
import { ICON_ACTION } from "../ui/buttons";
import { SegmentedControl } from "../ui/SegmentedControl";
import { TodoAddRow } from "./TodoAddRow";
import { TodoEmpty } from "./TodoEmpty";
import { TodoList } from "./TodoList";
import { useTodoProjects } from "./useTodoProjects";

interface ProjectTodosTabProps {
  projectName: string;
  projectLabel: string;
}

// A project's to-dos in a tab of its own, beside its agents, with one switch
// to every project's.
export function ProjectTodosTab({ projectName, projectLabel }: ProjectTodosTabProps) {
  const items = useTodos((s) => s.items);
  const { label } = useTodoProjects();
  const [all, setAll] = useState(false);
  const [addFocus, setAddFocus] = useState(0);
  const own: TodoScope = { kind: "project", name: projectName };
  const scope = all ? ALL_TODOS : own;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-[var(--bg-primary)] px-4 py-3">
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
        projectLabel={label}
        onOpen={(todo) => openTodosView(todo.id)}
        empty={<TodoEmpty project={all ? null : projectLabel} />}
        onNew={() => setAddFocus((n) => n + 1)}
      />
    </div>
  );
}

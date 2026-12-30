import { Folder } from "lucide-react";
import { toast } from "../../notifications/toast";
import { updateTodo } from "../../store/todos";
import { errorText } from "../../todoRun";
import type { Todo } from "../../todos";
import { AnchoredSelect } from "../ui/AnchoredSelect";
import type { TodoProjectOption } from "./useTodoProjects";

interface TodoRowProjectProps {
  todo: Todo;
  projects: TodoProjectOption[];
  projectLabel: (name: string) => string;
  // Shown at all times rather than on the row's hover.
  shown: boolean;
}

// Where an Inbox to-do's Run would be: the project it needs before it can run,
// picked right there.
export function TodoRowProject({ todo, projects, projectLabel, shown }: TodoRowProjectProps) {
  return (
    <AnchoredSelect
      value={todo.project}
      options={projects.map((p) => p.name)}
      onChange={(project) =>
        void updateTodo(todo.id, { project }).catch((e) => toast.error(`Couldn't move the to-do: ${errorText(e)}`))
      }
      label={projectLabel}
      ariaLabel="Pick a project"
      placeholder={
        <span className="flex items-center gap-1.5 whitespace-nowrap font-medium">
          <Folder size={12} aria-hidden />
          Pick a project
        </span>
      }
      panelWidth={200}
      triggerClassName={`h-7 shrink-0 ${
        shown ? "" : "opacity-0 focus-visible:opacity-100 group-hover:opacity-100 aria-expanded:opacity-100"
      }`}
    />
  );
}

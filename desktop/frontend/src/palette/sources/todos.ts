import { displayNameForProjectName } from "../../components/ProjectNameDisplay";
import { INBOX, todoTitle, type Todo, type TodoStatus } from "../../todos";
import type { ProjectInfo } from "../../types";
import type { PaletteItem, PaletteTone } from "../types";
import { whereDetail, type Machines } from "./where";

export interface TodoActs {
  open: (id: string) => void;
}

const STATUS: Record<TodoStatus, { label?: string; tone?: PaletteTone; boost: number }> = {
  review: { label: "Review", tone: "amber", boost: 3 },
  running: { label: "Running", tone: "green", boost: 2 },
  todo: { boost: 1 },
  done: { label: "Done", tone: "muted", boost: 0 },
};

// Every to-do not yet done, opened beside the To-dos list.
export function todoItems(
  todos: readonly Todo[],
  projects: ProjectInfo[],
  acts: TodoActs,
  machines: Machines = {},
): PaletteItem[] {
  return todos
    .filter((todo) => todo.status !== "done")
    .map((todo) => {
      const status = STATUS[todo.status] ?? STATUS.todo;
      return {
        id: `todo:${todo.id}`,
        kind: "todo",
        title: todoTitle(todo.text),
        detail: todo.project
          ? whereDetail(displayNameForProjectName(todo.project, projects), todo.project, machines)
          : INBOX,
        keywords: todo.text,
        status: status.label,
        tone: status.tone,
        boost: status.boost,
        open: { label: "Open", run: () => acts.open(todo.id) },
      };
    });
}

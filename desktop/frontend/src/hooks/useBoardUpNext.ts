import { useMemo } from "react";
import type { BoardCard, BoardScope } from "../boardModel";
import { boardTodos, type BoardTodos } from "../boardUpNext";
import { useTodoProjects, type TodoProjectOption } from "../components/todos/useTodoProjects";
import { originalProjectName } from "../projectOriginal";
import { useAppStore } from "../store/app";
import { useBoardTasks } from "../store/boardTasks";
import { useTodos } from "../store/todos";
import type { ProjectInfo } from "../types";

export interface BoardUpNext extends BoardTodos {
  /** The projects a new task can be for: those the board covers. */
  projects: TodoProjectOption[];
  projectLabel: (name: string) => string;
  /** The one it's for until another is picked, "" for none. */
  home: string;
}

/** The to-dos the board shows in Up next and on their way to an agent, and the
 *  projects a new one can be for. */
export function useBoardUpNext(
  cards: readonly BoardCard[],
  family: ProjectInfo | null,
  scope: BoardScope,
): BoardUpNext {
  const todos = useTodos((s) => s.items);
  const starts = useBoardTasks((s) => s.starts);
  const { options, label } = useTodoProjects();
  const home = family?.name ?? "";
  const projects = useMemo(() => {
    if (scope === "all") return options;
    const all = useAppStore.getState().projects;
    return options.filter((o) => originalProjectName(o.name, all) === home);
  }, [options, scope, home]);
  return useMemo(() => {
    const names = new Set(projects.map((p) => p.name));
    return { ...boardTodos(todos, names, starts, cards), projects, projectLabel: label, home };
  }, [todos, projects, starts, cards, label, home]);
}

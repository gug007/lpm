import type { BoardCard } from "./boardModel";
import type { TodoPlace } from "./todoRunChoices";
import { ALL_TODOS, placedTodos, todoTabRef, UP_NEXT, waitingTodos, type Todo } from "./todos";

/** A to-do on its way from Up next to an agent: where it runs and with what. */
export interface TaskStart {
  agent: string;
  place: TodoPlace;
}

/** By the to-do's id. */
export type TaskStarts = Readonly<Record<string, TaskStart>>;

export interface BoardTodos {
  /** The first few waiting, as To-dos puts them in Up next. */
  next: Todo[];
  /** How many more of them To-dos holds. */
  later: number;
  /** The ones an agent is being started on, until its card shows. */
  starting: Todo[];
}

/** The board's share of the to-dos: those of the projects it covers. */
export function boardTodos(
  todos: Todo[],
  projects: ReadonlySet<string>,
  starts: TaskStarts,
  cards: readonly BoardCard[],
): BoardTodos {
  const own = todos.filter((t) => projects.has(t.project));
  const waiting = own.filter((t) => !(t.id in starts));
  const next = placedTodos(waiting, ALL_TODOS).slice(0, UP_NEXT);
  const tabs = new Set(cards.flatMap((c) => (c.agent.terminalId ? [todoTabRef(c.project.name, c.agent.terminalId)] : [])));
  return {
    next,
    later: waitingTodos(waiting, ALL_TODOS).length - next.length,
    starting: own.filter((t) => t.id in starts && (t.status === "todo" || t.status === "running") && !tabs.has(t.tab)),
  };
}

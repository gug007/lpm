import type { Todo } from "./types";

const AHEAD = 3;

/** A long plan cut to how many are done, what the agent is on and the two after it. */
export interface ShortPlan {
  done: number;
  next: Todo[];
  /** How many of the rest aren't shown, and whether they all come after those that are. */
  left: number;
  after: boolean;
}

export function shortPlan(todos: Todo[]): ShortPlan {
  const rest = todos.filter((todo) => todo.state !== "done");
  const at = Math.max(0, rest.findIndex((todo) => todo.state === "active"));
  const next = rest.slice(at, at + AHEAD);
  return { done: todos.length - rest.length, next, left: rest.length - next.length, after: at === 0 };
}

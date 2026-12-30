import { describe, expect, it } from "vitest";
import type { BoardCard } from "./boardModel";
import { boardTodos } from "./boardUpNext";
import type { Todo } from "./todos";

const todo = (id: string, project: string, rank: number, more: Partial<Todo> = {}): Todo => ({
  id,
  project,
  text: id,
  status: "todo",
  agent: "",
  tab: "", session: "", ended: "finished", beganAt: 0, endedAt: 0, workedMs: 0,
  createdAt: 0,
  updatedAt: 0,
  runAt: 0,
  doneAt: 0,
  rank,
  nextOn: "",
  cameUp: "",
  ...more,
});
const ids = (todos: Todo[]) => todos.map((t) => t.id);
const card = (project: string, terminalId: string | null) =>
  ({ project: { name: project }, agent: { terminalId } }) as unknown as BoardCard;
const START = { agent: "claude", place: "worktree" } as const;

describe("boardTodos", () => {
  it("takes the first few waiting in the board's projects, and counts the rest", () => {
    const todos = [
      todo("d", "api", 5),
      todo("a", "api", 0),
      todo("inbox", "", 1),
      todo("b", "api-2", 2),
      todo("web", "web", 3),
      todo("c", "api", 4),
      todo("held", "api", 6, { nextOn: "2999-01-01" }),
      todo("busy", "api", 7, { status: "running" }),
      todo("old", "api", 8, { status: "done" }),
    ];
    const { next, later, starting } = boardTodos(todos, new Set(["api", "api-2"]), {}, []);
    expect(ids(next)).toEqual(["a", "b", "c"]);
    expect(later).toBe(2);
    expect(starting).toEqual([]);
  });

  it("moves one being started out of Up next, until its agent's card shows", () => {
    const projects = new Set(["api"]);
    const making = [todo("a", "api", 0), todo("b", "api", 1)];
    const before = boardTodos(making, projects, { a: START }, []);
    expect(ids(before.next)).toEqual(["b"]);
    expect(ids(before.starting)).toEqual(["a"]);

    const running = [todo("a", "api", 0, { status: "running", tab: "api-2|t1" }), todo("b", "api", 1)];
    expect(ids(boardTodos(running, projects, { a: START }, [card("api-2", null), card("api", "t1")]).starting)).toEqual(["a"]);
    expect(boardTodos(running, projects, { a: START }, [card("api-2", "t1")]).starting).toEqual([]);
  });
});

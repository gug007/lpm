import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  remove: vi.fn(async () => {}),
  add: vi.fn(async () => ({ id: "back" })),
  move: vi.fn(async () => {}),
  update: vi.fn(async () => ({})),
  toast: vi.fn(),
  error: vi.fn(),
}));
vi.mock("./store/todos", async () => {
  const { create } = await import("zustand");
  return {
    useTodos: create(() => ({ items: [] as unknown[] })),
    addTodo: calls.add,
    moveTodo: calls.move,
    removeTodo: calls.remove,
    updateTodo: calls.update,
  };
});
vi.mock("./todoRun", () => ({ errorText: String }));
vi.mock("./notifications/toast", () => ({ toast: Object.assign(calls.toast, { error: calls.error }) }));

import { useTodos } from "./store/todos";
import { deleteTodo } from "./todoDelete";
import type { Todo } from "./todos";

const todo = (id: string, rank: number, more: Partial<Todo> = {}) =>
  ({ id, rank, project: "shop", text: `Task ${id}`, status: "todo", agent: "", tab: "", nextOn: "", createdAt: 0, ...more }) as Todo;

const undo = async () => {
  calls.toast.mock.lastCall![1].action.onClick();
  await vi.waitFor(() => expect(calls.add).toHaveBeenCalled());
  await Promise.resolve();
};

beforeEach(() => {
  vi.clearAllMocks();
  useTodos.setState({ items: [todo("a", 1), todo("b", 2), todo("c", 3)] } as never);
});

describe("deleting a to-do", () => {
  it("offers an Undo that puts it back in its place, with its project, day and text", async () => {
    await deleteTodo(todo("b", 2, { nextOn: "2026-12-28" }));
    expect(calls.remove).toHaveBeenCalledWith("b");
    expect(calls.toast.mock.lastCall![0]).toBe("Deleted “Task b”");
    await undo();
    expect(calls.add).toHaveBeenCalledWith("shop", "Task b", "2026-12-28");
    expect(calls.move).toHaveBeenCalledWith("back", { before: "c" });
  });

  it("puts the last one back after the one it followed", async () => {
    await deleteTodo(todo("c", 3));
    await undo();
    expect(calls.move).toHaveBeenCalledWith("back", { after: "b" });
  });

  it("puts one back as it was when it wasn't waiting", async () => {
    await deleteTodo(todo("x", 0, { status: "review", agent: "codex", tab: "shop|t-1" }));
    await undo();
    expect(calls.update).toHaveBeenCalledWith("back", { status: "review", agent: "codex", tab: "shop|t-1" });
    expect(calls.move).not.toHaveBeenCalled();
  });

  it("says when it couldn't be deleted", async () => {
    calls.remove.mockRejectedValueOnce("offline");
    await deleteTodo(todo("a", 1));
    expect(calls.error).toHaveBeenCalledWith("Couldn't delete the to-do: offline");
    expect(calls.toast).not.toHaveBeenCalled();
  });
});

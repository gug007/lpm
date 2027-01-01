import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  remove: vi.fn(async () => {}),
  putBack: vi.fn(async () => {}),
  toast: vi.fn(),
  error: vi.fn(),
}));
vi.mock("./store/todos", async () => {
  const { create } = await import("zustand");
  return {
    useTodos: create(() => ({ items: [] as unknown[] })),
    putTodosBack: calls.putBack,
    removeTodo: calls.remove,
  };
});
vi.mock("./todoRun", () => ({ errorText: String }));
vi.mock("./notifications/toast", () => ({ toast: Object.assign(calls.toast, { error: calls.error }) }));

import { useTodos } from "./store/todos";
import { deleteTodo, deleteTodos } from "./todoDelete";
import type { Todo } from "./todos";

const todo = (id: string, rank: number, more: Partial<Todo> = {}) =>
  ({ id, rank, project: "shop", text: `Task ${id}`, status: "todo", agent: "", tab: "", nextOn: "", createdAt: 0, ...more }) as Todo;

const undo = () => calls.toast.mock.lastCall![1].action.onClick();

beforeEach(() => {
  vi.clearAllMocks();
  useTodos.setState({ items: [todo("a", 1), todo("b", 2), todo("c", 3)] } as never);
});

describe("deleting a to-do", () => {
  it("offers an Undo that puts it back as it was, in its place", async () => {
    const done = todo("b", 2, { status: "done", session: "claude/s1", doneAt: 5, nextOn: "2026-12-28" });
    await deleteTodo(done);
    expect(calls.remove).toHaveBeenCalledWith("b");
    expect(calls.toast.mock.lastCall![0]).toBe("Deleted “Task b”");
    undo();
    expect(calls.putBack).toHaveBeenCalledWith([done], ["a", "b", "c"]);
  });

  it("says when it couldn't be put back", async () => {
    calls.putBack.mockRejectedValueOnce("offline");
    await deleteTodo(todo("b", 2));
    undo();
    await vi.waitFor(() => expect(calls.error).toHaveBeenCalledWith("Couldn't put it back: offline"));
  });

  it("says when it couldn't be deleted", async () => {
    calls.remove.mockRejectedValueOnce("offline");
    await deleteTodo(todo("a", 1));
    expect(calls.error).toHaveBeenCalledWith("Couldn't delete the to-do: offline");
    expect(calls.toast).not.toHaveBeenCalled();
  });
});

describe("deleting several to-dos", () => {
  it("says so once, and one Undo puts them all back", async () => {
    await deleteTodos([todo("b", 2), todo("c", 3)]);
    expect(calls.toast).toHaveBeenCalledTimes(1);
    expect(calls.toast.mock.lastCall![0]).toBe("Deleted 2 to-dos");
    undo();
    expect(calls.putBack).toHaveBeenCalledWith([todo("b", 2), todo("c", 3)], ["a", "b", "c"]);
  });

  it("keeps the ones it couldn't delete out of the message", async () => {
    calls.remove.mockRejectedValueOnce("offline");
    await deleteTodos([todo("a", 1), todo("b", 2), todo("c", 3)]);
    expect(calls.error).toHaveBeenCalledWith("Couldn't delete 1 to-do: offline");
    expect(calls.toast.mock.lastCall![0]).toBe("Deleted 2 to-dos");
    undo();
    expect(calls.putBack).toHaveBeenCalledWith([todo("b", 2), todo("c", 3)], ["a", "b", "c"]);
  });
});

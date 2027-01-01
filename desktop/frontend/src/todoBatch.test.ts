import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ update: vi.fn(async (..._args: unknown[]) => ({})), toast: vi.fn(), error: vi.fn() }));
vi.mock("./store/todos", () => ({ updateTodo: calls.update }));
vi.mock("./todoRun", () => ({ errorText: String }));
vi.mock("./notifications/toast", () => ({ toast: Object.assign(calls.toast, { error: calls.error }) }));

import { fileUnder, waitForDay } from "./todoBatch";
import type { Todo } from "./todos";

const todo = (id: string, more: Partial<Todo> = {}) =>
  ({ id, project: "shop", text: id, status: "todo", nextOn: "", cameUp: "", ...more }) as Todo;
const undo = () => calls.toast.mock.lastCall![1].action.onClick();

beforeEach(() => vi.clearAllMocks());

describe("changing several to-dos together", () => {
  it("puts off the ones still to do, and one Undo gives each its own day back", async () => {
    await waitForDay([todo("a"), todo("b", { nextOn: "2999-01-03" }), todo("c", { status: "review" })], "2999-01-07");
    expect(calls.update.mock.calls).toEqual([
      ["a", { nextOn: "2999-01-07" }],
      ["b", { nextOn: "2999-01-07" }],
    ]);
    expect(calls.toast).toHaveBeenCalledTimes(1);
    expect(calls.toast.mock.lastCall![0]).toMatch(/^Moved 2 to-dos to .*2999$/);
    calls.update.mockClear();
    undo();
    expect(calls.update.mock.calls).toEqual([
      ["a", { nextOn: "" }],
      ["b", { nextOn: "2999-01-03" }],
    ]);
  });

  it("brings them back to Up next with any day", async () => {
    await waitForDay([todo("a", { nextOn: "2999-01-03" }), todo("b")], "");
    expect(calls.update.mock.calls).toEqual([["a", { nextOn: "" }]]);
    expect(calls.toast.mock.lastCall![0]).toBe("Moved 1 to-do to Up next");
  });

  it("files them under a project or the Inbox", async () => {
    await fileUnder([todo("a"), todo("b", { project: "docs", status: "done" })], "docs", "Docs site");
    expect(calls.update.mock.calls).toEqual([["a", { project: "docs" }]]);
    expect(calls.toast.mock.lastCall![0]).toBe("Moved 1 to-do to Docs site");
    await fileUnder([todo("a"), todo("b")], "", "Inbox");
    expect(calls.toast.mock.lastCall![0]).toBe("Moved 2 to-dos to the Inbox");
  });

  it("counts only what moved when one fails", async () => {
    calls.update.mockRejectedValueOnce("offline");
    await fileUnder([todo("a"), todo("b"), todo("c")], "docs", "docs");
    expect(calls.error).toHaveBeenCalledWith("Couldn't move 1 to-do: offline");
    expect(calls.toast.mock.lastCall![0]).toBe("Moved 2 to-dos to docs");
  });
});

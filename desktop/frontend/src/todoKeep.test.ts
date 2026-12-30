import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ add: vi.fn(), open: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock("./store/todos", () => ({ addTodo: mocks.add, openTodosView: mocks.open }));
vi.mock("./notifications/toast", () => ({ toast: { success: mocks.success, error: mocks.error } }));
vi.mock("./store/app", () => ({
  useAppStore: { getState: () => ({ projects: [{ name: "shop", label: "Shop" }, { name: "shop-2", label: "Shop copy", parentName: "shop" }] }) },
}));

import { GLOBAL_TERMINALS_KEY } from "./terminals";
import { keepWordsAsTodo } from "./todoKeep";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.add.mockResolvedValue({ id: "t1" });
});

describe("keeping a chat's words as a to-do", () => {
  it("files them in the tab's own project, with the way to open it", async () => {
    expect(await keepWordsAsTodo("shop-2", "Add a test")).toBe(true);
    expect(mocks.add).toHaveBeenCalledWith("shop-2", "Add a test");
    const [title, options] = mocks.success.mock.calls[0];
    expect(title).toBe("Saved to Shop copy's to-dos");
    expect(options.action.label).toBe("Open");
    options.action.onClick();
    expect(mocks.open).toHaveBeenCalledWith("t1");
  });

  it("files a Terminals tab's in the Inbox", async () => {
    await keepWordsAsTodo(GLOBAL_TERMINALS_KEY, "Add a test");
    expect(mocks.add).toHaveBeenCalledWith("", "Add a test");
    expect(mocks.success.mock.calls[0][0]).toBe("Saved to the Inbox");
  });

  it("says when it couldn't", async () => {
    mocks.add.mockRejectedValue(new Error("the disk is full"));
    expect(await keepWordsAsTodo("shop", "Add a test")).toBe(false);
    expect(mocks.error).toHaveBeenCalledWith("Couldn't save the to-do: the disk is full");
  });
});

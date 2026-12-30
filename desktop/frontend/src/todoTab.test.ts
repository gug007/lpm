import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Todo } from "./todos";

const mocks = vi.hoisted(() => ({
  items: [] as Todo[],
  update: vi.fn(),
  deliver: vi.fn(),
  send: vi.fn(),
  toastError: vi.fn(),
  held: false,
  targets: {} as Record<string, { id: string; label: string; historyKey: string; agent?: string }>,
}));

vi.mock("./conversation/heldFromAgent", () => ({ heldFromTab: () => mocks.held }));
vi.mock("./notifications/toast", () => ({ toast: { error: mocks.toastError } }));
vi.mock("./store/composerDrafts", () => ({ deliverPromptDraft: mocks.deliver, composerHoldsTodo: () => false }));
vi.mock("./store/terminalTargets", () => ({
  sendToTerminal: mocks.send,
  useTerminalTargets: { getState: () => ({ byProject: { shop: Object.values(mocks.targets) } }) },
  terminalTarget: (id: string) => mocks.targets[id],
}));
vi.mock("./store/todos", () => ({
  findTodo: (id: string) => mocks.items.find((t) => t.id === id),
  updateTodo: mocks.update,
}));

import { useTerminalTitles } from "./store/terminalTitles";
import { useSendLater, type ScheduledPrompt } from "./store/sendLater";
import {
  parkTodo,
  tabHoldingTodo,
  todoFreeFor,
  todoLeftTab,
  todoSentIn,
  todoStillWaits,
  todoWaitsHere,
  todoWentTo,
} from "./todoTab";
import { runTodoTabRequest, sendTodoNow } from "./todoTabSend";

const todo = (over: Partial<Todo> = {}): Todo => ({
  id: "a",
  project: "shop",
  text: "Fix the cart\nIt drops the last item.",
  status: "todo",
  agent: "",
  tab: "", session: "", ended: "finished", beganAt: 0, endedAt: 0, workedMs: 0,
  createdAt: 1,
  updatedAt: 1,
  runAt: 0,
  doneAt: 0,
  rank: 1,
  nextOn: "",
  cameUp: "",
  ...over,
});

const TAB = { projectName: "shop", terminalId: "shop-2", historyKey: "hk-2", label: "Codex" };
const row = (over: object = {}) => ({
  projectName: "shop",
  projectLabel: "shop",
  terminalId: "shop-3",
  label: "Claude",
  emoji: "",
  historyKey: "hk-3",
  offHost: false,
  ...over,
});

beforeEach(() => {
  mocks.held = false;
  mocks.items = [todo()];
  mocks.update.mockReset().mockResolvedValue(undefined);
  mocks.deliver.mockReset();
  mocks.send.mockReset().mockReturnValue(true);
  mocks.toastError.mockReset();
  mocks.targets = { "shop-2": { id: "shop-2", label: "Codex", historyKey: "hk-2", agent: "codex" } };
});

describe("a to-do put in an open tab's prompt box", () => {
  it("stays in To do, noted on that tab, with the prompt remembering it", async () => {
    expect(await parkTodo(todo(), TAB)).toBe(true);
    expect(mocks.update).toHaveBeenCalledWith("a", { tab: "shop|shop-2" });
    expect(mocks.deliver).toHaveBeenCalledWith("shop-2", "hk-2", "Fix the cart\nIt drops the last item.", {}, { todoId: "a" });
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("leaves the box alone when the to-do couldn't be noted", async () => {
    mocks.update.mockRejectedValue("gone");
    expect(await parkTodo(todo(), TAB)).toBe(false);
    expect(mocks.deliver).not.toHaveBeenCalled();
    expect(mocks.toastError).toHaveBeenCalled();
  });

  it("runs on that tab, with its agent, once the prompt is sent", () => {
    todoSentIn("a", "shop", "shop-2", "");
    expect(mocks.update).toHaveBeenCalledWith("a", { status: "running", agent: "codex", tab: "shop|shop-2" });
  });

  it("isn't started twice by a second prompt that held it", () => {
    mocks.items = [todo({ status: "running", tab: "shop|shop-9" })];
    expect(todoStillWaits("a")).toBe(false);
    todoSentIn("a", "shop", "shop-2", "codex");
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("is let go when its prompt is cleared, unless it has moved on", () => {
    mocks.items = [todo({ tab: "shop|shop-2" })];
    todoLeftTab("a", "shop-2");
    expect(mocks.update).toHaveBeenCalledWith("a", { tab: "" });

    mocks.update.mockClear();
    mocks.items = [todo({ tab: "shop|shop-7" })];
    todoLeftTab("a", "shop-2");
    mocks.items = [todo({ status: "running", tab: "shop|shop-2" })];
    todoLeftTab("a", "shop-2");
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("follows its prompt to another tab", () => {
    todoWentTo("a", row(), "move");
    expect(mocks.update).toHaveBeenLastCalledWith("a", { tab: "shop|shop-3" });
    todoWentTo("a", row(), "send");
    expect(mocks.update).toHaveBeenLastCalledWith("a", { status: "running", agent: "claude", tab: "shop|shop-3" });
    todoWentTo("a", row({ terminalId: "", launch: { agent: "gemini" } }), "send");
    expect(mocks.update).toHaveBeenLastCalledWith("a", { status: "running", agent: "gemini", tab: "" });
  });

  it("says where it waits again when the list lost its place", () => {
    useTerminalTitles.setState({ byProject: { shop: { "shop-2": "Codex", "shop-5": "Claude" } } });
    todoWaitsHere("a", "shop", "shop-2");
    expect(mocks.update).toHaveBeenCalledWith("a", { tab: "shop|shop-2" });

    mocks.update.mockClear();
    mocks.items = [todo({ tab: "shop|shop-5" })];
    todoWaitsHere("a", "shop", "shop-2");
    mocks.items = [todo({ tab: "shop|shop-2" })];
    todoWaitsHere("a", "shop", "shop-2");
    expect(mocks.update).not.toHaveBeenCalled();

    mocks.items = [todo({ tab: "shop|closed" })];
    todoWaitsHere("a", "shop", "shop-2");
    expect(mocks.update).toHaveBeenCalledWith("a", { tab: "shop|shop-2" });
  });
});

describe("a to-do sent to an open tab's agent now", () => {
  it("goes to the agent whole and shows running on that tab", async () => {
    expect(await sendTodoNow(todo(), TAB)).toBe(true);
    expect(mocks.send).toHaveBeenCalledWith("shop", "shop-2", "Fix the cart\nIt drops the last item.");
    expect(mocks.update).toHaveBeenCalledWith("a", { status: "running", agent: "codex", tab: "shop|shop-2" });
  });

  it("stays in To do when the tab's agent has quit, where it would run as a command", async () => {
    mocks.held = true;
    expect(await sendTodoNow(todo(), TAB)).toBe(false);
    expect(mocks.send).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("stays in To do when the tab takes no input", async () => {
    mocks.send.mockReturnValue(false);
    expect(await sendTodoNow(todo(), TAB)).toBe(false);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.toastError).toHaveBeenCalled();
  });
});

describe("a to-do a phone or the CLI sends to an open tab", () => {
  it("waits in the tab's prompt box unless asked to send", async () => {
    await runTodoTabRequest({ id: "a", project: "shop", tab: "shop-2" });
    expect(mocks.deliver).toHaveBeenCalledWith("shop-2", "hk-2", expect.any(String), {}, { todoId: "a" });
    expect(mocks.send).not.toHaveBeenCalled();

    await runTodoTabRequest({ id: "a", project: "shop", tab: "shop-2", send: true });
    expect(mocks.send).toHaveBeenCalledWith("shop", "shop-2", expect.any(String));
  });

  it("says so when the tab isn't in this window", async () => {
    await runTodoTabRequest({ id: "a", project: "shop", tab: "shop-9" });
    expect(mocks.deliver).not.toHaveBeenCalled();
    expect(mocks.toastError).toHaveBeenCalled();
  });
});

describe("a to-do whose prompt comes back to a box", () => {
  beforeEach(() => useTerminalTitles.setState({ byProject: { shop: { "shop-2": "Codex", "shop-7": "Claude" } } }));

  it("is that prompt again while it waits in no other open tab", () => {
    expect(todoFreeFor("a", "shop-2")).toBe(true);
    mocks.items = [todo({ tab: "shop|shop-2" })];
    expect(todoFreeFor("a", "shop-2")).toBe(true);
    mocks.items = [todo({ tab: "shop|shop-closed" })];
    expect(todoFreeFor("a", "shop-2")).toBe(true);
  });

  it("isn't once it has moved on", () => {
    mocks.items = [todo({ tab: "shop|shop-7" })];
    expect(todoFreeFor("a", "shop-2")).toBe(false);
    mocks.items = [todo({ status: "running" })];
    expect(todoFreeFor("a", "shop-2")).toBe(false);
    expect(todoFreeFor("gone", "shop-2")).toBe(false);
    expect(todoFreeFor(undefined, "shop-2")).toBe(false);
  });
});

describe("tabHoldingTodo", () => {
  it("finds a to-do waiting in a tab's queue", () => {
    expect(tabHoldingTodo("a")).toBe("");
    useSendLater.setState({ items: [{ id: "p", historyKey: "hk-2", todoId: "a" } as ScheduledPrompt] });
    expect(tabHoldingTodo("a")).toBe("shop|shop-2");
    expect(tabHoldingTodo("b")).toBe("");
    useSendLater.setState({ items: [] });
  });
});

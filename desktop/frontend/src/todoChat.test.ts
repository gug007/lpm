import { beforeEach, describe, expect, it, vi } from "vitest";

const update = vi.hoisted(() => vi.fn());
const send = vi.hoisted(() => vi.fn(() => true));
const app = vi.hoisted(() => ({ focusProjectTerminal: vi.fn(), triggerRemoteAction: vi.fn() }));
vi.mock("./store/todos", () => ({ updateTodo: update, findTodo: () => ({ status: "running" }) }));
vi.mock("./store/app", () => ({ useAppStore: { getState: () => app } }));
vi.mock("./conversation/heldFromAgent", () => ({ heldFromTab: () => false }));
vi.mock("./notifications/toast", () => ({ toast: { error: vi.fn() } }));
vi.mock("./store/terminalTargets", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./store/terminalTargets")>()),
  sendToTerminal: send,
}));

import { useTerminalTargets } from "./store/terminalTargets";
import { useTerminalTitles } from "./store/terminalTitles";
import { askTodoAgain, openTodoChat, todoReopened } from "./todoChat";
import type { Todo } from "./todos";

const todo = (over: Partial<Todo> = {}) =>
  ({ id: "t", project: "shop", text: "Regenerate the docs\nAll of them", status: "review", tab: "shop|t-3", session: "claude/s-1", ...over }) as Todo;

const open = (...tabs: { id: string; session?: string; ended?: boolean }[]) => {
  useTerminalTitles.setState({ byProject: { shop: Object.fromEntries(tabs.map((t) => [t.id, "Claude"])) } });
  useTerminalTargets.setState({
    byProject: {
      shop: tabs.map((t) => ({
        id: t.id,
        label: "Claude",
        emoji: "",
        historyKey: t.id,
        ended: t.ended,
        chat: t.session ? { provider: "claude", sessionId: t.session } : null,
      })),
    },
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  update.mockResolvedValue({});
  send.mockReturnValue(true);
  useTerminalTitles.setState({ byProject: {} });
  useTerminalTargets.setState({ byProject: {} });
});

describe("asking for changes in a finished to-do", () => {
  it("goes to the tab it ran in, and the same run goes on", async () => {
    open({ id: "t-3", session: "s-1" });
    expect(await askTodoAgain(todo(), "Link it from the menu too")).toBe(true);
    expect(send).toHaveBeenCalledWith("shop", "t-3", "Link it from the menu too");
    expect(update).toHaveBeenCalledWith("t", { status: "running", goesOn: true, tab: "shop|t-3" });
    expect(app.triggerRemoteAction).not.toHaveBeenCalled();
  });

  it("goes to the tab the chat came back in after a restart", async () => {
    open({ id: "t-8", session: "s-1" });
    await askTodoAgain(todo(), "Again");
    expect(send).toHaveBeenCalledWith("shop", "t-8", "Again");
  });

  it("brings the chat back first once its tab is closed", async () => {
    open({ id: "t-5", session: "s-2" });
    expect(await askTodoAgain(todo(), "Again")).toBe(true);
    expect(send).not.toHaveBeenCalled();
    expect(app.triggerRemoteAction.mock.calls[0][4]).toEqual({
      resume: { provider: "claude", sessionId: "s-1", title: "Regenerate the docs", todoId: "t", prompt: "Again" },
      focus: false,
    });
    await todoReopened("t", "shop", "t-9", true);
    expect(update).toHaveBeenLastCalledWith("t", { tab: "shop|t-9" });
  });

  it("does the same when the agent quit and left the tab a shell", async () => {
    open({ id: "t-3", session: "s-1", ended: true });
    await askTodoAgain(todo(), "Again");
    expect(send).not.toHaveBeenCalled();
    expect(app.triggerRemoteAction).toHaveBeenCalled();
  });

  it("waits for review again when no tab could open", async () => {
    open();
    await askTodoAgain(todo(), "Again");
    await todoReopened("t", "shop", "", true);
    expect(update).toHaveBeenLastCalledWith("t", { status: "review", ended: "stopped" });
  });

  it("keeps the words when the tab takes nothing", async () => {
    open({ id: "t-3", session: "s-1" });
    send.mockReturnValue(false);
    expect(await askTodoAgain(todo(), "Again")).toBe(false);
    expect(update).not.toHaveBeenCalled();
  });
});

describe("opening a to-do's chat", () => {
  it("leaves the run as it was when no tab could open", async () => {
    await todoReopened("t", "shop", "", false);
    expect(update).not.toHaveBeenCalled();
  });

  it("shows the tab while it's open", () => {
    open({ id: "t-3", session: "s-1" });
    openTodoChat(todo());
    expect(app.focusProjectTerminal).toHaveBeenCalledWith("shop", "t-3");
  });

  it("resumes the session on screen when it's closed", () => {
    open();
    openTodoChat(todo({ status: "done" }));
    expect(app.triggerRemoteAction.mock.calls[0][4]).toMatchObject({ focus: true, resume: { sessionId: "s-1" } });
  });
});

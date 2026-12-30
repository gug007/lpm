import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const update = vi.hoisted(() => vi.fn());
vi.mock("./store/todos", async () => {
  const { create } = await import("zustand");
  return { useTodos: create(() => ({ items: [] as unknown[] })), updateTodo: update };
});
vi.mock("./store/app", async () => {
  const { create } = await import("zustand");
  return { useAppStore: create(() => ({ projects: [] })) };
});

const drafts = vi.hoisted(() => ({}) as Record<string, string>);
vi.mock("./store/composerDrafts", () => ({
  composerHoldsTodo: (_id: string, historyKey: string, todoId: string) => drafts[historyKey] === todoId,
}));

import { useTerminalTargets } from "./store/terminalTargets";
import { useTerminalTitles } from "./store/terminalTitles";
import { useTodos } from "./store/todos";
import { watchTodoRuns } from "./todoRunWatch";

const tabs = (...ids: string[]) =>
  useTerminalTitles.setState({ byProject: { shop: Object.fromEntries(ids.map((id) => [id, "Claude"])) } });

let stop = () => {};

beforeEach(() => {
  vi.useFakeTimers();
  update.mockReset().mockResolvedValue(undefined);
  useTodos.setState({ items: [{ id: "w", status: "todo", tab: "shop|t-3" }] } as never);
  tabs("t-3");
  for (const key of Object.keys(drafts)) delete drafts[key];
  useTerminalTargets.setState({ byProject: {} });
  stop = watchTodoRuns();
});

afterEach(() => {
  stop();
  vi.useRealTimers();
});

describe("a to-do waiting in a tab that was closed", () => {
  it("is let go once the tab has stayed gone", () => {
    tabs("t-1");
    vi.advanceTimersByTime(10_000);
    tabs("t-1", "t-2");
    expect(update).not.toHaveBeenCalled();
    vi.advanceTimersByTime(20_000);
    expect(update.mock.calls).toEqual([["w", { tab: "" }]]);
  });

  it("stays when the tab is back before that", () => {
    tabs();
    vi.advanceTimersByTime(5_000);
    tabs("t-3");
    vi.advanceTimersByTime(60_000);
    expect(update).not.toHaveBeenCalled();
  });

  it("is asked again when letting it go failed", async () => {
    update.mockRejectedValue("offline");
    tabs("t-1");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(update).toHaveBeenCalledTimes(2);
  });
});

describe("a running to-do whose tab is gone", () => {
  const running = (tab: string) =>
    useTodos.setState({ items: [{ id: "r", status: "running", tab, session: "", runAt: Date.now() }] } as never);

  it("was stopped, once the tab it was seen in has stayed closed", () => {
    running("shop|t-3");
    tabs("t-1");
    vi.advanceTimersByTime(30_000);
    expect(update.mock.calls).toEqual([["r", { status: "review", ended: "stopped" }]]);
  });

  it("goes on while its chat comes back in another tab", () => {
    running("shop|t-2");
    vi.advanceTimersByTime(90_000);
    expect(update).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(update.mock.calls).toEqual([["r", { status: "review", ended: "stopped" }]]);
  });
});

describe("a to-do waiting in a tab when lpm is restarted", () => {
  const reopened = () =>
    useTerminalTargets.setState({ byProject: { shop: [{ id: "t-9", label: "Claude", historyKey: "hk-3" }] } } as never);

  it("waits in the tab that came back in its place, as soon as it's there", () => {
    drafts["hk-3"] = "w";
    tabs();
    expect(update).not.toHaveBeenCalled();
    tabs("t-9");
    reopened();
    expect(update.mock.calls).toEqual([["w", { tab: "shop|t-9" }]]);
  });

  it("is let go when the tab came back without it", () => {
    tabs("t-9");
    reopened();
    vi.advanceTimersByTime(30_000);
    expect(update.mock.calls).toEqual([["w", { tab: "" }]]);
  });

  it("isn't placed twice while the first change is on its way", () => {
    drafts["hk-3"] = "w";
    update.mockReturnValue(new Promise(() => {}));
    reopened();
    tabs("t-9");
    tabs("t-9", "t-10");
    expect(update).toHaveBeenCalledTimes(1);
  });
});

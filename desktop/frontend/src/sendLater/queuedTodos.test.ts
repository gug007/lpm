import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ update: vi.fn(), waitsHere: vi.fn(), waits: true, holder: "" }));

vi.stubGlobal("window", globalThis);
vi.mock("../store/todos", () => ({ updateTodo: mocks.update }));
vi.mock("../todoTab", () => ({
  todoStillWaits: () => mocks.waits,
  tabHoldingTodo: () => mocks.holder,
  todoWaitsHere: mocks.waitsHere,
}));

import { useSendLater, type ScheduledPrompt } from "../store/sendLater";
import { useTerminalTargets } from "../store/terminalTargets";
import { watchQueuedTodos } from "./queuedTodos";

const queued = { id: "p", projectName: "shop", historyKey: "hk", todoId: "a" } as ScheduledPrompt;

let stop: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  mocks.update.mockReset().mockResolvedValue(undefined);
  mocks.waitsHere.mockReset();
  mocks.waits = true;
  mocks.holder = "";
  useTerminalTargets.setState({ byProject: { shop: [{ id: "shop-2", label: "Claude", emoji: "", historyKey: "hk" }] } });
  useSendLater.setState({ items: [queued, { ...queued, id: "q", todoId: undefined }] });
  stop = watchQueuedTodos();
});

afterEach(() => {
  stop();
  vi.useRealTimers();
});

function takeOff() {
  useSendLater.setState({ items: [] });
  vi.advanceTimersByTime(5_000);
}

describe("watchQueuedTodos", () => {
  it("lets go of a to-do taken off the queue", () => {
    takeOff();
    expect(mocks.update.mock.calls).toEqual([["a", { tab: "" }]]);
  });

  it("leaves one that went out to its agent, or back into a prompt box", () => {
    mocks.waits = false;
    takeOff();
    mocks.waits = true;
    mocks.holder = "shop|shop-2";
    useSendLater.setState({ items: [queued] });
    takeOff();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("has one a phone took off to edit wait in its tab again once it's back", () => {
    takeOff();
    expect(mocks.update).toHaveBeenCalledOnce();
    expect(mocks.waitsHere).not.toHaveBeenCalled();
    useSendLater.setState({ items: [{ ...queued, id: "p2" }, { ...queued, id: "q2", todoId: undefined }] });
    expect(mocks.waitsHere.mock.calls).toEqual([["a", "shop", "shop-2"]]);
  });

  it("leaves one still queued", () => {
    useSendLater.setState({ items: [{ ...queued, state: "due" }] });
    vi.advanceTimersByTime(5_000);
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

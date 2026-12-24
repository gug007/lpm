import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ update: vi.fn(), waits: true, holder: "" }));

vi.stubGlobal("window", globalThis);
vi.mock("../store/todos", () => ({ updateTodo: mocks.update }));
vi.mock("../todoTab", () => ({ todoStillWaits: () => mocks.waits, tabHoldingTodo: () => mocks.holder }));

import { useSendLater, type ScheduledPrompt } from "../store/sendLater";
import { watchQueuedTodos } from "./queuedTodos";

const queued = { id: "p", historyKey: "hk", todoId: "a" } as ScheduledPrompt;

let stop: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  mocks.update.mockReset().mockResolvedValue(undefined);
  mocks.waits = true;
  mocks.holder = "";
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

  it("leaves one still queued", () => {
    useSendLater.setState({ items: [{ ...queued, state: "due" }] });
    vi.advanceTimersByTime(5_000);
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

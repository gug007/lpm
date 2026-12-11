import { afterEach, beforeEach, expect, it, vi } from "vitest";

const sendTerminalInput = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("./terminal-io", () => ({ sendTerminalInput }));

import { stopAgent } from "./agentStop";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  sendTerminalInput.mockClear();
});

it("stops an agent with one Esc, and OpenCode with a second sent apart", () => {
  stopAgent("t1", "claude");
  vi.runAllTimers();
  expect(sendTerminalInput).toHaveBeenCalledTimes(1);

  stopAgent("t2", "opencode");
  expect(sendTerminalInput).toHaveBeenCalledTimes(2);
  vi.runAllTimers();
  expect(sendTerminalInput.mock.calls.slice(1)).toEqual([
    ["t2", "\x1b"],
    ["t2", "\x1b"],
  ]);
});

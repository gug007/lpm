// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { LimitStop } from "../claudeLimitStop";

const world = vi.hoisted(() => ({
  poll: vi.fn(),
  stop: null as unknown,
  reset: null as unknown,
}));
vi.mock("../../bridge/commands", () => ({
  AgentConversationPoll: world.poll,
  AgentConversationClose: () => Promise.resolve(),
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../hooks/useLimitStop", () => ({ useLimitStop: () => ({ stop: world.stop }) }));
vi.mock("../hooks/useLimitReset", () => ({ useLimitReset: () => world.reset }));
vi.mock("../store/terminalClaudeAccounts", () => ({ useTerminalClaudeAccount: () => undefined }));

import { useAgentProblems } from "../store/agentProblems";
import { AgentProblemReader } from "./AgentProblemReader";

const KEY = "claude_code_0b8f2f0e-7b53-4c0e-9f57-0d6c4b1c2a11";
const failed = (text: string) => ({
  ok: true,
  reset: true,
  items: [{ id: "n", kind: "notice", notice: "error", text }],
});
const problem = () => useAgentProblems.getState().byTerminal["%1"];

let host: HTMLDivElement;
let root: Root;
const render = async () => {
  await act(async () => {
    root.render(<AgentProblemReader project={{ name: "web", isRemote: false }} statusKey={KEY} terminalId="%1" />);
  });
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  Object.assign(world, { stop: null, reset: null });
  world.poll.mockReset();
  useAgentProblems.setState({ byTerminal: {} });
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

it("reads what went wrong once, waiting for the agent to write it, and forgets it when the problem goes", async () => {
  world.poll.mockResolvedValueOnce({ ok: true, items: [] }).mockResolvedValue(failed("API Error: 529 Overloaded."));
  await render();
  expect(problem()?.text).toBeUndefined();
  await act(async () => vi.advanceTimersByTime(1000));
  expect(problem()?.text).toBe("API Error: 529 Overloaded.");
  await render();
  await act(async () => vi.advanceTimersByTime(60_000));
  expect(world.poll).toHaveBeenCalledTimes(2);
  act(() => root.render(null));
  expect(problem()).toBeUndefined();
});

it("keeps the limit a tab stopped at once its computer has forgotten it", async () => {
  world.poll.mockResolvedValue(failed("You've hit your session limit"));
  world.stop = { kind: "limit", account: "main", accountLabel: "Max", window: "fiveHour", resetsAt: 1000 } as LimitStop;
  await render();
  const limit = { headline: "Max hit its 5-hour limit", resetsAt: 1_000_000 };
  expect(problem()?.limit).toEqual(limit);
  world.stop = null;
  await render();
  expect(problem()?.limit).toEqual(limit);
});

it("tells a limit by the agent's own words where no computer keeps track", async () => {
  world.poll.mockResolvedValue(failed("You've hit your 5-hour limit · resets 3pm"));
  await render();
  expect(problem()?.limit).toEqual({ headline: "You've hit your 5-hour limit · resets 3pm", resetsAt: 0 });
  world.reset = { resetsAt: 5_000, usedPercent: 100, agent: "Claude", window: "5-hour" };
  await render();
  expect(problem()?.limit).toEqual({ headline: "Claude hit its 5-hour limit", resetsAt: 5_000 });
});

it("leaves every other error a problem", async () => {
  world.poll.mockResolvedValue(failed("API Error: Rate limit reached"));
  world.stop = { kind: "hold", account: "main", accountLabel: "Max", resetsAt: 0 } as LimitStop;
  await render();
  expect(problem()).toEqual({ text: "API Error: Rate limit reached" });
});

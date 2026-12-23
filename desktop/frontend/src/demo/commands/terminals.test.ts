// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const events = vi.hoisted(() => ({ emit: vi.fn() }));
vi.mock("../ipc", () => ({ emitEvent: events.emit, replayOnListen: vi.fn(), tapEvents: vi.fn() }));

import { terminalCommands } from "./terminals";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function started(command: string): unknown[] {
  events.emit.mockClear();
  const id = terminalCommands.start_terminal({ projectName: "shop" });
  terminalCommands.write_terminal({ id, data: `${command}\r` });
  terminalCommands.stop_terminal({ id });
  return events.emit.mock.calls.flatMap(([event, payload]) =>
    event === "agent-session" ? [{ ...payload, ours: payload.paneId === id }] : [],
  );
}

it("has an agent name its conversation when it starts, as lpm's hooks do", () => {
  expect(started("claude --session-id c-1")).toEqual([
    expect.objectContaining({ project: "shop", provider: "claude", sessionId: "c-1", ours: true }),
  ]);
  expect(started("codex")).toEqual([expect.objectContaining({ provider: "codex", ours: true })]);
  expect(started("opencode")).toEqual([expect.objectContaining({ provider: "opencode", ours: true })]);
});

it("says nothing for a shell or an agent that names none", () => {
  expect(started("ls")).toEqual([]);
  expect(started("gemini")).toEqual([]);
});

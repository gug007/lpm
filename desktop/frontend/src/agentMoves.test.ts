import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() });
  return { toast, peerState: vi.fn(), trigger: vi.fn(), projects: [] as unknown[] };
});

vi.mock("../bridge/commands", () => ({ PeerState: mocks.peerState }));
vi.mock("./notifications/toast", () => ({ toast: mocks.toast }));
vi.mock("./store/app", () => ({
  useAppStore: {
    getState: () => ({ projects: mocks.projects, triggerRemoteTerminalOp: mocks.trigger }),
  },
}));

import type { StatusEntry } from "./types";
import { isMovableAgent, movableAgents, moveAllAgents, moveSettled, moveStarted, requestMove } from "./agentMoves";

const entry = (key: string, paneID?: string): StatusEntry => ({ key, value: "working", priority: 0, timestamp: 0, paneID });
const project = (name: string, statusEntries: StatusEntry[], isRemote = false) => ({
  name,
  root: `/r/${name}`,
  isRemote,
  statusEntries,
});

beforeEach(() => {
  vi.useRealTimers();
  mocks.toast.mockReset();
  mocks.toast.success.mockReset();
  mocks.trigger.mockReset();
  mocks.peerState.mockReset();
});

describe("movableAgents", () => {
  it("takes one agent per tab from this computer's own projects", () => {
    const agents = movableAgents([
      project("api", [entry("claude_code_a", "t1"), entry("codex_b", "t1"), entry("opencode_c", "t2")]),
      project("peer-abcd1234-web", [entry("claude_code_d", "t3")]),
      project("box", [entry("claude_code_e", "t4")], true),
    ]);
    expect(agents).toEqual([
      { project: "api", terminalId: "t1", byMemory: false },
      { project: "api", terminalId: "t2", byMemory: true },
    ]);
  });

  it("leaves out agents whose conversation can't travel and reports with no tab", () => {
    expect(movableAgents([project("api", [entry("gemini_a", "t1"), entry("claude_code_b")])])).toEqual([]);
    expect(isMovableAgent("cursor_x")).toBe(false);
    expect(isMovableAgent("codex_x")).toBe(true);
  });
});

describe("requestMove", () => {
  it("asks the tab's view and resolves with what it reports", async () => {
    const pending = requestMove("api", "t1", "abcd1234");
    expect(mocks.trigger).toHaveBeenCalledWith("api", "continueOn", "t1", "abcd1234", []);
    moveStarted("t1");
    moveSettled("t1", { moved: true });
    await expect(pending).resolves.toEqual({ moved: true });
  });

  it("gives up on a tab whose view never takes the request", async () => {
    vi.useFakeTimers();
    const pending = requestMove("api", "t9", "abcd1234");
    vi.advanceTimersByTime(20_000);
    await expect(pending).resolves.toEqual({ moved: false, reason: "its tab didn't open" });
  });

  it("waits as long as a started move needs", async () => {
    vi.useFakeTimers();
    let done = false;
    const pending = requestMove("api", "t2", "abcd1234").then((o) => ((done = true), o));
    moveStarted("t2");
    vi.advanceTimersByTime(60_000);
    await Promise.resolve();
    expect(done).toBe(false);
    moveSettled("t2", { moved: false });
    await expect(pending).resolves.toEqual({ moved: false });
  });
});

describe("moveAllAgents", () => {
  const studio = (over = {}) => ({ peers: [{ slug: "abcd1234", supportsHandoff: true, ...over }] });

  it("moves each agent in turn and counts them", async () => {
    mocks.projects = [
      project("api", [entry("claude_code_a", "t1"), entry("codex_b", "t2")]),
      project("peer-abcd1234-api", []),
    ];
    mocks.peerState.mockResolvedValue(studio({ supportsHandoffMemory: true }));
    mocks.trigger.mockImplementation((_p: string, _op: string, id: string) =>
      queueMicrotask(() => moveSettled(id, { moved: true })),
    );
    await moveAllAgents("abcd1234", "Mac Studio");
    expect(mocks.trigger.mock.calls.map((c) => c[2])).toEqual(["t1", "t2"]);
    expect(mocks.toast.success).toHaveBeenCalledWith("Moved 2 agents to Mac Studio");
  });

  it("keeps agents a computer can't take and says why", async () => {
    mocks.projects = [
      project("api", [entry("claude_code_a", "t1"), entry("codex_b", "t2")]),
      project("web", [entry("claude_code_c", "t3")]),
      project("peer-abcd1234-api", []),
    ];
    mocks.peerState.mockResolvedValue(studio());
    mocks.trigger.mockImplementation((_p: string, _op: string, id: string) =>
      queueMicrotask(() => moveSettled(id, { moved: true })),
    );
    await moveAllAgents("abcd1234", "Mac Studio");
    expect(mocks.trigger.mock.calls.map((c) => c[2])).toEqual(["t1"]);
    expect(mocks.toast).toHaveBeenCalledWith("Moved 1 of 3 agents to Mac Studio", {
      description: "Mac Studio needs a newer lpm. web isn't on Mac Studio",
    });
  });

  it("says when there is nothing to move", async () => {
    mocks.projects = [project("api", [])];
    await moveAllAgents("abcd1234", "Mac Studio");
    expect(mocks.toast).toHaveBeenCalledWith("No agents to move to Mac Studio");
    expect(mocks.trigger).not.toHaveBeenCalled();
  });
});

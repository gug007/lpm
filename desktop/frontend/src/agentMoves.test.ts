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
import { isMovableAgent, movableAgents, type PlannedMove } from "./agentMovePlan";
import { askToMoveAgents, moveListedAgents, moveSettled, moveStarted, requestMove } from "./agentMoves";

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

describe("moving every agent", () => {
  const studio = (over = {}) => ({ peers: [{ slug: "abcd1234", connected: true, supportsHandoff: true, ...over }] });
  const goes = () =>
    mocks.trigger.mockImplementation((_p: string, _op: string, id: string) =>
      queueMicrotask(() => moveSettled(id, { moved: true })),
    );
  const ask = async () => (await askToMoveAgents("abcd1234", "Mac Studio")) as PlannedMove[];
  const move = (listed: PlannedMove[]) => moveListedAgents("abcd1234", "Mac Studio", listed);
  const asked = () => mocks.trigger.mock.calls.map((c) => c[2]);

  it("moves nothing by asking, then each listed agent in turn", async () => {
    mocks.projects = [
      project("api", [entry("claude_code_a", "t1"), entry("codex_b", "t2")]),
      project("peer-abcd1234-api", []),
    ];
    mocks.peerState.mockResolvedValue(studio({ supportsHandoffMemory: true }));
    goes();
    const listed = await ask();
    expect(listed.map((a) => [a.terminalId, a.projectLabel, a.stays])).toEqual([
      ["t1", "api", undefined],
      ["t2", "api", undefined],
    ]);
    expect(mocks.trigger).not.toHaveBeenCalled();
    await move(listed);
    expect(asked()).toEqual(["t1", "t2"]);
    expect(mocks.toast.success).toHaveBeenCalledWith("Moved 2 agents to Mac Studio");
  });

  it("lists the ones a computer can't take last, and leaves them", async () => {
    mocks.projects = [
      project("web", [entry("claude_code_c", "t3")]),
      project("api", [entry("claude_code_a", "t1"), entry("opencode_b", "t2")]),
      project("peer-abcd1234-api", []),
    ];
    mocks.peerState.mockResolvedValue(studio());
    goes();
    const listed = await ask();
    expect(listed.map((a) => [a.terminalId, a.stays?.note])).toEqual([
      ["t1", undefined],
      ["t3", "Stays, not on Mac Studio"],
      ["t2", "Stays, older lpm there"],
    ]);
    await move(listed);
    expect(asked()).toEqual(["t1"]);
    expect(mocks.toast.success).toHaveBeenCalledWith("Moved 1 agent to Mac Studio");
  });

  it("moves only what was listed, though another agent started since", async () => {
    mocks.projects = [project("api", [entry("claude_code_a", "t1")]), project("peer-abcd1234-api", [])];
    mocks.peerState.mockResolvedValue(studio());
    goes();
    const listed = await ask();
    mocks.projects = [
      project("api", [entry("claude_code_a", "t1"), entry("claude_code_n", "t9")]),
      project("peer-abcd1234-api", []),
    ];
    await move(listed);
    expect(asked()).toEqual(["t1"]);
  });

  it("leaves one that ended, or can no longer go, and says so", async () => {
    mocks.projects = [
      project("api", [entry("claude_code_a", "t1"), entry("claude_code_b", "t2")]),
      project("peer-abcd1234-api", []),
    ];
    mocks.peerState.mockResolvedValue(studio());
    goes();
    const listed = await ask();
    mocks.projects = [project("api", [entry("claude_code_b", "t2")]), project("peer-abcd1234-api", [])];
    await move(listed);
    expect(asked()).toEqual(["t2"]);
    expect(mocks.toast).toHaveBeenCalledWith("Moved 1 of 2 agents to Mac Studio", {
      description: expect.stringMatching(/ ended$/),
    });
  });

  it("moves nothing once the computer has dropped", async () => {
    mocks.projects = [project("api", [entry("claude_code_a", "t1")]), project("peer-abcd1234-api", [])];
    mocks.peerState.mockResolvedValue(studio());
    const listed = await ask();
    mocks.peerState.mockResolvedValue(studio({ connected: false }));
    await move(listed);
    expect(mocks.trigger).not.toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalledWith("No agents can move to Mac Studio", {
      description: "Mac Studio isn't connected",
    });
  });

  it("says there is nothing to move, or why none can, without a question", async () => {
    mocks.peerState.mockResolvedValue(studio());
    mocks.projects = [project("api", [])];
    expect(await askToMoveAgents("abcd1234", "Mac Studio")).toBeNull();
    expect(mocks.toast).toHaveBeenCalledWith("No agents to move to Mac Studio");
    mocks.projects = [project("web", [entry("claude_code_c", "t3")])];
    expect(await askToMoveAgents("abcd1234", "Mac Studio")).toBeNull();
    expect(mocks.toast).toHaveBeenCalledWith("No agents can move to Mac Studio", {
      description: "web isn't on Mac Studio",
    });
    expect(mocks.trigger).not.toHaveBeenCalled();
  });
});

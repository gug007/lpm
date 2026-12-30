import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Entry = { paneID: string; value: string };
const app = vi.hoisted(() => ({
  projects: [] as { name: string; isRemote?: boolean; statusEntries?: { paneID: string; value: string }[]; statusUnknown?: boolean }[],
  changed: new Set<() => void>(),
}));
vi.mock("./store/app", () => ({ useAppStore: { getState: () => app } }));
vi.mock("./projectStatusEntries", () => ({
  knownStatusEntries: (name: string) => {
    const p = app.projects.find((x) => x.name === name);
    return p && !p.statusUnknown ? (p.statusEntries ?? []) : null;
  },
  onStatusEntriesChange: (fn: () => void) => {
    app.changed.add(fn);
    return () => app.changed.delete(fn);
  },
}));
vi.mock("./conversation/pending", () => ({ notePromptSent: vi.fn() }));

import { registerProjectRestart, restartAgents, restartTabAgent, runningAgents } from "./agentRestarts";
import { prefixName } from "./peer/markers";
import { useTerminalTargets, type TerminalTargetInfo } from "./store/terminalTargets";

const tab = (id: string, agent?: string, over: Partial<TerminalTargetInfo> = {}): TerminalTargetInfo => ({
  id,
  label: id,
  emoji: "",
  historyKey: id,
  agent,
  ...over,
});
const targets = (byProject: Record<string, TerminalTargetInfo[]>) => useTerminalTargets.setState({ byProject });
const status = (name: string, ...entries: Entry[]) => {
  app.projects = app.projects.map((p) => (p.name === name ? { ...p, statusEntries: entries } : p));
  app.changed.forEach((fn) => fn());
};
const ids = (list: { id: string }[]) => list.map((a) => a.id);

const restart = vi.fn();
const PEER = prefixName("a1b2c3d4", "far");

beforeEach(() => {
  vi.useFakeTimers();
  restart.mockReset();
  app.projects = [{ name: "web" }, { name: "api" }, { name: "box", isRemote: true }, { name: PEER }];
  targets({
    web: [tab("w1", "claude"), tab("w2", "codex"), tab("w3"), tab("w4", "claude", { ended: true })],
    api: [tab("a1", "codex")],
    box: [tab("b1", "codex")],
    [PEER]: [tab("p1", "codex")],
  });
  registerProjectRestart("web", restart);
});

afterEach(() => {
  targets({});
  app.changed.forEach((fn) => fn());
  registerProjectRestart("web", null);
  vi.useRealTimers();
});

describe("runningAgents", () => {
  it("counts a project's own, without shells and agents that quit", () => {
    expect(ids(runningAgents("web", ["claude"], false))).toEqual(["w1"]);
    expect(ids(runningAgents("web", ["claude", "codex"], false))).toEqual(["w1", "w2"]);
    expect(runningAgents("api", ["claude"], false)).toEqual([]);
  });

  it("counts every project's on the same computer", () => {
    expect(ids(runningAgents("web", ["codex"], true))).toEqual(["w2", "a1"]);
    expect(ids(runningAgents(PEER, ["codex"], true))).toEqual(["p1"]);
  });
});

describe("restartAgents", () => {
  const w1 = { project: "web", id: "w1", agent: "claude" };

  it("restarts one that isn't on a task right away", () => {
    restartAgents([w1]);
    expect(restart).toHaveBeenCalledWith("w1", "claude");
    expect(app.changed.size).toBe(0);
  });

  it("waits for the turn to end, and for one that starts right after it", () => {
    status("web", { paneID: "w1", value: "Running" });
    restartAgents([w1]);
    expect(restart).not.toHaveBeenCalled();
    status("web", { paneID: "w1", value: "Done" });
    vi.advanceTimersByTime(1000);
    status("web", { paneID: "w1", value: "Running" });
    vi.advanceTimersByTime(10_000);
    expect(restart).not.toHaveBeenCalled();
    status("web", { paneID: "w1", value: "Done" });
    vi.advanceTimersByTime(3000);
    expect(restart).toHaveBeenCalledTimes(1);
    expect(app.changed.size).toBe(0);
  });

  it("waits through a question, and lets a closed tab go", () => {
    status("web", { paneID: "w1", value: "Waiting" });
    restartAgents([w1]);
    vi.advanceTimersByTime(10_000);
    expect(restart).not.toHaveBeenCalled();
    targets({});
    status("web");
    vi.advanceTimersByTime(10_000);
    expect(restart).not.toHaveBeenCalled();
    expect(app.changed.size).toBe(0);
  });

  it("restarts the agent in a tab a phone names, and nothing in a shell or a tab whose agent quit", () => {
    restartTabAgent("web", "w3");
    restartTabAgent("web", "w4");
    restartTabAgent("web", "gone");
    expect(restart).not.toHaveBeenCalled();
    restartTabAgent("web", "w1");
    expect(restart).toHaveBeenCalledWith("w1", "claude");
  });
});

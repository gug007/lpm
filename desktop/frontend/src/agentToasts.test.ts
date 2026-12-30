// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ToastOptions } from "./notifications/types";

type Show = (title: string, options: ToastOptions) => void;
const world = vi.hoisted(() => ({
  warning: vi.fn<Show>(),
  error: vi.fn<Show>(),
  dismiss: vi.fn(),
  follow: vi.fn(),
  stop: vi.fn(),
}));
vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsOnReady: async () => () => {} }));
vi.mock("./notifications/toast", () => ({
  toast: { warning: world.warning, error: world.error, success: vi.fn(), dismiss: world.dismiss },
}));
vi.mock("./agentToastAsk", () => ({ followAsk: world.follow }));
vi.mock("./terminalInUse", async () => {
  const { create } = await import("zustand");
  return {
    inUseElsewhere: () => false,
    listenTerminalsInUse: () => () => {},
    useTerminalsInUse: create(() => ({ byWindow: {} })),
  };
});
vi.mock("./store/app", async () => {
  const { create } = await import("zustand");
  return { useAppStore: create(() => ({ projects: [], detached: [], focusProjectTerminal: vi.fn() })) };
});

import { agentChanges, agentToastId, watchAgents, type ProjectAgents } from "./agentToasts";
import type { AgentState } from "./agentStatus";
import type { SidebarAgentRow } from "./sidebarAgents";
import { newsOpened, useAgentNews } from "./store/agentNews";
import { useAgentProblems } from "./store/agentProblems";
import { useAppStore } from "./store/app";
import type { ProjectInfo } from "./types";

const row = (key: string, state: AgentState): SidebarAgentRow => ({
  key,
  state,
  title: `tab ${key}`,
  provider: "Claude Code",
  terminalId: `t-${key}`,
  since: null,
  shared: [],
  holdsError: state === "error",
  keys: [key],
});

const agents = (...rows: SidebarAgentRow[]): ProjectAgents[] => [{ project: "web", rows }];

describe("agentChanges", () => {
  it("reports agents reaching a state worth telling about, once each", () => {
    const seen = new Map<string, AgentState>();
    agentChanges(seen, agents(row("a", "working"), row("b", "working")));

    const { arrivals } = agentChanges(seen, agents(row("a", "needs-you"), row("b", "working")));
    expect(arrivals.map((a) => [a.row.key, a.row.state])).toEqual([["a", "needs-you"]]);

    expect(agentChanges(seen, agents(row("a", "needs-you"), row("b", "working"))).arrivals).toEqual([]);
  });

  it("takes an agent's first sighting as where it starts, not as news", () => {
    const seen = new Map<string, AgentState>();
    expect(agentChanges(seen, agents(row("a", "needs-you"), row("b", "error"))).arrivals).toEqual([]);
  });

  it("settles the toast of an agent that moved on or went away", () => {
    const seen = new Map<string, AgentState>();
    agentChanges(seen, agents(row("a", "needs-you"), row("b", "error")));

    const { arrivals, settled } = agentChanges(seen, agents(row("a", "working")));
    expect(arrivals).toEqual([]);
    expect(settled).toEqual([agentToastId("web", "a"), agentToastId("web", "b")]);
  });
});

describe("watchAgents", () => {
  const ID = agentToastId("web", "codex_1");
  const report = (value: string) =>
    useAppStore.setState({
      projects: [
        {
          name: "web",
          statusEntries: [{ key: "codex_1", value, priority: 0, paneID: "%1", timestamp: 65_000, turnStart: 5_000 }],
        },
      ] as ProjectInfo[],
    });
  let end: () => void;

  beforeEach(() => {
    vi.clearAllMocks();
    world.follow.mockReturnValue(world.stop);
    useAgentProblems.setState({ byTerminal: {} });
    report("Running");
    end = watchAgents();
  });
  afterEach(() => end());

  it("adds the question once it's read, and stops reading when it's answered", () => {
    report("Waiting");
    expect(world.warning).toHaveBeenCalledTimes(1);
    expect(world.warning.mock.lastCall![1].content).toBeUndefined();
    const [project, terminalId, say] = world.follow.mock.lastCall!;
    expect([project, terminalId]).toEqual(["web", "%1"]);
    say("Push to main?");
    say("Push to main?");
    expect(world.warning).toHaveBeenCalledTimes(2);
    expect(world.warning.mock.lastCall![1]).toMatchObject({ id: ID, content: { props: { text: "Push to main?" } } });

    report("Running");
    expect(world.stop).toHaveBeenCalled();
    expect(world.dismiss).toHaveBeenCalledWith(ID);
  });

  it("opens the agent's tab at its news", () => {
    report("Waiting");
    (world.warning.mock.lastCall![1].action as { onClick: () => void }).onClick();
    expect(useAppStore.getState().focusProjectTerminal).toHaveBeenCalledWith("web", "%1");
    expect(newsOpened(useAgentNews.getState(), "%1")).toBe(true);
  });

  it("adds why an agent stopped once that's known, unless its alert was closed", () => {
    report("Error");
    expect(world.error.mock.lastCall![1]).toMatchObject({ copy: null, description: "web · after 1m" });
    useAgentProblems.getState().note("%1", { text: "API Error" });
    expect(world.error.mock.lastCall![1]).toMatchObject({ id: ID, copy: "API Error" });

    world.error.mock.lastCall![1].onClose!();
    useAgentProblems.getState().note("%1", { text: "Something else" });
    expect(world.error).toHaveBeenCalledTimes(2);
  });
});

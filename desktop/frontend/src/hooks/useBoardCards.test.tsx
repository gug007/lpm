// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SidebarAgentRow } from "../sidebarAgents";
import type { ProjectInfo } from "../types";

const agents = vi.hoisted(() => ({ byProject: {} as Record<string, unknown[]> }));

vi.mock("./useAgentsByProject", () => ({
  useAgentsByProject: (projects: ProjectInfo[]) =>
    new Map(projects.map((p) => [p.name, agents.byProject[p.name] ?? []])),
}));
vi.mock("../store/app", async () => {
  const { create } = await import("zustand");
  return { useAppStore: create(() => ({ projects: [] as ProjectInfo[], removingNames: new Set<string>(), selected: null as string | null })) };
});
vi.mock("../store/openedArchive", () => ({ listedProjects: (projects: ProjectInfo[]) => projects }));

import { useAppStore } from "../store/app";
import { useBoard } from "../store/board";
import { useTerminalTargets } from "../store/terminalTargets";
import { useBoardCards } from "./useBoardCards";

const project = (name: string, parentName?: string) => ({ name, root: `/p/${name}`, parentName }) as ProjectInfo;
const row = (key: string, state: SidebarAgentRow["state"]) =>
  ({ key, state, title: key, terminalId: `t-${key}`, shared: [], keys: [key] }) as unknown as SidebarAgentRow;

let root: Root;
let seen: ReturnType<typeof useBoardCards>;

function Harness() {
  seen = useBoardCards();
  return null;
}

const shown = () => {
  act(() => root.render(<Harness />));
  return { keys: seen.cards.map((c) => c.agent.key), elsewhere: seen.elsewhere };
};

beforeEach(() => {
  agents.byProject = {
    web: [row("w1", "working")],
    docs: [row("d1", "needs-you")],
  };
  useAppStore.setState({
    projects: [project("api"), project("api-2", "api"), project("web"), project("docs")],
    selected: "api-2",
  });
  useBoard.setState({ home: "api-2", chat: null, scope: "project", sort: "status" });
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  useTerminalTargets.setState({ byProject: {} });
});

describe("useBoardCards", () => {
  it("leaves out the agents of a project being deleted", () => {
    useAppStore.setState({ removingNames: new Set(["docs"]) });
    expect(shown().keys).toEqual(["w1"]);
    useAppStore.setState({ removingNames: new Set() });
  });

  it("shows the other projects' agents while the project has none, the waiting one first", () => {
    expect(shown()).toEqual({ keys: ["d1", "w1"], elsewhere: true });
  });

  it("keeps to the project once one of its own is at work", () => {
    agents.byProject = { ...agents.byProject, api: [row("a1", "working")] };
    expect(shown()).toEqual({ keys: ["a1"], elsewhere: false });
  });

  it("is empty with no agent anywhere, and never says elsewhere for all projects", () => {
    agents.byProject = {};
    expect(shown()).toMatchObject({ keys: [], elsewhere: false });
    agents.byProject = { web: [row("w1", "working")] };
    act(() => useBoard.setState({ scope: "all" }));
    expect(shown()).toMatchObject({ keys: ["w1"], elsewhere: false });
  });

  it("keeps its cards to step through once a chat on one of them selects its project", () => {
    act(() => {
      useBoard.setState({ chat: { key: "docs\u0000d1", project: "docs", terminalId: "t-d1" } });
      useAppStore.setState({ selected: "docs" });
    });
    expect(shown()).toMatchObject({ keys: ["d1", "w1"], elsewhere: true });
  });

  it("leaves out a tab whose agent was quit, a plain shell now, and shows it again once an agent starts there", () => {
    agents.byProject = { api: [row("a1", "done"), row("a2", "working")] };
    const target = (id: string, ended: boolean) => ({ id, label: id, emoji: "", historyKey: id, agent: "claude", ended });
    act(() => useTerminalTargets.setState({ byProject: { api: [target("t-a1", true), target("t-a2", false)] } }));
    expect(shown().keys).toEqual(["a2"]);
    act(() => useTerminalTargets.setState({ byProject: { api: [target("t-a1", false), target("t-a2", false)] } }));
    expect(shown().keys).toEqual(["a1", "a2"]);
  });
});

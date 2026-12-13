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
  return {
    useAppStore: create(() => ({
      projects: [] as ProjectInfo[],
      selected: null as string | null,
      sidebarOrder: [] as string[],
      groups: [],
    })),
  };
});
vi.mock("../store/openedArchive", () => ({ listedProjects: (projects: ProjectInfo[]) => projects }));

import { useAppStore } from "../store/app";
import { useBoard } from "../store/board";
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
  return seen.sections.map((s) => s.cards.map((c) => `${c.key}:${c.agent?.key ?? "-"}`));
};

beforeEach(() => {
  agents.byProject = {
    "api-2": [row("b1", "working")],
    docs: [row("d1", "needs-you")],
  };
  useAppStore.setState({
    projects: [project("api"), project("api-2", "api"), project("web"), project("docs")],
    selected: "api-2",
    sidebarOrder: ["docs", "api", "web"],
  });
  useBoard.setState({ home: "api-2", chat: null, scope: "project" });
  root = createRoot(document.createElement("div"));
});

afterEach(() => act(() => root.unmount()));

describe("useBoardCards", () => {
  it("shows the project and every copy, with or without an agent", () => {
    expect(shown()).toEqual([["api:-", "api-2:b1"]]);
  });

  it("shows every project in the sidebar's order for all projects", () => {
    act(() => useBoard.setState({ scope: "all" }));
    expect(shown()).toEqual([["docs:d1"], ["api:-", "api-2:b1"], ["web:-"]]);
  });

  it("keeps to its family once a chat on a card selects that card's project", () => {
    act(() => {
      useBoard.setState({ chat: { key: "api-2", project: "api-2", terminalId: "t-b1" } });
      useAppStore.setState({ selected: "docs" });
    });
    expect(shown()).toEqual([["api:-", "api-2:b1"]]);
  });
});

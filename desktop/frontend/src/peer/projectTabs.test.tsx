// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SLUG = "aaaaaaaa";
const tauri = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: tauri.invoke }));
vi.mock("@tauri-apps/api/event", () => ({ listen: async () => () => {}, emit: async () => {} }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ label: "main", onFocusChanged: async () => () => {}, listen: async () => () => {} }),
}));

import { useAgentsByProject } from "../hooks/useAgentsByProject";
import type { SidebarAgentRow } from "../sidebarAgents";
import { useAppStore } from "../store/app";
import { useKeptTerminalsStore } from "../store/keptTerminals";
import { useSavedTabTitles } from "../store/savedTabTitles";
import { useTabForks } from "../store/tabForks";
import { useTerminalTargets, type TerminalTargetInfo } from "../store/terminalTargets";
import { knownTabTitles, useTerminalTitles } from "../store/terminalTitles";
import { forgetProjectTerminals, updateProjectTerminalsCache, type PersistedTab } from "../terminals";
import type { ProjectInfo, StatusEntry } from "../types";
import { prefixName, stripMarker } from "./markers";
import { withProjectTabs } from "./projectTabs";

const entry = (pane: string, value: string, timestamp: number): StatusEntry => ({
  key: `claude_code_${pane}`,
  value,
  priority: 0,
  timestamp,
  paneID: pane,
});
const project = (name: string, statusEntries: StatusEntry[] = []) =>
  ({ name, root: `/${name}`, statusEntries, seenEntries: [] }) as unknown as ProjectInfo;
const tab = (id: string, label: string, more: Partial<TerminalTargetInfo> = {}): TerminalTargetInfo => ({
  id,
  label,
  emoji: "",
  historyKey: `key-${id}`,
  agent: "claude",
  ...more,
});

// The computer with the projects: its own window, with `web` open and `api` not.
const host = {
  projects: [] as ProjectInfo[],
  open(name: string, tabs: TerminalTargetInfo[]) {
    useTerminalTargets.getState().setProjectTargets(name, tabs);
    useTerminalTitles.getState().setProjectTitles(name, Object.fromEntries(tabs.map((t) => [t.id, t.label])));
  },
  saved(name: string, tabs: PersistedTab[]) {
    updateProjectTerminalsCache(name, { detailView: "terminal", panes: { kind: "leaf", tabs } });
  },
};

let root: Root;
let byProject: Map<string, SidebarAgentRow[]>;
function Sidebar({ projects }: { projects: ProjectInfo[] }) {
  byProject = useAgentsByProject(projects);
  return null;
}
const rowsIn = async (projects: ProjectInfo[], name: string) => {
  await act(async () => root.render(<Sidebar projects={projects} />));
  return (byProject.get(name) ?? []).map((r) => ({
    title: r.title,
    state: r.state,
    quiet: r.quiet,
    pinned: r.pinned,
    tab: r.terminalId && stripMarker(r.terminalId),
  }));
};
const onTheHost = (name: string) => rowsIn(host.projects, name);
const connected = async (name: string) => {
  await act(async () => useAppStore.getState().refreshProjects());
  return rowsIn(useAppStore.getState().projects, prefixName(SLUG, name));
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  tauri.invoke.mockReset().mockImplementation(async (cmd: string, args) => {
    if (cmd === "peer_state") return { peers: [{ slug: SLUG, connected: true }] };
    if (cmd === "list_projects") return [];
    if (cmd === "peer_invoke" && args.cmd === "list_projects") {
      return JSON.parse(JSON.stringify(withProjectTabs(host.projects)));
    }
    return null;
  });
  localStorage.clear();
  useSavedTabTitles.setState({ byProject: {} });
  useTerminalTitles.setState({ byProject: {} });
  useTerminalTargets.setState({ byProject: {} });
  useKeptTerminalsStore.setState({ byProject: {} });
  useAppStore.setState({ projects: [] });
  forgetProjectTerminals("api");
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));

describe("a connected computer's project in the sidebar", () => {
  it("lists the agents and pinned tabs of an open project as that computer does", async () => {
    host.projects = [project("web", [entry("web-3", "Running", 1), entry("web-2", "Done", 2)])];
    host.open("web", [
      tab("web-1", "Battery use", { pinned: true }),
      tab("web-2", "Test chat view"),
      tab("web-sh", "Terminal 1", { agent: "" }),
      tab("web-3", "Chat questions"),
      tab("web-4", "Old review", { pinned: true, ended: true }),
    ]);
    const own = await onTheHost("web");
    expect(own.map((r) => [r.title, r.quiet])).toEqual([
      ["Battery use", "idle"],
      ["Test chat view", undefined],
      ["Chat questions", undefined],
      ["Old review", "ended"],
    ]);
    expect(await connected("web")).toEqual(own);
  });

  it("lists the pinned tabs of a project that computer hasn't opened", async () => {
    host.projects = [project("api")];
    host.saved("api", [
      { label: "Terminal 1", sessionTitle: "Issue 201", startCmd: "claude", pinned: true, historyKey: "k" },
      { label: "Shell", pinned: true },
      { label: "Loose", startCmd: "claude" },
    ]);
    const own = await onTheHost("api");
    expect(own.map((r) => [r.title, r.quiet])).toEqual([["Issue 201", "closed"]]);
    expect(await connected("api")).toEqual(own);
  });

  it("names a restarted computer's agents whose terminals it kept", async () => {
    host.projects = [project("api", [entry("api-2", "Running", 1), entry("api-1", "Done", 2)])];
    useSavedTabTitles.getState().remember("api", { "api-1": "Issue 201", "api-sh": "npm test", "api-2": "Login" });
    host.saved("api", [{ label: "Issue 201", startCmd: "claude", pinned: true, historyKey: "k" }]);
    const own = await onTheHost("api");
    expect(own.map((r) => [r.title, r.state])).toEqual([["Issue 201", "done"], ["Login", "working"]]);
    expect(await connected("api")).toEqual(own);
  });

  it("passes on the idle agents a restarted computer kept, without changing its list", async () => {
    host.projects = [project("api")];
    useSavedTabTitles.getState().remember("api", { "api-1": "Issue 201", "api-sh": "npm test" });
    useKeptTerminalsStore.setState({
      byProject: {
        api: [
          { terminalId: "api-1", title: "Claude", pinned: false, agent: true, reports: true, ended: false },
          { terminalId: "api-sh", title: "Shell", pinned: false, agent: false, reports: false, ended: false },
          { terminalId: "api-2", title: "Login", pinned: true, agent: true, reports: false, ended: false },
        ],
      },
    });
    const own = await onTheHost("api");
    expect(await connected("api")).toEqual(own);
    const tabs = useAppStore.getState().projects[0].tabs!;
    expect(tabs.map((t) => [stripMarker(t.id!), t.title, t.pinned, t.reports])).toEqual([
      ["api-1", "Issue 201", false, true],
      ["api-2", "Login", true, false],
    ]);
  });

  it("names a restarted computer's agents whose terminals ended", async () => {
    const ended = { ...entry("", "Done", 1), key: "claude_code_c-1", paneID: undefined };
    host.projects = [{ ...project("api"), seenEntries: [{ ...ended, seenAt: 5 }] }];
    host.saved("api", [
      { label: "Issue 201", startCmd: "claude", resumeCmd: "claude --resume c-1", pinned: true, historyKey: "k" },
    ]);
    const own = await onTheHost("api");
    expect(own.map((r) => [r.title, r.state])).toEqual([["Issue 201", "done"]]);
    expect(await connected("api")).toEqual(own);
  });

  it("says when a pinned tab's agent was quit in a project open on both", async () => {
    const web = prefixName(SLUG, "web");
    host.projects = [project("web")];
    host.open("web", [tab("web-1", "Review", { pinned: true, ended: true })]);
    useTerminalTargets.getState().setProjectTargets(web, [tab(prefixName(SLUG, "web-1"), "Review", { pinned: true })]);
    expect((await connected("web")).map((r) => r.quiet)).toEqual(["ended"]);
  });

  it("follows a rename, an unpin and a move made there", async () => {
    host.projects = [project("web", [entry("web-1", "Running", 1)])];
    host.open("web", [tab("web-1", "One"), tab("web-2", "Two", { pinned: true }), tab("web-3", "Three", { pinned: true })]);
    await connected("web");
    host.open("web", [tab("web-3", "Third", { pinned: true }), tab("web-1", "One"), tab("web-2", "Two")]);
    expect((await connected("web")).map((r) => r.title)).toEqual(["Third", "One"]);
  });

  it("marks the same forks there and here", async () => {
    host.projects = [project("web", [entry("web-1", "Running", 1), entry("web-2", "Running", 2)])];
    host.open("web", [tab("web-1", "One"), tab("web-2", "One · fork 2")]);
    useTabForks.getState().setProjectForks("web", { "web-2": 2 });
    await onTheHost("web");
    expect(byProject.get("web")!.map((r) => r.fork)).toEqual([undefined, 2]);
    await connected("web");
    expect(byProject.get(prefixName(SLUG, "web"))!.map((r) => r.fork)).toEqual([undefined, 2]);
  });

  it("doesn't pass on a shell's name, which changes with every command", async () => {
    host.open("web", [tab("web-1", "One"), tab("web-sh", "npm test", { agent: "" })]);
    expect(withProjectTabs([project("web")])[0].tabs?.map((t) => t.title)).toEqual(["One"]);
    expect(withProjectTabs([project("web", [entry("web-sh", "Running", 1)])])[0].tabs).toHaveLength(2);
  });

  it("names its agents outside the sidebar too, and leaves a project open here to its own tabs", async () => {
    const web = prefixName(SLUG, "web");
    host.projects = [project("web", [entry("web-1", "Running", 1)])];
    host.open("web", [tab("web-1", "One")]);
    await connected("web");
    expect(knownTabTitles(web)).toEqual({ [prefixName(SLUG, "web-1")]: "One" });
    useTerminalTitles.getState().setProjectTitles(web, { [prefixName(SLUG, "web-1")]: "Open here" });
    host.open("web", [tab("web-1", "Renamed")]);
    await connected("web");
    expect(useSavedTabTitles.getState().byProject[web]).toEqual({ [prefixName(SLUG, "web-1")]: "Open here" });
  });
});

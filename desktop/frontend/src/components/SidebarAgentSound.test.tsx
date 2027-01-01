// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../store/tts", () => ({
  useTTSStore: (select: (s: object) => unknown) => select({ status: "idle", origin: null }),
}));
const app = vi.hoisted(() => ({ projects: [] }));
vi.mock("../store/app", () => ({ useAppStore: (select: (s: typeof app) => unknown) => select(app) }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import type { SidebarAgentRow } from "../sidebarAgents";
import { setTabSound, useTabSoundStore } from "../store/tabSound";
import type { ProjectInfo } from "../types";
import { SidebarAgentRows } from "./SidebarAgentRows";
import { SidebarRowLight } from "./SidebarRowLight";

const agent = (key: string, terminalId: string): SidebarAgentRow => ({
  key,
  keys: [key],
  state: "done",
  title: `Task ${key}`,
  provider: "Claude Code",
  shared: [],
  holdsError: false,
  terminalId,
  since: Date.now() - 60_000,
});
const ROWS = [agent("a", "%1"), agent("b", "%2")];
const project = (name: string) => ({ name, running: false, services: [] }) as unknown as ProjectInfo;

let host: HTMLDivElement;
let root: Root;
const bars = (within: ParentNode = host) => within.querySelectorAll('[aria-label="Playing sound"]').length;
const row = (key: string) => host.querySelector(`[data-agent-row="${key}"]`)!.parentElement!;
const play = (terminalId: string, projectName = "app") =>
  act(() => setTabSound(ROWS, { projectName, terminalId }));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  useTabSoundStore.setState({ tabs: new Map() });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("a sound playing in a tab", () => {
  it("puts the bars before that tab's name alone, until it stops", () => {
    act(() => root.render(<SidebarAgentRows projectName="app" agents={ROWS} onOpenAgent={vi.fn()} />));
    expect(bars()).toBe(0);
    play("%2");
    expect([bars(row("a")), bars(row("b"))]).toEqual([0, 1]);
    act(() => setTabSound(ROWS, null));
    expect(bars()).toBe(0);
  });

  it("marks the project when the tab isn't listed under it", () => {
    act(() => root.render(<SidebarRowLight project={project("app")} listed={ROWS} />));
    play("%2");
    expect(bars()).toBe(0);
    play("%9");
    expect(bars()).toBe(1);
    play("%9", "other");
    expect(bars()).toBe(0);
  });

  it("marks the project for a copy folded away under it", () => {
    act(() => root.render(<SidebarRowLight project={project("app")} folded={[project("app-copy")]} listed={[]} />));
    play("%9", "app-copy");
    expect(bars()).toBe(1);
  });
});

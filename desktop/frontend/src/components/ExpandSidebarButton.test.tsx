// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../bridge/commands", () => new Proxy({}, { has: () => true, get: (_t, p) => (p === "then" ? undefined : vi.fn().mockResolvedValue(null)) }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: vi.fn(), BrowserOpenURL: vi.fn() }));

import { useAppStore } from "../store/app";
import { useGlobalAgentStatus } from "../store/globalAgentStatus";
import { useTerminalTitles } from "../store/terminalTitles";
import { GLOBAL_TERMINALS_KEY } from "../terminals";
import { ExpandSidebarButton } from "./ExpandSidebarButton";

let root: Root;
let container: HTMLDivElement;

const waits = (paneID: string, minutes: number, key = `codex_${paneID}`) => ({
  key,
  value: "Waiting",
  paneID,
  priority: 0,
  timestamp: Date.now() - minutes * 60_000,
});
const project = (name: string, statusEntries: unknown[]) => ({ name, root: `/code/${name}`, services: [], statusEntries });
const count = () => document.querySelector("[data-waiting-count]")?.textContent ?? null;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  useTerminalTitles.setState({ byProject: {}, focusedByProject: {}, onScreenByProject: {} });
  useGlobalAgentStatus.setState({ entries: [], seen: [] });
  useAppStore.setState({ projects: [project("web", []), project("api", [])] as never });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<ExpandSidebarButton onExpand={() => {}} />));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("ExpandSidebarButton", () => {
  it("shows nothing while no agent waits", () => {
    expect(count()).toBeNull();
  });

  it("counts the agents waiting out of sight, the Terminals ones too", () => {
    act(() => {
      useAppStore.setState({ projects: [project("web", [waits("web-1", 1)]), project("api", [waits("api-1", 4)])] as never });
      useGlobalAgentStatus.setState({ entries: [waits(`${GLOBAL_TERMINALS_KEY}-1`, 9)] as never });
    });
    expect(count()).toBe("3");
    act(() => useTerminalTitles.setState({ onScreenByProject: { web: "web-1" } }));
    expect(count()).toBe("2");
    act(() => {
      useAppStore.setState({ projects: [project("web", []), project("api", [])] as never });
      useGlobalAgentStatus.setState({ entries: [] });
    });
    expect(count()).toBeNull();
  });

  it("names who waits, where and for how long", async () => {
    act(() => useAppStore.setState({ projects: [project("api", [waits("api-1", 4)])] as never }));
    vi.useFakeTimers();
    const trigger = document.querySelector("button")!.parentElement!;
    act(() => {
      trigger.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      vi.advanceTimersByTime(600);
    });
    vi.useRealTimers();
    expect(document.body.textContent).toContain("Codex needs you in api");
    expect(document.body.textContent).toMatch(/4m/);
  });
});

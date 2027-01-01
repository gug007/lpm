// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));

import { useAppStore } from "../store/app";
import { useTerminalCommands, type TerminalCommandState } from "../store/terminalCommands";
import type { TabSwitchRow } from "../tabSwitcher";
import type { ProjectInfo, StatusEntry } from "../types";
import { TabSwitcherRow } from "./TabSwitcherRow";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ now: 1_000_000_000 });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

const entry = (value: string, extra: Partial<StatusEntry> = {}): StatusEntry =>
  ({ key: "claude_code_a", value, priority: 0, paneID: "api-1", timestamp: Date.now() - 4 * 60_000, ...extra });
const project = (statusEntries: StatusEntry[], seenEntries: StatusEntry[] = []) =>
  act(() => useAppStore.setState({ projects: [{ name: "api", root: "/p/api", statusEntries, seenEntries } as unknown as ProjectInfo] }));
const show = (visit: Partial<TabSwitchRow>) =>
  act(() => root.render(<TabSwitcherRow visit={{ project: "api", key: "k1", label: "Claude", ...visit }} selected={false} />));

it("ends an agent's row with its state and time, and follows it while open", () => {
  project([entry("Waiting")]);
  show({ terminalId: "api-1" });
  expect(container.textContent).toContain("Needs you 4m");
  project([entry("Done", { turnStart: Date.now() - 52_000, endedAt: Date.now() })]);
  expect(container.textContent).toContain("Done 52s");
});

it("shows a finish already seen without its color", () => {
  project([], [entry("Done", { turnStart: Date.now() - 52_000, endedAt: Date.now() })]);
  show({ terminalId: "api-1" });
  const state = [...container.querySelectorAll("span")].find((s) => s.textContent === "Done 52s" && s.className.includes("text-muted"));
  expect(state).toBeTruthy();
});

it("shows no state for a shell, nor for a tab whose project isn't open yet", () => {
  project([entry("Waiting")]);
  show({ terminalId: "api-2", label: "Terminal 1" });
  expect(container.textContent).toBe("Terminal 1api");
  show({});
  expect(container.textContent).toBe("Claudeapi");
});

it("counts a running command on while it's open", () => {
  project([]);
  useTerminalCommands.setState({ byId: { "api-2": { running: { command: "make", since: Date.now() - 1_000, named: true } } } });
  show({ terminalId: "api-2", label: "make" });
  expect(container.textContent).toContain("1s");
  act(() => void vi.advanceTimersByTime(3_000));
  expect(container.textContent).toContain("4s");
});

it("says what a shell runs or last ran, and how that went", () => {
  const shell = (state: TerminalCommandState, label = "Terminal 2") => {
    act(() => useTerminalCommands.setState({ byId: { "api-2": state } }));
    show({ terminalId: "api-2", label });
    return container.textContent;
  };
  const mark = () => container.querySelector("[aria-label]")?.getAttribute("aria-label");
  project([]);
  const now = Date.now();
  const seed = "psql auth_dev -f seed.sql";
  expect(shell({ last: { command: seed, code: 0, ms: 25_000, at: now - 305_000 } })).toBe(`Terminal 2api·${seed}5m`);
  expect(mark()).toBe("Last command passed");
  shell({ last: { command: seed, code: 1, ms: 25_000, at: now } });
  expect(mark()).toBe("Last command failed");
  const tests = { command: "go test ./...", since: now - 62_000, named: true };
  expect(shell({ running: tests }, "go test ./...")).toBe("go test ./...api1m");
  expect(mark()).toBe("Running a command");
  expect(shell({ last: { command: "claude --resume", code: 0, ms: 9_000, at: now } })).toBe("Terminal 2api");
  expect(shell({})).toBe("Terminal 2api");
});

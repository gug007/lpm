// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));

import { useAppStore } from "../store/app";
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

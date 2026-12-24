// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ list: vi.fn(), changed: null as null | ((project: string) => void) }));
vi.mock("../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../bridge/commands")>()),
  ListProjectTerminals: mocks.list,
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (_name: string, run: (project: string) => void) => {
    mocks.changed = run;
    return () => {};
  },
}));

import { prefixName } from "../peer/markers";
import { useKeptTerminalsStore } from "../store/keptTerminals";
import { useTerminalTargets } from "../store/terminalTargets";
import { forgetProjectTerminals, updateProjectTerminalsCache } from "../terminals";
import type { ProjectInfo } from "../types";
import { useKeptTerminals } from "./useKeptTerminals";

const FAR = prefixName("aaaaaaaa", "far");
const projects = ["api", "empty", "open", FAR].map((name) => ({ name }) as ProjectInfo);
function Harness({ wanted = true }: { wanted?: boolean }) {
  useKeptTerminals(projects, wanted);
  return null;
}

let root: Root;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mocks.changed = null;
  mocks.list.mockReset().mockResolvedValue([{ id: "api-1", label: "api-1", cli: "" }]);
  useKeptTerminalsStore.setState({ byProject: {} });
  useTerminalTargets.setState({ byProject: { open: [] } });
  for (const name of ["api", FAR]) {
    updateProjectTerminalsCache(name, {
      detailView: "terminal",
      panes: { kind: "leaf", tabs: [{ label: "Claude", startCmd: "claude", keptId: "api-1" }] },
    });
  }
  root = createRoot(document.createElement("div"));
});
afterEach(() => {
  act(() => root.unmount());
  forgetProjectTerminals("api");
  forgetProjectTerminals(FAR);
});

it("reads the running terminals of projects not open here, and again when they change", async () => {
  await act(async () => root.render(<Harness />));
  expect(mocks.list.mock.calls).toEqual([["api"]]);
  expect(useKeptTerminalsStore.getState().byProject.api).toEqual([
    { terminalId: "api-1", title: "Claude", pinned: false, agent: true, reports: false, ended: false },
  ]);

  mocks.list.mockResolvedValue([]);
  await act(async () => mocks.changed!("api"));
  expect(useKeptTerminalsStore.getState().byProject.api).toEqual([]);

  await act(async () => mocks.changed!("open"));
  expect(mocks.list).toHaveBeenCalledTimes(2);
});

it("reads nothing until something is wanted from them", async () => {
  await act(async () => root.render(<Harness wanted={false} />));
  expect(mocks.list).not.toHaveBeenCalled();
  expect(mocks.changed).toBeNull();

  await act(async () => root.render(<Harness />));
  expect(mocks.list.mock.calls).toEqual([["api"]]);
});

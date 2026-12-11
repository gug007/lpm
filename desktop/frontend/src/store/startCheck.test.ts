// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectInfo, StartItem } from "../types";

const mocks = vi.hoisted(() => ({
  check: vi.fn(),
  start: vi.fn(async () => {}),
  stop: vi.fn(async () => {}),
  warning: vi.fn(),
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));
vi.mock("../../bridge/commands", async (original) => ({
  ...(await original<object>()),
  CheckStart: mocks.check,
  CheckPortConflicts: async () => [],
  StartProject: mocks.start,
  StopProject: mocks.stop,
  ListProjects: async () => [],
}));
vi.mock("../notifications/toast", () => ({ toast: { warning: mocks.warning, error: vi.fn() } }));

import { rememberStartAnyway } from "../startAnyway";
import { useAppStore } from "./app";
import { useStartCheck } from "./startCheck";

const TOOL: StartItem = {
  id: "tool:uv",
  kind: "tool",
  title: "uv isn't installed",
  detail: "",
  action: null,
  command: null,
  started: false,
};
const ENV: StartItem = { ...TOOL, id: "env:.env", kind: "env", title: "There's no .env file" };

const stage = (p: Partial<ProjectInfo> = {}) =>
  useAppStore.setState({
    projects: [{ name: "app", running: false, isRemote: false, services: [], profiles: [], ...p } as unknown as ProjectInfo],
    detached: new Set(),
    selected: null,
  });
const held = () => useStartCheck.getState().held.app;
const start = (unchecked?: boolean) => useAppStore.getState().startProject("app", "dev", unchecked);

beforeEach(() => stage());
afterEach(() => {
  for (const mock of Object.values(mocks)) mock.mockClear();
  mocks.check.mockReset();
  useStartCheck.setState({ held: {} });
  localStorage.clear();
});

describe("starting a project", () => {
  it("starts as before with nothing missing, or when there's no telling", async () => {
    for (const answer of [[], null]) {
      mocks.check.mockResolvedValue(answer);
      await start();
    }
    mocks.check.mockRejectedValue(new Error("unknown command"));
    await start();
    expect(mocks.start).toHaveBeenCalledTimes(3);
    expect(held()).toBeUndefined();
  });

  it("doesn't wait on a computer that's slow to answer", async () => {
    vi.useFakeTimers();
    mocks.check.mockReturnValue(new Promise(() => {}));
    const started = start();
    await vi.advanceTimersByTimeAsync(1000);
    await started;
    vi.useRealTimers();
    expect(mocks.start).toHaveBeenCalled();
  });

  it("holds the start and shows the project when something is missing", async () => {
    mocks.check.mockResolvedValue([TOOL]);
    await start();
    expect(mocks.start).not.toHaveBeenCalled();
    expect(held()).toEqual({ profile: "dev", items: [TOOL] });
    expect(useAppStore.getState().selected).toBe("app");
    await start(true);
    expect(mocks.start).toHaveBeenCalledWith("app", "dev");
    expect(held()).toBeUndefined();
  });

  it("holds it only for what it wasn't started without before", async () => {
    rememberStartAnyway("app", ["tool:uv"]);
    mocks.check.mockResolvedValue([TOOL]);
    await start();
    expect(mocks.start).toHaveBeenCalledTimes(1);
    stage();
    mocks.check.mockResolvedValue([TOOL, ENV]);
    await start();
    expect(mocks.start).toHaveBeenCalledTimes(1);
    expect(held()?.items).toEqual([ENV]);
  });

  it("never holds a restart, a running project or an SSH one", async () => {
    mocks.check.mockResolvedValue([TOOL]);
    await useAppStore.getState().restartProject("app", "dev");
    stage({ running: true });
    await start();
    stage({ isRemote: true });
    await start();
    expect(mocks.check).not.toHaveBeenCalled();
    expect(mocks.start).toHaveBeenCalledTimes(3);
  });

  it("says it in a notice for a project open in its own window", async () => {
    useAppStore.setState({ detached: new Set(["app"]) });
    mocks.check.mockResolvedValue([TOOL]);
    await start();
    expect(held()).toBeUndefined();
    expect(mocks.warning).toHaveBeenCalledWith(
      "1 thing to sort out before app can start",
      expect.objectContaining({ description: "uv isn't installed" }),
    );
  });
});

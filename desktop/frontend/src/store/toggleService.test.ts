// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectInfo } from "../types";

const mocks = vi.hoisted(() => ({
  check: vi.fn(),
  resolve: vi.fn(async () => {}),
  toggle: vi.fn(async () => {}),
  stop: vi.fn(async () => {}),
  remove: vi.fn(async () => {}),
  error: vi.fn(),
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));
vi.mock("../../bridge/commands", async (original) => ({
  ...(await original<object>()),
  CheckPortConflictsForServices: mocks.check,
  ResolvePortConflict: mocks.resolve,
  ToggleProjectService: mocks.toggle,
  StopProjectService: mocks.stop,
  ListProjects: async () => [],
}));
vi.mock("../notifications/toast", () => ({ toast: { success: vi.fn(), error: mocks.error } }));
vi.mock("../serviceConfig", async (original) => ({ ...(await original<object>()), deleteService: mocks.remove }));

import { removeService } from "../serviceRemoval";
import { useAppStore } from "./app";

const taken = (portConflict = "") => [
  { service: "api", port: 4000, pid: 9, process: "node", lpmProject: "", description: "node (PID 9)", portConflict },
];
const stage = (services: object[]) =>
  useAppStore.setState({
    projects: [{ name: "shop", running: services.length > 0, services, profiles: [] } as unknown as ProjectInfo],
    portConflict: null,
  });
const toggle = (service: string) => useAppStore.getState().toggleService("shop", service);

beforeEach(() => stage([{ name: "web" }]));
afterEach(() => {
  for (const mock of Object.values(mocks)) mock.mockClear();
  mocks.check.mockReset();
});

describe("starting one service", () => {
  it("asks about a taken port first, naming the service", async () => {
    mocks.check.mockResolvedValue(taken());
    const starting = toggle("api");
    await vi.waitFor(() => expect(useAppStore.getState().portConflict?.title).toBe('Cannot start "api"'));
    expect(mocks.check).toHaveBeenCalledWith("shop", ["api"]);
    expect(mocks.toggle).not.toHaveBeenCalled();
    await useAppStore.getState().confirmPortConflict();
    await starting;
    expect(mocks.resolve).toHaveBeenCalledTimes(1);
    expect(mocks.toggle).toHaveBeenCalledWith("shop", "api");
  });

  it("stays down when that is canceled", async () => {
    mocks.check.mockResolvedValue(taken());
    const starting = toggle("api");
    await vi.waitFor(() => expect(useAppStore.getState().portConflict).not.toBeNull());
    useAppStore.getState().cancelPortConflict();
    await starting;
    expect(mocks.toggle).not.toHaveBeenCalled();
  });

  it("follows the service's own setting for a busy port", async () => {
    mocks.check.mockResolvedValue(taken("free"));
    await toggle("api");
    expect(mocks.resolve).toHaveBeenCalledTimes(1);
    expect(mocks.toggle).toHaveBeenCalledTimes(1);

    mocks.check.mockResolvedValue(taken("fail"));
    await toggle("api");
    expect(mocks.error).toHaveBeenCalledWith('Cannot start "api": port 4000 in use');
    expect(mocks.toggle).toHaveBeenCalledTimes(1);
  });

  it("checks nothing to stop one, and checks one that ended", async () => {
    mocks.check.mockResolvedValue([]);
    await toggle("web");
    expect(mocks.check).not.toHaveBeenCalled();
    stage([{ name: "web", exited: true, exitCode: 1 }]);
    await toggle("web");
    expect(mocks.check).toHaveBeenCalledTimes(1);
    expect(mocks.toggle).toHaveBeenCalledTimes(2);
  });
});

describe("deleting a service", () => {
  it("stops one that is up, or ended with its tab open, before it goes", async () => {
    for (const web of [{ name: "web" }, { name: "web", exited: true, exitCode: 1 }]) {
      stage([web]);
      await removeService("shop", "web");
    }
    expect(mocks.stop).toHaveBeenCalledTimes(2);
    expect(mocks.stop.mock.invocationCallOrder[0]).toBeLessThan(mocks.remove.mock.invocationCallOrder[0]);
  });

  it("only edits the config for one that was never started", async () => {
    await removeService("shop", "api");
    expect(mocks.stop).not.toHaveBeenCalled();
    expect(mocks.remove).toHaveBeenCalledWith("shop", "api");
  });

  it("keeps the service when it can't be stopped", async () => {
    mocks.stop.mockRejectedValueOnce("no answer");
    await expect(removeService("shop", "web")).rejects.toThrow("Couldn't stop web, so it wasn't deleted: no answer");
    expect(mocks.remove).not.toHaveBeenCalled();
  });
});

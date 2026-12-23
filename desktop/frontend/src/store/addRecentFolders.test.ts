// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createProject: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("../../bridge/commands", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) => (prop === "then" ? undefined : prop === "CreateProject" ? mocks.createProject : vi.fn()),
  }));
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) => (prop === "then" ? undefined : vi.fn()),
  }));
vi.mock("../notifications/toast", () => ({
  toast: Object.assign(vi.fn(), { error: mocks.toastError, info: mocks.toastInfo, success: mocks.toastSuccess }),
}));

import { loadLaunchpadAction } from "../launchpadAgentActions";
import { saveNewTabMemory, loadNewTabMemory } from "../newTabPick";
import { addRecentFolders, startInRecentFolder } from "./addRecentFolders";
import { useAppStore } from "./app";
import type { ActionInfo, ProjectInfo } from "../types";

let held = 0;

beforeEach(() => {
  vi.clearAllMocks();
  held = 0;
  window.localStorage.clear();
  useAppStore.setState({
    projects: [],
    pendingRemoteActions: [],
    selected: null,
    view: "terminals",
    refreshProjects: vi.fn(async () => {
      expect(held).toBe(0);
    }),
    holdProjectsRefresh: () => {
      held += 1;
      return () => {
        held -= 1;
      };
    },
  });
});

describe("addRecentFolders", () => {
  it("adds each folder in turn, refreshes once released, and opens the first", async () => {
    mocks.createProject
      .mockResolvedValueOnce({ name: "shop", existing: false, services: ["web"] })
      .mockResolvedValueOnce({ name: "api", existing: false, services: [] });
    const steps: string[] = [];

    await addRecentFolders(["/code/shop", "/code/api"], (path, step) => steps.push(`${path}:${step}`));

    expect(mocks.createProject.mock.calls).toEqual([
      ["shop", "/code/shop"],
      ["api", "/code/api"],
    ]);
    expect(steps).toEqual(["/code/shop:busy", "/code/shop:done", "/code/api:busy", "/code/api:done"]);
    expect(useAppStore.getState().refreshProjects).toHaveBeenCalledTimes(1);
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Added shop and api");
    expect(useAppStore.getState().selected).toBe("shop");
    expect(useAppStore.getState().view).toBe("projects");
  });

  it("keeps the usual services notice for a single folder", async () => {
    mocks.createProject.mockResolvedValue({ name: "shop", existing: false, services: ["web", "api"] });

    await addRecentFolders(["/code/shop"], () => {});

    expect(mocks.toastSuccess).toHaveBeenCalledWith("Found 2 services: web, api");
    expect(useAppStore.getState().selected).toBe("shop");
  });

  it("reports a folder that fails and still opens the ones that worked", async () => {
    mocks.createProject.mockRejectedValueOnce("permission denied").mockResolvedValueOnce({ name: "api", existing: false, services: [] });
    const steps: string[] = [];

    await addRecentFolders(["/code/locked", "/code/api"], (path, step) => steps.push(`${path}:${step}`));

    expect(steps).toContain("/code/locked:failed");
    expect(mocks.toastError).toHaveBeenCalledWith("Couldn't add locked: permission denied");
    expect(useAppStore.getState().selected).toBe("api");
  });

  it("changes nothing when every folder fails", async () => {
    mocks.createProject.mockRejectedValue("nope");

    await addRecentFolders(["/code/a"], () => {});

    expect(useAppStore.getState().refreshProjects).not.toHaveBeenCalled();
    expect(useAppStore.getState().selected).toBeNull();
    expect(held).toBe(0);
  });
});

describe("startInRecentFolder", () => {
  it("opens the new project and starts the agent on screen, on its last model", async () => {
    mocks.createProject.mockResolvedValue({ name: "shop-2", existing: false, services: [] });
    saveNewTabMemory({ ...loadNewTabMemory(), claude: { agent: "claude", model: "opus", effort: "" } });

    await startInRecentFolder("/code/shop", "claude", () => {});

    const { selected, view, pendingRemoteActions } = useAppStore.getState();
    expect({ selected, view }).toEqual({ selected: "shop-2", view: "projects" });
    expect(pendingRemoteActions).toHaveLength(1);
    expect(pendingRemoteActions[0]).toMatchObject({
      projectName: "shop-2",
      action: null,
      background: false,
      tab: { agent: { agent: "claude", model: "opus" } },
    });
    expect(loadLaunchpadAction()).toBe("claude");
  });

  it("remembers the project's own button for the agent", async () => {
    mocks.createProject.mockResolvedValue({ name: "shop", existing: false, services: [] });
    const opus = { name: "opus", label: "Opus", type: "terminal", cmd: "claude --model opus" } as ActionInfo;
    useAppStore.setState({ projects: [{ name: "shop", actions: [opus] } as ProjectInfo] });

    await startInRecentFolder("/code/shop", "claude", () => {});

    expect(loadLaunchpadAction()).toBe("opus");
  });

  it("starts nothing when the folder can't be added", async () => {
    mocks.createProject.mockRejectedValue("nope");

    await startInRecentFolder("/code/shop", "codex", () => {});

    expect(useAppStore.getState().pendingRemoteActions).toEqual([]);
    expect(loadLaunchpadAction()).toBeNull();
    expect(mocks.toastError).toHaveBeenCalledWith("Couldn't add shop: nope");
  });
});

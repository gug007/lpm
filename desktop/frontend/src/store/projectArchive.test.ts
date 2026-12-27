import { beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({
  ArchiveProject: vi.fn(async (_name: string) => {}),
  UnarchiveProject: vi.fn(async (_name: string) => {}),
  ArchivePreview: vi.fn(async (name: string) => ({ running: name === "api", copies: name === "shop" ? 1 : 0, automations: 0 })),
  ListArchivedProjects: vi.fn(async () => []),
  ListProjectTerminals: vi.fn(async (name: string) => (name === "shop" ? [{ id: "t1" }] : [])),
  StopTerminal: vi.fn(async (_id: string) => {}),
  ProjectDiskSize: vi.fn(),
  ProjectSizeBreakdown: vi.fn(),
}));
vi.mock("../../bridge/commands", () => bridge);
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("../notifications/toast", () => ({ toast }));
vi.mock("../openMainView", () => ({ openMainView: vi.fn() }));
const app = vi.hoisted(() => ({
  projects: [] as { name: string; parentName?: string }[],
  detached: new Set<string>(),
  attachProject: vi.fn(async () => {}),
  refreshProjects: vi.fn(async () => {}),
  selectProject: vi.fn(),
}));
vi.mock("./app", () => ({ useAppStore: { getState: () => app } }));
vi.mock("./settings", () => ({ useSettingsStore: { getState: () => ({}) } }));

import { useProjectArchiveStore } from "./projectArchive";

const store = () => useProjectArchiveStore.getState();
const targets = ["shop", "api", "blog"].map((name) => ({ name, label: name }));
const archived = () => bridge.ArchiveProject.mock.calls.map(([name]) => name);

beforeEach(() => {
  vi.clearAllMocks();
  app.projects = [{ name: "shop" }, { name: "shop-1", parentName: "shop" }, { name: "api" }, { name: "blog" }];
  store().dismiss();
});

describe("archiving several projects", () => {
  it("asks once, saying which run, then archives each and offers to undo it all", async () => {
    const onConfirmed = vi.fn();
    await store().ask(targets, onConfirmed);
    expect(store().asking.map((p) => [p.name, p.preview.running, p.terminals])).toEqual([
      ["shop", false, 1],
      ["api", true, 0],
      ["blog", false, 0],
    ]);
    expect(bridge.ArchiveProject).not.toHaveBeenCalled();
    await store().confirm();
    expect(onConfirmed).toHaveBeenCalledOnce();
    expect(archived()).toEqual(["shop", "api", "blog"]);
    expect(store().asking).toEqual([]);
    const [title, options] = toast.success.mock.calls[0];
    expect(title).toBe("3 projects archived");
    options.action.onClick();
    await vi.waitFor(() => expect(toast.success).toHaveBeenLastCalledWith("3 projects are back in the sidebar"));
    expect(bridge.UnarchiveProject.mock.calls.map(([name]) => name)).toEqual(["shop", "api", "blog"]);
  });

  it("goes on past one that fails, and names it", async () => {
    bridge.ArchiveProject.mockImplementation(async (name) => {
      if (name === "api") throw "its services didn't stop";
    });
    await store().ask(targets);
    await store().confirm();
    expect(toast.success.mock.calls[0][0]).toBe("2 projects archived");
    expect(toast.error).toHaveBeenCalledWith("Couldn't archive api", { description: "its services didn't stop" });
  });

  it("leaves everything as it was when it's dismissed", async () => {
    const onConfirmed = vi.fn();
    await store().ask(targets, onConfirmed);
    store().dismiss();
    await store().confirm();
    expect(onConfirmed).not.toHaveBeenCalled();
    expect(bridge.ArchiveProject).not.toHaveBeenCalled();
  });
});

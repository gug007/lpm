import { beforeEach, describe, expect, it, vi } from "vitest";

const backend = vi.hoisted(() => ({ calls: {} as Record<string, (...args: unknown[]) => unknown> }));

vi.mock("../../bridge/commands", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) =>
      prop === "then" ? undefined : (...args: unknown[]) => backend.calls[String(prop)]?.(...args),
  }));
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) =>
      prop === "then" ? undefined : prop === "EventsOn" ? () => () => {} : vi.fn(),
  }));
const toastError = vi.hoisted(() => vi.fn());
vi.mock("../notifications/toast", () => ({ toast: Object.assign(vi.fn(), { error: toastError }) }));
const forgotten = vi.hoisted(() => vi.fn());
vi.mock("../terminals", async (original) => ({
  ...(await original<object>()),
  forgetProjectTerminals: forgotten,
}));
vi.stubGlobal("window", { localStorage: { removeItem: () => {}, getItem: () => null, setItem: () => {} } });

import type { ProjectInfo } from "../types";
import { useAppStore } from "./app";
import { shownProjects } from "./shownProjects";

const project = (name: string, more: Partial<ProjectInfo> = {}) =>
  ({ name, root: `/src/${name}`, ...more }) as ProjectInfo;
const web = project("web");
const copy = project("web-2", { parentName: "web" });
const tree = project("web-3", { parentName: "web", worktree: true });

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

const app = () => useAppStore.getState();
const shown = () => shownProjects(app().projects, app().removingNames).map((p) => p.name);
const flush = () => new Promise((r) => setTimeout(r, 0));

let onDisk: ProjectInfo[];

beforeEach(() => {
  toastError.mockClear();
  forgotten.mockClear();
  onDisk = [web, copy, tree];
  backend.calls = { ListProjects: async () => onDisk };
  useAppStore.setState({
    projects: onDisk,
    selected: "web-2",
    foldersRead: true,
    groups: [],
    sidebarOrder: ["web"],
    removingNames: new Set(),
    removingGroups: new Set(),
  });
});

describe("deleting a project", () => {
  it("takes it off the lists at once and keeps its tabs until it is gone", async () => {
    const work = deferred();
    backend.calls.RemoveProject = () => work.promise;
    const done = app().removeProject("web-2");

    expect(shown()).toEqual(["web", "web-3"]);
    expect(app().selected).toBeNull();
    expect(app().projects.map((p) => p.name)).toContain("web-2");
    expect(forgotten).not.toHaveBeenCalled();

    onDisk = [web, tree];
    work.resolve();
    await done;
    expect(app().projects.map((p) => p.name)).toEqual(["web", "web-3"]);
    expect(app().removingNames.size).toBe(0);
    expect(forgotten).toHaveBeenCalledWith("web-2");
    expect(toastError).not.toHaveBeenCalled();
  });

  it("brings it back, open as it was, with what went wrong", async () => {
    backend.calls.RemoveProject = async () => {
      throw "folder is in use";
    };
    await app().removeProject("web-2");
    expect(shown()).toEqual(["web", "web-2", "web-3"]);
    expect(app().selected).toBe("web-2");
    expect(forgotten).not.toHaveBeenCalled();
    expect(toastError.mock.calls[0][0]).toContain("folder is in use");
  });

  it("leaves the project opened meanwhile in front when it comes back", async () => {
    const work = deferred();
    backend.calls.RemoveProject = () => work.promise;
    const done = app().removeProject("web-2");
    app().selectProject("web");
    work.reject("folder is in use");
    await done;
    expect(shown()).toContain("web-2");
    expect(app().selected).toBe("web");
  });

  it("doesn't show it again from a listing read before it was gone", async () => {
    backend.calls.RemoveProject = async () => {};
    await app().removeProject("web-2");
    expect(shown()).toEqual(["web", "web-3"]);
  });

  it("waits for a copy still being deleted before deleting its original", async () => {
    const first = deferred();
    const order: string[] = [];
    backend.calls.RemoveProject = async (name) => {
      order.push(String(name));
      if (name === "web-2") await first.promise;
      onDisk = onDisk.filter((p) => p.name !== name);
    };
    onDisk = [web, copy];
    useAppStore.setState({ projects: onDisk });
    const copyGone = app().removeProject("web-2");
    const originalGone = app().removeProject("web");
    await flush();
    expect(order).toEqual(["web-2"]);
    expect(shown()).toEqual([]);

    first.resolve();
    await Promise.all([copyGone, originalGone]);
    expect(order).toEqual(["web-2", "web"]);
    expect(shown()).toEqual([]);
  });

  it("deletes copies of the same original side by side", async () => {
    const started: string[] = [];
    const work = deferred();
    backend.calls.RemoveProject = (name) => {
      started.push(String(name));
      return work.promise;
    };
    const other = project("web-4", { parentName: "web" });
    useAppStore.setState({ projects: [web, copy, other] });
    const both = [app().removeProject("web-2"), app().removeProject("web-4")];
    await flush();
    expect(started).toEqual(["web-2", "web-4"]);
    work.resolve();
    await Promise.all(both);
  });

  it("lets a worktree go before the copy it may have been made from", async () => {
    const first = deferred();
    const started: string[] = [];
    backend.calls.RemoveProject = (name) => {
      started.push(String(name));
      return name === "web-3" ? first.promise : undefined;
    };
    const both = [app().removeProject("web-3"), app().removeProject("web-2")];
    await flush();
    expect(started).toEqual(["web-3"]);
    first.resolve();
    await Promise.all(both);
    expect(started).toEqual(["web-3", "web-2"]);
  });
});

describe("deleting several", () => {
  it("brings back only the ones that stayed, and names them", async () => {
    const work = deferred<string[]>();
    backend.calls.RemoveProjects = () => work.promise;
    const done = app().removeProjectsBatch(["web-2", "web-3"]);
    expect(shown()).toEqual(["web"]);
    onDisk = [web, tree];
    work.resolve(["web-3"]);
    expect(await done).toEqual(["web-2"]);
    expect(shown()).toEqual(["web", "web-3"]);
    expect(toastError).toHaveBeenCalledWith("Removed 1, 1 failed", { description: expect.stringContaining("web-3") });
  });

  it("goes on without one already being deleted", async () => {
    const first = deferred();
    backend.calls.RemoveProject = () => first.promise;
    const asked: unknown[] = [];
    backend.calls.RemoveProjects = async (names) => {
      asked.push(names);
      return [];
    };
    const single = app().removeProject("web-3");
    const rest = app().removeProjectsBatch(["web-2", "web-3"]);
    first.resolve();
    await Promise.all([single, rest]);
    expect(asked).toEqual([["web-2"]]);
  });
});

describe("deleting a folder with its projects", () => {
  beforeEach(() => {
    useAppStore.setState({
      groups: [{ id: "g1", name: "Copies", members: ["web-2", "web-3"] }],
      sidebarOrder: ["web", "group:g1"],
      applySidebarLayout: async (layout) => useAppStore.setState({ groups: layout.groups, sidebarOrder: layout.order }),
    });
  });

  it("hides the folder while they go, then drops it", async () => {
    const work = deferred<string[]>();
    backend.calls.RemoveProjects = () => work.promise;
    const done = app().deleteGroup("g1");
    expect(app().removingGroups.has("g1")).toBe(true);
    onDisk = [web];
    work.resolve([]);
    await done;
    expect(app().groups).toEqual([]);
    expect(app().removingGroups.size).toBe(0);
  });

  it("brings it back with the ones that stayed", async () => {
    backend.calls.RemoveProjects = async () => ["web-3"];
    onDisk = [web, tree];
    await app().deleteGroup("g1");
    expect(app().removingGroups.size).toBe(0);
    expect(app().groups.map((g) => g.members)).toEqual([["web-3"]]);
  });
});

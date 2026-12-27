import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, Set<(payload: unknown) => void>>(),
  settle: null as null | { done: (services?: string[]) => void; fail: (err: unknown) => void },
  CreateProjectFromClone: vi.fn(),
  StartCloneProject: vi.fn(),
  CancelClone: vi.fn(),
  refreshProjects: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock("../../bridge/commands", () => ({
  CreateProjectFromClone: mocks.CreateProjectFromClone,
  StartCloneProject: mocks.StartCloneProject,
  CancelClone: mocks.CancelClone,
  PeerState: vi.fn().mockResolvedValue({ peers: [] }),
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, cb: (payload: unknown) => void) => {
    const set = mocks.handlers.get(name) ?? new Set();
    set.add(cb);
    mocks.handlers.set(name, set);
    return () => set.delete(cb);
  },
}));
vi.mock("../notifications/toast", () => ({ toast: { success: mocks.success, error: mocks.error } }));
vi.mock("../store/app", async () => {
  const { create } = await vi.importActual<typeof import("zustand")>("zustand");
  return {
    useAppStore: create(() => ({
      selected: "docs" as string | null,
      view: "projects",
      cloneModalOpen: false,
      addProjectTarget: null as unknown,
      refreshProjects: mocks.refreshProjects,
    })),
  };
});

import { useAppStore } from "../store/app";
import { useCloneRuns } from "./cloneRuns";
import type { CloneRequest } from "./performClone";

const REQUEST: CloneRequest = {
  url: "https://github.com/acme/storefront",
  branch: "",
  destParent: "/Users/ana/Projects",
  name: "storefront",
  target: null,
};
const REMOTE: CloneRequest = { ...REQUEST, target: { slug: "aaaa1111", alias: "Office Mac" } };

const emit = (event: string, payload: unknown) => mocks.handlers.get(event)?.forEach((cb) => cb(payload));
const flush = () => new Promise((done) => setTimeout(done, 0));
const runs = () => useCloneRuns.getState().runs;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.handlers.clear();
  mocks.CreateProjectFromClone.mockImplementation(
    () =>
      new Promise((done, fail) => {
        mocks.settle = { done: (services = []) => done(services), fail };
      }),
  );
  mocks.StartCloneProject.mockResolvedValue(undefined);
  mocks.CancelClone.mockResolvedValue(undefined);
  mocks.refreshProjects.mockResolvedValue(undefined);
  useCloneRuns.setState({ runs: [], failed: null });
  useAppStore.setState({ selected: "docs", view: "projects", cloneModalOpen: false, addProjectTarget: null });
});

describe("clone runs", () => {
  it("follows its own progress and ends as a project that isn't opened over the current one", async () => {
    const ended = useCloneRuns.getState().start(REQUEST);
    const [{ id }] = runs();
    const at = { phase: "receiving", done: 1, total: 2, size: null, speed: null, finished: false };
    emit("clone-progress", { ...at, id: "someone-else", percent: 90 });
    expect(runs()[0].progress).toBeNull();
    emit("clone-progress", { ...at, id, percent: 40 });
    expect(runs()[0].progress?.percent).toBe(40);

    mocks.settle!.done(["web", "api"]);
    await ended;
    expect(runs()).toEqual([]);
    expect(mocks.handlers.get("clone-progress")?.size).toBe(0);
    expect(mocks.refreshProjects).toHaveBeenCalled();
    expect(useAppStore.getState().selected).toBe("docs");
    const [title, options] = mocks.success.mock.calls[0];
    expect(title).toBe("Cloned storefront");
    expect(options.description).toBe("Found 2 services: web, api");
    options.action.onClick();
    expect(useAppStore.getState().selected).toBe("storefront");
  });

  it("opens the project when nothing else is open", async () => {
    useAppStore.setState({ selected: null });
    const ended = useCloneRuns.getState().start(REQUEST);
    mocks.settle!.done();
    await ended;
    expect(useAppStore.getState().selected).toBe("storefront");
  });

  it("brings the dialog back when it fails", async () => {
    const ended = useCloneRuns.getState().start(REQUEST);
    mocks.settle!.fail("Repository not found.");
    await ended;
    expect(runs()).toEqual([]);
    expect(useAppStore.getState().cloneModalOpen).toBe(true);
    expect(useCloneRuns.getState().takeFailed()).toEqual({ request: REQUEST, error: "Repository not found." });
    expect(useCloneRuns.getState().failed).toBeNull();
  });

  it("doesn't overwrite a dialog that is open for another repository", async () => {
    const ended = useCloneRuns.getState().start(REQUEST);
    useAppStore.setState({ cloneModalOpen: true });
    mocks.settle!.fail(new Error("Repository not found."));
    await ended;
    expect(useCloneRuns.getState().failed).toBeNull();
    const [title, options] = mocks.error.mock.calls[0];
    expect(title).toBe("Couldn't clone storefront");
    options.action.onClick();
    expect(useCloneRuns.getState().failed?.request).toBe(REQUEST);
  });

  it("goes away quietly when stopped", async () => {
    const ended = useCloneRuns.getState().start(REQUEST);
    const [{ id }] = runs();
    await useCloneRuns.getState().cancel(id);
    expect(mocks.CancelClone).toHaveBeenCalledWith(id);
    expect(runs()[0].cancelling).toBe(true);
    mocks.settle!.fail("Clone cancelled.");
    await ended;
    expect(runs()).toEqual([]);
    expect(useAppStore.getState().cloneModalOpen).toBe(false);
    expect(mocks.error).not.toHaveBeenCalled();
  });

  it("says when it couldn't be stopped", async () => {
    mocks.CancelClone.mockRejectedValue("no answer");
    void useCloneRuns.getState().start(REMOTE);
    const [{ id }] = runs();
    await useCloneRuns.getState().cancel(id);
    expect(mocks.CancelClone).toHaveBeenCalledWith(`peer-aaaa1111-${id}`);
    expect(runs()[0].cancelling).toBe(false);
    expect(mocks.error.mock.calls[0]).toEqual(["Couldn't stop cloning storefront on Office Mac", { description: "no answer" }]);
  });

  it("waits for a paired computer to say its clone is done", async () => {
    const ended = useCloneRuns.getState().start(REMOTE);
    await flush();
    expect(mocks.StartCloneProject.mock.calls[0].slice(0, 4)).toEqual([
      "storefront",
      REQUEST.url,
      "",
      "/@peer-aaaa1111/Users/ana/Projects",
    ]);
    emit("clone-done", { name: "peer-aaaa1111-other", ok: true });
    expect(runs()).toHaveLength(1);
    emit("clone-done", { name: "peer-aaaa1111-storefront", ok: true });
    await ended;
    expect(mocks.success.mock.calls[0][0]).toBe("Cloned storefront on Office Mac");
  });
});

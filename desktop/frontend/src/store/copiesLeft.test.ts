import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ToastOptions } from "../notifications/types";

const h = vi.hoisted(() => {
  const listeners = new Map<string, Set<(p: unknown) => void>>();
  const calls = {
    DuplicateProject: vi.fn(),
    DuplicateWorktreeProject: vi.fn(),
    StartDuplicateProject: vi.fn(),
    StartDuplicateWorktreeProject: vi.fn(),
    DuplicateStatus: vi.fn(),
    ListProjects: vi.fn(),
    PeerState: vi.fn(),
  };
  return {
    calls,
    EventsOn: (name: string, cb: (p: unknown) => void) => {
      const set = listeners.get(name) ?? new Set();
      listeners.set(name, set.add(cb));
      return () => set.delete(cb);
    },
    emit: (name: string, payload: unknown) => [...(listeners.get(name) ?? [])].forEach((cb) => cb(payload)),
    toast: { loading: vi.fn(() => "t"), success: vi.fn(), error: vi.fn() },
  };
});

vi.mock("../../bridge/commands", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) => (prop === "then" ? undefined : (h.calls[prop as keyof typeof h.calls] ?? vi.fn())),
  }));
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) => (prop === "then" ? undefined : prop === "EventsOn" ? h.EventsOn : vi.fn()),
  }));
vi.mock("../notifications/toast", () => ({ toast: h.toast }));

import { useAppStore } from "./app";

const SLUG = "aaaaaaaa";
const there = `peer-${SLUG}-app`;
const bulk = (...args: Parameters<ReturnType<typeof useAppStore.getState>["bulkDuplicate"]>) =>
  useAppStore.getState().bulkDuplicate(...args);
const told = (kind: "success" | "error") => h.toast[kind].mock.lastCall as [string, ToastOptions];
const five = {
  labels: ["a", "b", "c", "d", "e"],
  folderIds: ["id1", "id2", "id3", "id4", "id5"],
  tasksPerCopy: ["a", "b", "c", "d", "e"].map((command) => [{ kind: "command" as const, command }]),
  groupName: "",
  excludeUncommitted: true,
};

beforeEach(() => {
  Object.values(h.calls).forEach((fn) => fn.mockReset());
  Object.values(h.toast).forEach((fn) => fn.mockClear());
  h.calls.DuplicateStatus.mockResolvedValue("running");
  h.calls.PeerState.mockResolvedValue({ peers: [] });
  h.calls.DuplicateProject.mockImplementation(async (_src, _label, _about, _un, _deps, _pull, id) => `app-${id}`);
  useAppStore.setState({ projects: [], spawnTasks: {}, duplicatingNames: [], pendingDuplicates: [], selected: null });
});

const made = () => h.calls.DuplicateProject.mock.calls.map((c) => c[6]);

describe("copies that stopped partway", () => {
  it("makes only the ones left, as they were asked for", async () => {
    h.calls.DuplicateProject.mockImplementation(async (_s, _l, _a, _u, _d, _p, id) => {
      if (id === "id3" && h.toast.error.mock.calls.length === 0) throw "clone copy failed: No space left on device";
      return `app-${id}`;
    });
    const editAgain = vi.fn();
    await bulk("app", 5, { ...five, editAgain });

    const [title, options] = told("error");
    expect(title).toBe("Created 2 of 5 copies of app");
    expect(options.description).toContain("No space left");
    expect(options.action?.label).toBe("Make the other 3");

    options.action?.onClick();
    await vi.waitFor(() => expect(told("success")[0]).toBe("Created 3 copies of app"));
    expect(made()).toEqual(["id1", "id2", "id3", "id3", "id4", "id5"]);
    expect(h.calls.DuplicateProject.mock.lastCall?.slice(0, 4)).toEqual(["app", "e", undefined, true]);
    expect(useAppStore.getState().spawnTasks["app-id5"].tasks).toEqual(five.tasksPerCopy[4]);
    expect(useAppStore.getState().selected).toBe("app-id1");
    expect(editAgain).not.toHaveBeenCalled();
  });

  it("offers the rest after Cancel rest", async () => {
    h.toast.loading.mockImplementation(((_t: string, o: ToastOptions) => {
      if (o.progress?.step === 1) o.cancel?.onClick();
      return "t";
    }) as never);
    await bulk("app", 3, { ...five });
    const [title, options] = told("success");
    expect(title).toBe("Created 2 of 3 copies of app");
    expect(options.action?.label).toBe("Make the other one");
    h.toast.loading.mockImplementation(() => "t");
  });

  it("leaves out a copy that was made before it failed", async () => {
    h.calls.DuplicateProject.mockRejectedValue("npm ci failed:\nno network");
    h.calls.ListProjects.mockResolvedValue([{ name: "app-id1" }]);
    const editAgain = vi.fn();
    await bulk("app", 3, { ...five, editAgain });

    const [title, options] = told("error");
    expect(title).toBe("npm ci failed");
    expect(options.description).toBe("The copy is there, but nothing was started in it.");
    expect(options.details).toBe("no network");
    expect(options.action?.label).toBe("Make the other 2");

    h.calls.DuplicateProject.mockClear();
    options.action?.onClick();
    await vi.waitFor(() => expect(made()).toEqual(["id2"]));
  });
});

describe("nothing was made", () => {
  it("reopens the dialog, and offers nothing once the only copy is there", async () => {
    h.calls.DuplicateWorktreeProject.mockRejectedValue("could not create Git worktree: No space left on device");
    const editAgain = vi.fn();
    await bulk("app", 1, { mode: "worktree", folderIds: ["id1"], editAgain });
    const [title, options] = told("error");
    expect(title).toMatch(/^Couldn't create a worktree of app: could not create Git worktree/);
    expect(options.action?.label).toBe("Edit and try again");
    options.action?.onClick();
    expect(editAgain).toHaveBeenCalledOnce();

    h.calls.ListProjects.mockResolvedValue([{ name: "app-id1" }]);
    await bulk("app", 1, { mode: "worktree", folderIds: ["id1"], editAgain });
    expect(told("error")[1].action).toBeUndefined();
  });

  it("has no button for a copy another part of the app asked for", async () => {
    h.calls.DuplicateProject.mockRejectedValue("disk full");
    await bulk("app", 1, { labels: ["To-do"] });
    expect(told("error")[1].action).toBeUndefined();
  });
});

describe("on a paired computer", () => {
  it("takes the copy it went on making after the connection was lost", async () => {
    h.calls.StartDuplicateProject.mockImplementation(async (_s, _l, _a, _u, _d, _p, id) => {
      setTimeout(() => h.emit("peer-state-changed", null));
      return `${there}-${id}`;
    });
    await bulk(there, 2, { ...five, folderIds: ["lost1", "lost2"] });
    const [, options] = told("error");
    expect(options.action?.label).toBe("Make the other 2");

    h.calls.DuplicateStatus.mockResolvedValue({ done: { ok: true, error: null } });
    h.calls.StartDuplicateProject.mockImplementation(async (_s, _l, _a, _u, _d, _p, id) => {
      setTimeout(() => h.emit("duplicate-done", { name: `${there}-${id}`, ok: true }));
      return `${there}-${id}`;
    });
    options.action?.onClick();
    await vi.waitFor(() => expect(h.toast.success).toHaveBeenCalled());
    expect(h.calls.StartDuplicateProject.mock.calls.map((c) => c[6])).toEqual(["lost1", "lost2"]);
    expect(useAppStore.getState().spawnTasks[`${there}-lost1`].tasks).toEqual(five.tasksPerCopy[0]);
  });

  it("asks an older lpm for no worktree it would start elsewhere", async () => {
    h.calls.PeerState.mockResolvedValue({ peers: [{ slug: SLUG, alias: "Studio", connected: true }] });
    await bulk(there, 1, { mode: "worktree", folderIds: ["id1"], from: "main" });
    expect(h.calls.StartDuplicateWorktreeProject).not.toHaveBeenCalled();
    expect(told("error")[0]).toContain("Update lpm on Studio to start a worktree from another branch.");
  });
});

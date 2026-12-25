import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// vi.mock hoists above any const, so shared state must come from vi.hoisted.
// `then` must stay undefined on the Proxy mocks: a function there makes the
// mocked module thenable and vitest awaits it forever.
const h = vi.hoisted(() => {
  const listeners = new Map<string, Set<(p: unknown) => void>>();
  return {
    listeners,
    EventsOn: (name: string, cb: (p: unknown) => void) => {
      let set = listeners.get(name);
      if (!set) {
        set = new Set();
        listeners.set(name, set);
      }
      set.add(cb);
      return () => {
        set!.delete(cb);
      };
    },
    emit(name: string, payload: unknown) {
      for (const cb of [...(listeners.get(name) ?? [])]) cb(payload);
    },
    DuplicateProject: vi.fn(),
    DuplicateWorktreeProject: vi.fn(),
    StartDuplicateProject: vi.fn(),
    StartDuplicateWorktreeProject: vi.fn(),
    DuplicateOntoPullRequest: vi.fn(),
    StartDuplicateOntoPullRequest: vi.fn(),
    DuplicateStatus: vi.fn(async () => "running" as unknown),
    PeerState: vi.fn(async () => ({ peers: [] as object[] })),
  };
});

vi.mock("../../bridge/commands", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) => {
      if (prop === "then") return undefined;
      if (prop === "DuplicateProject") return h.DuplicateProject;
      if (prop === "DuplicateWorktreeProject") return h.DuplicateWorktreeProject;
      if (prop === "StartDuplicateProject") return h.StartDuplicateProject;
      if (prop === "StartDuplicateWorktreeProject") return h.StartDuplicateWorktreeProject;
      if (prop === "DuplicateOntoPullRequest") return h.DuplicateOntoPullRequest;
      if (prop === "StartDuplicateOntoPullRequest") return h.StartDuplicateOntoPullRequest;
      if (prop === "DuplicateStatus") return h.DuplicateStatus;
      if (prop === "PeerState") return h.PeerState;
      return vi.fn();
    },
  }));
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) =>
      prop === "then" ? undefined : prop === "EventsOn" ? h.EventsOn : vi.fn(),
  }));

import { useAppStore } from "./app";
import type { PendingDuplicate, SpawnTask } from "../types";

const SLUG = "aaaaaaaa";
const peerApp = `peer-${SLUG}-app`;
const cmd = (command: string): SpawnTask => ({ kind: "command", command });

describe("bulkDuplicate per-copy targets", () => {
  beforeEach(() => {
    h.listeners.clear();
    h.DuplicateProject.mockReset();
    h.DuplicateWorktreeProject.mockReset();
    h.StartDuplicateProject.mockReset();
    h.StartDuplicateWorktreeProject.mockReset();
    h.DuplicateStatus.mockReset();
    h.DuplicateStatus.mockResolvedValue("running");
    useAppStore.setState({
      projects: [],
      spawnTasks: {},
      duplicatingNames: [],
      pendingDuplicates: [],
      selected: null,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("creates each copy from its target: local inline, peer via start + duplicate-done", async () => {
    let localN = 0;
    h.DuplicateProject.mockImplementation(async () => `app-copy-${++localN}`);
    // The done event fires before wait() is called for it — the pre-armed
    // collector must buffer it, not drop it.
    h.StartDuplicateProject.mockImplementation(async () => {
      h.emit("duplicate-done", { name: `${peerApp}-r1`, ok: true, error: null });
      return `${peerApp}-r1`;
    });

    await useAppStore.getState().bulkDuplicate("app", 3, {
      targetsPerCopy: ["app", peerApp, "app"],
      tasksPerCopy: [[cmd("a")], [cmd("b")], [cmd("c")]],
    });

    expect(h.DuplicateProject).toHaveBeenCalledTimes(2);
    expect(h.DuplicateProject.mock.calls.every((c) => c[0] === "app")).toBe(true);
    expect(h.StartDuplicateProject).toHaveBeenCalledTimes(1);
    expect(h.StartDuplicateProject.mock.calls[0][0]).toBe(peerApp);

    const spawn = useAppStore.getState().spawnTasks;
    expect(spawn["app-copy-1"].tasks).toEqual([cmd("a")]);
    expect(spawn[`${peerApp}-r1`].tasks).toEqual([cmd("b")]);
    expect(spawn["app-copy-2"].tasks).toEqual([cmd("c")]);
    expect(useAppStore.getState().selected).toBe("app-copy-1");
  });

  it("defaults every copy to the source and disposes collectors when done", async () => {
    let n = 0;
    h.StartDuplicateProject.mockImplementation(async () => {
      const name = `${peerApp}-r${++n}`;
      h.emit("duplicate-done", { name, ok: true, error: null });
      return name;
    });

    await useAppStore.getState().bulkDuplicate(peerApp, 2, {});

    expect(h.DuplicateProject).not.toHaveBeenCalled();
    expect(h.StartDuplicateProject).toHaveBeenCalledTimes(2);
    expect(h.StartDuplicateProject.mock.calls.every((c) => c[0] === peerApp)).toBe(true);
    expect(h.listeners.get("duplicate-done")?.size ?? 0).toBe(0);
    expect(h.listeners.get("peer-state-changed")?.size ?? 0).toBe(0);
  });

  it("uses the worktree commands locally and on peers", async () => {
    h.PeerState.mockResolvedValue({ peers: [{ slug: SLUG, connected: true, supportsWorktreeFrom: true }] });
    h.DuplicateWorktreeProject.mockResolvedValue("app-worktree-1");
    h.StartDuplicateWorktreeProject.mockImplementation(async () => {
      h.emit("duplicate-done", { name: `${peerApp}-w1`, ok: true, error: null });
      return `${peerApp}-w1`;
    });

    await useAppStore.getState().bulkDuplicate("app", 2, {
      mode: "worktree",
      labels: ["Local", "Remote"],
      abouts: ["", " Fix it https://x.io/a "],
      folderIds: ["iCTt8J", "Qx7pL2"],
      reinstallDeps: true,
      targetsPerCopy: ["app", peerApp],
      from: "origin/main",
    });

    expect(h.DuplicateWorktreeProject).toHaveBeenCalledWith(
      "app",
      "Local",
      undefined,
      true,
      "iCTt8J",
      undefined,
      "origin/main",
    );
    expect(h.StartDuplicateWorktreeProject).toHaveBeenCalledWith(
      peerApp,
      "Remote",
      "Fix it https://x.io/a",
      true,
      "Qx7pL2",
      undefined,
      "origin/main",
    );
    expect(h.DuplicateProject).not.toHaveBeenCalled();
    expect(h.StartDuplicateProject).not.toHaveBeenCalled();
  });

  it("starts every worktree from the picked issue", async () => {
    h.DuplicateWorktreeProject.mockResolvedValue("app-worktree-1");
    const issue = { number: 431, title: "Retry failed webhooks" };

    await useAppStore.getState().bulkDuplicate("app", 1, { mode: "worktree", folderIds: ["iCTt8J"], issue });

    expect(h.DuplicateWorktreeProject).toHaveBeenCalledWith("app", "", undefined, false, "iCTt8J", issue, undefined);
  });

  it("duplicates onto a pull request here and on a paired computer", async () => {
    const pull = { number: 57, title: "Speed up search", fromFork: false };
    h.DuplicateOntoPullRequest.mockResolvedValue("app-pr57");
    h.StartDuplicateOntoPullRequest.mockImplementation(async () => {
      h.emit("duplicate-done", { name: `${peerApp}-pr57`, ok: true, error: null });
      return `${peerApp}-pr57`;
    });

    await useAppStore.getState().bulkDuplicate("app", 1, { mode: "copy", pull, reinstallDeps: true });
    await useAppStore.getState().bulkDuplicate(peerApp, 1, { mode: "copy", pull });

    expect(h.DuplicateOntoPullRequest).toHaveBeenCalledWith("app", 57, true);
    expect(h.StartDuplicateOntoPullRequest).toHaveBeenCalledWith(peerApp, 57, false);
    expect(h.DuplicateProject).not.toHaveBeenCalled();
    expect(h.StartDuplicateProject).not.toHaveBeenCalled();
  });

  it("says to update a paired computer too old to duplicate onto a pull request", async () => {
    h.StartDuplicateOntoPullRequest.mockRejectedValue("Command start_duplicate_onto_pull_request not found");
    const onFailed = vi.fn();

    await useAppStore.getState().bulkDuplicate(peerApp, 1, {
      mode: "copy",
      pull: { number: 57, title: "Speed up search", fromFork: false },
      onFailed,
    });

    expect(onFailed).toHaveBeenCalledWith(expect.stringMatching(/^Update lpm on .+ to continue in a duplicate\.$/));
    expect(h.StartDuplicateProject).not.toHaveBeenCalled();
  });

  it("does not fall back to a standalone copy on an older peer", async () => {
    h.StartDuplicateWorktreeProject.mockRejectedValue(
      "Command start_duplicate_worktree_project not found",
    );

    await useAppStore.getState().bulkDuplicate(peerApp, 1, {
      mode: "worktree",
    });

    expect(h.StartDuplicateWorktreeProject).toHaveBeenCalledTimes(1);
    expect(h.DuplicateProject).not.toHaveBeenCalled();
    expect(h.DuplicateWorktreeProject).not.toHaveBeenCalled();
  });

  it("holds a pending entry per copy until that copy is in the list", async () => {
    const seen: Array<Array<Pick<PendingDuplicate, "parent" | "label" | "worktree">>> = [];
    let n = 0;
    h.DuplicateProject.mockImplementation(async () => {
      seen.push(
        useAppStore.getState().pendingDuplicates.map(({ parent, label, worktree }) => ({
          parent,
          label,
          worktree,
        })),
      );
      return `app-copy-${++n}`;
    });

    await useAppStore.getState().bulkDuplicate("app", 2, { labels: ["first", ""] });

    expect(seen).toEqual([
      [
        { parent: "app", label: "first", worktree: false },
        { parent: "app", label: "", worktree: false },
      ],
      [{ parent: "app", label: "", worktree: false }],
    ]);
    expect(useAppStore.getState().pendingDuplicates).toEqual([]);
  });

  it("drops every pending entry when a copy fails", async () => {
    h.DuplicateProject.mockRejectedValue("disk full");

    await useAppStore.getState().bulkDuplicate("app", 3, {});

    expect(useAppStore.getState().pendingDuplicates).toEqual([]);
    expect(useAppStore.getState().duplicatingNames).toEqual([]);
  });

  it("surfaces a failed peer duplicate without creating later copies", async () => {
    h.StartDuplicateProject.mockImplementation(async () => {
      h.emit("duplicate-done", { name: `${peerApp}-r1`, ok: false, error: "boom" });
      return `${peerApp}-r1`;
    });

    await useAppStore.getState().bulkDuplicate(peerApp, 2, {});

    expect(h.StartDuplicateProject).toHaveBeenCalledTimes(1);
    expect(useAppStore.getState().duplicatingNames).toEqual([]);
    expect(h.listeners.get("duplicate-done")?.size ?? 0).toBe(0);
  });

  it("settles via the duplicate_status poll when the done event is lost", async () => {
    vi.useFakeTimers();
    h.StartDuplicateProject.mockResolvedValue(`${peerApp}-r1`);
    h.DuplicateStatus.mockResolvedValue({ done: { ok: true, error: null } });

    const run = useAppStore.getState().bulkDuplicate(peerApp, 1, {});
    await vi.advanceTimersByTimeAsync(10_000);
    await run;

    expect(h.DuplicateStatus).toHaveBeenCalledWith(`${peerApp}-r1`);
    expect(useAppStore.getState().duplicatingNames).toEqual([]);
    expect(useAppStore.getState().selected).toBe(`${peerApp}-r1`);
    expect(h.listeners.get("duplicate-done")?.size ?? 0).toBe(0);
  });

  it("fails via the poll when the host no longer knows the copy", async () => {
    vi.useFakeTimers();
    h.StartDuplicateProject.mockResolvedValue(`${peerApp}-r1`);
    h.DuplicateStatus.mockResolvedValue("unknown");

    const run = useAppStore.getState().bulkDuplicate(peerApp, 1, {});
    await vi.advanceTimersByTimeAsync(10_000);
    await run;

    expect(useAppStore.getState().duplicatingNames).toEqual([]);
    expect(useAppStore.getState().selected).toBeNull();
    expect(h.listeners.get("duplicate-done")?.size ?? 0).toBe(0);
  });

  it("falls back to the synchronous duplicate when the host lacks the start command", async () => {
    h.StartDuplicateProject.mockRejectedValue(
      "Command start_duplicate_project not found",
    );
    let n = 0;
    h.DuplicateProject.mockImplementation(async () => `${peerApp}-r${++n}`);

    await useAppStore.getState().bulkDuplicate(peerApp, 2, {});

    expect(h.StartDuplicateProject).toHaveBeenCalledTimes(1);
    expect(h.DuplicateProject).toHaveBeenCalledTimes(2);
    expect(h.DuplicateProject.mock.calls.every((c) => c[0] === peerApp)).toBe(true);
  });

  it("does not swallow a real start failure into the fallback", async () => {
    h.StartDuplicateProject.mockRejectedValue("could not generate a unique duplicate name");

    await useAppStore.getState().bulkDuplicate(peerApp, 2, {});

    expect(h.StartDuplicateProject).toHaveBeenCalledTimes(1);
    expect(h.DuplicateProject).not.toHaveBeenCalled();
    expect(useAppStore.getState().duplicatingNames).toEqual([]);
  });
});

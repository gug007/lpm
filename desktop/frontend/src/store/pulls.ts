import { create } from "zustand";
import { ProjectPullRequests } from "../../bridge/commands";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import { pullError, type ProjectPull, type ProjectPulls } from "../pulls";
import { loadPullWay, savePullWay, type PullCopyWay, type PullWay } from "../pullWays";
import { useAppStore } from "./app";
import { useSettingsStore } from "./settings";

export type PullCheckout = { way: PullCopyWay } & ({ state: "busy" } | { state: "failed"; error: string });

interface ProjectEntry {
  list?: ProjectPulls;
  /** Why the last read failed; the list it had stays. */
  error?: string;
  loading: boolean;
  readAt: number;
  /** By pull request number. */
  checkouts: Record<number, PullCheckout>;
  /** What was last done with one of them, said on its row. */
  note?: { number: number; text: string };
}

interface PullsStore {
  projects: Record<string, ProjectEntry>;
  /** What every row's button leads with. */
  way: PullWay;
  setWay: (way: PullWay) => void;
  /** Says what was done with a pull request, in place of what went wrong. */
  setNote: (project: string, number: number, text: string) => void;
  /** `fresh` asks GitHub again however recent the list is. */
  load: (project: string, root: string, fresh?: boolean) => Promise<void>;
  /** Makes a copy of the project on the pull request's branch. */
  checkOut: (project: string, pull: ProjectPull, way: PullCopyWay) => Promise<void>;
}

const EMPTY: ProjectEntry = { loading: false, readAt: 0, checkouts: {} };

const readError = (project: string, err: unknown) =>
  pullError(project, String(err), "project_pull_requests", "see this project's pull requests");

export const usePulls = create<PullsStore>((set, get) => {
  const entry = (project: string) => get().projects[project] ?? EMPTY;
  const patch = (project: string, change: Partial<ProjectEntry>) =>
    set((s) => ({ projects: { ...s.projects, [project]: { ...(s.projects[project] ?? EMPTY), ...change } } }));
  const setCheckout = (project: string, number: number, checkout: PullCheckout | undefined) => {
    const { [number]: _settled, ...rest } = entry(project).checkouts;
    patch(project, { checkouts: checkout ? { ...rest, [number]: checkout } : rest });
  };

  return {
    projects: {},
    way: loadPullWay(),

    setWay: (way) => {
      savePullWay(way);
      set({ way });
    },

    setNote: (project, number, text) => {
      setCheckout(project, number, undefined);
      patch(project, { note: text ? { number, text } : undefined });
    },

    load: async (project, root, fresh = false) => {
      if (entry(project).loading) return;
      patch(project, fresh ? { loading: true, note: undefined } : { loading: true });
      try {
        const list = await ProjectPullRequests(project, root, fresh);
        patch(project, { list, error: undefined, loading: false, readAt: Date.now() });
      } catch (err) {
        patch(project, { error: readError(project, err), loading: false });
      }
    },

    checkOut: async (project, pull, way) => {
      if (entry(project).checkouts[pull.number]?.state === "busy") return;
      setCheckout(project, pull.number, { way, state: "busy" });
      patch(project, { note: undefined });
      let copy = "";
      let error = "";
      await useAppStore.getState().bulkDuplicate(project, 1, {
        mode: way === "duplicate" ? "copy" : "worktree",
        pull,
        reinstallDeps: useSettingsStore.getState().duplicateReinstallDeps ?? false,
        keepSelection: true,
        onCreated: (name) => {
          copy = name;
        },
        onFailed: (message) => {
          error = message;
        },
      });
      setCheckout(project, pull.number, copy ? undefined : { way, state: "failed", error });
      if (!copy) return;
      const copyLabel = displayNameForProjectName(copy, useAppStore.getState().projects);
      const { list } = entry(project);
      patch(project, {
        note: { number: pull.number, text: `Made the ${way} ${copyLabel} on this branch.` },
        list: list && {
          ...list,
          pulls: list.pulls.map((p) => (p.number === pull.number ? { ...p, checkedOutIn: copy } : p)),
        },
      });
    },
  };
});

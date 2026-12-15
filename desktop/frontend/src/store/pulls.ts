import { create } from "zustand";
import { ProjectPullRequests } from "../../bridge/commands";
import { isPeerName } from "../peer/markers";
import { MACHINE } from "../machineWords";
import type { ProjectPull, ProjectPulls } from "../pulls";
import { useAppStore } from "./app";
import { useSettingsStore } from "./settings";

export type PullCheckout = { state: "busy" } | { state: "failed"; error: string };

interface ProjectEntry {
  list?: ProjectPulls;
  /** Why the last read failed; the list it had stays. */
  error?: string;
  loading: boolean;
  readAt: number;
  /** By pull request number. */
  checkouts: Record<number, PullCheckout>;
}

interface PullsStore {
  projects: Record<string, ProjectEntry>;
  /** `fresh` asks GitHub again however recent the list is. */
  load: (project: string, root: string, fresh?: boolean) => Promise<void>;
  checkOut: (project: string, pull: ProjectPull) => Promise<void>;
}

const EMPTY: ProjectEntry = { loading: false, readAt: 0, checkouts: {} };

function readError(project: string, err: unknown): string {
  const text = String(err);
  return isPeerName(project) && text.includes("project_pull_requests") && /not found/i.test(text)
    ? `Update lpm on ${MACHINE.otherMachine} to see this project's pull requests.`
    : text;
}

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

    load: async (project, root, fresh = false) => {
      if (entry(project).loading) return;
      patch(project, { loading: true });
      try {
        const list = await ProjectPullRequests(project, root, fresh);
        patch(project, { list, error: undefined, loading: false, readAt: Date.now() });
      } catch (err) {
        patch(project, { error: readError(project, err), loading: false });
      }
    },

    checkOut: async (project, pull) => {
      if (entry(project).checkouts[pull.number]?.state === "busy") return;
      setCheckout(project, pull.number, { state: "busy" });
      let copy = "";
      let error = "";
      await useAppStore.getState().bulkDuplicate(project, 1, {
        mode: "worktree",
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
      setCheckout(project, pull.number, copy ? undefined : { state: "failed", error });
      const { list } = entry(project);
      if (!copy || !list) return;
      const pulls = list.pulls.map((p) => (p.number === pull.number ? { ...p, checkedOutIn: copy } : p));
      patch(project, { list: { ...list, pulls } });
    },
  };
});

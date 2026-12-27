import { create } from "zustand";
import { CancelClone } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { errorText } from "../errorText";
import { toast } from "../notifications/toast";
import { prefixName } from "../peer/markers";
import { detectionNotice } from "../store/adoptProject";
import { useAppStore } from "../store/app";
import { useCloneOffer } from "./cloneOffer";
import { CLONE_PROGRESS_EVENT, applyCloneProgress, type CloneProgress, type CloneProgressEvent } from "./cloneProgress";
import { clonedProjectName, performClone, type CloneRequest } from "./performClone";

export interface CloneRun {
  id: string;
  request: CloneRequest;
  progress: CloneProgress | null;
  cancelling: boolean;
}

export interface FailedClone {
  request: CloneRequest;
  error: string;
}

interface CloneRunsState {
  // Clones git is still working on, oldest first: a sidebar row each.
  runs: CloneRun[];
  // What the clone dialog comes back with, taken once when it opens.
  failed: FailedClone | null;
  start: (request: CloneRequest) => Promise<void>;
  cancel: (id: string) => Promise<void>;
  takeFailed: () => FailedClone | null;
}

function openCloned(request: CloneRequest) {
  useAppStore.setState({ selected: clonedProjectName(request), view: "projects" });
}

// The window may have moved on to other work since, so the project isn't opened
// over it: the toast offers to.
async function cloned(request: CloneRequest, services: string[]) {
  await useAppStore.getState().refreshProjects();
  useCloneOffer.getState().dismiss(request.url);
  const where = request.target ? ` on ${request.target.alias}` : "";
  const title = `Cloned ${request.name}${where}`;
  const description = detectionNotice(services) ?? undefined;
  const { selected, view } = useAppStore.getState();
  if (selected === null && view === "projects") {
    openCloned(request);
    toast.success(title, { description });
    return;
  }
  toast.success(title, { description, action: { label: "Open", onClick: () => openCloned(request) } });
}

export const useCloneRuns = create<CloneRunsState>((set, get) => {
  const patch = (id: string, change: (run: CloneRun) => CloneRun) =>
    set((s) => ({ runs: s.runs.map((run) => (run.id === id ? change(run) : run)) }));

  const reopen = (failed: FailedClone) => {
    set({ failed });
    useAppStore.setState({ cloneModalOpen: true, addProjectTarget: failed.request.target });
  };

  return {
    runs: [],
    failed: null,

    start: async (request) => {
      const id = crypto.randomUUID();
      const off = EventsOn(CLONE_PROGRESS_EVENT, (payload: unknown) => {
        const e = payload as CloneProgressEvent | null;
        if (e?.id === id) patch(id, (run) => ({ ...run, progress: applyCloneProgress(run.progress, e) }));
      });
      set((s) => ({ runs: [...s.runs, { id, request, progress: null, cancelling: false }] }));
      try {
        await cloned(request, await performClone(request, id));
      } catch (err) {
        if (get().runs.some((run) => run.id === id && run.cancelling)) return;
        const failed = { request, error: errorText(err ?? "Clone failed") };
        if (!useAppStore.getState().cloneModalOpen) {
          reopen(failed);
          return;
        }
        toast.error(`Couldn't clone ${request.name}`, {
          description: failed.error,
          action: { label: "Edit and try again", onClick: () => reopen(failed) },
        });
      } finally {
        off();
        set((s) => ({ runs: s.runs.filter((run) => run.id !== id) }));
      }
    },

    // A clone on a paired computer is stopped there, routed by the marked id.
    cancel: async (id) => {
      const run = get().runs.find((r) => r.id === id);
      if (!run || run.cancelling) return;
      const { target, name } = run.request;
      patch(id, (r) => ({ ...r, cancelling: true }));
      try {
        await CancelClone(target ? prefixName(target.slug, id) : id);
      } catch (err) {
        patch(id, (r) => ({ ...r, cancelling: false }));
        toast.error(`Couldn't stop cloning ${name}${target ? ` on ${target.alias}` : ""}`, { description: errorText(err ?? "Clone failed") });
      }
    },

    takeFailed: () => {
      const { failed } = get();
      if (failed) set({ failed: null });
      return failed;
    },
  };
});

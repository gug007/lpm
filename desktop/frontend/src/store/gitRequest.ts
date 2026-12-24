import { create } from "zustand";
import type { GitModalTarget } from "../components/ProjectGitModals";

// Asks the sidebar to open one of its Git dialogs for a project, as the row's
// menu does: from the palette or a toast, which have no dialog of their own.
interface GitRequestState {
  request: (GitModalTarget & { seq: number }) | null;
  ask: (target: GitModalTarget) => void;
  take: () => GitModalTarget | null;
}

let seq = 0;

export const useGitRequest = create<GitRequestState>((set, get) => ({
  request: null,
  ask: (target) => set({ request: { ...target, seq: ++seq } }),
  take: () => {
    const request = get().request;
    if (!request) return null;
    set({ request: null });
    return { name: request.name, path: request.path, kind: request.kind };
  },
}));

import { create } from "zustand";
import { GLOBAL_TERMINALS_KEY } from "../terminals";
import { useAppStore } from "./app";

// Asks a project's terminal view to bring up its Memory tab on one session. The
// view opens it and clears `open`.
interface MemoryOpenState {
  open: { project: string; session: string; seq: number } | null;
  request: (project: string, session: string) => void;
  clearOpen: () => void;
}

let seq = 0;

export const useMemoryOpen = create<MemoryOpenState>((set) => ({
  open: null,
  request: (project, session) => {
    seq += 1;
    set({ open: { project, session, seq } });
  },
  clearOpen: () => set({ open: null }),
}));

// Shows the session in its project's Memory tab, or in the Terminals page's for
// one that belongs to no project.
export function openMemorySession(project: string, session: string): void {
  useMemoryOpen.getState().request(project, session);
  const app = useAppStore.getState();
  if (project === GLOBAL_TERMINALS_KEY) app.setView("terminals");
  else app.openProjectDetailView(project, "terminal");
}

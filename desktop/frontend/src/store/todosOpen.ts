import { create } from "zustand";

// Asks a project's terminal view to bring up its To-dos tab: the one it has,
// else a new one in the focused pane. The view clears `open` once it has.
interface TodosOpenState {
  open: { project: string; seq: number } | null;
  request: (project: string) => void;
  clearOpen: () => void;
}

let seq = 0;

export const useTodosOpen = create<TodosOpenState>((set) => ({
  open: null,
  request: (project) => {
    seq += 1;
    set({ open: { project, seq } });
  },
  clearOpen: () => set({ open: null }),
}));

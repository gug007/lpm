import { create } from "zustand";
import type { DuplicateMode } from "../types";

// Asks the sidebar to open its Duplicate or New worktree dialog for a project,
// as its row menu does: from the palette, which has no dialog of its own.
interface DuplicateRequestState {
  request: { name: string; mode: DuplicateMode; seq: number } | null;
  ask: (name: string, mode: DuplicateMode) => void;
  take: () => { name: string; mode: DuplicateMode } | null;
}

let seq = 0;

export const useDuplicateRequest = create<DuplicateRequestState>((set, get) => ({
  request: null,
  ask: (name, mode) => set({ request: { name, mode, seq: ++seq } }),
  take: () => {
    const request = get().request;
    if (!request) return null;
    set({ request: null });
    return { name: request.name, mode: request.mode };
  },
}));

import { create } from "zustand";
import type { DuplicateDraft } from "../duplicateDraft";
import type { DuplicateMode } from "../types";

// Asks the sidebar to open its Duplicate or New worktree dialog for a project,
// as its row menu does: from the palette, which has no dialog of its own, or from
// the toast of a request that made nothing, with the dialog as it was.
export interface DuplicateRequest {
  name: string;
  mode: DuplicateMode;
  draft?: DuplicateDraft;
}

interface DuplicateRequestState {
  request: (DuplicateRequest & { seq: number }) | null;
  ask: (name: string, mode: DuplicateMode, draft?: DuplicateDraft) => void;
  take: () => DuplicateRequest | null;
}

let seq = 0;

export const useDuplicateRequest = create<DuplicateRequestState>((set, get) => ({
  request: null,
  ask: (name, mode, draft) => set({ request: { name, mode, draft, seq: ++seq } }),
  take: () => {
    const request = get().request;
    if (!request) return null;
    set({ request: null });
    return { name: request.name, mode: request.mode, draft: request.draft };
  },
}));

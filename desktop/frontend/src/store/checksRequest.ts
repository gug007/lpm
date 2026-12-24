import { create } from "zustand";

// Asks a project's footer to open its checks menu: from the toast after a push.
interface ChecksRequestState {
  request: { projectPath: string; at: number } | null;
  ask: (projectPath: string) => void;
  /** True once for the project asked about, while the ask is still recent. */
  take: (projectPath: string) => boolean;
}

// The footer may still be coming on screen; much later, a menu opening by
// itself would only surprise.
const ASK_MS = 5000;

export const useChecksRequest = create<ChecksRequestState>((set, get) => ({
  request: null,
  ask: (projectPath) => set({ request: { projectPath, at: Date.now() } }),
  take: (projectPath) => {
    const request = get().request;
    if (request?.projectPath !== projectPath) return false;
    set({ request: null });
    return Date.now() - request.at < ASK_MS;
  },
}));

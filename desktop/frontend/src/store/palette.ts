import { create } from "zustand";
import type { AgentSessionSummary } from "../agentSessions";
import type { PaletteScope } from "../palette/types";

// Whether the ⌘K palette is up, and what it asked a project to put on screen
// that the project's terminal view has to do itself: a service's output, or a
// conversation its chat search found. The project's view takes the request
// once it is the one on screen (components/palette/usePaletteRequests.ts).

export type PaletteRequest =
  | { kind: "service"; project: string; service: string; nonce: number }
  | { kind: "chat"; project: string; session: AgentSessionSummary; query: string; nonce: number };

type RequestBody =
  | { kind: "service"; project: string; service: string }
  | { kind: "chat"; project: string; session: AgentSessionSummary; query: string };

interface PaletteState {
  open: boolean;
  scope: PaletteScope;
  request: PaletteRequest | null;
  show: (scope?: PaletteScope) => void;
  hide: () => void;
  setScope: (scope: PaletteScope) => void;
  ask: (request: RequestBody) => void;
  takeRequest: (project: string) => PaletteRequest | null;
}

let nonce = 0;

export const usePalette = create<PaletteState>((set, get) => ({
  open: false,
  scope: "all",
  request: null,
  show: (scope = "all") => set({ open: true, scope }),
  hide: () => set({ open: false }),
  setScope: (scope) => set({ scope }),
  ask: (request) => set({ request: { ...request, nonce: ++nonce } as PaletteRequest }),
  takeRequest: (project) => {
    const request = get().request;
    if (!request || request.project !== project) return null;
    set({ request: null });
    return request;
  },
}));

import { create } from "zustand";
import type { AgentSessionSummary } from "../agentSessions";
import type { PaletteScope } from "../palette/types";
import type { FilesAsk } from "./filesFocus";

// Whether the ⌘K palette is up, and what it asked a project to put on screen
// that the project's own view has to do itself: a service's output, a new
// terminal, its past sessions, one of its files, or a conversation its chat
// search found. The project's view takes the request
// once it is the one on screen (components/palette/usePaletteRequests.ts).

type RequestBody =
  | { kind: "service"; project: string; service: string }
  | { kind: "terminal"; project: string }
  | { kind: "resume"; project: string }
  | { kind: "files"; project: string; ask: FilesAsk }
  | { kind: "chat"; project: string; session: AgentSessionSummary; query: string };

export type PaletteRequest = RequestBody & { nonce: number };

interface PaletteState {
  open: boolean;
  scope: PaletteScope;
  // What it opens with typed in.
  query: string;
  request: PaletteRequest | null;
  show: (scope?: PaletteScope, query?: string) => void;
  hide: () => void;
  setScope: (scope: PaletteScope) => void;
  ask: (request: RequestBody) => void;
  takeRequest: (project: string) => PaletteRequest | null;
}

let nonce = 0;

export const usePalette = create<PaletteState>((set, get) => ({
  open: false,
  scope: "all",
  query: "",
  request: null,
  show: (scope = "all", query = "") => set({ open: true, scope, query }),
  hide: () => set({ open: false }),
  setScope: (scope) => set({ scope }),
  ask: (request) => set({ request: { ...request, nonce: ++nonce } }),
  takeRequest: (project) => {
    const request = get().request;
    if (!request || request.project !== project) return null;
    set({ request: null });
    return request;
  },
}));

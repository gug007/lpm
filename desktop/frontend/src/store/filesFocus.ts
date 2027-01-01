import { create } from "zustand";

// ⌘P asks the focused pane's Files tab to put the cursor in its filter box,
// ⌘⇧F in its Search view, ⌘⇧E asks for the file tree and ⌘⇧R for every
// change, and the palette for a file or for the filter with words in it. The tab may not exist yet when the key is pressed, so the request is
// a per-pane item the FilesPane picks up on mount or on change, then clears.
export type FilesView = "files" | "changes";

export type FilesAsk =
  | { kind: FilesView | "search" }
  | { kind: "filter"; query?: string }
  | { kind: "open"; path: string; line: number; col: number };

export type FilesRequest = FilesAsk & { seq: number };

interface FilesFocusState {
  requests: Record<string, FilesRequest>;
  request: (paneId: string, ask: FilesAsk) => void;
  clear: (paneId: string) => void;
}

export const useFilesFocus = create<FilesFocusState>((set) => ({
  requests: {},
  request: (paneId, ask) =>
    set((s) => ({
      requests: { ...s.requests, [paneId]: { ...ask, seq: (s.requests[paneId]?.seq ?? 0) + 1 } },
    })),
  clear: (paneId) =>
    set((s) => {
      if (!(paneId in s.requests)) return s;
      const next = { ...s.requests };
      delete next[paneId];
      return { requests: next };
    }),
}));

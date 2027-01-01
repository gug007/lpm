import { create } from "zustand";

/** `conflict` when the file changed on disk under the edits, which are kept. */
export type SaveResult = "saved" | "conflict" | "failed";

// A Files tab's unsaved edits, by path under its root.
export interface TabEdits {
  root: string;
  dirty: ReadonlySet<string>;
  save: (path: string) => Promise<SaveResult>;
  // Brings the tab forward with the file in view.
  show: (path: string) => void;
}

// The tabs with unsaved edits, for what reads the disk beside them: the Commit
// window. Written by useTabEdits.
interface UnsavedEditsState {
  tabs: ReadonlyMap<string, TabEdits>;
  put: (tabId: string, edits: TabEdits | null) => void;
}

export const useUnsavedEdits = create<UnsavedEditsState>((set) => ({
  tabs: new Map(),
  put: (tabId, edits) =>
    set((s) => {
      if (!edits && !s.tabs.has(tabId)) return s;
      const tabs = new Map(s.tabs);
      if (edits) tabs.set(tabId, edits);
      else tabs.delete(tabId);
      return { tabs };
    }),
}));

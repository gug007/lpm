import { create } from "zustand";

export interface TabToRename {
  project: string;
  terminalId: string;
  name: string;
  /** Absent for a tab this window hasn't opened: its icon isn't known here. */
  emoji?: string;
}

interface TabRenameState {
  /** The tab whose Rename box is open from outside its strip. */
  tab: TabToRename | null;
  ask: (tab: TabToRename) => void;
  close: () => void;
}

export const useTabRename = create<TabRenameState>((set) => ({
  tab: null,
  ask: (tab) => set({ tab }),
  close: () => set({ tab: null }),
}));

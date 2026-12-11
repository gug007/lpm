import { create } from "zustand";
import type { StartItem } from "../types";

// A start that waits on things missing, shown above the project until it's
// started or dismissed. No items left means it's ready to start.
export interface HeldStart {
  profile: string;
  items: StartItem[];
}

interface StartCheckState {
  // The one project this window shows, in a project's own window.
  windowProject: string | null;
  held: Record<string, HeldStart>;
  hold: (project: string, start: HeldStart) => void;
  // What's missing now, for a start still waiting.
  update: (project: string, items: StartItem[]) => void;
  drop: (project: string) => void;
}

export const useStartCheck = create<StartCheckState>((set) => ({
  windowProject: null,
  held: {},
  hold: (project, start) => set((s) => ({ held: { ...s.held, [project]: start } })),
  update: (project, items) =>
    set((s) => {
      const now = s.held[project];
      if (!now || JSON.stringify(now.items) === JSON.stringify(items)) return s;
      return { held: { ...s.held, [project]: { ...now, items } } };
    }),
  drop: (project) =>
    set((s) => {
      if (!(project in s.held)) return s;
      const { [project]: _, ...held } = s.held;
      return { held };
    }),
}));

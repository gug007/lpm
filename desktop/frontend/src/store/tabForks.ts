import { create } from "zustand";
import { readLocalJson, writeLocalJson } from "../localJson";

// The number each project's forked tabs show (forkNumbers.ts), by terminal id.
// Only an open project publishes them, or the computer that holds it sends them,
// so the last ones known are kept for the sidebar as its tab names are
// (savedTabTitles.ts).

const STORAGE_KEY = "lpm.tabForks";

export type TabForks = Record<string, number>;

const isRecord = (v: unknown) => !!v && typeof v === "object" && !Array.isArray(v);

function same(a: TabForks, b: TabForks): boolean {
  const ids = Object.keys(a);
  return ids.length === Object.keys(b).length && ids.every((id) => a[id] === b[id]);
}

interface TabForksState {
  byProject: Record<string, TabForks>;
  setProjectForks: (project: string, forks: TabForks) => void;
}

export const useTabForks = create<TabForksState>((set, get) => ({
  byProject: readLocalJson(
    STORAGE_KEY,
    (v) => (isRecord(v) ? (v as Record<string, TabForks>) : undefined),
    {},
  ),
  setProjectForks: (project, forks) => {
    const { [project]: known = {}, ...rest } = get().byProject;
    if (same(known, forks)) return;
    const byProject = Object.keys(forks).length > 0 ? { ...rest, [project]: forks } : rest;
    writeLocalJson(STORAGE_KEY, byProject);
    set({ byProject });
  },
}));

import { create } from "zustand";
import { readLocalJson, writeLocalJson } from "../localJson";

// The tabs the user has looked at, most recent first, for Ctrl+Tab. A tab is
// remembered by its persisted key, not its pty id, which changes every launch,
// so the list outlives a restart. Its name and icon are kept too, for a project
// that isn't open yet and so can't say what its tabs look like.

const STORAGE_KEY = "lpm.tabHistory";
const CAP = 40;

/** How a tab reads in a list. */
export interface TabLook {
  label: string;
  emoji?: string;
  color?: string;
}

export interface TabVisit extends TabLook {
  project: string;
  key: string;
}

const sameLook = (a: TabLook, b: TabLook) => a.label === b.label && a.emoji === b.emoji && a.color === b.color;

function isVisit(v: unknown): v is TabVisit {
  const o = v as TabVisit;
  return !!o && typeof o.project === "string" && typeof o.key === "string" && typeof o.label === "string";
}

function load(): TabVisit[] {
  return readLocalJson(STORAGE_KEY, (v) => (Array.isArray(v) ? v.filter(isVisit).slice(0, CAP) : undefined), []);
}

function save(visits: TabVisit[]): void {
  writeLocalJson(STORAGE_KEY, visits);
}

interface TabHistoryState {
  visits: TabVisit[];
  visit: (visit: TabVisit) => void;
  // How a mounted project's tabs read now, by key.
  relabel: (project: string, looks: Record<string, TabLook>) => void;
}

export const useTabHistory = create<TabHistoryState>((set, get) => ({
  visits: load(),

  visit: (visit) => {
    const { visits } = get();
    const first = visits[0];
    if (first && first.project === visit.project && first.key === visit.key && sameLook(first, visit)) return;
    const next = [visit, ...visits.filter((v) => v.project !== visit.project || v.key !== visit.key)].slice(0, CAP);
    save(next);
    set({ visits: next });
  },

  relabel: (project, looks) => {
    const { visits } = get();
    let changed = false;
    const next = visits.map((v) => {
      const look = v.project === project ? looks[v.key] : undefined;
      if (!look?.label || sameLook(look, v)) return v;
      changed = true;
      return { ...v, ...look };
    });
    if (!changed) return;
    save(next);
    set({ visits: next });
  },
}));

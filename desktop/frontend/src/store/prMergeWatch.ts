import { create } from "zustand";
import type { PrMergeWatch } from "../types";

// The pull requests lpm is waiting to merge once their checks pass, by project
// root, as this computer or a connected one last said.
interface PrMergeWatchState {
  watches: Record<string, PrMergeWatch>;
  /** The last wait that ended in a merge, by project root. */
  merged: Record<string, PrMergeWatch>;
  /** The last wait that gave up, by project root, until the next one. */
  stopped: Record<string, PrMergeWatch>;
  apply: (watch: PrMergeWatch) => void;
  forget: (path: string) => void;
  dismiss: (path: string) => void;
}

function without(entries: Record<string, PrMergeWatch>, path: string): Record<string, PrMergeWatch> {
  if (!entries[path]) return entries;
  const rest = { ...entries };
  delete rest[path];
  return rest;
}

export const usePrMergeWatch = create<PrMergeWatchState>((set) => ({
  watches: {},
  merged: {},
  stopped: {},
  apply: (watch) =>
    set((s) => {
      const { path } = watch;
      const stopped =
        watch.state === "stopped" ? { ...s.stopped, [path]: watch } : without(s.stopped, path);
      if (watch.state === "waiting") return { watches: { ...s.watches, [path]: watch }, stopped };
      const merged = watch.state === "merged" ? { ...s.merged, [path]: watch } : s.merged;
      return { watches: without(s.watches, path), merged, stopped };
    }),
  forget: (path) => set((s) => (s.watches[path] ? { watches: without(s.watches, path) } : s)),
  dismiss: (path) => set((s) => (s.stopped[path] ? { stopped: without(s.stopped, path) } : s)),
}));

import { create } from "zustand";
import type { PrMergeWatch } from "../types";

// The pull requests lpm is waiting to merge once their checks pass, by project
// root, as this computer or a connected one last said.
interface PrMergeWatchState {
  watches: Record<string, PrMergeWatch>;
  /** The last wait that ended in a merge, by project root. */
  merged: Record<string, PrMergeWatch>;
  apply: (watch: PrMergeWatch) => void;
  forget: (path: string) => void;
}

export const usePrMergeWatch = create<PrMergeWatchState>((set) => ({
  watches: {},
  merged: {},
  apply: (watch) =>
    set((s) => {
      if (watch.state === "waiting") return { watches: { ...s.watches, [watch.path]: watch } };
      if (watch.state !== "merged" && !s.watches[watch.path]) return s;
      const merged = watch.state === "merged" ? { ...s.merged, [watch.path]: watch } : s.merged;
      const watches = { ...s.watches };
      delete watches[watch.path];
      return { watches, merged };
    }),
  forget: (path) =>
    set((s) => {
      if (!s.watches[path]) return s;
      const watches = { ...s.watches };
      delete watches[path];
      return { watches };
    }),
}));

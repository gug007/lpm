import { create } from "zustand";

// How many different errors each browser tab's page has had since it loaded, by
// tab id. The errors themselves stay in the app until their list is opened.
interface PageErrorCountState {
  counts: Record<string, number>;
  setCount: (id: string, count: number) => void;
}

export const usePageErrorCounts = create<PageErrorCountState>((set) => ({
  counts: {},
  setCount: (id, count) =>
    set((s) => {
      if ((s.counts[id] ?? 0) === count) return s;
      const { [id]: _gone, ...rest } = s.counts;
      return { counts: count > 0 ? { ...rest, [id]: count } : rest };
    }),
}));

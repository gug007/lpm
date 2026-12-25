import { create } from "zustand";

// History › Scheduled asked for from outside the input's own tools, by the
// notice about prompts that weren't sent: the terminal whose input is to show
// it, until that input does.
interface ScheduledHistoryStore {
  askedOf: string | null;
  ask: (historyKey: string) => void;
  taken: () => void;
}

export const useScheduledHistory = create<ScheduledHistoryStore>((set) => ({
  askedOf: null,
  ask: (historyKey) => set({ askedOf: historyKey }),
  taken: () => set({ askedOf: null }),
}));

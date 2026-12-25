import { create } from "zustand";
import { readOthers, sizeOfOther } from "../diskApi";
import type { DiskPlace } from "../diskItems";

// Measuring all of it reads much of the disk, so a list this young is shown again.
const FRESH_MS = 10 * 60_000;

export type Other = DiskPlace & {
  // Undefined until it's measured, null when it can't be.
  bytes?: number | null;
};

interface DiskOthersState {
  machine: string;
  // Null until it's known what there is.
  others: Other[] | null;
  failed: boolean;
  measure: (machine: string) => Promise<void>;
  stop: () => void;
  // A cleanup changed what they take.
  forget: () => void;
}

let runs = 0;
let startedAt = 0;

/** What else fills the disk, measured while someone looks at the list. */
export const useDiskOthers = create<DiskOthersState>((set, get) => ({
  machine: "",
  others: null,
  failed: false,

  measure: async (machine) => {
    const run = ++runs;
    const current = () => run === runs;
    const known = get().machine === machine && Date.now() - startedAt < FRESH_MS;
    if (!known || !get().others) {
      startedAt = Date.now();
      set({ machine, others: null, failed: false });
      const others = await readOthers(machine).catch(() => null);
      if (!current()) return;
      set({ others, failed: !others });
    }
    // One at a time: they are big, and share one disk.
    for (const { id, bytes } of get().others ?? []) {
      if (bytes !== undefined) continue;
      const size = await sizeOfOther(machine, id).catch(() => null);
      if (!current()) return;
      set((s) => ({ others: s.others && s.others.map((o) => (o.id === id ? { ...o, bytes: size } : o)) }));
    }
  },

  stop: () => {
    runs += 1;
  },

  forget: () => {
    runs += 1;
    set({ others: null });
  },
}));

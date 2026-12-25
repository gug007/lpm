import { create } from "zustand";

// Which project's copies the Free space panel shows: the original's name, which
// every copy names as its parent. Null while the panel is closed.
interface CopySpaceState {
  original: string | null;
  // The copy whose menu opened it, if one did.
  from: string | null;
  // The copies to free, by name. One that gets busy meanwhile is unticked for good.
  ticked: ReadonlySet<string>;
  open: (original: string, ticked: string[], from?: string) => void;
  tick: (names: string[], on: boolean) => void;
  close: () => void;
}

const NONE: ReadonlySet<string> = new Set();

export const useCopySpaceStore = create<CopySpaceState>((set) => ({
  original: null,
  from: null,
  ticked: NONE,
  open: (original, ticked, from) => set({ original, ticked: new Set(ticked), from: from ?? null }),
  tick: (names, on) =>
    set((s) => ({
      ticked: on ? new Set([...s.ticked, ...names]) : new Set([...s.ticked].filter((n) => !names.includes(n))),
    })),
  close: () => set({ original: null, from: null, ticked: NONE }),
}));

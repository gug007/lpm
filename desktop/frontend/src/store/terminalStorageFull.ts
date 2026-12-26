import { create } from "zustand";
import { storageFullListener } from "../storageFull";

// A program that keeps failing says it again and again: closing the bar must not
// bring it straight back.
const QUIET_MS = 30 * 60_000;
// The disk had room, so it was only words. Looked at again no sooner than this,
// however often an agent's screen repeats them.
const SETTLED_MS = 10_000;

const quietUntil = new Map<string, number>();

// The terminals, by id, and services, by their pane's session key, whose output
// says the disk is full. The bar under each looks whether it is.
interface TerminalStorageFullState {
  heard: Record<string, true>;
  hear: (id: string) => void;
  /** There is room after all. */
  settle: (id: string) => void;
  dismiss: (id: string) => void;
  forget: (id: string) => void;
}

export const useTerminalStorageFull = create<TerminalStorageFullState>((set) => {
  const forget = (id: string) =>
    set((s) => {
      if (!s.heard[id]) return s;
      const { [id]: _, ...heard } = s.heard;
      return { heard };
    });
  const quiet = (id: string, ms: number) => {
    const now = Date.now();
    for (const [other, until] of quietUntil) if (until <= now) quietUntil.delete(other);
    quietUntil.set(id, now + ms);
    forget(id);
  };
  return {
    heard: {},
    hear: (id) =>
      set((s) => (s.heard[id] || Date.now() < (quietUntil.get(id) ?? 0) ? s : { heard: { ...s.heard, [id]: true } })),
    settle: (id) => quiet(id, SETTLED_MS),
    dismiss: (id) => quiet(id, QUIET_MS),
    forget,
  };
});

/** Takes in the output of `id` as it comes. */
export function hearStorageFull(id: string): (output: string) => void {
  const says = storageFullListener();
  return (output) => {
    if (says(output)) useTerminalStorageFull.getState().hear(id);
  };
}

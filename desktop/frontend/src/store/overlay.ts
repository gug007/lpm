import { useEffect, type RefObject } from "react";
import { create } from "zustand";

type Box = RefObject<HTMLElement | null>;

// The popups open now. The pages laid over the app (browser tabs, mini apps)
// keep clear of them (see pageHoles.ts), or step aside while count > 0 where
// they can't. Popups register via useOverlay().
interface OverlayState {
  count: number;
  // Those that a click anywhere else closes, so a page takes no clicks.
  blocking: number;
  // Those drawn inside the app's own tree; the rest are found on <body>.
  inline: readonly Box[];
  push: (floating?: boolean) => void;
  pop: (floating?: boolean) => void;
  addInline: (box: Box) => void;
  removeInline: (box: Box) => void;
}

export const useOverlayStore = create<OverlayState>((set) => ({
  count: 0,
  blocking: 0,
  inline: [],
  push: (floating = false) =>
    set((s) => ({ count: s.count + 1, blocking: s.blocking + (floating ? 0 : 1) })),
  pop: (floating = false) =>
    set((s) => ({ count: Math.max(0, s.count - 1), blocking: Math.max(0, s.blocking - (floating ? 0 : 1)) })),
  addInline: (box) => set((s) => ({ inline: [...s.inline, box] })),
  removeInline: (box) => set((s) => ({ inline: s.inline.filter((b) => b !== box) })),
}));

interface OverlayOptions {
  // The popup, or the box it hangs from: needed for one that isn't portaled to
  // <body>, or a page would cover it.
  box?: Box;
  // It leaves the rest of the app usable while it's open, a page included.
  floating?: boolean;
}

export function useOverlay(active = true, { box, floating = false }: OverlayOptions = {}): void {
  useEffect(() => {
    if (!active) return;
    const { push, pop } = useOverlayStore.getState();
    push(floating);
    return () => pop(floating);
  }, [active, floating]);
  useInlineBox(box, active);
}

/** Keeps the pages clear of what floats in `box` (a toast, a card waiting for
 *  an answer) without counting as an open popup. */
export function useInlineBox(box: Box | undefined, active = true): void {
  useEffect(() => {
    if (!active || !box) return;
    const { addInline, removeInline } = useOverlayStore.getState();
    addInline(box);
    return () => removeInline(box);
  }, [active, box]);
}

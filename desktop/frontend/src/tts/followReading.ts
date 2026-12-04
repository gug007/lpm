import { create } from "zustand";
import { bringIntoView } from "../conversation/bringIntoView";
import { prefersReducedMotion } from "../hooks/usePrefersReducedMotion";

// Keeps the word being read in view until the reader scrolls the conversation
// themselves: then it stays where they put it, and the conversation offers the way
// back. Only a wheel, a touch, the scrollbar or a key counts — not the reader's own
// scrolling, nor the conversation growing.

/** A reading its reader scrolled away from, offered in the conversation that scrolls. */
type LostReading = { scroller: HTMLElement; back: () => void; dismiss: () => void };

export const useLostReading = create<{ lost: LostReading | null }>(() => ({ lost: null }));

// One reading at a time, so one follower.
let current: LostReading | null = null;

/** Follows the reading again from the word being heard; false when nothing's being read. */
export function backToReading(): boolean {
  current?.back();
  return current !== null;
}

const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);

const interactive = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.closest("input, textarea, select, button, a") !== null);

export function followReading(scroller: HTMLElement) {
  let following = true;
  let word: Range | null = null;
  const withdraw = () => useLostReading.setState((s) => (s.lost === offer ? { lost: null } : s));
  const offer: LostReading = {
    scroller,
    back: () => {
      following = true;
      withdraw();
      if (word) bringIntoView(scroller, word, !prefersReducedMotion());
    },
    dismiss: withdraw,
  };
  current = offer;
  const leave = () => {
    if (!following) return;
    following = false;
    useLostReading.setState({ lost: offer });
  };
  // A pinch arrives as a wheel with Control held; it zooms rather than scrolls.
  const onWheel = (e: WheelEvent) => {
    if (e.deltaY !== 0 && !e.ctrlKey) leave();
  };
  const onKey = (e: KeyboardEvent) => {
    if (SCROLL_KEYS.has(e.key) && !e.metaKey && !e.ctrlKey && !interactive(e.target)) leave();
  };
  const onPointer = (e: Event) => {
    if (e.target === scroller) leave();
  };
  scroller.addEventListener("wheel", onWheel, { passive: true });
  scroller.addEventListener("touchmove", leave, { passive: true });
  scroller.addEventListener("keydown", onKey);
  scroller.addEventListener("pointerdown", onPointer);
  return {
    to(at: Range) {
      word = at;
      if (following) bringIntoView(scroller, at, !prefersReducedMotion());
    },
    /** Follows again from a word the reader picked, which is already in view. */
    resume() {
      following = true;
      withdraw();
    },
    stop() {
      scroller.removeEventListener("wheel", onWheel);
      scroller.removeEventListener("touchmove", leave);
      scroller.removeEventListener("keydown", onKey);
      scroller.removeEventListener("pointerdown", onPointer);
      withdraw();
      if (current === offer) current = null;
    },
  };
}

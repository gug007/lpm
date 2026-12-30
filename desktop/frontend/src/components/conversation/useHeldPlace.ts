import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import type { Virtualizer } from "@tanstack/react-virtual";

// How long a held row is put back after each change to what's drawn.
const HOLD_MS = 300;
// A step the reader opened is held while what it shows loads.
export const OPENED_MS = 1000;
// Within this of the end the reader is at it, and it's the end that stays.
const END_SLACK = 40;
const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);

export interface HeldPlace {
  /**
   * The row `y` down the screen stays there through what the next moments
   * reshape. One the reader `opened` a step in stays even at the end.
   */
  hold(y?: number, opened?: boolean): void;
  /** Puts the held row back, after something changed. */
  keep(): void;
  /** The held row, and how far down the screen its top was. */
  held(): { row: string; top: number } | null;
  /**
   * Holds `row` with its top `top` down the screen, drawn yet or not. One no
   * longer tall enough to be on screen there, its steps folded since, comes to
   * the top instead.
   */
  put(row: string, top: number): void;
  /** Lets it go, for a move made on purpose. */
  letGo(): void;
}

// Find opening and shutting draws rows with their folds open or shut, above the
// reader and around them: the row they were reading stays as far down the
// conversation's view, until they or the list move it.
export function useHeldPlace(
  scroller: RefObject<HTMLDivElement | null>,
  list: RefObject<HTMLDivElement | null>,
  virtualizer: Virtualizer<HTMLDivElement, HTMLDivElement>,
): HeldPlace {
  const held = useRef<{ row: string; top: number; until: number; listed?: boolean } | null>(null);

  // How far off the row is by the list's own numbers, which its place was taken
  // from: against the page's, rounded another way, it would move a little each time.
  const offListed = ({ row: id, top }: { row: string; top: number }, row: HTMLElement, scrolled: number) => {
    const item = virtualizer.measurementsCache[Number(row.dataset.index)];
    if (item?.key !== id) return 0;
    const wanted = item.size <= -top ? virtualizer.options.scrollPaddingStart : top;
    return item.start - scrolled - wanted;
  };

  const keep = () => {
    const at = held.current;
    const el = scroller.current;
    if (!at || !el) return;
    if (performance.now() > at.until) {
      held.current = null;
      return;
    }
    const row = list.current?.querySelector<HTMLElement>(`:scope > [data-row="${CSS.escape(at.row)}"]`);
    if (!row) return;
    const by = at.listed
      ? offListed(at, row, el.scrollTop)
      : row.getBoundingClientRect().top - el.getBoundingClientRect().top - at.top;
    if (Math.abs(by) < 0.5) return;
    el.scrollTop += by;
    virtualizer.scrollOffset = el.scrollTop;
  };

  const hold = (y = 0, opened = false) => {
    const el = scroller.current;
    const rows = list.current;
    if (!el || !rows || (!opened && el.scrollHeight - el.scrollTop - el.clientHeight < END_SLACK)) return;
    const box = el.getBoundingClientRect();
    const until = performance.now() + (opened ? OPENED_MS : HOLD_MS);
    for (const row of rows.children) {
      const { top, bottom } = row.getBoundingClientRect();
      if (top - box.top > y || bottom - box.top <= y) continue;
      held.current = { row: (row as HTMLElement).dataset.row ?? "", top: top - box.top, until };
      return;
    }
  };

  const put = (row: string, top: number) => {
    held.current = { row, top, until: performance.now() + OPENED_MS, listed: true };
  };

  const letGo = () => {
    held.current = null;
  };

  const current = () => (held.current && performance.now() <= held.current.until ? held.current : null);

  useLayoutEffect(keep);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const moved = (e: Event) => {
      if (!(e instanceof KeyboardEvent) || SCROLL_KEYS.has(e.key)) held.current = null;
    };
    const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    for (const name of events) el.addEventListener(name, moved, { passive: true });
    return () => {
      for (const name of events) el.removeEventListener(name, moved);
    };
  }, [scroller]);

  return { hold, keep, held: current, put, letGo };
}

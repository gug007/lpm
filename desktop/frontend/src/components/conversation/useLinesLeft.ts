import { useLayoutEffect, useState, type RefObject } from "react";
import { linesLeft, type LinesLeft } from "./askLines";

/** How tall the bar that says it is: a line under it isn't in view. */
export const LINES_BAR_PX = 24;
// What a box may still scroll with its last line in view: its own padding.
const AT_END_PX = 10;

function read(box: HTMLElement): LinesLeft | null {
  if (box.scrollHeight - box.clientHeight - box.scrollTop <= AT_END_PX) return null;
  const left = linesLeft(box, box.getBoundingClientRect().bottom - LINES_BAR_PX);
  return left.below > 0 ? left : null;
}

/** How many lines of what scrolls in `box` are left below, null once its end is
 *  in view. `content` is what grows inside it. Read when either changes size and
 *  while it's scrolled, once a frame. */
export function useLinesLeft(
  box: RefObject<HTMLElement | null>,
  content: RefObject<HTMLElement | null>,
): LinesLeft | null {
  const [left, setLeft] = useState<LinesLeft | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !content.current) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const next = read(el);
      setLeft((prev) => (prev?.below === next?.below && prev?.total === next?.total ? prev : next));
    };
    const soon = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    const sizes = new ResizeObserver(soon);
    sizes.observe(el);
    sizes.observe(content.current);
    el.addEventListener("scroll", soon, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      el.removeEventListener("scroll", soon);
    };
  }, [box, content]);
  return left;
}

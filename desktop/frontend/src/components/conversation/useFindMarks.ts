import { useEffect, useState, type RefObject } from "react";
import type { ConversationFind } from "./useConversationFind";

/** How far down the scrollbar each mark goes, in pixels. */
export interface FindMarks {
  all: number[];
  current: number | null;
}

// Marks closer than this run into one.
const APART = 3;

// Where `ranges` are along the scrollbar of `scroller`, one mark for those that
// would run together.
export function findMarks(scroller: HTMLElement, ranges: Range[], at: number): FindMarks {
  const { top } = scroller.getBoundingClientRect();
  const share = scroller.clientHeight / scroller.scrollHeight;
  const down = (range: Range) =>
    Math.round((range.getBoundingClientRect().top - top + scroller.scrollTop) * share);
  const all: number[] = [];
  for (const range of ranges) {
    const y = down(range);
    if (all.length === 0 || y - all[all.length - 1] >= APART) all.push(y);
  }
  return { all, current: ranges[at] ? down(ranges[at]) : null };
}

// Measured once the matches are drawn, and again when what's shown gets taller
// or shorter; nothing is measured as the reader scrolls.
export function useFindMarks(scroller: RefObject<HTMLElement | null>, find: ConversationFind): FindMarks | null {
  const { matches, marked, query, searching, count, current } = find;
  const [marks, setMarks] = useState<FindMarks | null>(null);
  useEffect(() => {
    const el = scroller.current;
    if (!el || !searching) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setMarks(findMarks(el, matches.current, current - marked.current)));
    };
    measure();
    const resized = new ResizeObserver(measure);
    resized.observe(el);
    for (const child of el.children) resized.observe(child);
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
    };
  }, [scroller, matches, marked, query, searching, count, current]);
  return searching && count > 0 ? marks : null;
}

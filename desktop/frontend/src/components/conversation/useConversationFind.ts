import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { matchRanges, setFindHighlights } from "../../conversation/findHighlights";

export interface ConversationFind {
  open: boolean;
  query: string;
  count: number;
  /** The match shown, from 0; -1 with none. */
  current: number;
  show: () => void;
  close: () => void;
  search: (query: string) => void;
  step: (by: 1 | -1) => void;
}

// Keeps a match clear of the scroller's edges, a third of the way down.
function bringIntoView(scroller: HTMLElement, range: Range) {
  const match = range.getBoundingClientRect();
  const box = scroller.getBoundingClientRect();
  if (match.top >= box.top + 48 && match.bottom <= box.bottom - 48) return;
  scroller.scrollTop += match.top - box.top - box.height / 3;
}

const firstInView = (scroller: HTMLElement, ranges: Range[]) => {
  const top = scroller.getBoundingClientRect().top;
  const at = ranges.findIndex((range) => range.getBoundingClientRect().bottom >= top);
  return at === -1 ? ranges.length - 1 : at;
};

// Finding words in what the conversation shows: found again whenever `shown`
// changes, once it's drawn, the first match from where the reader is.
export function useConversationFind(scroller: RefObject<HTMLDivElement | null>, shown: unknown): ConversationFind {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState({ count: 0, current: -1 });
  const owner = useRef(Symbol("conversation-find"));
  const ranges = useRef<Range[]>([]);
  const current = useRef(-1);

  const findAll = useCallback(() => {
    // Found again with every new entry: unchanged, the view isn't drawn twice.
    const report = (count: number, at: number) =>
      setFound((was) => (was.count === count && was.current === at ? was : { count, current: at }));
    const el = scroller.current;
    const needle = open ? query.trim().toLowerCase() : "";
    if (!el || !needle) {
      if (ranges.current.length > 0) setFindHighlights(owner.current, [], null);
      ranges.current = [];
      current.current = -1;
      report(0, -1);
      return;
    }
    const matches = matchRanges(el, needle);
    const fresh = current.current < 0 || current.current >= matches.length;
    const at = matches.length === 0 ? -1 : fresh ? firstInView(el, matches) : current.current;
    ranges.current = matches;
    current.current = at;
    setFindHighlights(owner.current, matches, matches[at] ?? null);
    if (fresh && at >= 0) bringIntoView(el, matches[at]);
    report(matches.length, at);
  }, [scroller, open, query]);

  useLayoutEffect(() => findAll(), [findAll]);

  // New entries stream in while the agent works: they're searched after they
  // paint, at most once a frame.
  const foundIn = useRef(shown);
  useEffect(() => {
    if (foundIn.current === shown) return;
    foundIn.current = shown;
    if (!open || !query.trim()) return;
    const frame = requestAnimationFrame(findAll);
    return () => cancelAnimationFrame(frame);
  }, [shown, open, query, findAll]);

  useEffect(() => {
    const mine = owner.current;
    return () => setFindHighlights(mine, [], null);
  }, []);

  const step = useCallback(
    (by: 1 | -1) => {
      const n = ranges.current.length;
      const el = scroller.current;
      if (n === 0 || !el) return;
      const at = (current.current + by + n) % n;
      current.current = at;
      setFindHighlights(owner.current, ranges.current, ranges.current[at]);
      bringIntoView(el, ranges.current[at]);
      setFound({ count: n, current: at });
    },
    [scroller],
  );

  return {
    open,
    query,
    count: found.count,
    current: found.current,
    show: useCallback(() => setOpen(true), []),
    close: useCallback(() => {
      setOpen(false);
      scroller.current?.focus({ preventScroll: true });
    }, [scroller]),
    search: useCallback((next: string) => {
      current.current = -1;
      setQuery(next);
    }, []),
    step,
  };
}

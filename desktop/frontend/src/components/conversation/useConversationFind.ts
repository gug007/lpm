import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { bringIntoView } from "../../conversation/bringIntoView";
import { setFindHighlights } from "../../conversation/findHighlights";
import { findNeedle, matchRanges } from "../../conversation/findMatches";

export interface FindPlace {
  /** The row `y` down the screen stays there through what find reshapes. */
  hold(y?: number): void;
  letGo(): void;
  /** The reader was taken to a match. */
  moved(): void;
}

export interface ConversationFind {
  open: boolean;
  query: string;
  /** Open with words to look for. */
  searching: boolean;
  count: number;
  /** The match shown, from 0; -1 with none. */
  current: number;
  /** Where each match is, as last found. */
  matches: RefObject<Range[]>;
  show: () => void;
  close: () => void;
  search: (query: string) => void;
  step: (by: 1 | -1) => void;
  /** The match to be on once it's drawn: the first in that entry, the "latest" of
   *  all, or the one "above" the match shown, which is only now loaded over it. */
  aim: (at: FindAim) => void;
}

type FindAim = { entry: string } | "above" | "latest";

const sameStart = (a: Range, b: Range) => a.startContainer === b.startContainer && a.startOffset === b.startOffset;

// Where the aim leads among `ranges`, the match shown now at `shown` in them;
// -1 while it isn't drawn.
function aimed(aim: FindAim, el: HTMLElement, ranges: Range[], shown: number): number {
  if (aim === "latest") return ranges.length - 1;
  if (aim === "above") return shown - 1;
  const entry = el.querySelector(`[data-entry="${CSS.escape(aim.entry)}"]`);
  return entry ? ranges.findIndex((range) => entry.contains(range.startContainer)) : -1;
}

// The first match not above the top edge. Matches run down the page in order,
// so it's found by halves rather than measuring each one.
function firstInView(scroller: HTMLElement, ranges: Range[]) {
  const top = scroller.getBoundingClientRect().top;
  let low = 0;
  let high = ranges.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (ranges[mid].getBoundingClientRect().bottom >= top) high = mid;
    else low = mid + 1;
  }
  return Math.min(low, ranges.length - 1);
}

// Finding words in what the conversation shows: found again whenever `shown`
// changes, once it's drawn, the first match from where the reader is.
// `place` keeps the reader's row where it is as find opening and shutting
// reshapes the conversation: the match they're on when it shuts. Going to a
// match lets it go.
export function useConversationFind(
  scroller: RefObject<HTMLDivElement | null>,
  shown: unknown,
  place: FindPlace,
): ConversationFind {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState({ count: 0, current: -1 });
  const owner = useRef(Symbol("conversation-find"));
  const ranges = useRef<Range[]>([]);
  const current = useRef(-1);
  const target = useRef<FindAim | null>(null);
  const searching = open && query.trim() !== "";

  const findAll = useCallback(() => {
    // Found again with every new entry: unchanged, the view isn't drawn twice.
    const report = (count: number, at: number) =>
      setFound((was) => (was.count === count && was.current === at ? was : { count, current: at }));
    const el = scroller.current;
    const needle = searching ? findNeedle(query) : "";
    if (!el || !needle) {
      if (ranges.current.length > 0) setFindHighlights(owner.current, [], null);
      ranges.current = [];
      current.current = -1;
      report(0, -1);
      return;
    }
    const matches = matchRanges(el, needle);
    // Entries loaded above put matches before the one shown: it's told by where
    // it is, and by its number only when its row was drawn anew.
    const was = ranges.current[current.current];
    const still = was ? matches.findIndex((range) => sameStart(range, was)) : -1;
    const shownAt = still >= 0 ? still : current.current;
    const led = target.current ? aimed(target.current, el, matches, still) : -1;
    if (led >= 0) target.current = null;
    const fresh = led >= 0 || shownAt < 0 || shownAt >= matches.length;
    const at = matches.length === 0 ? -1 : led >= 0 ? led : fresh ? firstInView(el, matches) : shownAt;
    ranges.current = matches;
    current.current = at;
    setFindHighlights(owner.current, matches, matches[at] ?? null);
    if (fresh && at >= 0) {
      place.letGo();
      if (bringIntoView(el, matches[at])) place.moved();
    }
    report(matches.length, at);
  }, [scroller, searching, query, place]);

  useLayoutEffect(() => findAll(), [findAll]);

  // New entries stream in while the agent works: they're searched after they
  // paint, at most once a frame.
  const foundIn = useRef(shown);
  useEffect(() => {
    if (foundIn.current === shown) return;
    foundIn.current = shown;
    if (!searching) return;
    const frame = requestAnimationFrame(findAll);
    return () => cancelAnimationFrame(frame);
  }, [shown, searching, findAll]);

  useEffect(() => {
    const mine = owner.current;
    return () => setFindHighlights(mine, [], null);
  }, []);

  const step = useCallback(
    (by: 1 | -1) => {
      const n = ranges.current.length;
      const el = scroller.current;
      if (n === 0 || !el) return;
      target.current = null;
      const at = (current.current + by + n) % n;
      current.current = at;
      setFindHighlights(owner.current, ranges.current, ranges.current[at]);
      place.letGo();
      if (bringIntoView(el, ranges.current[at])) place.moved();
      setFound({ count: n, current: at });
    },
    [scroller, place],
  );

  return {
    open,
    query,
    searching,
    count: found.count,
    current: found.current,
    matches: ranges,
    show: useCallback(() => {
      place.hold();
      setOpen(true);
    }, [place]),
    close: useCallback(() => {
      const el = scroller.current;
      const match = ranges.current[current.current]?.getBoundingClientRect();
      const box = el?.getBoundingClientRect();
      place.hold(match && box && match.bottom > box.top && match.top < box.bottom ? match.top - box.top : undefined);
      setOpen(false);
      el?.focus({ preventScroll: true });
    }, [scroller, place]),
    search: useCallback((next: string) => {
      place.hold();
      current.current = -1;
      target.current = null;
      setQuery(next);
    }, [place]),
    step,
    aim: useCallback((at: FindAim) => {
      target.current = at;
    }, []),
  };
}

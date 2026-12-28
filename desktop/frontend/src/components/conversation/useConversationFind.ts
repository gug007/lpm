import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { bringIntoView } from "../../conversation/bringIntoView";
import { setFindHighlights } from "../../conversation/findHighlights";
import { findMatches, findNeedle, type FoundMatches } from "../../conversation/findMatches";
import { FindStart } from "../../conversation/findStart";

// How many matches are marked on the page, those around the one shown.
const MARKED = 1000;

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
  /** Where each match is, as last found: of a great many, those around the one
   *  shown, the first of them being number `marked`, from 0. */
  matches: RefObject<Range[]>;
  marked: RefObject<number>;
  show: () => void;
  close: () => void;
  search: (query: string) => void;
  step: (by: 1 | -1) => void;
  /** The match to be on once it's drawn: the first in that entry, the "latest" of
   *  all, or the one "above" the match shown, which is only now loaded over it. */
  aim: (at: FindAim) => void;
  /** More of what's shown was read in, which find hasn't looked through. */
  again: () => void;
}

type FindAim = { entry: string } | { match: number } | "above" | "latest";

// Where the aim leads among what was `found`, the match shown now at `shown` in
// them; -1 while it isn't drawn. An entry's own words, not those of one drawn in it.
function aimed(aim: FindAim, el: HTMLElement, found: FoundMatches, shown: number): number {
  if (aim === "latest") return found.count - 1;
  if (aim === "above") return shown - 1;
  if ("match" in aim) return Math.min(aim.match, found.count - 1);
  const entry = el.querySelector(`[data-entry="${CSS.escape(aim.entry)}"]`);
  if (!entry) return -1;
  return found.startingIn((node) => entry.contains(node) && node.parentElement?.closest("[data-entry]") === entry);
}

// The first match not above `y`. Matches run down the page in order, so it's
// found by halves rather than measuring each one.
function firstFrom(y: number, found: FoundMatches) {
  let low = 0;
  let high = found.count;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (found.range(mid).getBoundingClientRect().bottom >= y) high = mid;
    else low = mid + 1;
  }
  return Math.min(low, found.count - 1);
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
  // A new one each time it's asked for, as the same words can be wanted at another entry.
  const [sought, setSought] = useState({ query: "" });
  const { query } = sought;
  const [found, setFound] = useState({ count: 0, current: -1 });
  const owner = useRef(Symbol("conversation-find"));
  const ranges = useRef<Range[]>([]);
  const marked = useRef(0);
  const current = useRef(-1);
  const [start] = useState(() => new FindStart());
  const target = useRef<FindAim | null>(null);
  const searching = open && query.trim() !== "";
  // The folds open in the drawing after the one find begins in: until then what
  // they hold can't be found.
  const [unfolded, setUnfolded] = useState(false);
  useLayoutEffect(() => setUnfolded(searching), [searching]);

  const findAll = useCallback(() => {
    // Found again with every new entry: unchanged, the view isn't drawn twice.
    const report = (count: number, at: number) =>
      setFound((was) => (was.count === count && was.current === at ? was : { count, current: at }));
    const el = scroller.current;
    const needle = searching && unfolded ? findNeedle(sought.query) : "";
    if (!el || !needle) {
      if (ranges.current.length > 0) setFindHighlights(owner.current, [], null);
      ranges.current = [];
      current.current = -1;
      start.forget();
      report(0, -1);
      return;
    }
    const all = findMatches(el, needle);
    // Entries loaded above put matches before the one shown: it's told by where
    // it is, and by its number only when its row was drawn anew.
    const was = ranges.current[current.current - marked.current];
    const still = was ? all.startingIn((node) => node === was.startContainer, was.startOffset) : -1;
    const shownAt = still >= 0 ? still : current.current;
    const led = target.current ? aimed(target.current, el, all, still) : -1;
    if (led >= 0) target.current = null;
    const fresh = led >= 0 || shownAt < 0 || shownAt >= all.count;
    if (led >= 0) start.forget();
    const at = all.count === 0 ? -1 : led >= 0 ? led : fresh ? firstFrom(start.y(el), all) : shownAt;
    marked.current = Math.max(0, Math.min(at - MARKED / 2, all.count - MARKED));
    ranges.current = all.ranges(marked.current, marked.current + MARKED);
    current.current = at;
    const match = ranges.current[at - marked.current];
    setFindHighlights(owner.current, ranges.current, match ?? null);
    if (fresh && match) {
      place.letGo();
      if (bringIntoView(el, match)) place.moved();
      start.leave(match, el);
    }
    report(all.count, at);
  }, [scroller, searching, unfolded, sought, place, start]);

  const latest = useRef(findAll);
  useLayoutEffect(() => {
    latest.current = findAll;
    findAll();
  }, [findAll]);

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

  const reread = useRef(0);
  const again = useCallback(() => {
    cancelAnimationFrame(reread.current);
    reread.current = requestAnimationFrame(() => latest.current());
  }, []);

  useEffect(() => {
    const mine = owner.current;
    return () => {
      cancelAnimationFrame(reread.current);
      setFindHighlights(mine, [], null);
    };
  }, []);

  const step = useCallback(
    (by: 1 | -1) => {
      const n = found.count;
      const el = scroller.current;
      if (n === 0 || !el) return;
      start.forget();
      const at = (current.current + by + n) % n;
      const match = ranges.current[at - marked.current];
      if (!match) {
        target.current = { match: at };
        findAll();
        return;
      }
      target.current = null;
      current.current = at;
      setFindHighlights(owner.current, ranges.current, match);
      place.letGo();
      if (bringIntoView(el, match)) place.moved();
      setFound({ count: n, current: at });
    },
    [scroller, place, start, found.count, findAll],
  );

  return {
    open,
    query,
    searching,
    count: found.count,
    current: found.current,
    matches: ranges,
    marked,
    show: useCallback(() => {
      place.hold();
      setOpen(true);
    }, [place]),
    close: useCallback(() => {
      const el = scroller.current;
      const match = ranges.current[current.current - marked.current]?.getBoundingClientRect();
      const box = el?.getBoundingClientRect();
      place.hold(match && box && match.bottom > box.top && match.top < box.bottom ? match.top - box.top : undefined);
      setOpen(false);
      el?.focus({ preventScroll: true });
    }, [scroller, place]),
    search: useCallback((next: string) => {
      place.hold();
      if (scroller.current) start.typed(scroller.current);
      current.current = -1;
      target.current = null;
      setSought({ query: next });
    }, [scroller, place, start]),
    step,
    aim: useCallback((at: FindAim) => {
      target.current = at;
    }, []),
    again,
  };
}

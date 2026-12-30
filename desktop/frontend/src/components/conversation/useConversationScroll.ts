import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { toOpened } from "../../conversation/openedInView";
import { markSeen } from "../../conversation/seen";
import type { ConversationItem } from "../../conversation/types";
import type { ConversationRowsPlace } from "./ConversationRows";
import { OPENED_MS } from "./useHeldPlace";

// Within this of the bottom counts as reading the newest entry.
const END_SLACK = 40;
// Reading it this long marks it read.
const SEEN_AFTER_MS = 600;
// Frames given to the newest reply to be drawn.
const LAND_FRAMES = 30;
// What opens or shuts a step in place, as against a menu.
const FOLD = "[data-rows] button[aria-expanded]:not([aria-haspopup])";

export interface ConversationScroll {
  atEnd: boolean;
  /** Entries that came in since the reader scrolled up. */
  newCount: number;
  /** The newest entry when the reader scrolled up; null at the end. */
  leftAt: string | null;
  onScroll: () => void;
  jumpToEnd: () => void;
  /** Goes to the newest reply: its first line when it's too tall to see whole, else the end. */
  toNewest: () => void;
  /** Goes there unless the reader has scrolled away from it. */
  keepToEnd: () => void;
  /** A prompt just sent lands without taking the reader to the end. False when
   *  they're at it, with no place to keep. */
  stay: () => boolean;
  /** After the reader is brought to something above the end. */
  leaveEnd: () => void;
  /** After the rows got taller or shorter, so the end stays in view. */
  onRowsResize: () => void;
}

// How the list moves as lpm Link's does: it follows the newest entry while the
// reader is at it and keeps still while the reader is scrolled up. A reply that
// ends a turn and is too tall to see whole stops at its first line. Where it
// opens, the rows decide. `counts` tells the entries the chat shows from the rest.
export function useConversationScroll(
  scroller: RefObject<HTMLDivElement | null>,
  seenKey: string,
  items: ConversationItem[],
  loaded: boolean,
  follow: unknown,
  live: boolean,
  onScreen: boolean,
  zoom: number,
  place: RefObject<ConversationRowsPlace | null>,
  counts: (item: ConversationItem) => boolean = () => true,
  since: string | null = null,
): ConversationScroll {
  const [atEnd, setAtEnd] = useState(true);
  const [leftAt, setLeftAt] = useState<string | null>(since);
  const following = useRef(since === null);
  // The reply whose first line the list stopped at, for a reader who was at the
  // end, and how far down the screen it was put.
  const stopped = useRef<{ reply: string; top: number } | null>(null);
  const lastTop = useRef(0);
  const placed = useRef(false);
  const last = items[items.length - 1];
  const lastId = last?.id;
  const firstId = items[0]?.id;
  const lastPrompt = items.findLast((item) => item.kind === "prompt")?.id;

  const toEnd = useCallback(() => place.current?.toEnd(), [place]);
  const downScreen = useCallback(
    (id: string) => (place.current?.startOfEntry(id) ?? Infinity) - (scroller.current?.scrollTop ?? 0),
    [scroller, place],
  );
  const wasAtEnd = useCallback(() => {
    const at = stopped.current;
    return following.current || (at !== null && Math.abs(downScreen(at.reply) - at.top) < END_SLACK);
  }, [downScreen]);

  const shownFirst = useRef(firstId);
  const shownPrompt = useRef(lastPrompt);
  // What the last turn that's over ended on.
  const ended = useRef(lastId);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !loaded || placed.current) return;
    placed.current = true;
    // The prompts it opens on weren't just sent.
    shownPrompt.current = lastPrompt;
    ended.current = lastId;
    following.current = el.scrollHeight - el.scrollTop - el.clientHeight < END_SLACK;
    if (since !== null) setAtEnd(following.current);
  }, [scroller, loaded, lastPrompt, lastId, since]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    // Earlier entries went in on top: the list keeps what's on screen in place.
    const grewOnTop =
      firstId !== shownFirst.current && items.findIndex((item) => item.id === shownFirst.current) > 0;
    shownFirst.current = firstId;
    const prompted = lastPrompt !== shownPrompt.current;
    shownPrompt.current = lastPrompt;
    if (grewOnTop) return;
    // The next turn is followed from its prompt on, by a reader the last reply
    // stopped too. One who has scrolled away is left there: sending took them to
    // the end, and they've left it since, or the prompt wasn't theirs.
    if (prompted && placed.current && wasAtEnd()) following.current = true;
    if (placed.current && following.current) toEnd();
  }, [scroller, items, follow, firstId, lastPrompt, toEnd, wasAtEnd]);

  const reply = last?.kind === "text" ? last.id : undefined;
  // Whether the reply was there to stop at, drawn.
  const stopAtReply = useCallback(() => {
    const el = scroller.current;
    if (!el || !reply || !following.current || !place.current?.toEntry(reply)) return false;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 1) {
      toEnd();
      return true;
    }
    following.current = false;
    stopped.current = { reply, top: downScreen(reply) };
    lastTop.current = el.scrollTop;
    setAtEnd(false);
    setLeftAt(reply);
    return true;
  }, [scroller, place, reply, toEnd, downScreen]);
  useLayoutEffect(() => {
    if (live || !placed.current || ended.current === lastId) return;
    ended.current = lastId;
    stopAtReply();
  }, [live, lastId, stopAtReply]);

  // The end stays in view while the reader is at it, when the pane gets shorter
  // (a taller composer, a smaller window) and when what's above or below the
  // rows grows. It's put back before the paint. The rows' own box is left to
  // `onRowsResize`: the list sizes it from inside its own observer, where a
  // second one would only hear of it a frame late.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const sizes = new ResizeObserver(() => {
      if (placed.current && following.current) toEnd();
    });
    const watch = () => {
      sizes.disconnect();
      sizes.observe(el);
      for (const child of el.children) if (!(child as HTMLElement).dataset.rows) sizes.observe(child);
    };
    const swapped = new MutationObserver(watch);
    swapped.observe(el, { childList: true });
    watch();
    return () => {
      swapped.disconnect();
      sizes.disconnect();
    };
  }, [scroller, toEnd]);

  // A new zoom keeps the reader where they were: at the end, or the same share
  // of the way down.
  const shownZoom = useRef(zoom);
  useLayoutEffect(() => {
    const el = scroller.current;
    const was = shownZoom.current;
    shownZoom.current = zoom;
    if (!el || was === zoom || !placed.current) return;
    if (following.current) toEnd();
    else place.current?.toOffset(el.scrollTop * (zoom / was));
  }, [scroller, zoom, toEnd, place]);

  useEffect(() => {
    if (!seenKey || !onScreen || !loaded || !atEnd || !lastId) return;
    const timer = setTimeout(() => markSeen(seenKey, lastId), SEEN_AFTER_MS);
    return () => clearTimeout(timer);
  }, [onScreen, loaded, atEnd, lastId, seenKey]);

  const onScroll = useCallback(() => {
    const el = scroller.current;
    // Out of sight there's no place to read: the reader is still where they were.
    if (!el || el.clientHeight === 0) return;
    const top = el.scrollTop;
    // Only the reader going up leaves the end: the pane getting shorter or an
    // entry growing between putting it back and this event doesn't.
    if (el.scrollHeight - top - el.clientHeight < END_SLACK) following.current = true;
    else if (top < lastTop.current) following.current = false;
    lastTop.current = top;
    const end = following.current;
    if (end) stopped.current = null;
    setAtEnd(end);
    setLeftAt((was) => (end ? null : (was ?? lastId ?? null)));
  }, [scroller, lastId]);

  const jumpToEnd = useCallback(() => {
    following.current = true;
    stopped.current = null;
    toEnd();
  }, [toEnd]);

  // From further up the reply isn't drawn until the end is.
  const toNewest = useCallback(() => {
    if (stopped.current && stopped.current.reply === reply && wasAtEnd()) return;
    jumpToEnd();
    if (live || !reply) return;
    let tries = LAND_FRAMES;
    const land = () => {
      if (following.current && !stopAtReply() && tries-- > 0) requestAnimationFrame(land);
    };
    requestAnimationFrame(land);
  }, [live, reply, wasAtEnd, jumpToEnd, stopAtReply]);

  const keepToEnd = useCallback(() => {
    if (wasAtEnd()) jumpToEnd();
  }, [wasAtEnd, jumpToEnd]);

  const stay = useCallback(() => {
    stopped.current = null;
    return !following.current;
  }, []);

  // Told at once: the list growing before the scroll is heard of would put the
  // reader back at the end.
  const leaveEnd = useCallback(() => {
    const el = scroller.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight >= END_SLACK) following.current = false;
  }, [scroller]);

  // A step the reader opens or shuts stays where they clicked it, at the end
  // too: it opens downward, and the end is let go once it's out of view. One that
  // names the list it opens (aria-controls) has it brought into view.
  const folded = useRef<{ by: Element | null; until: number; atEnd: boolean } | null>(null);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const clicked = (e: MouseEvent) => {
      const fold = e.target instanceof Element ? e.target.closest(FOLD) : null;
      if (!fold || !placed.current) return;
      folded.current = { by: fold, until: performance.now() + OPENED_MS, atEnd: following.current };
      place.current?.hold(fold.getBoundingClientRect().top - el.getBoundingClientRect().top, true);
    };
    el.addEventListener("click", clicked, true);
    return () => el.removeEventListener("click", clicked, true);
  }, [scroller, place]);

  // An entry that grows after it's drawn (a diff that loads, an answer still
  // being written) keeps the end in view.
  const onRowsResize = useCallback(() => {
    const el = scroller.current;
    if (!placed.current || !el) return;
    const fold = folded.current;
    if (fold && performance.now() < fold.until) {
      following.current = false;
      const list = document.getElementById(fold.by?.getAttribute("aria-controls") ?? "");
      if (list) {
        fold.by = null;
        const down = toOpened(el, list, zoom, fold.atEnd);
        if (down > 0) place.current?.toOffset(el.scrollTop + down);
      }
      onScroll();
    } else if (following.current) toEnd();
  }, [scroller, place, zoom, toEnd, onScroll]);

  const from = leftAt ? items.findIndex((item) => item.id === leftAt) : -1;
  const newCount = from === -1 ? 0 : items.slice(from + 1).filter(counts).length;
  return { atEnd, newCount, leftAt, onScroll, jumpToEnd, toNewest, keepToEnd, stay, leaveEnd, onRowsResize };
}

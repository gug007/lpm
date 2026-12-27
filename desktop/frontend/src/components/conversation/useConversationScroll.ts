import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { markSeen } from "../../conversation/seen";
import type { ConversationItem } from "../../conversation/types";
import type { ConversationRowsPlace } from "./ConversationRows";
import { OPENED_MS } from "./useHeldPlace";

// Within this of the bottom counts as reading the newest entry.
const END_SLACK = 40;
// Reading it this long marks it read.
const SEEN_AFTER_MS = 600;
// What opens or shuts a step in place, as against a menu.
const FOLD = "[data-rows] button[aria-expanded]:not([aria-haspopup])";

export interface ConversationScroll {
  atEnd: boolean;
  /** Entries that came in since the reader scrolled up. */
  newCount: number;
  onScroll: () => void;
  jumpToEnd: () => void;
  /** Prompts land without taking the reader to the end, until they go there.
   *  False when they're at it, with no place to keep. */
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
): ConversationScroll {
  const [atEnd, setAtEnd] = useState(true);
  const [leftAt, setLeftAt] = useState<string | null>(null);
  const following = useRef(true);
  const staying = useRef(false);
  const lastTop = useRef(0);
  const placed = useRef(false);
  const last = items[items.length - 1];
  const lastId = last?.id;
  const firstId = items[0]?.id;
  const lastPrompt = items.findLast((item) => item.kind === "prompt")?.id;

  const toEnd = useCallback(() => place.current?.toEnd(), [place]);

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
  }, [scroller, loaded, lastPrompt, lastId]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    // Earlier entries went in on top: the list keeps what's on screen in place.
    const grewOnTop =
      firstId !== shownFirst.current && items.findIndex((item) => item.id === shownFirst.current) > 0;
    shownFirst.current = firstId;
    if (grewOnTop) return;
    // A prompt just sent brings the reader back to the end, to watch it land,
    // unless they sent one to stay where they are.
    if (lastPrompt !== shownPrompt.current) {
      shownPrompt.current = lastPrompt;
      if (placed.current && !staying.current) following.current = true;
    }
    if (placed.current && following.current) toEnd();
  }, [scroller, items, follow, firstId, lastPrompt, toEnd]);

  const reply = last?.kind === "text" ? last.id : undefined;
  useLayoutEffect(() => {
    if (live || !placed.current || ended.current === lastId) return;
    ended.current = lastId;
    const el = scroller.current;
    if (!el || !reply || !following.current || !place.current?.toEntry(reply)) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 1) {
      toEnd();
      return;
    }
    following.current = false;
    lastTop.current = el.scrollTop;
    setAtEnd(false);
    setLeftAt(reply);
  }, [scroller, place, live, lastId, reply, toEnd]);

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
    if (!seenKey || !onScreen || !atEnd || !lastId) return;
    const timer = setTimeout(() => markSeen(seenKey, lastId), SEEN_AFTER_MS);
    return () => clearTimeout(timer);
  }, [onScreen, atEnd, lastId, seenKey]);

  const onScroll = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const top = el.scrollTop;
    // Only the reader going up leaves the end: the pane getting shorter or an
    // entry growing between putting it back and this event doesn't.
    if (el.scrollHeight - top - el.clientHeight < END_SLACK) following.current = true;
    else if (top < lastTop.current) following.current = false;
    lastTop.current = top;
    const end = following.current;
    if (end) staying.current = false;
    setAtEnd(end);
    setLeftAt((was) => (end ? null : (was ?? lastId ?? null)));
  }, [scroller, lastId]);

  const jumpToEnd = useCallback(() => {
    following.current = true;
    staying.current = false;
    toEnd();
  }, [toEnd]);

  const stay = useCallback(() => (staying.current = !following.current), []);

  // Told at once: the list growing before the scroll is heard of would put the
  // reader back at the end.
  const leaveEnd = useCallback(() => {
    const el = scroller.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight >= END_SLACK) following.current = false;
  }, [scroller]);

  // A step the reader opens or shuts stays where they clicked it, at the end
  // too: it opens downward, and the end is let go once it's out of view.
  const folded = useRef(0);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const clicked = (e: MouseEvent) => {
      const fold = e.target instanceof Element ? e.target.closest(FOLD) : null;
      if (!fold || !placed.current) return;
      folded.current = performance.now() + OPENED_MS;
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
    if (performance.now() < folded.current) {
      following.current = false;
      onScroll();
    } else if (following.current) toEnd();
  }, [scroller, toEnd, onScroll]);

  const from = leftAt ? items.findIndex((item) => item.id === leftAt) : -1;
  const newCount = from === -1 ? 0 : items.slice(from + 1).filter(counts).length;
  return { atEnd, newCount, onScroll, jumpToEnd, stay, leaveEnd, onRowsResize };
}

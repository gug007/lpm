import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { markSeen } from "../../conversation/seen";
import type { ConversationItem } from "../../conversation/types";
import type { ConversationRowsPlace } from "./ConversationRows";

// Within this of the bottom counts as reading the newest entry.
const END_SLACK = 40;
// Reading it this long marks it read.
const SEEN_AFTER_MS = 600;

export interface ConversationScroll {
  atEnd: boolean;
  /** Entries that came in since the reader scrolled up. */
  newCount: number;
  onScroll: () => void;
  jumpToEnd: () => void;
  /** After the rows got taller or shorter, so the end stays in view. */
  onRowsResize: () => void;
}

// How the list moves as lpm Link's does: it follows the newest entry while the
// reader is at it and keeps still while the reader is scrolled up. Where it
// opens, the rows decide.
export function useConversationScroll(
  scroller: RefObject<HTMLDivElement | null>,
  seenKey: string,
  items: ConversationItem[],
  loaded: boolean,
  follow: unknown,
  onScreen: boolean,
  zoom: number,
  place: RefObject<ConversationRowsPlace | null>,
): ConversationScroll {
  const [atEnd, setAtEnd] = useState(true);
  const [leftAt, setLeftAt] = useState<string | null>(null);
  const following = useRef(true);
  const lastTop = useRef(0);
  const placed = useRef(false);
  const lastId = items[items.length - 1]?.id;
  const firstId = items[0]?.id;
  const lastPrompt = items.findLast((item) => item.kind === "prompt")?.id;

  const toEnd = useCallback(() => place.current?.toEnd(), [place]);

  const shownFirst = useRef(firstId);
  const shownPrompt = useRef(lastPrompt);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !loaded || placed.current) return;
    placed.current = true;
    // The prompts it opens on weren't just sent.
    shownPrompt.current = lastPrompt;
    following.current = el.scrollHeight - el.scrollTop - el.clientHeight < END_SLACK;
  }, [scroller, loaded, lastPrompt]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    // Earlier entries went in on top: the list keeps what's on screen in place.
    const grewOnTop =
      firstId !== shownFirst.current && items.findIndex((item) => item.id === shownFirst.current) > 0;
    shownFirst.current = firstId;
    if (grewOnTop) return;
    // A prompt just sent brings the reader back to the end, to watch it land.
    if (lastPrompt !== shownPrompt.current) {
      shownPrompt.current = lastPrompt;
      if (placed.current) following.current = true;
    }
    if (placed.current && following.current) toEnd();
  }, [scroller, items, follow, firstId, lastPrompt, toEnd]);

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
    if (!onScreen || !atEnd || !lastId) return;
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
    setAtEnd(end);
    setLeftAt((was) => (end ? null : (was ?? lastId ?? null)));
  }, [scroller, lastId]);

  const jumpToEnd = useCallback(() => {
    following.current = true;
    toEnd();
  }, [toEnd]);

  // An entry that grows after it's drawn (a diff that loads, a step opened, an
  // answer still being written) keeps the end in view.
  const onRowsResize = useCallback(() => {
    if (placed.current && following.current) toEnd();
  }, [toEnd]);

  const from = leftAt ? items.findIndex((item) => item.id === leftAt) : -1;
  const newCount = from === -1 ? 0 : items.length - 1 - from;
  return { atEnd, newCount, onScroll, jumpToEnd, onRowsResize };
}

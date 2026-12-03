import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { markSeen } from "../../conversation/seen";
import type { ConversationItem } from "../../conversation/types";

// Within this of the bottom counts as reading the newest entry.
const END_SLACK = 40;
// Reading it this long marks it read.
const SEEN_AFTER_MS = 600;

// Where a row starts in the scroller. The rows' column carries the reader zoom,
// and engines disagree on how a zoomed element reports its offset, so the row is
// placed by its share of the column, both measured the same way.
function rowTop(el: HTMLElement, row: HTMLElement): number {
  const column = row.parentElement;
  if (!column || column.offsetHeight === 0) return row.offsetTop;
  return ((row.offsetTop - column.offsetTop) / column.offsetHeight) * el.scrollHeight;
}

export interface ConversationScroll {
  atEnd: boolean;
  /** Entries that came in since the reader scrolled up. */
  newCount: number;
  onScroll: () => void;
  jumpToEnd: () => void;
  /** Before earlier entries go in on top, so what's on screen stays put. */
  holdPlace: () => void;
}

// How the list moves as lpm Link's does: it follows the newest entry while the
// reader is at it, opens on the "New" divider when there is one, and keeps
// still while the reader is scrolled up.
export function useConversationScroll(
  scroller: RefObject<HTMLDivElement | null>,
  seenKey: string,
  items: ConversationItem[],
  loaded: boolean,
  openAt: string | undefined,
  follow: unknown,
  onScreen: boolean,
  zoom: number,
): ConversationScroll {
  const [atEnd, setAtEnd] = useState(true);
  const [leftAt, setLeftAt] = useState<string | null>(null);
  const following = useRef(true);
  const lastTop = useRef(0);
  const placed = useRef(false);
  const heightBefore = useRef<number | null>(null);
  const lastId = items[items.length - 1]?.id;
  const firstId = items[0]?.id;
  const lastPrompt = items.findLast((item) => item.kind === "prompt")?.id;

  const toEnd = useCallback(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [scroller]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !loaded || placed.current) return;
    placed.current = true;
    const divider = openAt ? el.querySelector<HTMLElement>(`[data-row="${CSS.escape(openAt)}"]`) : null;
    if (divider) {
      el.scrollTop = Math.max(0, rowTop(el, divider) - 12);
      following.current = el.scrollHeight - el.scrollTop - el.clientHeight < END_SLACK;
    } else {
      toEnd();
    }
  }, [scroller, loaded, openAt, toEnd]);

  const shownFirst = useRef(firstId);
  const shownPrompt = useRef(lastPrompt);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const grewOnTop = firstId !== shownFirst.current;
    shownFirst.current = firstId;
    if (grewOnTop && heightBefore.current !== null) {
      el.scrollTop += el.scrollHeight - heightBefore.current;
      heightBefore.current = null;
      return;
    }
    // A prompt just sent brings the reader back to the end, to watch it land.
    if (lastPrompt !== shownPrompt.current) {
      shownPrompt.current = lastPrompt;
      if (placed.current) following.current = true;
    }
    if (placed.current && following.current) toEnd();
  }, [scroller, items, follow, firstId, lastPrompt, toEnd]);

  // The end stays in view while the reader is at it, when the pane gets shorter
  // (a taller composer, a smaller window) and when an entry grows after it's
  // drawn (a diff that loads, a step opened). It's put back before the paint.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const sizes = new ResizeObserver(() => {
      if (placed.current && following.current) toEnd();
    });
    const watch = () => {
      sizes.disconnect();
      sizes.observe(el);
      for (const child of el.children) sizes.observe(child);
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
    else el.scrollTop *= zoom / was;
  }, [scroller, zoom, toEnd]);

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

  const holdPlace = useCallback(() => {
    heightBefore.current = scroller.current?.scrollHeight ?? null;
  }, [scroller]);

  const from = leftAt ? items.findIndex((item) => item.id === leftAt) : -1;
  const newCount = from === -1 ? 0 : items.length - 1 - from;
  return { atEnd, newCount, onScroll, jumpToEnd, holdPlace };
}

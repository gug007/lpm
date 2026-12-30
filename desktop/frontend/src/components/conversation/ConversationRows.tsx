import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { defaultRangeExtractor, useVirtualizer, type Range } from "@tanstack/react-virtual";
import { holdsAnswer } from "../../conversation/answerText";
import { useCompactChat } from "../../conversation/chatDensity";
import { ABOVE_ROW } from "../../conversation/pinnedPrompt";
import type { LeftPlace } from "../../conversation/leftPlace";
import type { ConversationRow } from "../../conversation/rows";
import { spaceAbove } from "../../conversation/stepLines";
import { rowAt, standIn } from "../../conversation/viewRows";
import type { ChatView } from "../../store/settings";
import { useTTSStore } from "../../store/tts";
import { ConversationNewDivider } from "./ConversationNewDivider";
import { ConversationPinnedPrompt } from "./ConversationPinnedPrompt";
import { ConversationRowView } from "./ConversationRowView";
import { CalloutRoomContext } from "./calloutRoom";
import { COLUMN, RAIL } from "./conversationScope";
import { guessHeight } from "./guessHeight";
import { measureRow } from "./measureRow";
import { topRow, type TopRow } from "./topRow";
import { useAnchorRow } from "./useAnchorRow";
import type { ChatPins } from "./useChatPins";
import { useFoldedRows } from "./useFoldedRows";
import { useHeldPlace, type HeldPlace } from "./useHeldPlace";
import { useHeldRows, type HeldEnd } from "./useHeldRows";
import { usePromptLine, usePromptLineReads, usePromptLineRoom } from "./usePromptLine";

/**
 * Moves the reader through the rows, drawn or not. Through the list rather than
 * the scroller, so rows it measures on the way keep the reader where they land.
 */
export interface ConversationRowsPlace {
  /** Row `id` at the top, with a little room above it. False when there's none. */
  toRow(id: string): boolean;
  toEnd(): void;
  /**
   * At `offset` at once, the way the list makes its own corrections rather than
   * a move it waits to see land: rows measured right after it keep the reader
   * where they are.
   */
  toOffset(offset: number): void;
  /** How far down row `id` starts, drawn or not. */
  startOf(id: string): number | undefined;
  /** The same for entry `id` wherever it's drawn, inside another row too. */
  startOfEntry(id: string): number | undefined;
  /** Entry `id` at the top, as `toRow` does a row. False when it isn't drawn. */
  toEntry(id: string): boolean;
  /** The next prompt at the top, or the one before (`promptLine`). False when there's none. */
  toPrompt(by: 1 | -1): boolean;
  /** The row `y` down the screen stays there while what's drawn reshapes (`useHeldPlace`). */
  hold: HeldPlace["hold"];
  /** Lets that row go, and a move still on its way, for one made on purpose. */
  letGo(): void;
  /** The row the reader is on, for a chat that goes out of sight. */
  leaving(): (TopRow & Pick<LeftPlace, "heights">) | undefined;
}

interface ConversationRowsProps {
  scroller: RefObject<HTMLDivElement | null>;
  rows: ConversationRow[];
  /** The view of the chat that draws them, and every row it has, drawn in this view or not. */
  view?: ChatView;
  full?: ConversationRow[];
  /** The row the reader's "New" divider is on. */
  newRow?: string;
  /** Where the reader left the chat scrolled up, for it to open there. */
  left?: LeftPlace;
  zoom: number;
  /** Every row drawn, for find to look through them all. */
  all: boolean;
  /** Above the rows and below them, in the column. */
  header: ReactNode;
  footer: ReactNode;
  /** Between the header and the rows while there are earlier entries to load. */
  earlier: ReactNode;
  place: RefObject<ConversationRowsPlace | null>;
  /** The rows got taller or shorter. */
  onResize: () => void;
  /** The chat's pins, on the prompt line while there are any. */
  pins?: ChatPins;
  /** The reader was brought to a prompt. */
  onMoved?: () => void;
}

// Rows drawn past each edge of the screen, so a scroll lands on drawn ones.
const OVERSCAN = 6;

// A conversation's rows, with only those near the screen drawn: a long
// conversation costs what's in view rather than all it holds. Rows that must
// stay stay drawn: the answer being read aloud, the rows the reader's selection
// runs over and the one holding focus, and all of them while find looks.
export function ConversationRows({
  scroller,
  rows,
  view = "normal",
  full = rows,
  newRow,
  left,
  zoom,
  all,
  header,
  footer,
  earlier,
  place,
  onResize,
  pins,
  onMoved,
}: ConversationRowsProps) {
  const top = useRef<HTMLDivElement>(null);
  const before = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement | null>(null);
  // Each row's height at no zoom, from before the last zoom or the last time the
  // chat was open: what it's taken to be until it's measured now.
  const [remembered] = useState(() => new Map(left?.heights));
  const [topHeight, setTopHeight] = useState(0);
  const [earlierHeight, setEarlierHeight] = useState(0);
  const pinned = pins && pins.placed.length > 0 ? pins : undefined;
  const line = usePromptLine(scroller, rows, zoom, pinned !== undefined);
  // Taken from what's drawn now rather than when it was measured: the last
  // earlier entries arrive together with "Show earlier" going, and the list
  // keeps the reader's row in place only if it knows of both in that one go.
  const margin = line.room + topHeight + (earlier ? earlierHeight : 0);
  const [initialRect] = useState(() =>
    scroller.current ? { width: scroller.current.clientWidth, height: scroller.current.clientHeight } : undefined,
  );

  const reading = useTTSStore((s) => (s.status === "idle" ? null : s.source));
  const held = useHeldRows(list);
  const indexOf = useMemo(() => new Map(rows.map((row, i) => [row.id, i])), [rows]);
  const kept = useMemo(() => {
    const keep = new Set<number>();
    if (reading) rows.forEach((row, i) => holdsAnswer(row, reading) && keep.add(i));
    const at = (end: HeldEnd) => (end === "first" ? 0 : end === "last" ? rows.length - 1 : indexOf.get(end.row));
    for (const [from, to] of held) {
      const a = at(from);
      const b = at(to);
      if (a === undefined || b === undefined) continue;
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) keep.add(i);
    }
    return [...keep].sort((a, b) => a - b);
  }, [rows, reading, held, indexOf]);

  const rangeExtractor = useCallback(
    (range: Range) => {
      if (all) return Array.from({ length: range.count }, (_, i) => i);
      const shown = defaultRangeExtractor(range);
      if (kept.length === 0) return shown;
      return [...new Set([...shown, ...kept.filter((i) => i < range.count)])].sort((a, b) => a - b);
    },
    [all, kept],
  );
  // Fixed between zooms: the list takes a row's first measure against it, to
  // keep what's on screen in place when a row above comes out another height.
  const estimateSize = useCallback(
    (i: number) => (remembered.get(rows[i].id) ?? guessHeight(rows[i])) * zoom,
    [rows, zoom, remembered],
  );
  const getItemKey = useCallback((i: number) => rows[i].id, [rows]);
  const compact = useCompactChat();
  const resized = useRef(onResize);
  useLayoutEffect(() => {
    resized.current = onResize;
  });
  const total = useRef(0);
  const putBack = useRef(() => {});
  const anchorRow = useAnchorRow(rows, full);
  const virtualizer = useVirtualizer<HTMLDivElement, HTMLDivElement>({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize,
    getItemKey,
    rangeExtractor,
    overscan: OVERSCAN,
    measureElement: measureRow,
    // A row brought to the top lands under the prompt line, not behind it.
    scrollPaddingStart: ABOVE_ROW + line.bar,
    scrollMargin: margin,
    // Earlier entries going in above leave the row on screen where it was, and
    // a row that grows while the end is in view keeps the end there.
    anchorTo: "end",
    initialRect,
    initialOffset: () => scroller.current?.scrollTop ?? 0,
    // Rows move without React drawing them again; `top`, not a transform, so a
    // row makes no containing block for what it holds.
    directDomUpdates: true,
    directDomUpdatesMode: "position",
    onChange: (v) => {
      putBack.current();
      line.read.current(v);
      const size = v.getTotalSize();
      if (size === total.current) return;
      total.current = size;
      resized.current();
    },
  });

  // A row out of sight above the screen that comes out another height moves
  // the scroll with it whichever way the reader is going, so what's on screen
  // stays put: rows find drew with their folds open shrink back unseen. Steps
  // that fold where the top of the screen cuts them keep what's under them put.
  const folded = useFoldedRows(rows);
  virtualizer.shouldAdjustScrollPositionOnItemSizeChange ??= (item, delta, v) => {
    const offset = v.scrollOffset ?? 0;
    const folding = folded.current.delete(String(item.key)) && delta < 0;
    return folding || !v.itemSizeCache.has(item.key) ? item.start < offset : item.end <= offset;
  };
  anchorRow(virtualizer);
  const heldPlace = useHeldPlace(scroller, list, virtualizer);
  usePromptLineReads(line, rows, scroller, virtualizer);
  putBack.current = heldPlace.keep;
  // The rows sit under the column's top; how far is read from the page.
  useLayoutEffect(() => {
    const head = top.current;
    const more = before.current;
    if (!head || !more) return;
    const read = () => {
      putBack.current();
      setTopHeight(head.offsetHeight);
      setEarlierHeight(more.offsetHeight);
    };
    read();
    const sizes = new ResizeObserver(read);
    sizes.observe(head);
    sizes.observe(more);
    return () => sizes.disconnect();
  }, []);

  // The row the reader was brought to, until they move themselves.
  const aim = useRef<string | null>(null);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const own = () => (aim.current = null);
    const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    for (const name of events) el.addEventListener(name, own, { passive: true });
    return () => {
      for (const name of events) el.removeEventListener(name, own);
    };
  }, [scroller]);

  // A new zoom resizes every row, drawn or not: each is taken to be as tall as
  // it was, zoomed, until it's measured again.
  const shownZoom = useRef(zoom);
  const heights = () => {
    for (const [key, size] of virtualizer.itemSizeCache) remembered.set(String(key), size / shownZoom.current);
    return remembered;
  };
  useLayoutEffect(() => {
    if (shownZoom.current === zoom) return;
    heights();
    shownZoom.current = zoom;
    virtualizer.measure();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `heights` only reads what doesn't change
  }, [zoom, virtualizer]);

  const moves: ConversationRowsPlace = {
    toRow: (id) => {
      const i = indexOf.get(id);
      heldPlace.letGo();
      aim.current = i === undefined ? null : id;
      if (i === undefined) return false;
      virtualizer.scrollToIndex(i, { align: "start" });
      return true;
    },
    // With no rows the list has no end of its own: what's below them is.
    toEnd: () => {
      const el = scroller.current;
      aim.current = null;
      heldPlace.letGo();
      if (rows.length > 0) virtualizer.scrollToEnd();
      else if (el) el.scrollTop = el.scrollHeight;
    },
    toOffset: (offset) => {
      const el = scroller.current;
      aim.current = null;
      heldPlace.letGo();
      virtualizer.cancelScroll();
      if (!el) return;
      el.scrollTop = offset;
      virtualizer.scrollOffset = el.scrollTop;
    },
    startOf: (id) => virtualizer.measurementsCache[indexOf.get(id) ?? -1]?.start,
    startOfEntry: (id) => {
      const el = scroller.current;
      const entry = list.current?.querySelector(`[data-entry="${CSS.escape(id)}"]`);
      return el && entry
        ? entry.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop
        : undefined;
    },
    // A row a fold just opened in has grown without the list having heard: told
    // after the move, it would take the row to have grown above the reader.
    toEntry: (id) => {
      for (const row of list.current?.querySelectorAll<HTMLElement>(":scope > [data-index]") ?? []) {
        virtualizer.resizeItem(Number(row.dataset.index), row.offsetHeight);
      }
      const start = moves.startOfEntry(id);
      if (start === undefined) return false;
      moves.toOffset(start - ABOVE_ROW - line.bar);
      return true;
    },
    toPrompt: (by) => showPrompt(line.step(virtualizer, by)),
    hold: heldPlace.hold,
    letGo: () => {
      heldPlace.letGo();
      virtualizer.cancelScroll();
    },
    leaving: () => {
      const at = topRow(virtualizer, rows);
      return at && { ...at, heights: heights() };
    },
  };
  const toLeft = ({ row, entry, top }: LeftPlace) => {
    const now = indexOf.has(row) ? row : rowAt(entry, full, rows);
    if (now === undefined) return false;
    if (now !== row) return moves.toRow(now);
    moves.toOffset((moves.startOf(row) ?? 0) - top * zoom);
    heldPlace.put(row, top * zoom);
    return true;
  };
  const showPrompt = (id: string | undefined) => {
    if (id === undefined || !moves.toRow(id)) return false;
    onMoved?.();
    return true;
  };
  useLayoutEffect(() => {
    place.current = moves;
  });
  usePromptLineRoom(line.room, scroller, place);
  // Another view draws other rows: the one the reader was on stays where it was,
  // or the row it's in now, or the next one down, comes to the top.
  const shown = useRef({ view, rows });
  useLayoutEffect(() => {
    const was = shown.current;
    shown.current = { view, rows };
    const at = was.view === view ? null : heldPlace.held();
    if (!at) return;
    const row = standIn(at.row, was.rows, full, rows);
    if (row === undefined) return;
    if (row === at.row) moves.toOffset((moves.startOf(row) ?? 0) - at.top);
    else moves.toRow(row);
  });
  // Earlier entries going in move every row's index, and a move still on its
  // way would end on another row: it's aimed again, or stops where the list
  // holds the reader.
  const shownFirst = useRef(rows[0]?.id);
  useLayoutEffect(() => {
    if (rows[0]?.id === shownFirst.current) return;
    shownFirst.current = rows[0]?.id;
    if (aim.current === null || !moves.toRow(aim.current)) virtualizer.cancelScroll();
  });
  // Opens where the reader left it, else on the "New" divider when there is
  // one, else at the end: once the list has the scroller, which takes its own
  // place to start from.
  useLayoutEffect(() => {
    if (left && toLeft(left)) return;
    if (newRow === undefined || !moves.toRow(newRow)) moves.toEnd();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useLayoutEffect(
    () => () => {
      place.current = null;
    },
    [place],
  );

  const container = useCallback(
    (el: HTMLDivElement | null) => {
      list.current = el;
      virtualizer.containerRef(el);
    },
    [virtualizer],
  );

  const said = line.shown.row === null ? undefined : rows[indexOf.get(line.shown.row) ?? -1];
  const prompt = said?.kind === "item" && said.item.kind === "prompt" ? said.item : undefined;
  return (
    <>
      <div className="sticky top-0 z-10" style={{ height: line.room }}>
        {(prompt || pinned) && (
          <ConversationPinnedPrompt
            item={prompt}
            pins={pinned}
            steps={line.prompts.length > 1 ? line.shown : undefined}
            prompts={line.prompts}
            zoom={zoom}
            onShow={() => showPrompt(said?.id)}
            onStep={moves.toPrompt}
            onGo={showPrompt}
          />
        )}
      </div>
      <div ref={top}>{header}</div>
      <div ref={before}>{earlier}</div>
      <div ref={container} data-rows className="@container relative isolate">
        {virtualizer.getVirtualItems().map((item) => {
          const row = rows[item.index];
          const space = spaceAbove(rows[item.index - 1], row, compact && row.id !== newRow);
          return (
            <div
              key={item.key}
              ref={virtualizer.measureElement}
              data-index={item.index}
              data-row={row.id}
              className="absolute left-0 w-full"
            >
              <div
                className={`${COLUMN} flex flex-col ${compact ? "gap-1.5" : "gap-2.5"} ${row.inWork ? "" : space}`}
                style={{ zoom, "--zoom": zoom } as CSSProperties}
              >
                {row.id === newRow && <ConversationNewDivider />}
                {row.inWork ? (
                  <CalloutRoomContext.Provider value={false}>
                    <div className={`${RAIL} ${space}`}>
                      <ConversationRowView row={row} />
                    </div>
                  </CalloutRoomContext.Provider>
                ) : (
                  <ConversationRowView row={row} />
                )}
              </div>
            </div>
          );
        })}
      </div>
      {footer}
    </>
  );
}

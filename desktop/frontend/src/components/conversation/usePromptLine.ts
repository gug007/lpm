import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { PIN_HEIGHT, promptLine, type PromptLine } from "../../conversation/pinnedPrompt";
import type { ConversationRow } from "../../conversation/rows";
import type { ListedPrompt } from "./ConversationPromptList";
import type { ConversationRowsPlace } from "./ConversationRows";

interface MeasuredRows {
  measurementsCache: { start: number; end: number }[];
  scrollOffset: number | null;
}

interface Shown {
  /** The row of the prompt on the line. */
  row: string | null;
  before: boolean;
  after: boolean;
}

export interface PromptLineOver {
  /** The line's height at this zoom. */
  bar: number;
  /** What it takes in the chat, above the first row. */
  room: number;
  shown: Shown;
  /** Every prompt, in order. */
  prompts: ListedPrompt[];
  /** The line as the rows are now. */
  read: RefObject<(list: MeasuredRows) => void>;
  /** The row of the prompt a step leads to. */
  step: (list: MeasuredRows, by: 1 | -1) => string | undefined;
}

// The prompt on the line over the top of the chat (`promptLine`), read as the
// reader scrolls. With pins on it, it's there from the start and has room there.
export function usePromptLine(
  scroller: RefObject<HTMLDivElement | null>,
  rows: ConversationRow[],
  zoom: number,
  always: boolean,
): PromptLineOver {
  const [prompts, listed] = useMemo(() => {
    const at: number[] = [];
    const list: ListedPrompt[] = [];
    rows.forEach((row, i) => {
      if (row.kind !== "item" || row.item.kind !== "prompt") return;
      at.push(i);
      list.push({ row: row.id, item: row.item });
    });
    return [at, list];
  }, [rows]);
  const bar = PIN_HEIGHT * zoom;
  const [shown, setShown] = useState<Shown>({ row: null, before: false, after: false });
  // Against where the screen is, not where the list last meant to move it: a
  // fold opening near the end moves it nowhere when there's no room to.
  const lineOf = (list: MeasuredRows): PromptLine => {
    const el = scroller.current;
    const top = el?.scrollTop ?? list.scrollOffset ?? 0;
    const max = el ? el.scrollHeight - el.clientHeight : Infinity;
    return promptLine(prompts, list.measurementsCache, { top, max, bar, always });
  };
  const read = useRef((_: MeasuredRows) => {});
  read.current = (list) => {
    const { at, before, after } = lineOf(list);
    const next = { row: at === null ? null : rows[at].id, before: before !== null, after: after !== null };
    setShown((was) => (was.row === next.row && was.before === next.before && was.after === next.after ? was : next));
  };
  const step = (list: MeasuredRows, by: 1 | -1) => {
    const { before, after } = lineOf(list);
    return rows[(by < 0 ? before : after) ?? -1]?.id;
  };
  return { bar, room: always ? bar : 0, shown, prompts: listed, read, step };
}

/** Keeps the line to where the reader is; after the list has its place. */
export function usePromptLineReads(
  { read, bar, room }: PromptLineOver,
  rows: ConversationRow[],
  scroller: RefObject<HTMLDivElement | null>,
  list: MeasuredRows,
): void {
  useLayoutEffect(() => read.current(list), [read, rows, list, bar, room]);
  // The list tells of a scroll only when it draws other rows, which through a
  // long answer it doesn't.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => read.current(list);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [read, scroller, list]);
}

/** The first pin gives the line its room and the last takes it back: what's on screen stays where it is. */
export function usePromptLineRoom(
  room: number,
  scroller: RefObject<HTMLDivElement | null>,
  place: RefObject<ConversationRowsPlace | null>,
): void {
  const was = useRef(room);
  useLayoutEffect(() => {
    const by = room > 0 === was.current > 0 ? 0 : room - was.current;
    was.current = room;
    if (by !== 0) place.current?.toOffset((scroller.current?.scrollTop ?? 0) + by);
  }, [room, scroller, place]);
}

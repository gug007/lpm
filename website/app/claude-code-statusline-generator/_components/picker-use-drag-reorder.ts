import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { settle } from "./picker-motion";

type Session = {
  pointerId: number;
  from: number;
  to: number;
  startY: number;
  tops: number[];
  heights: number[];
};

type DragView = {
  from: number;
  to: number;
  shift: number;
  slotTop: number;
  slotHeight: number;
};

export type DragHandlers = {
  onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLElement>) => void;
  onPointerCancel: (event: PointerEvent<HTMLElement>) => void;
  onLostPointerCapture: (event: PointerEvent<HTMLElement>) => void;
};

const pageY = (event: PointerEvent<HTMLElement>) => event.clientY + window.scrollY;

export function useDragReorder(onMove: (from: number, to: number) => void) {
  const listRef = useRef<HTMLOListElement>(null);
  const session = useRef<Session | null>(null);
  const landing = useRef<{ index: number; top: number } | null>(null);
  const [view, setView] = useState<DragView | null>(null);

  useLayoutEffect(() => {
    const pending = landing.current;
    if (!pending) return;
    landing.current = null;
    const row = listRef.current?.children[pending.index];
    if (row) settle(row, pending.top - row.getBoundingClientRect().top);
  });

  const rowAt = (index: number) => listRef.current?.children[index] as HTMLElement | undefined;

  const viewFor = (state: Session): DragView => {
    const { from, to, tops, heights } = state;
    const gap = tops.length > 1 ? tops[1] - tops[0] - heights[0] : 0;
    return {
      from,
      to,
      shift: heights[from] + gap,
      slotTop: to <= from ? tops[to] : tops[to] + heights[to] - heights[from],
      slotHeight: heights[from],
    };
  };

  const start = (index: number) => (event: PointerEvent<HTMLElement>) => {
    const list = listRef.current;
    if (!list || event.button !== 0 || session.current) return;
    event.preventDefault();
    const listTop = list.getBoundingClientRect().top;
    const rects = Array.from(list.children).map((row) => row.getBoundingClientRect());
    const state: Session = {
      pointerId: event.pointerId,
      from: index,
      to: index,
      startY: pageY(event),
      tops: rects.map((rect) => rect.top - listTop),
      heights: rects.map((rect) => rect.height),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    session.current = state;
    setView(viewFor(state));
  };

  const move = (event: PointerEvent<HTMLElement>) => {
    const state = session.current;
    if (!state || event.pointerId !== state.pointerId) return;
    const dy = pageY(event) - state.startY;
    const row = rowAt(state.from);
    if (row) row.style.transform = `translateY(${dy}px)`;
    const center = state.tops[state.from] + state.heights[state.from] / 2 + dy;
    const to = state.tops.filter(
      (top, i) => i !== state.from && top + state.heights[i] / 2 < center,
    ).length;
    if (to === state.to) return;
    state.to = to;
    setView(viewFor(state));
  };

  const end = (commit: boolean) => (event: PointerEvent<HTMLElement>) => {
    const state = session.current;
    if (!state || event.pointerId !== state.pointerId) return;
    session.current = null;
    const row = rowAt(state.from);
    const moved = commit && state.to !== state.from;
    if (moved) landing.current = { index: state.to, top: row?.getBoundingClientRect().top ?? 0 };
    if (row) row.style.transform = "";
    if (moved) onMove(state.from, state.to);
    setView(null);
  };

  const handlers = (index: number): DragHandlers => ({
    onPointerDown: start(index),
    onPointerMove: move,
    onPointerUp: end(true),
    onPointerCancel: end(false),
    onLostPointerCapture: end(false),
  });

  const rowStyle = (index: number): CSSProperties | undefined => {
    if (!view) return undefined;
    const { from, to, shift } = view;
    if (index === from) return { zIndex: 20 };
    if (from < to && index > from && index <= to) return { transform: `translateY(${-shift}px)` };
    if (to < from && index >= to && index < from) return { transform: `translateY(${shift}px)` };
    return undefined;
  };

  return { listRef, view, handlers, rowStyle };
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import type { HistoryMessage } from "../../store/messageHistory";

interface Spot {
  // The list it was picked in: another search or tab starts at its own top.
  list: unknown;
  id: string;
  index: number;
  byKeys: boolean;
}

export interface HistoryCursor {
  // The one highlighted row, -1 in an empty list.
  index: number;
  message: HistoryMessage | null;
  // Set when the keys moved it, for the list to bring into view.
  moved: Spot | null;
  move: (delta: number) => void;
  point: (message: HistoryMessage, e: ReactMouseEvent) => void;
  // The keyboard took over, so a row that slides under the resting pointer
  // doesn't take the highlight.
  rest: () => void;
  // The pointer is scrolling the list, so the row that ends up under it does.
  follow: () => void;
}

// The row the keys act on and the mouse points at: one highlight for both, so
// there are never two. It stays on its message as rows come and go around it,
// and on its place in the list when that message is deleted.
export function useHistoryCursor(items: HistoryMessage[], list: unknown): HistoryCursor {
  const [spot, setSpot] = useState<Spot | null>(null);
  const held = spot?.list === list ? spot : null;
  const index = useMemo(() => {
    if (!held) return items.length ? 0 : -1;
    const at = items.findIndex((m) => m.id === held.id);
    return at !== -1 ? at : Math.min(held.index, items.length - 1);
  }, [items, held]);

  const latest = useRef({ items, list, index });
  useEffect(() => {
    latest.current = { items, list, index };
  });
  const resting = useRef(true);
  const pointer = useRef<{ x: number; y: number } | null>(null);

  const rest = useCallback(() => {
    resting.current = true;
  }, []);
  const follow = useCallback(() => {
    resting.current = false;
  }, []);

  const move = useCallback((delta: number) => {
    const { items, list, index } = latest.current;
    if (items.length === 0) return;
    resting.current = true;
    const next = Math.max(0, Math.min(items.length - 1, index + delta));
    setSpot({ list, id: items[next].id, index: next, byKeys: true });
  }, []);

  const point = useCallback((message: HistoryMessage, e: ReactMouseEvent) => {
    // Rows moving under a pointer that isn't also fire these events.
    const at = pointer.current;
    const still = !at || (at.x === e.screenX && at.y === e.screenY);
    pointer.current = { x: e.screenX, y: e.screenY };
    if (resting.current && still) return;
    resting.current = false;
    const { items, list, index } = latest.current;
    const next = items.findIndex((m) => m.id === message.id);
    if (next === -1 || next === index) return;
    setSpot({ list, id: message.id, index: next, byKeys: false });
  }, []);

  return { index, message: items[index] ?? null, moved: held?.byKeys ? held : null, move, point, rest, follow };
}

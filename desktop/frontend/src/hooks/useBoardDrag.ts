import { useCallback, useState, type ComponentProps } from "react";
import { useSensor, useSensors, type CollisionDetection, type DndContext, type DragStartEvent } from "@dnd-kit/core";
import type { BoardLane } from "../boardLanes";
import type { BoardCard } from "../boardModel";
import { PrimaryPointerSensor, swallowNextClick } from "../dragPointer";
import type { Todo } from "../todos";
import { useDragBodyAttribute } from "./useDragBodyAttribute";
import { useEventListener } from "./useEventListener";

/** What can be carried across the board: a to-do, or a card to review. */
export type BoardDrag = { kind: "todo"; todo: Todo } | { kind: "card"; card: BoardCard };

/** The one lane that takes it: an agent starts on a to-do in Working, and
 *  reviewed work goes out in To ship. */
export const dropLane = (drag: BoardDrag): BoardLane => (drag.kind === "todo" ? "working" : "ship");

const POINTER_OPTS = { activationConstraint: { distance: 6 } } as const;
// Sideways only: a lane takes a drop at any height, so up and down needs none.
const AUTO_SCROLL = { threshold: { x: 0.12, y: 0 } };

interface BoardDragState {
  drag: BoardDrag | null;
  /** It's over the lane that takes it. */
  over: boolean;
  context: ComponentProps<typeof DndContext>;
}

/** Carries a to-do or a card between the lanes. `onDrop` is called only for a
 *  drop on the lane that takes it. */
export function useBoardDrag(scroller: HTMLElement | null, onDrop: (drag: BoardDrag) => void): BoardDragState {
  const sensors = useSensors(useSensor(PrimaryPointerSensor, POINTER_OPTS));
  const [drag, setDrag] = useState<BoardDrag | null>(null);
  const [over, setOver] = useState(false);
  useDragBodyAttribute(drag !== null);
  // Esc puts the card back. Marked as handled before the board's own Esc, which leaves.
  useEventListener("keydown", (e) => e.key === "Escape" && e.preventDefault(), window, drag !== null, true);

  // The lane under the pointer, as tall as the board itself: a lane is only as
  // tall as the tallest one's cards.
  const collisionDetection = useCallback<CollisionDetection>(
    ({ active, pointerCoordinates: at, droppableContainers, droppableRects }) => {
      const board = scroller?.getBoundingClientRect();
      if (!at || !board || at.y < board.top || at.y > board.bottom) return [];
      const id = dropLane(active.data.current as BoardDrag);
      const lane = droppableContainers.find((c) => c.id === id);
      const rect = lane && droppableRects.get(id);
      return rect && at.x >= rect.left && at.x <= rect.right ? [{ id }] : [];
    },
    [scroller],
  );

  const end = () => {
    setDrag(null);
    setOver(false);
  };
  return {
    drag,
    over,
    context: {
      sensors,
      collisionDetection,
      autoScroll: AUTO_SCROLL,
      onDragStart: ({ active }: DragStartEvent) => setDrag(active.data.current as BoardDrag),
      onDragOver: (e) => setOver(e.over !== null),
      onDragCancel: () => {
        swallowNextClick();
        end();
      },
      onDragEnd: (e) => {
        end();
        if (e.over) onDrop(e.active.data.current as BoardDrag);
      },
    },
  };
}

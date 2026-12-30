import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { DndContext, DragOverlay, type Modifier } from "@dnd-kit/core";
import { FOLDABLE_COLUMNS, LANE_LOOK, type BoardColumn, type BoardLane, type LaneCards } from "../../boardLanes";
import type { CardView } from "../../boardCardLayout";
import { runBoardTodo } from "../../boardTasks";
import { dropLane, useBoardDrag } from "../../hooks/useBoardDrag";
import type { BoardUpNext } from "../../hooks/useBoardUpNext";
import { useMeasuredHeights } from "../../hooks/useMeasuredHeights";
import { useBoard } from "../../store/board";
import { useBoardTasks } from "../../store/boardTasks";
import { openTodosView } from "../../store/todos";
import { lastTodoAgent } from "../../todoRunChoices";
import type { ProjectInfo } from "../../types";
import { BoardCard } from "./BoardCard";
import { BoardDraggable } from "./BoardDraggable";
import { BoardDragGhost } from "./BoardDragGhost";
import { BoardDropSlot } from "./BoardDropSlot";
import { BoardFoldedLane } from "./BoardFoldedLane";
import { BoardLaneBack } from "./BoardLaneBack";
import { BoardLaneFold } from "./BoardLaneFold";
import { BoardNewTask } from "./BoardNewTask";
import { BoardShip } from "./BoardShip";
import { BoardStartingCard } from "./BoardStartingCard";
import { BoardTaskComposer } from "./BoardTaskComposer";
import { BoardTodoCard } from "./BoardTodoCard";

/** Under a lane's heading, between its cards and under its last one. */
const GAP = 8;

// The lane's ring while something is dragged (BoardLaneBack), over its heading.
const HEAD_RING = {
  here: "shadow-[inset_1px_0_0_var(--text-muted),inset_-1px_0_0_var(--text-muted),inset_0_1px_0_var(--text-muted)]",
  over: "shadow-[inset_2px_0_0_var(--accent-blue),inset_-2px_0_0_var(--accent-blue),inset_0_2px_0_var(--accent-blue)]",
};

// Both as minmax, so a lane's width eases between the two.
const OPEN = "minmax(176px, 1fr)";
const FOLDED = "minmax(36px, 0fr)";

// The card under the pointer is as short as its name, so however tall the one
// picked up is, it's held near the top.
const heldAtTop: Modifier = ({ activatorEvent, activeNodeRect, transform }) =>
  activeNodeRect && activatorEvent instanceof MouseEvent
    ? { ...transform, y: transform.y + activatorEvent.clientY - activeNodeRect.top - 20 }
    : transform;
const GHOST_MODIFIERS = [heldAtTop];

/** One thing in a lane, under the heading: its key and what it draws. */
type LaneItem = [key: string, node: ReactNode];

interface BoardLanesProps {
  lanes: readonly LaneCards[];
  upNext: BoardUpNext;
  labelOf: (project: ProjectInfo) => string;
  view: CardView;
  scroller: HTMLElement | null;
}

/** The board as lanes, from what needs the user to what has merged, each card
 *  in the lane of what's left before its work ships, after the to-dos up next.
 *  A to-do dragged to Working is run, and a card dragged from To review to To
 *  ship is shipped. A folded lane keeps its name and its count, and leaves its
 *  width to the others. */
export function BoardLanes({ lanes, upNext, labelOf, view, scroller }: BoardLanesProps) {
  const { heights, measure } = useMeasuredHeights();
  const folded = useBoard((s) => s.folded);
  const toggleFold = useBoard((s) => s.toggleFold);
  const composing = useBoardTasks((s) => s.composing);
  const starts = useBoardTasks((s) => s.starts);
  const newTask = useRef<HTMLButtonElement>(null);
  const [shipping, setShipping] = useState<ProjectInfo | null>(null);
  const { drag, over, context } = useBoardDrag(scroller, (dropped) => {
    if (dropped.kind === "todo") void runBoardTodo(dropped.todo, lastTodoAgent());
    else setShipping(dropped.card.project);
  });
  const takes = drag && dropLane(drag);
  const toShip = shipping ?? (drag?.kind === "card" ? drag.card.project : null);

  // A lane folded or opened from the keyboard hands the focus to the button
  // that undoes it, as its own is gone.
  const focusOn = useRef<BoardColumn | null>(null);
  const toggle = (lane: BoardColumn) => (e: MouseEvent) => {
    if (e.detail === 0) focusOn.current = lane;
    toggleFold(lane);
  };
  const takesFocus = (lane: BoardColumn) => (el: HTMLButtonElement | null) => {
    if (!el || focusOn.current !== lane) return;
    focusOn.current = null;
    el.focus();
  };
  const compose = (open: boolean) => {
    useBoardTasks.setState({ composing: open });
    if (!open) newTask.current?.focus();
  };

  // One grid, every lane a column of it, so a card that moves lane stays the
  // same card: its chat keeps reading instead of starting over. Its one row
  // holds each lane's stack, every card set down by the ones above it, so a
  // tall card leaves no gap beside it in the next lane.
  const column = (lane: BoardColumn, at: number, count: number, items: LaneItem[], action?: ReactNode) => {
    const look = LANE_LOOK[lane];
    const drop = takes === lane ? (over ? "over" : "here") : null;
    if (folded.includes(lane))
      return [
        <BoardLaneBack key={`folded:${lane}`} lane={lane} at={at} drop={drop}>
          <BoardFoldedLane
            ref={takesFocus(lane)}
            label={look.label}
            tone={look.tone}
            count={count}
            onOpen={toggle(lane)}
          />
        </BoardLaneBack>,
      ];
    let top = 0;
    const stacked = (key: string) => {
      const style = { gridColumn: at, gridRow: 1, marginTop: top, marginBottom: GAP };
      top += (heights.get(key) ?? 0) + GAP;
      return { ref: measure(key), style };
    };
    return [
      <BoardLaneBack key={`lane:${lane}`} lane={lane} at={at} drop={drop} />,
      // Stays at the top as the cards go under it, a pixel past the edge so none
      // shows through where the two don't meet on a whole pixel.
      <h3
        key={`head:${lane}`}
        {...stacked(`head:${lane}`)}
        className={`@container/lane sticky -top-px z-20 flex min-w-0 items-center gap-1.5 rounded-t-xl border-b border-[var(--border)] bg-[var(--bg-sidebar)] pb-2 pl-3 pr-1.5 pt-2.5 text-[12px] font-medium text-[var(--text-secondary)] ${drop ? HEAD_RING[drop] : ""}`}
      >
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: look.tone }} aria-hidden />
        <span className="truncate">{look.label}</span>
        <span className="tabular-nums text-[var(--text-muted)]">{count}</span>
        <span className="ml-auto flex shrink-0 items-center">
          {action}
          {FOLDABLE_COLUMNS.includes(lane) && (
            <BoardLaneFold ref={takesFocus(lane)} label={look.label} small={!!action} onFold={toggle(lane)} />
          )}
        </span>
      </h3>,
      ...(items.length === 0
        ? [
            <p
              key={`empty:${lane}`}
              {...stacked(`empty:${lane}`)}
              className="px-3 py-4 text-center text-[12px] text-[var(--text-muted)]"
            >
              {look.empty}
            </p>,
          ]
        : items.map(([key, node]) => (
            <div key={key} {...stacked(key)} className="min-w-0 px-2">
              {node}
            </div>
          ))),
    ];
  };

  const upNextItems = (): LaneItem[] => [
    ...(composing
      ? [
          [
            "compose",
            <BoardTaskComposer
              projects={upNext.projects}
              projectLabel={upNext.projectLabel}
              home={upNext.home}
              first={upNext.next[0]?.id}
              onClose={() => compose(false)}
            />,
          ] satisfies LaneItem,
        ]
      : []),
    ...upNext.next.map((todo): LaneItem => [
      `todo:${todo.id}`,
      <BoardDraggable id={todo.id} drag={{ kind: "todo", todo }}>
        <BoardTodoCard todo={todo} projectLabel={upNext.projectLabel(todo.project)} />
      </BoardDraggable>,
    ]),
    ...(upNext.later > 0
      ? [
          [
            "later",
            <button
              type="button"
              onClick={() => openTodosView()}
              className="w-full rounded-md py-1 text-center text-[11.5px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
            >
              {upNext.later} later in To-dos
            </button>,
          ] satisfies LaneItem,
        ]
      : []),
  ];

  const laneItems = ({ lane, cards }: LaneCards): LaneItem[] => [
    ...(drag && takes === lane
      ? [["slot", <BoardDropSlot drag={drag} over={over} />] satisfies LaneItem]
      : []),
    ...startingIn(lane).map((todo): LaneItem => [
      `starting:${todo.id}`,
      <BoardStartingCard todo={todo} start={starts[todo.id]} projectLabel={upNext.projectLabel(todo.project)} />,
    ]),
    ...cards.map((card): LaneItem => [
      `card:${card.key}`,
      <BoardDraggable
        id={card.key}
        drag={{ kind: "card", card }}
        disabled={lane !== "review"}
        hint="Drag to To ship to commit it and open a pull request"
      >
        <BoardCard card={card} projectLabel={labelOf(card.project)} view={view} scroller={scroller} lane={lane} />
      </BoardDraggable>,
    ]),
  ];
  const startingIn = (lane: BoardLane) => (lane === "working" ? upNext.starting : []);

  const columns: BoardColumn[] = ["up-next", ...lanes.map(({ lane }) => lane)];
  return (
    <DndContext {...context}>
      <div
        className="grid items-start gap-x-3 transition-[grid-template-columns] duration-200 ease-out motion-reduce:transition-none"
        style={{ gridTemplateColumns: columns.map((lane) => (folded.includes(lane) ? FOLDED : OPEN)).join(" ") }}
      >
        {column(
          "up-next",
          1,
          upNext.next.length,
          upNextItems(),
          <BoardNewTask ref={newTask} open={composing} onToggle={() => compose(!composing)} />,
        )}
        {lanes.flatMap((own, i) =>
          column(own.lane, i + 2, own.cards.length + startingIn(own.lane).length, laneItems(own)),
        )}
      </div>
      <DragOverlay className="pointer-events-none" dropAnimation={null} modifiers={GHOST_MODIFIERS}>
        {drag && (
          <BoardDragGhost
            drag={drag}
            projectLabel={drag.kind === "todo" ? upNext.projectLabel(drag.todo.project) : labelOf(drag.card.project)}
          />
        )}
      </DragOverlay>
      {toShip && (
        <BoardShip
          key={toShip.root}
          project={toShip}
          projectLabel={labelOf(toShip)}
          open={shipping !== null}
          onClose={() => setShipping(null)}
        />
      )}
    </DndContext>
  );
}

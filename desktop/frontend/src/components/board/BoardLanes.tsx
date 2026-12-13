import { LANE_LOOK, type LaneCards } from "../../boardLanes";
import type { CardView } from "../../boardCardLayout";
import type { ProjectInfo } from "../../types";
import { BoardCard } from "./BoardCard";

interface BoardLanesProps {
  lanes: readonly LaneCards[];
  labelOf: (project: ProjectInfo) => string;
  view: CardView;
  scroller: HTMLElement | null;
}

/** The board as five lanes, from what needs the user to what has merged, each
 *  card in the lane of what's left before its work ships. */
export function BoardLanes({ lanes, labelOf, view, scroller }: BoardLanesProps) {
  // One grid, every lane a column of it, so a card that moves lane stays the
  // same card: its chat keeps reading instead of starting over.
  const rows = Math.max(1, ...lanes.map((l) => l.cards.length));
  return (
    <div className="grid min-w-[1000px] grid-cols-5 items-start gap-x-3 gap-y-2">
      {lanes.flatMap(({ lane, cards }, i) => {
        const look = LANE_LOOK[lane];
        const at = (row: number) => ({ gridColumn: i + 1, gridRow: row });
        return [
          <div
            key={`lane:${lane}`}
            aria-hidden
            className="self-stretch rounded-xl bg-[var(--bg-sidebar)]"
            style={{ gridColumn: i + 1, gridRow: `1 / span ${rows + 2}` }}
          />,
          <h3
            key={`head:${lane}`}
            style={at(1)}
            className="flex min-w-0 items-center gap-1.5 px-3 pt-2.5 text-[12px] font-medium text-[var(--text-secondary)]"
          >
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: look.tone }} aria-hidden />
            <span className="truncate">{look.label}</span>
            <span className="tabular-nums text-[var(--text-muted)]">{cards.length}</span>
          </h3>,
          ...(cards.length === 0
            ? [
                <p key={`empty:${lane}`} style={at(2)} className="px-3 py-4 text-center text-[12px] text-[var(--text-muted)]">
                  {look.empty}
                </p>,
              ]
            : cards.map((card, row) => (
                <div key={`card:${card.key}`} style={at(row + 2)} className="min-w-0 px-2">
                  <BoardCard card={card} projectLabel={labelOf(card.project)} view={view} scroller={scroller} lane={lane} />
                </div>
              ))),
        ];
      })}
    </div>
  );
}

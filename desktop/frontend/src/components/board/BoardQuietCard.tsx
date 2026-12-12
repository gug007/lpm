import { memo } from "react";
import type { CardView } from "../../boardCardLayout";
import { openBoardChat } from "../../boardChat";
import type { BoardCard as Card } from "../../boardModel";
import { BoardCardLines } from "./BoardCardLines";
import { BoardCardTitleText } from "./BoardCardTitleText";

interface BoardQuietCardProps {
  card: Card;
  projectLabel: string;
  view: CardView;
}

/** A project on the board with no agent in it: its name and the lines the
 *  Board cards layout gives it. A click opens the project over the board. */
export const BoardQuietCard = memo(function BoardQuietCard({ card, projectLabel, view }: BoardQuietCardProps) {
  return (
    <div
      data-board-project={card.project.name}
      data-board-agent=""
      onClick={() => void openBoardChat(card)}
      className="group/card flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] transition hover:border-[var(--text-muted)] data-[linked]:border-[var(--text-muted)]"
    >
      <div className="flex min-w-0 items-center gap-1.5 px-3 pb-0.5 pt-2.5">
        <button
          type="button"
          title={`No agent — ${projectLabel}`}
          className="min-w-0 flex-1 truncate rounded text-left text-[12.5px] font-medium text-[var(--text-secondary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--text-muted)]"
        >
          <BoardCardTitleText text={projectLabel} keepEnd />
        </button>
      </div>
      <BoardCardLines project={card.project} names={{ task: "", project: projectLabel, agent: "" }} view={view} />
    </div>
  );
});

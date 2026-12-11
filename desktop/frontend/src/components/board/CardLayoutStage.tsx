import type { AgentState } from "../../agentStatus";
import type { CardDetail } from "../../boardCardLayout";
import { cardDetailShows, cardDetailText, type CardSource } from "../../boardCardDetails";
import { MAX_LINES } from "../../layoutLines";
import type { LayoutStageProps } from "../../rowLayoutDnd";
import type { RowSide, SidebarRowLayout } from "../../sidebarRowLayout";
import { AgentStateIcon } from "../AgentStateIcon";
import { RowLayoutStageFrame } from "../RowLayoutStageFrame";
import { RowLayoutStageSide } from "../RowLayoutStageSide";
import type { RowBuiltInNodes } from "../SidebarRowDetail";
import { BoardCardDetail } from "./BoardCardDetail";
import { BoardCardTitleText } from "./BoardCardTitleText";

interface CardLayoutStageProps extends LayoutStageProps<CardDetail> {
  lineCount: number;
  title: string;
  keepEnd: boolean;
  state: AgentState;
  src: CardSource;
  nodes: RowBuiltInNodes;
  row: SidebarRowLayout;
  onRemoveLine: (line: number) => void;
  onAddLine: () => void;
}

// About a card's width on a board, before it's drawn bigger here.
const CARD_WIDTH = 320;
const SIDES: RowSide[] = ["left", "right"];

/** The Board cards builder's layout: a sample card drawn as the board draws
 *  it, bigger, with every side of every line under its title a place to drop. */
export function CardLayoutStage({
  lineCount,
  title,
  keepEnd,
  state,
  src,
  nodes,
  row,
  onRemoveLine,
  onAddLine,
  ...stage
}: CardLayoutStageProps) {
  const contentOf = (detail: CardDetail, right: boolean) =>
    cardDetailShows(detail, src, row) ? (
      <BoardCardDetail detail={detail} src={src} row={row} nodes={nodes} chip={right} />
    ) : null;
  const valueOf = (detail: CardDetail) => cardDetailText(detail, src, row);

  const sideOf = (line: number, side: RowSide) => (
    <RowLayoutStageSide
      key={side}
      stage={stage}
      line={line}
      side={side}
      nameLine={false}
      contentOf={contentOf}
      valueOf={valueOf}
    />
  );

  return (
    <RowLayoutStageFrame
      lineCount={lineCount}
      maxLines={MAX_LINES}
      noun="card"
      width={CARD_WIDTH}
      canRemove={() => lineCount > 1}
      onRemoveLine={onRemoveLine}
      onAddLine={onAddLine}
    >
      <div className="flex flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)]">
        <div
          className="flex min-w-0 items-center gap-1.5 px-3 pb-0.5 pt-2.5"
          title="The title, the agent's state and the eye always lead the card"
        >
          <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[var(--text-primary)]">
            <BoardCardTitleText text={title} keepEnd={keepEnd} />
          </span>
          <span className="flex shrink-0 items-center text-[11px] text-[var(--text-muted)]">
            <AgentStateIcon state={state} muted />
          </span>
        </div>
        <div className="flex min-w-0 flex-col gap-0.5 px-3 pb-2">
          {Array.from({ length: lineCount }, (_, i) => (
            <span
              key={i}
              data-row-line
              className="group/line flex min-h-4 min-w-0 items-center text-[11px] text-[var(--text-muted)]"
            >
              {SIDES.map((side) => sideOf(i, side))}
            </span>
          ))}
        </div>
      </div>
    </RowLayoutStageFrame>
  );
}

import type { CardView } from "../../boardCardLayout";
import { cardDetailShows, type CardNames } from "../../boardCardDetails";
import { useBoardCardSource } from "../../hooks/useBoardCardSource";
import { visibleLines } from "../../layoutLines";
import type { ProjectInfo } from "../../types";
import { BoardCardSide } from "./BoardCardSide";

interface BoardCardLinesProps {
  project: ProjectInfo;
  names: CardNames;
  view: CardView;
}

/** Under a card's title: the lines the Board cards layout gives it, each with
 *  only the details that have something to say for this card. */
export function BoardCardLines({ project, names, view }: BoardCardLinesProps) {
  const { src, nodes } = useBoardCardSource(project, names, view.row);
  const lines = visibleLines(view.lines, (d) => cardDetailShows(d, src, view.row), false);
  if (lines.length === 0) return <div className="pb-2" />;
  return (
    <div className="flex min-w-0 flex-col gap-0.5 px-3 pb-2 text-[11px] text-[var(--text-muted)]">
      {lines.map((line, i) => (
        <div key={i} className="flex min-w-0 items-center">
          <BoardCardSide details={line.left} right={false} src={src} row={view.row} nodes={nodes} />
          <BoardCardSide details={line.right} right src={src} row={view.row} nodes={nodes} />
        </div>
      ))}
    </div>
  );
}

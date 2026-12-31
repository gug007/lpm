import { useRef } from "react";
import { NARROW_CARD, narrowLines, type CardView } from "../../boardCardLayout";
import { cardDetailShows, type CardNames } from "../../boardCardDetails";
import { useBoardCardSource } from "../../hooks/useBoardCardSource";
import { useNarrowerThan } from "../../hooks/useNarrowerThan";
import { useProjectComputer } from "../../hooks/useProjectComputer";
import { visibleLines } from "../../layoutLines";
import type { ProjectInfo } from "../../types";
import { BoardCardSide } from "./BoardCardSide";

interface BoardCardLinesProps {
  project: ProjectInfo;
  names: CardNames;
  view: CardView;
}

/** Under a card's title: the lines the Board cards layout gives it, each with
 *  only the details that have something to say for this card. The first starts
 *  with the connected computer the agent works on, if it isn't this one. On a narrow card
 *  the task has a line of its own, so its name stays readable. */
export function BoardCardLines({ project, names, view }: BoardCardLinesProps) {
  const { src, nodes } = useBoardCardSource(project, names, view.row);
  const computer = useProjectComputer(project.name);
  const ref = useRef<HTMLDivElement>(null);
  const narrow = useNarrowerThan(ref, NARROW_CARD);
  const laidOut = narrow ? narrowLines(view.lines, view.title) : view.lines;
  const shown = visibleLines(laidOut, (d) => cardDetailShows(d, src, view.row), false);
  const lines = shown.length === 0 && computer ? [{ left: [], right: [] }] : shown;
  return (
    <div ref={ref} className="flex min-w-0 flex-col gap-0.5 px-3 pb-2 text-[11px] text-[var(--text-muted)]">
      {lines.map((line, i) => (
        <div key={i} className="flex min-w-0 items-center">
          <BoardCardSide
            details={line.left}
            right={false}
            src={src}
            row={view.row}
            nodes={nodes}
            computer={i === 0 ? computer : null}
          />
          <BoardCardSide details={line.right} right src={src} row={view.row} nodes={nodes} />
        </div>
      ))}
    </div>
  );
}

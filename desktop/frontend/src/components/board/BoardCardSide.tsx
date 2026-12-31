import { Fragment } from "react";
import type { CardDetail } from "../../boardCardLayout";
import type { CardSource } from "../../boardCardDetails";
import type { SidebarRowLayout } from "../../sidebarRowLayout";
import type { RowBuiltInNodes } from "../SidebarRowDetail";
import type { ConnectedPeer } from "../../peer/route";
import { BoardCardComputer } from "./BoardCardComputer";
import { BoardCardDetail } from "./BoardCardDetail";

interface BoardCardSideProps {
  details: CardDetail[];
  right: boolean;
  src: CardSource;
  row: SidebarRowLayout;
  nodes: RowBuiltInNodes;
  // The connected computer it runs on, which leads the side.
  computer?: ConnectedPeer | null;
}

/** One side of a line under a card's title. The left one runs as text with
 *  "·" between and gives way when the card is narrow; the right one keeps its
 *  details whole at the line's end. */
export function BoardCardSide({ details, right, src, row, nodes, computer }: BoardCardSideProps) {
  if (details.length === 0 && !computer) return null;
  return (
    <span className={right ? "ml-auto flex shrink-0 items-center gap-1.5 pl-1.5" : "flex min-w-0 items-center gap-1.5"}>
      {computer && <BoardCardComputer computer={computer} />}
      {details.map((detail, i) => (
        <Fragment key={detail}>
          {!right && (i > 0 || computer) && <span aria-hidden="true">·</span>}
          <BoardCardDetail detail={detail} src={src} row={row} nodes={nodes} chip={right} />
        </Fragment>
      ))}
    </span>
  );
}

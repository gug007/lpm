import type { CardDetail } from "../../boardCardLayout";
import type { CardSource } from "../../boardCardDetails";
import type { SidebarRowLayout } from "../../sidebarRowLayout";
import { SidebarRowDetail, type RowBuiltInNodes } from "../SidebarRowDetail";

interface BoardCardDetailProps {
  detail: CardDetail;
  src: CardSource;
  row: SidebarRowLayout;
  nodes: RowBuiltInNodes;
  // At a line's right end, where a pull request reads as a small chip.
  chip: boolean;
}

/** One detail under a card's title: a name only a card has, or one a project's
 *  sidebar row shows, drawn as the row draws it. */
export function BoardCardDetail({ detail, src, row, nodes, chip }: BoardCardDetailProps) {
  switch (detail) {
    case "task":
    case "project":
      return (
        <span
          className={`min-w-0 truncate ${(detail === "task" && src.taskTone) || "text-[var(--text-secondary)]"}`}
          title={src[detail]}
        >
          {src[detail]}
        </span>
      );
    case "agent":
      return <span className="min-w-0 truncate">{src.agent}</span>;
    default:
      return <SidebarRowDetail detail={detail} data={src.data} layout={row} builtIns={nodes} chip={chip} />;
  }
}

import type { CardDetail } from "./boardCardLayout";
import { detailShows, detailText, type RowBuiltIns, type RowData } from "./sidebarRowDetails";
import type { SidebarRowLayout } from "./sidebarRowLayout";

/** The names only a card has. */
export interface CardNames {
  task: string;
  // The number of a forked session, marked in front of its task.
  fork?: number;
  project: string;
  agent: string;
  // The colour of the agent's state, which the task takes under a card named
  // by its project, as an agent's row does in the sidebar.
  taskTone?: string;
}

/** What one card's details read: its names and its project's row data. */
export interface CardSource extends CardNames {
  data: RowData;
  flags: RowBuiltIns;
}

export function cardDetailShows(detail: CardDetail, src: CardSource, row: SidebarRowLayout): boolean {
  switch (detail) {
    case "task":
    case "project":
    case "agent":
      return src[detail] !== "";
    default:
      return detailShows(detail, src.data, src.flags, row);
  }
}

/** A detail as plain text for the builder's tray: empty when the card would
 *  show nothing, left out for one drawn from elsewhere. */
export function cardDetailText(detail: CardDetail, src: CardSource, row: SidebarRowLayout): string | undefined {
  switch (detail) {
    case "task":
    case "project":
    case "agent":
      return src[detail];
    default:
      return detailText(detail, src.data, src.flags, row);
  }
}

import type { Virtualizer } from "@tanstack/react-virtual";
import type { LeftPlace } from "../../conversation/leftPlace";
import type { ConversationRow } from "../../conversation/rows";
import { entryOf } from "../../conversation/viewRows";

export type TopRow = Pick<LeftPlace, "row" | "entry" | "top">;

/**
 * The row at the top of the screen, as the list has it: by the time a chat is
 * told it goes, the page can already be laid out with the next tab beside it.
 */
export function topRow(list: Virtualizer<HTMLDivElement, HTMLDivElement>, rows: ConversationRow[]): TopRow | undefined {
  const offset = list.scrollOffset ?? 0;
  const at = list.getVirtualItemForOffset(offset);
  if (!at) return undefined;
  const entry = nearestEntry(rows, at.index);
  return entry === undefined ? undefined : { row: rows[at.index].id, entry, top: at.start - offset };
}

// A day line, a video and such start with no entry of their own: the one above
// them is there whenever they are.
function nearestEntry(rows: ConversationRow[], index: number): string | undefined {
  for (let i = index; i >= 0; i--) {
    const entry = entryOf(rows[i]);
    if (entry !== undefined) return entry;
  }
  return rows.slice(index).map(entryOf).find((entry) => entry !== undefined);
}

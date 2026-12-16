import type { ConversationRow } from "./rows";

// A message the reader pinned, as the computer running the chat keeps it
// (agent_conversation_pins.rs): how it starts and goes on, since one far back
// isn't loaded with the conversation.
export interface ChatPin {
  /** The entry's. */
  id: string;
  /** The entry's, in epoch ms. */
  at?: number;
  label: string;
  preview?: string;
}

export interface PlacedPin {
  pin: ChatPin;
  /** The row its message is in; absent while it isn't loaded. */
  row?: string;
  /** Its message is folded into that row with a finished turn's work. */
  folded?: true;
}

// The pins in the conversation's order: the ones further back than what's
// loaded, then the rest where their messages are. A pin whose message should be
// there and isn't was rewound away, and is left out: one from after `since`, when
// the oldest entry loaded was written, or any once everything is loaded.
export function placePins(
  pins: readonly ChatPin[],
  rows: readonly ConversationRow[],
  more: boolean,
  since = Infinity,
): PlacedPin[] {
  if (pins.length === 0) return [];
  const left = new Map(pins.map((pin) => [pin.id, pin]));
  const placed: PlacedPin[] = [];
  const take = (id: string, row: string, folded: boolean) => {
    const pin = left.get(id);
    if (!pin) return;
    left.delete(id);
    placed.push(folded ? { pin, row, folded } : { pin, row });
  };
  const look = (row: ConversationRow, id: string, folded: boolean) => {
    if (row.kind === "work" && !row.open) for (const inner of row.work.rows) look(inner, id, true);
    if (row.kind !== "item") return;
    for (const piece of row.lead ?? []) take(piece.id, id, folded);
    take(row.item.id, id, folded);
  };
  for (const row of rows) {
    if (left.size === 0) break;
    look(row, row.id, false);
  }
  const unloaded = more ? [...left.values()].filter((pin) => (pin.at ?? 0) <= since) : [];
  return [...unloaded.map((pin) => ({ pin })), ...placed];
}

// Which pin the bar shows: the last one that starts above the top of the
// screen, so going to it shows the one before next. With none above, the last of
// all, which brings the reader round again.
export function pinAbove(starts: readonly number[], top: number): number {
  const above = starts.findLastIndex((start) => start < top);
  return above === -1 ? starts.length - 1 : above;
}

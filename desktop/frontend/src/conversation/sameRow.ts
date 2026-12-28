import { sameMeta } from "./replyMeta";
import { sameRecap } from "./stopRecap";
import type { ConversationRow, StepEntry } from "./rows";
import type { TextItem, ToolItem } from "./types";

// Whether a row draws the same as before: entries the feed didn't change keep
// their identity, so a view needn't draw them again.
export function sameRow(a: ConversationRow, b: ConversationRow): boolean {
  if (a.kind !== b.kind || a.id !== b.id || a.inWork !== b.inWork) return false;
  switch (a.kind) {
    case "item":
      return (
        a.item === (b as typeof a).item &&
        a.reply === (b as typeof a).reply &&
        a.latest === (b as typeof a).latest &&
        sameItems(a.lead, (b as typeof a).lead) &&
        sameMeta(a.meta, (b as typeof a).meta) &&
        sameRecap(a.recap, (b as typeof a).recap)
      );
    case "agent":
    case "proposal":
      return a.item === (b as typeof a).item;
    case "agents":
      return sameItems(a.items, (b as typeof a).items);
    case "plan":
      return a.todos === (b as typeof a).todos;
    case "steps":
      return (
        a.over === (b as typeof a).over &&
        a.joins?.above === (b as typeof a).joins?.above &&
        a.joins?.below === (b as typeof a).joins?.below &&
        sameSteps(a.steps, (b as typeof a).steps)
      );
    case "work": {
      // Its totals all come from the calls its rows hold.
      const other = (b as typeof a).work;
      return (
        a.open === (b as typeof a).open &&
        a.work.worked === other.worked &&
        a.work.rows.length === other.rows.length &&
        a.work.rows.every((row, i) => sameRow(row, other.rows[i]))
      );
    }
    case "day":
      return a.label === (b as typeof a).label;
    case "gap":
      return a.hours === (b as typeof a).hours;
    case "fork": {
      const other = (b as typeof a).mark;
      return a.mark.label === other.label && a.mark.at === other.at && a.mark.tab === other.tab;
    }
    case "turnEnd":
      return JSON.stringify(a.end) === JSON.stringify((b as typeof a).end);
    case "videos":
      return a.ids.join("\n") === (b as typeof a).ids.join("\n");
  }
}

export const sameItems = (a: (TextItem | ToolItem)[] = [], b: (TextItem | ToolItem)[] = []) =>
  a.length === b.length && a.every((item, i) => item === b[i]);

function sameSteps(a: StepEntry[], b: StepEntry[]): boolean {
  return (
    a.length === b.length &&
    a.every((entry, i) => {
      const other = b[i];
      if (entry.kind === "tool") return other.kind === "tool" && entry.item === other.item;
      return other.kind === entry.kind && sameItems(entry.calls, other.calls);
    })
  );
}

// Whether entry `id` is in `row`, folded away or not. A work line whose rows are
// drawn under it leaves them to say.
export function rowHolds(row: ConversationRow, id: string): boolean {
  switch (row.kind) {
    case "item":
      return row.item.id === id || !!row.lead?.some((piece) => piece.id === id);
    case "agent":
    case "proposal":
      return row.item.id === id;
    case "agents":
      return row.items.some((item) => item.id === id);
    case "plan":
      return row.id === id;
    case "steps":
      return row.steps.some((entry) =>
        entry.kind === "tool" ? entry.item.id === id : entry.calls.some((call) => call.id === id),
      );
    case "work":
      return !row.open && row.work.rows.some((inner) => rowHolds(inner, id));
    default:
      return false;
  }
}

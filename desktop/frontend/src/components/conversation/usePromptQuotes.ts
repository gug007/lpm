import { useMemo, useRef, type RefObject } from "react";
import { plainText } from "../../conversation/plainText";
import { rowHolds, type ConversationRow } from "../../conversation/rows";
import type { ConversationItem, TextItem } from "../../conversation/types";
import type { ConversationRowsPlace } from "./ConversationRows";
import type { KeptFolds } from "./keptFolds";
import { useToEntry } from "./useToEntry";

// The reply a quote in a prompt came from.
export interface QuoteSource {
  id: string;
  at?: number;
  agent: string;
}

// Enough of a quote to find it by.
const QUOTE_CHARS = 120;

const squash = (text: string) => plainText(text).toLowerCase();

// Entries keep their identity from frame to frame, so each reply is squashed once.
const squashed = new WeakMap<TextItem, string>();
function squashedReply(item: TextItem): string {
  let text = squashed.get(item);
  if (text === undefined) {
    text = squash(item.text);
    squashed.set(item, text);
  }
  return text;
}

// Where a prompt's quote came from, and the way back to it. Read from the
// newest list when asked, so a prompt isn't drawn again as the list grows. A
// reply folded into a turn's work, or in work that isn't among the rows
// `shown`, has that work opened first.
export function usePromptQuotes(
  items: ConversationItem[],
  rows: ConversationRow[],
  shown: ConversationRow[],
  kept: KeptFolds,
  place: RefObject<ConversationRowsPlace | null>,
  leaveEnd: () => void,
  agent: string,
) {
  const toEntry = useToEntry(kept, place, leaveEnd);
  const latest = useRef({ items, rows, shown, agent });
  latest.current = { items, rows, shown, agent };
  return useMemo(
    () => ({
      quoteSource: (quote: string, prompt: string): QuoteSource | null => {
        const { items, agent } = latest.current;
        const want = squash(quote).slice(0, QUOTE_CHARS);
        if (!want) return null;
        const before = items.findIndex((item) => item.id === prompt);
        for (let i = (before === -1 ? items.length : before) - 1; i >= 0; i--) {
          const item = items[i];
          if (item.kind === "text" && squashedReply(item).includes(want)) return { id: item.id, at: item.at, agent };
        }
        return null;
      },
      showItem: (id: string) => {
        const holder = (among: ConversationRow[]) => among.find((r) => rowHolds(r, id));
        const row = holder(latest.current.shown) ?? holder(latest.current.rows);
        if (!row) return;
        const folded = row.kind === "work" && !row.open;
        toEntry(id, row.id, folded ? () => holder(latest.current.shown)?.id : undefined);
      },
    }),
    [toEntry],
  );
}

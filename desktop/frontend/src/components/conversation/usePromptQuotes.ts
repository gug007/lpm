import { useMemo, useRef, type RefObject } from "react";
import { plainText } from "../../conversation/plainText";
import { rowHolds, type ConversationRow } from "../../conversation/rows";
import type { ConversationItem, TextItem } from "../../conversation/types";
import type { ConversationRowsPlace } from "./ConversationRows";
import type { KeptFolds } from "./keptFolds";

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
// reply in work that isn't among the rows `shown` has that work opened first.
export function usePromptQuotes(
  items: ConversationItem[],
  rows: ConversationRow[],
  shown: ConversationRow[],
  kept: KeptFolds,
  place: RefObject<ConversationRowsPlace | null>,
  agent: string,
) {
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
        const { rows, shown } = latest.current;
        const row = shown.find((r) => rowHolds(r, id));
        if (row) {
          place.current?.toRow(row.id);
          return;
        }
        const left = rows.find((r) => rowHolds(r, id));
        if (!left) return;
        kept.show(left.id);
        requestAnimationFrame(() => place.current?.toRow(left.id));
      },
    }),
    [place, kept],
  );
}

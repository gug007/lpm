import { useMemo, useState } from "react";
import { count } from "../../count";
import { foldDiff, wordChanges } from "../../conversation/diffFold";
import { parseDiffRows } from "../diffRows";
import { ConversationDiffLine } from "./ConversationDiffLine";
import { ROW_HOVER } from "./conversationScope";

// A diff as lines with their numbers: unchanged lines away from any change
// folded until asked for, and the words that changed within a line marked.
export function ConversationDiff({ text }: { text: string }) {
  const rows = useMemo(() => parseDiffRows(text), [text]);
  const entries = useMemo(() => foldDiff(rows), [rows]);
  const words = useMemo(() => wordChanges(rows), [rows]);
  const [opened, setOpened] = useState<ReadonlySet<number>>(() => new Set());
  return (
    <div className="select-text overflow-x-auto py-1 font-mono text-[12px] leading-[1.6]">
      {entries.map((entry) =>
        entry.kind === "row" ? (
          <ConversationDiffLine key={entry.index} row={entry.row} span={words.get(entry.index)} />
        ) : opened.has(entry.id) ? (
          entry.rows.map(({ row, index }) => <ConversationDiffLine key={index} row={row} />)
        ) : (
          <button
            key={`fold:${entry.id}`}
            type="button"
            onClick={() => setOpened(new Set(opened).add(entry.id))}
            className={`block w-full px-2.5 text-left text-[var(--text-muted)] ${ROW_HOVER}`}
          >
            ⋯ {count(entry.rows.length, "unchanged line", "unchanged lines")}
          </button>
        ),
      )}
    </div>
  );
}

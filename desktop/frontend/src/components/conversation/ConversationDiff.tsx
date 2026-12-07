import { useMemo, useState } from "react";
import { count } from "../../count";
import { foldDiff, wordChanges } from "../../conversation/diffFold";
import { parseDiffRows, type DiffRow } from "../diffRows";
import { useRowTokens } from "../syntaxTokens";
import { ConversationDiffLine } from "./ConversationDiffLine";
import { ROW_HOVER } from "./conversationScope";

// A diff as lines with their numbers: unchanged lines away from any change
// folded until asked for, and the words that changed within a line marked.
// `rows` instead of `text` when they're read already; with `path`, the code is
// coloured as that file's language; `whole` folds nothing, for a file's lines.
export function ConversationDiff({
  text = "",
  rows: read,
  path,
  whole = false,
}: {
  text?: string;
  rows?: DiffRow[];
  path?: string;
  whole?: boolean;
}) {
  const rows = useMemo(() => read ?? parseDiffRows(text), [read, text]);
  const entries = useMemo(
    () => (whole ? rows.map((row, index) => ({ kind: "row" as const, row, index })) : foldDiff(rows)),
    [rows, whole],
  );
  const words = useMemo(() => wordChanges(rows), [rows]);
  const tokens = useRowTokens(rows, path);
  const [opened, setOpened] = useState<ReadonlySet<number>>(() => new Set());
  return (
    <div className="select-text overflow-x-auto py-1 font-mono text-[12px] leading-[1.6]">
      {entries.map((entry) =>
        entry.kind === "row" ? (
          <ConversationDiffLine
            key={entry.index}
            row={entry.row}
            span={words.get(entry.index)}
            tokens={tokens.get(entry.index)}
          />
        ) : opened.has(entry.id) ? (
          entry.rows.map(({ row, index }) => <ConversationDiffLine key={index} row={row} tokens={tokens.get(index)} />)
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

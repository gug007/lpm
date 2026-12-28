import { Fragment, useMemo, useState, type MouseEvent } from "react";
import { count } from "../../count";
import { foldDiff, wordChanges } from "../../conversation/diffFold";
import { parseDiffRows, type DiffRow } from "../diffRows";
import { useCodeWrap } from "../codeWrap";
import { DiffLineComment } from "../review/DiffLineComment";
import { useRowTokens } from "../syntaxTokens";
import { ConversationDiffLine } from "./ConversationDiffLine";
import { ROW_HOVER } from "./conversationScope";
import { commentKey, useDiffComments } from "./useDiffComments";

// A diff as lines with their numbers: unchanged lines away from any change
// folded until asked for, and the words that changed within a line marked.
// `rows` instead of `text` when they're read already; with `path`, the code is
// coloured as that file's language; `whole` folds nothing, for a file's lines.
// `commentable` lets the gutter of a numbered line start a comment for the agent.
// `compact`, for the sidebar, it's smaller and its long lines always wrap.
export function ConversationDiff({
  text = "",
  rows: read,
  path,
  whole = false,
  commentable = false,
  compact = false,
}: {
  text?: string;
  rows?: DiffRow[];
  path?: string;
  whole?: boolean;
  commentable?: boolean;
  compact?: boolean;
}) {
  const rows = useMemo(() => read ?? parseDiffRows(text), [read, text]);
  const entries = useMemo(
    () => (whole ? rows.map((row, index) => ({ kind: "row" as const, row, index })) : foldDiff(rows)),
    [rows, whole],
  );
  const words = useMemo(() => wordChanges(rows), [rows]);
  const tokens = useRowTokens(rows, path);
  const [opened, setOpened] = useState<ReadonlySet<number>>(() => new Set());
  const wrap = useCodeWrap() || compact;
  const notes = useDiffComments(commentable ? path : undefined);

  const onClick = notes
    ? (event: MouseEvent) => {
        const at = (event.target as HTMLElement).closest<HTMLElement>("[data-comment]")?.dataset.comment;
        if (at !== undefined) notes.start(rows[Number(at)]);
      }
    : undefined;
  const line = (row: DiffRow, index: number, span?: ReturnType<typeof words.get>) => {
    const key = notes ? commentKey(row) : null;
    const ids = key === null ? undefined : notes?.anchored.get(key);
    return (
      <Fragment key={index}>
        <ConversationDiffLine
          row={row}
          span={span}
          tokens={tokens.get(index)}
          comment={key === null ? undefined : index}
          wrap={wrap}
          compact={compact}
        />
        {ids && notes && (
          <div className="sticky left-0 flex flex-col gap-1.5 whitespace-normal px-2.5 py-1.5">
            {ids.map((id) => (
              <DiffLineComment key={id} project={notes.project} id={id} />
            ))}
          </div>
        )}
      </Fragment>
    );
  };

  return (
    <div data-code-rows="" onClick={onClick} className={`select-text py-1 font-mono ${compact ? "text-[10.5px] leading-[17px]" : "text-[12px] leading-[1.6]"} ${wrap ? "" : "overflow-x-auto"}`}>
      {entries.map((entry) =>
        entry.kind === "row" ? (
          line(entry.row, entry.index, words.get(entry.index))
        ) : opened.has(entry.id) ? (
          entry.rows.map(({ row, index }) => line(row, index))
        ) : (
          <button
            key={`fold:${entry.id}`}
            type="button"
            onClick={() => setOpened(new Set(opened).add(entry.id))}
            className={`block w-full select-none px-2.5 text-left text-[var(--text-muted)] ${ROW_HOVER}`}
          >
            ⋯ {count(entry.rows.length, "unchanged line", "unchanged lines")}
          </button>
        ),
      )}
    </div>
  );
}

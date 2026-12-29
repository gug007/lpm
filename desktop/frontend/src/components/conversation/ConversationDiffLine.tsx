import { memo } from "react";
import type { Span } from "../../conversation/diffFold";
import type { Token } from "../../highlight";
import { hunkLabel, type DiffRow } from "../diffRows";
import { ConversationLineText } from "./ConversationLineText";

const HUNK_TONE = "text-[var(--text-muted)] bg-[color-mix(in_srgb,var(--text-primary)_6%,transparent)]";

const ROW_TONE = {
  add: "bg-[color-mix(in_srgb,var(--accent-green)_14%,transparent)]",
  del: "bg-[color-mix(in_srgb,var(--accent-red)_14%,transparent)]",
  ctx: "",
} as const;

const WORD_TONE = {
  add: "rounded-sm bg-[color-mix(in_srgb,var(--accent-green)_32%,transparent)]",
  del: "rounded-sm bg-[color-mix(in_srgb,var(--accent-red)_32%,transparent)]",
  ctx: "",
} as const;

const GUTTER_TONE = {
  add: "text-[var(--accent-green-text)]",
  del: "text-[var(--accent-red-text)]",
  ctx: "text-[var(--text-muted)]",
} as const;

const SIGN = { add: "+", del: "−", ctx: " " } as const;

// The + that starts a comment on the line, over the gutter while the row is hovered.
const COMMENTABLE =
  "relative cursor-pointer before:absolute before:left-1 before:top-1/2 before:hidden before:size-3.5 before:-translate-y-1/2 before:items-center before:justify-center before:rounded-[3px] before:bg-[var(--accent-blue)] before:font-sans before:text-[11px] before:font-semibold before:leading-none before:text-white before:content-['+'] group-hover/row:before:flex";

// One line of a diff, its changed words marked when `span` says which, in its
// syntax colours when `tokens` has them. With `comment`, the row's index, its
// gutter starts a comment on it. The number and the sign are drawn, not
// written, so selecting and copying takes the code alone. With `wrap`, a long
// line goes on under its own text.
export const ConversationDiffLine = memo(function ConversationDiffLine({
  row,
  span,
  tokens,
  comment,
  wrap,
  compact = false,
}: {
  row: DiffRow;
  span?: Span;
  tokens?: Token[];
  comment?: number;
  wrap: boolean;
  compact?: boolean;
}) {
  if (row.kind === "hunk") return <div className={`select-none px-2.5 ${HUNK_TONE}`}>{hunkLabel(row)}</div>;
  if (row.kind === "note") return <div className="select-none px-2.5 text-[var(--text-muted)]">{row.text}</div>;
  return (
    <div className={`group/row flex ${wrap ? "whitespace-pre-wrap" : "whitespace-pre"} ${ROW_TONE[row.type]}`}>
      <span
        data-comment={comment}
        data-line={row.newNo ?? row.oldNo}
        title={comment === undefined ? undefined : "Comment on this line"}
        className={`${compact ? "w-7 pr-1.5" : "w-10 pr-2.5"} shrink-0 select-none text-right tabular-nums after:content-[attr(data-line)] ${GUTTER_TONE[row.type]} ${comment === undefined ? "" : COMMENTABLE}`}
      />
      <span
        data-sign={SIGN[row.type]}
        className="w-[2ch] shrink-0 select-none text-[var(--text-primary)] before:content-[attr(data-sign)]"
      />
      <span className={`pr-2.5 text-[var(--text-primary)] ${wrap ? "min-w-0 flex-1 [overflow-wrap:anywhere]" : ""}`}>
        {row.text ? (
          <ConversationLineText text={row.text} tokens={tokens} span={span} mark={WORD_TONE[row.type]} />
        ) : (
          <br />
        )}
      </span>
    </div>
  );
});

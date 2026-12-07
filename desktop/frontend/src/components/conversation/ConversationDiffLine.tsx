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

// One line of a diff, its changed words marked when `span` says which, in its
// syntax colours when `tokens` has them.
export function ConversationDiffLine({ row, span, tokens }: { row: DiffRow; span?: Span; tokens?: Token[] }) {
  if (row.kind === "hunk") return <div className={`px-2.5 ${HUNK_TONE}`}>{hunkLabel(row)}</div>;
  if (row.kind === "note") return <div className="px-2.5 text-[var(--text-muted)]">{row.text}</div>;
  return (
    <div className={`flex whitespace-pre ${ROW_TONE[row.type]}`}>
      <span className={`w-10 shrink-0 pr-2.5 text-right tabular-nums ${GUTTER_TONE[row.type]}`}>
        {row.newNo ?? row.oldNo}
      </span>
      <span className="pr-2.5 text-[var(--text-primary)]">
        {SIGN[row.type]}{" "}
        <ConversationLineText text={row.text} tokens={tokens} span={span} mark={WORD_TONE[row.type]} />
      </span>
    </div>
  );
}

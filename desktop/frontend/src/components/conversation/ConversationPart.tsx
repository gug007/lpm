import { hunkLabel, parseDiffRows } from "../diffRows";
import type { ConversationPart as Part } from "../../conversation/types";
import { CODE_FILL, PILL_BUTTON } from "./conversationScope";
import { ConversationMarkdown } from "./ConversationMarkdown";
import { useKept } from "./useKept";

const FOLD_LINES = 24;

const HUNK_TONE = "text-[var(--text-muted)] bg-[color-mix(in_srgb,var(--text-primary)_6%,transparent)]";

const ROW_TONE = {
  add: "bg-[color-mix(in_srgb,var(--accent-green)_14%,transparent)]",
  del: "bg-[color-mix(in_srgb,var(--accent-red)_14%,transparent)]",
  ctx: "",
} as const;

const GUTTER_TONE = {
  add: "text-[var(--accent-green-text)]",
  del: "text-[var(--accent-red-text)]",
  ctx: "text-[var(--text-muted)]",
} as const;

const SIGN = { add: "+", del: "−", ctx: " " } as const;

// One piece of what a step was given or returned: words, code or output, or a
// diff. Long code folds to its first lines until asked for whole, which is kept
// as `id` when there is one.
export function ConversationPart({ id, part }: { id?: string; part: Part }) {
  const [whole, setWhole] = useKept(id && `part:${id}`);
  const lines = part.text.replace(/\n+$/, "").split("\n");
  const folds = part.style !== "markdown" && lines.length > FOLD_LINES && !whole;
  const shown = folds ? lines.slice(0, FOLD_LINES) : lines;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {part.label && <span className="text-[11px] font-semibold text-[var(--text-muted)]">{part.label}</span>}
      {part.style === "markdown" ? (
        <ConversationMarkdown text={part.text} />
      ) : (
        <div className={`relative overflow-hidden rounded-md ${CODE_FILL}`}>
          {part.style === "diff" ? (
            <div className="select-text overflow-x-auto py-1 font-mono text-[12px] leading-[1.6]">
              {parseDiffRows(shown.join("\n")).map((row, i) =>
                row.kind === "hunk" ? (
                  <div key={i} className={`px-2.5 ${HUNK_TONE}`}>{hunkLabel(row)}</div>
                ) : row.kind === "note" ? (
                  <div key={i} className="px-2.5 text-[var(--text-muted)]">{row.text}</div>
                ) : (
                  <div key={i} className={`flex whitespace-pre ${ROW_TONE[row.type]}`}>
                    <span className={`w-10 shrink-0 pr-2.5 text-right tabular-nums ${GUTTER_TONE[row.type]}`}>
                      {row.newNo ?? row.oldNo}
                    </span>
                    <span className="pr-2.5 text-[var(--text-primary)]">
                      {SIGN[row.type]} {row.text}
                    </span>
                  </div>
                ),
              )}
            </div>
          ) : (
            <pre className="m-0 select-text overflow-x-auto whitespace-pre-wrap break-words px-2.5 py-2 font-mono text-[12px] leading-[1.55] text-[var(--text-primary)]">
              {shown.join("\n")}
            </pre>
          )}
          {folds && (
            <div className="absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-[var(--terminal-bg)] to-transparent pb-1.5 pt-6">
              <button
                type="button"
                onClick={() => setWhole(true)}
                className={PILL_BUTTON}
              >
                Show all {lines.length} lines
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

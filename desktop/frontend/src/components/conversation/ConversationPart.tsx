import type { ConversationPart as Part } from "../../conversation/types";
import { CODE_FILL, PILL_BUTTON } from "./conversationScope";
import { ConversationDiff } from "./ConversationDiff";
import { ConversationDiffHeader, type DiffFile } from "./ConversationDiffHeader";
import { ConversationMarkdown } from "./ConversationMarkdown";
import { useKept } from "./useKept";

const FOLD_LINES = 24;

// One piece of what a step was given or returned: words, code or output, or a
// diff, under the file it's of when that's `file`. Long code folds to its first
// lines until asked for whole, which is kept as `id` when there is one.
export function ConversationPart({ id, part, file }: { id?: string; part: Part; file?: DiffFile }) {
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
          {file && <ConversationDiffHeader file={file} />}
          {part.style === "diff" ? (
            <ConversationDiff text={shown.join("\n")} />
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

import { useMemo } from "react";
import type { ConversationPart as Part } from "../../conversation/types";
import { fileRows } from "../diffRows";
import { CODE_FILL, PILL_BUTTON } from "./conversationScope";
import { ConversationDiff } from "./ConversationDiff";
import { ConversationDiffHeader, type DiffFile } from "./ConversationDiffHeader";
import { ConversationMarkdown } from "./ConversationMarkdown";
import { ConversationPartCopy } from "./ConversationPartCopy";
import { useKept } from "./useKept";

const FOLD_LINES = 24;

// One piece of what a step was given or returned: words, code or output, or a
// diff, under the file it's of when that's `file`. Long code folds to its first
// lines until asked for whole, which is kept as `id` when there is one; with
// `tail`, a command's output, to its last, where it says how it went. With
// `path`, the file a diff or a file's contents are of, their code is coloured.
// `commentable`, for an edit already made, lets its lines take comments.
export function ConversationPart({
  id,
  part,
  file,
  path,
  commentable = false,
  tail = false,
  foldLines = FOLD_LINES,
}: {
  id?: string;
  part: Part;
  file?: DiffFile;
  path?: string;
  commentable?: boolean;
  tail?: boolean;
  /** How many lines show before it folds. */
  foldLines?: number;
}) {
  const [whole, setWhole] = useKept(id && `part:${id}`);
  const lines = part.text.replace(/\n+$/, "").split("\n");
  const folds = part.style !== "markdown" && lines.length > foldLines && !whole;
  const shown = !folds ? lines : tail ? lines.slice(-foldLines) : lines.slice(0, foldLines);
  const earlier = lines.length - foldLines;
  const text = shown.join("\n");
  const contents = !!path && part.style === "code" && part.label === "Contents";
  const rows = useMemo(() => (contents ? fileRows(text) : undefined), [contents, text]);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {part.label && (
        <div className="flex min-w-0 items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[var(--text-muted)]">{part.label}</span>
          {part.style !== "markdown" && <ConversationPartCopy text={part.text} label={part.label} />}
        </div>
      )}
      {part.style === "markdown" ? (
        <ConversationMarkdown text={part.text} />
      ) : (
        <div className={`relative overflow-hidden rounded-md ${CODE_FILL}`}>
          {file && <ConversationDiffHeader file={file} />}
          {part.style === "diff" ? (
            <ConversationDiff text={text} path={path} commentable={commentable} />
          ) : rows ? (
            <ConversationDiff rows={rows} path={path} whole commentable={commentable} />
          ) : (
            <pre className="m-0 select-text overflow-x-auto whitespace-pre-wrap break-words px-2.5 py-2 font-mono text-[12px] leading-[1.55] text-[var(--text-primary)]">
              {text}
            </pre>
          )}
          {folds && (
            <div
              data-folded-lines={earlier}
              className={`absolute inset-x-0 flex justify-center from-[var(--terminal-bg)] to-transparent ${tail ? "top-0 bg-gradient-to-b pb-6 pt-1.5" : "bottom-0 bg-gradient-to-t pb-1.5 pt-6"}`}
            >
              <button type="button" onClick={() => setWhole(true)} className={PILL_BUTTON}>
                {tail ? `Show ${earlier} earlier ${earlier === 1 ? "line" : "lines"}` : `Show all ${lines.length} lines`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

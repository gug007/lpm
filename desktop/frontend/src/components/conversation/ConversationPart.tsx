import { useMemo } from "react";
import { partText } from "../../conversation/cutPart";
import type { ConversationPart as Part } from "../../conversation/types";
import { diffOffersWrap, hasLongLine } from "../codeWrap";
import { CodeWrapButton } from "../CodeWrapButton";
import { CommandText } from "../CommandText";
import { fileRows, firstChangedLine, parseDiffRows } from "../diffRows";
import { CODE_FILL, PILL_BUTTON } from "./conversationScope";
import { ConversationDiff } from "./ConversationDiff";
import { ConversationDiffHeader, type DiffFile } from "./ConversationDiffHeader";
import { ConversationMarkdown } from "./ConversationMarkdown";
import { ConversationPartCopy } from "./ConversationPartCopy";
import { ConversationPartCut } from "./ConversationPartCut";
import { useKept } from "./useKept";
import type { PartRest } from "./useStepParts";

const FOLD_LINES = 24;

function foldWords(hidden: number, all: number, tail: boolean, cut: boolean): string {
  const lines = hidden === 1 ? "line" : "lines";
  if (tail) return `Show ${hidden} earlier ${lines}`;
  return cut ? `Show ${hidden} more ${lines}` : `Show all ${all} lines`;
}

// One piece of what a step was given or returned: words, code or output, or a
// diff, under the file it's of when that's `file`. Long code folds to its first
// lines until asked for whole, which is kept as `id` when there is one; with
// `tail`, a command's output, to its last, where it says how it went. With
// `path`, the file a diff or a file's contents are of, their code is coloured.
// `edit`, the one already made that it shows, lets its lines take comments. A part
// that's cut says how much is missing, and `rest` reads it. `titled`, what it's
// under already says what it is, so its label goes and Copy sits in its box.
export function ConversationPart({
  id,
  part,
  file,
  path,
  edit,
  tail = false,
  foldLines = FOLD_LINES,
  rest,
  titled = false,
  command = false,
}: {
  id?: string;
  part: Part;
  file?: DiffFile;
  path?: string;
  edit?: string;
  tail?: boolean;
  /** How many lines show before it folds. */
  foldLines?: number;
  rest?: PartRest;
  titled?: boolean;
  /** A command the agent asks to run. */
  command?: boolean;
}) {
  const [whole, setWhole] = useKept(id && `part:${id}`);
  const held = partText(part);
  const lines = held.replace(/\n+$/, "").split("\n");
  const boxed = part.style !== "markdown";
  const folds = boxed && lines.length > foldLines && !whole;
  const shown = !folds ? lines : tail ? lines.slice(-foldLines) : lines.slice(0, foldLines);
  const hidden = lines.length - foldLines;
  const text = shown.join("\n");
  const contents = !!path && part.style === "code" && part.label === "Contents";
  const rows = useMemo(() => (contents ? fileRows(text) : undefined), [contents, text]);
  const wraps = useMemo(
    () => (part.style === "diff" ? diffOffersWrap(held) : contents && hasLongLine(held)),
    [part.style, contents, held],
  );
  const cut = (part.earlier || part.later) && (
    <ConversationPartCut part={part} boxed={boxed} load={rest && (() => rest.show().then(() => setWhole(true)))} />
  );
  const bare = titled && boxed;
  const copy = part.label && (
    <ConversationPartCopy text={held} label={part.label} read={cut ? rest?.read : undefined} />
  );
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {part.label && !bare && (
        <div className="flex min-w-0 items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[var(--text-muted)]">{part.label}</span>
          {boxed && (
            <span className="flex shrink-0 items-center gap-0.5">
              {wraps && !file && <CodeWrapButton />}
              {copy}
            </span>
          )}
        </div>
      )}
      {part.style === "markdown" ? (
        <>
          {part.earlier && cut}
          <ConversationMarkdown text={held} />
          {part.later && cut}
        </>
      ) : (
        <div className={`overflow-hidden rounded-md ${CODE_FILL}`}>
          {file && (
            <ConversationDiffHeader
              file={file}
              wraps={wraps}
              changedAt={part.style === "diff" ? () => firstChangedLine(parseDiffRows(held)) : undefined}
            />
          )}
          {part.earlier && cut}
          <div className={bare && copy ? "relative pr-8" : "relative"}>
            {bare && copy && <span className="absolute right-1 top-[9px] z-10">{copy}</span>}
            {part.style === "diff" ? (
              <ConversationDiff text={text} path={path} edit={edit} />
            ) : rows ? (
              <ConversationDiff rows={rows} path={path} whole edit={edit} />
            ) : (
              <pre className="m-0 select-text overflow-x-auto whitespace-pre-wrap break-words px-2.5 py-2 font-mono text-[12px] leading-[1.55] text-[var(--text-primary)]">
                {command ? <CommandText text={text} /> : text}
              </pre>
            )}
            {folds && (
              <div
                data-folded-lines={hidden}
                className={`absolute inset-x-0 flex justify-center from-[var(--terminal-bg)] to-transparent ${tail ? "top-0 bg-gradient-to-b pb-6 pt-1.5" : "bottom-0 bg-gradient-to-t pb-1.5 pt-6"}`}
              >
                <button type="button" onClick={() => setWhole(true)} className={PILL_BUTTON}>
                  {foldWords(hidden, lines.length, tail, !!part.later)}
                </button>
              </div>
            )}
          </div>
          {part.later && cut}
        </div>
      )}
    </div>
  );
}

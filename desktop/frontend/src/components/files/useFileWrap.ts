import { basename } from "../../path";
import { isSourceImage, mediaKind } from "../fileMedia";
import type { OpenFile } from "./useFileBuffer";
import type { FileView } from "./useFileView";
import { useStoredFlag } from "./useStoredFlag";

const PROSE_KEY = "lpm:filesWrapText";
const CODE_KEY = "lpm:filesWrapCode";

const PROSE_EXT_RE = /\.(md|markdown|mdown|mdx|mdc|txt|text|rst|adoc|asciidoc)$/i;
const PROSE_NAME_RE = /^(readme|licen[cs]e|copying|notice|authors|contributors|changelog|changes|todo|notes)$/i;

/** Markdown and plain text: a paragraph a line, rather than code or data. */
export function isProsePath(path: string): boolean {
  return PROSE_EXT_RE.test(path) || PROSE_NAME_RE.test(basename(path));
}

// Whether the open file shows as lines of text, which can wrap.
function showsLines(file: OpenFile, view: FileView, deleted: boolean): boolean {
  if (file.loading || view === "preview" || view === "picture") return false;
  if (view === "diff" && deleted) return true;
  if (file.error !== null || file.binary || file.tooLarge) return false;
  return isSourceImage(file.path) || mediaKind(file.path) === null;
}

// Whether the open file's long lines wrap: text does and code doesn't until
// told otherwise, each remembered for the next file of its kind.
export function useFileWrap(file: OpenFile | null, view: FileView, deleted: boolean) {
  const [prose, setProse] = useStoredFlag(PROSE_KEY, true);
  const [code, setCode] = useStoredFlag(CODE_KEY, false);
  const text = !!file && isProsePath(file.path);
  return {
    on: text ? prose : code,
    // Null where there are no lines to wrap.
    set: file && showsLines(file, view, deleted) ? (text ? setProse : setCode) : null,
  };
}

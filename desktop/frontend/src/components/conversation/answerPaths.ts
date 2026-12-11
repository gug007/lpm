import type { Root } from "mdast";
import { folderName } from "../../path";
import { isWindows } from "../../platform";
import {
  NAME_RE,
  PATH_RE,
  POSITION,
  WIN_PATH_RE,
  position,
  type PrintedPath,
} from "../terminal/pathLinkProvider";

// A path the agent wrote. A bare file name (`FileViewer.tsx`) is one only when
// the project has a file by that name, so prose like `Node.js` stays plain.
export interface AnswerPath extends PrintedPath {
  bare: boolean;
}

export interface PathPiece {
  start: number;
  end: number;
  path: AnswerPath;
}

// The paths in a run of text, by the terminal's rules, so a path opens here
// wherever a click on it there would.
export function pathPieces(text: string, windows = isWindows): PathPiece[] {
  const pieces: PathPiece[] = [];
  const take = (re: RegExp, bare: boolean) => {
    for (const m of text.matchAll(re)) {
      const start = m.index;
      const end = start + m[0].length;
      if (pieces.some((p) => start < p.end && end > p.start)) continue;
      pieces.push({ start, end, path: { raw: m[1], ...position(m.slice(2)), bare } });
    }
  };
  if (windows) take(WIN_PATH_RE, false);
  take(PATH_RE, false);
  take(NAME_RE, true);
  return pieces.sort((a, b) => a.start - b.start);
}

// `text` as its plain runs and the paths between them.
export function splitByPaths(text: string): (string | PathPiece)[] {
  const out: (string | PathPiece)[] = [];
  let at = 0;
  for (const piece of pathPieces(text)) {
    if (piece.start > at) out.push(text.slice(at, piece.start));
    out.push(piece);
    at = piece.end;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

const SPACED = String.raw`[^\t"\`]* [^\t"\`]*\.[a-zA-Z]\w{0,9}`;
const SPACED_SPAN_RE = new RegExp(String.raw`^(?:file:\/\/(?=\/))?(~?\/[^\s/]${SPACED})${POSITION}$`);
const WIN_SPACED_SPAN_RE = new RegExp(String.raw`^(?:file:\/\/\/)?([A-Za-z]:[\\/][^\s\\/]${SPACED})${POSITION}$`);

// A code span that is one absolute path with spaces in it (`~/Library/Application
// Support/Code/User/settings.json`). The span says where it ends; only the disk
// can say it's a file and not a command.
export function spacedPath(text: string, windows = isWindows): AnswerPath | null {
  const span = text.trim();
  const posix = SPACED_SPAN_RE.exec(span);
  if (posix) return { raw: posix[1].replace(/\\(.)/g, "$1"), ...position(posix.slice(2)), bare: false };
  const win = windows ? WIN_SPACED_SPAN_RE.exec(span) : null;
  return win ? { raw: win[1], ...position(win.slice(2)), bare: false } : null;
}

const HREF_RE = new RegExp(String.raw`^(.*?)${POSITION}$`);
const SCHEME_RE = /^[a-z][a-z\d+.-]*:/i;
const DRIVE_RE = /^\/?[A-Za-z]:[\\/]/;

// A link to a file rather than a page, as Codex writes them:
// `[a.ts](/Users/me/app/src/a.ts:12)`, `[a.ts](src/a.ts#L12)` or `file:///…`.
export function hrefPath(href: string, windows = isWindows): AnswerPath | null {
  const m = HREF_RE.exec(href.trim());
  if (!m) return null;
  let raw = m[1];
  if (/^file:\/\//i.test(raw)) {
    raw = raw.slice("file://".length);
    if (windows && DRIVE_RE.test(raw)) raw = raw.replace(/^\//, "");
  } else if (raw.startsWith("//") || (SCHEME_RE.test(raw) && !(windows && DRIVE_RE.test(raw)))) {
    return null;
  }
  if (!raw || raw.startsWith("#") || raw.startsWith("?")) return null;
  try {
    raw = decodeURIComponent(raw);
  } catch {
    /* as written */
  }
  return { raw, ...position(m.slice(2)), bare: false };
}

// The path a marked element carries, read back from the props React gets.
export function markedPath(element: object): AnswerPath | null {
  const props = element as Record<string, unknown>;
  const raw = props["data-path"];
  if (typeof raw !== "string") return null;
  return {
    raw,
    line: Number(props["data-line"]) || 0,
    col: Number(props["data-col"]) || 0,
    bare: props["data-bare"] === "1",
  };
}

const mark = (path: AnswerPath) => ({
  dataPath: path.raw,
  dataLine: path.line,
  dataCol: path.col,
  dataBare: path.bare ? "1" : "0",
});

interface MdNode {
  type: string;
  value?: string;
  url?: string;
  alt?: string | null;
  children?: MdNode[];
  data?: Record<string, unknown>;
}

function splitText(node: MdNode): MdNode[] {
  const value = node.value ?? "";
  const parts = splitByPaths(value);
  if (parts.every((part) => typeof part === "string")) return [node];
  return parts.map((part) =>
    typeof part === "string"
      ? { type: "text", value: part }
      : { type: "text", value: value.slice(part.start, part.end), data: { hName: "span", hProperties: mark(part.path) } },
  );
}

const pictureName = (node: MdNode, path: AnswerPath) => node.alt || folderName(path.raw);

// A picture on the agent's disk has no address the page could show it from, and
// is drawn under the answer: its place in the words is a link to the file.
function pictureLink(node: MdNode): MdNode[] {
  const path = hrefPath(node.url ?? "");
  if (!path) return [node];
  const children = [{ type: "text", value: pictureName(node, path) }];
  return [{ type: "link", url: node.url, children, data: { hProperties: mark(path) } }];
}

function markTree(node: MdNode): void {
  if (!node.children) return;
  node.children = node.children.flatMap((child) => {
    if (child.type === "text") return splitText(child);
    if (child.type === "image") return pictureLink(child);
    if (child.type === "link") {
      const path = hrefPath(child.url ?? "");
      if (path) child.data = { ...child.data, hProperties: mark(path) };
      child.children = child.children?.map((inner) => {
        const shown = inner.type === "image" ? hrefPath(inner.url ?? "") : null;
        return shown ? { type: "text", value: pictureName(inner, shown) } : inner;
      });
    } else if (child.type !== "linkReference") {
      markTree(child);
    }
    return [child];
  });
}

// Marks the paths in an answer's prose, and its links to files and pictures,
// for the components that open them. Code spans are read by their own component.
export function remarkPaths() {
  return (tree: Root) => markTree(tree as unknown as MdNode);
}

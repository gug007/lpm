// What a typed "@fragment" finds: rankMentions over the whole pool, plus three
// ways to say where a file is. "src/content/" lists that folder and words after
// it search below it, "auth-service/session" searches another project's files,
// and a ":40" or ":40-60" at the end is the place in the file, not its name.

import { rankMentions, type MentionItem } from "./mentions";
import { basename } from "./path";

// A folder is listed to be walked through, so nearly any fits whole.
const FOLDER_LIMIT = 200;

const isPath = (it: MentionItem) => it.kind === "file" || it.kind === "dir" || it.kind === "changed";
const isFile = (it: MentionItem) => isPath(it) && it.kind !== "dir";
const pathOf = (it: MentionItem) => (it.search ?? it.insert).replace(/\/+$/, "");

/** Another project named in front of a slash: its files, and what follows the slash. */
export interface OtherFiles {
  items: MentionItem[];
  rest: string;
}

const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function contents(pool: MentionItem[], folder: string): MentionItem[] {
  const direct = pool.filter((it) => isPath(it) && !pathOf(it).slice(folder.length).includes("/"));
  return direct
    .sort((a, b) => Number(b.kind === "dir") - Number(a.kind === "dir") || byName.compare(basename(pathOf(a)), basename(pathOf(b))))
    .slice(0, FOLDER_LIMIT);
}

// The part of `pool` in the folder `frag` names up to its last slash. Null when it names none.
function inFolder(pool: MentionItem[], frag: string): MentionItem[] | null {
  const cut = frag.lastIndexOf("/") + 1;
  if (cut === 0) return null;
  const folder = frag.slice(0, cut).toLowerCase();
  const below = pool.filter((it) => isPath(it) && pathOf(it).toLowerCase().startsWith(folder));
  if (below.length === 0) return null;
  return cut === frag.length ? contents(below, folder) : rankMentions(below, frag.slice(cut), cut);
}

function find(pool: MentionItem[], frag: string): MentionItem[] {
  const folder = inFolder(pool, frag);
  if (folder && frag.endsWith("/")) return folder;
  const ranked = rankMentions(pool, frag);
  if (!folder) return ranked;
  const listed = new Set(folder);
  return [...folder, ...ranked.filter((it) => !listed.has(it))];
}

/** The lines at the end of a fragment: "40", "40-60", or "" while they are still being typed. */
export function splitLines(frag: string): { path: string; lines: string } | null {
  const m = /^(.+?):(\d*)(?:-(\d*)|:\d*)?$/.exec(frag);
  if (!m) return null;
  const [, path, from, to] = m;
  return { path, lines: from && to && Number(to) > Number(from) ? `${from}-${to}` : from };
}

export const linesLabel = (lines: string) => (lines.includes("-") ? `lines ${lines.replace("-", "–")}` : `line ${lines}`);

export function searchMentions(
  pool: MentionItem[],
  frag: string,
  otherFiles: (frag: string) => OtherFiles | null = () => null,
): MentionItem[] {
  const search = (from: MentionItem[], text: string, keep: (it: MentionItem) => boolean) => {
    const other = otherFiles(text);
    const theirs = other?.items.filter(keep) ?? [];
    return [...find(from, text), ...(other?.rest ? find(theirs, other.rest) : contents(theirs, ""))];
  };
  const asTyped = search(pool, frag, () => true);
  const at = splitLines(frag);
  if (!at) return asTyped;
  const files = search(pool.filter(isFile), at.path, isFile);
  return [
    ...asTyped,
    ...files.map((it) =>
      at.lines ? { ...it, lines: at.lines, tag: [it.from, linesLabel(at.lines)].filter(Boolean).join(" · ") } : it,
    ),
  ];
}

/** What ⇥ types after the "@" to go into a folder row. A path with a space in it would end the mention. */
export function folderStep(item: MentionItem | undefined): string | null {
  if (item?.kind !== "dir") return null;
  const path = `${(item.step ?? item.insert).replace(/\/+$/, "")}/`;
  return /[\s@]/.test(path) ? null : path;
}

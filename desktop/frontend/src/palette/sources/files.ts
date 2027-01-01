import { basename } from "../../path";
import { queryTokens, scoreItem, type Scored } from "../match";
import { PER_KIND_ALL, type PaletteGroup } from "../search";
import type { PaletteItem } from "../types";
import type { PaletteFiles } from "../usePaletteFiles";

export interface FileActs {
  open: (project: string, path: string, line: number, col: number) => void;
  showAll: (project: string, query: string) => void;
}

/** The open project's files for what's typed, the best few of them first and
 *  the rest behind a row that takes the words to the Files filter. */
export function fileGroup(
  { ranked, place }: PaletteFiles,
  project: { name: string; label: string },
  query: string,
  acts: FileActs,
): PaletteGroup | null {
  if (!ranked?.total) return null;
  const tokens = queryTokens(place?.name ?? query);
  const line = place?.line ?? 0;
  const rows = ranked.entries.slice(0, PER_KIND_ALL).map(({ path }): Scored => {
    const title = basename(path);
    const item: PaletteItem = {
      id: `file-${path}`,
      kind: "file",
      title,
      detail: path.slice(0, -title.length - 1) || undefined,
      status: line ? `Line ${line}` : undefined,
      open: { label: "Open", run: () => acts.open(project.name, path, line, place?.col ?? 1) },
    };
    return scoreItem(item, tokens) ?? { item, score: 0, ranges: [] };
  });
  const more = ranked.total > rows.length;
  if (more) {
    const item: PaletteItem = {
      id: "more-file",
      kind: "file",
      icon: "list",
      title: `Show all ${ranked.total}`,
      detail: "in Files",
      open: { label: "Show", run: () => acts.showAll(project.name, query.trim()) },
    };
    rows.push({ item, score: 0, ranges: [] });
  }
  return { kind: "file", title: `Files in ${project.label}`, rows, ...(more && { total: ranked.total }) };
}

const best = (group: PaletteGroup) => Math.max(...group.rows.map(({ item, score }) => score - Math.min(0, item.boost ?? 0)));

/** Files go behind every group that matches as well as they do. */
export function withFiles(groups: PaletteGroup[], files: PaletteGroup | null): PaletteGroup[] {
  if (!files) return groups;
  const mine = best(files);
  const at = groups.findLastIndex((group) => best(group) >= mine) + 1;
  return [...groups.slice(0, at), files, ...groups.slice(at)];
}

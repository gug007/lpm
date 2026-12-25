import { queryTokens, rankItems, type Scored } from "./match";
import { KIND_TITLES, scopeDef, type PaletteItem, type PaletteKind, type PaletteScope } from "./types";

export interface PaletteGroup {
  kind: PaletteKind;
  title: string;
  rows: Scored[];
}

// The order kinds read in before anything is typed, and among equals after.
const KIND_ORDER: readonly PaletteKind[] = [
  "tab",
  "project",
  "service",
  "action",
  "git",
  "command",
  "skill",
  "todo",
  "setting",
  "chat",
];

const PER_KIND_ALL = 5;
const PER_SCOPE = 60;

const unscored = (item: PaletteItem): Scored => ({ item, score: item.boost ?? 0, ranges: [] });

function byBoost(items: PaletteItem[]): Scored[] {
  return items
    .map((item, index) => ({ row: unscored(item), index }))
    .sort((a, b) => b.row.score - a.row.score || a.index - b.index)
    .map((x) => x.row);
}

function grouped(rows: Scored[], cap: number, orderByBest: boolean): PaletteGroup[] {
  const byKind = new Map<PaletteKind, Scored[]>();
  for (const row of rows) {
    const list = byKind.get(row.item.kind) ?? [];
    if (list.length < cap) list.push(row);
    byKind.set(row.item.kind, list);
  }
  const groups = [...byKind].map(([kind, list]) => ({ kind, title: KIND_TITLES[kind], rows: list }));
  const place = (kind: PaletteKind) => KIND_ORDER.indexOf(kind);
  return groups.sort((a, b) =>
    orderByBest
      ? b.rows[0].score - a.rows[0].score || place(a.kind) - place(b.kind)
      : place(a.kind) - place(b.kind),
  );
}

// The rows for `query` in `scope`, under their kinds. In All each kind keeps
// its best few and the kinds follow their best match; a narrower scope lists
// more of its one kind. Before anything is typed All shows what the sources
// marked featured — waiting agents, recent projects, the project's services
// and actions — and a narrower scope shows everything it has.
export function searchPalette(
  items: readonly PaletteItem[],
  query: string,
  scope: PaletteScope,
): PaletteGroup[] {
  const kinds = scopeDef(scope).kinds;
  const pool = items.filter((item) => kinds.includes(item.kind));
  const tokens = queryTokens(query);
  const all = scope === "all";
  if (!tokens.length) {
    const shown = all ? pool.filter((item) => item.featured) : pool;
    return grouped(byBoost(shown), all ? PER_KIND_ALL : PER_SCOPE, false);
  }
  return grouped(rankItems(pool, tokens), all ? PER_KIND_ALL : PER_SCOPE, all);
}

export function flatRows(groups: readonly PaletteGroup[]): Scored[] {
  return groups.flatMap((group) => group.rows);
}

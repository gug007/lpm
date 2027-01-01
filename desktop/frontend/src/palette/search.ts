import { queryTokens, rankItems, type Scored } from "./match";
import { KIND_TITLES, ownScope, scopeDef, type PaletteItem, type PaletteKind, type PaletteScope } from "./types";

export interface PaletteGroup {
  kind: PaletteKind;
  title: string;
  rows: Scored[];
  // How many matched, when that's more than the rows listed.
  total?: number;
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
  "awake",
  "setting",
  "file",
  "chat",
];

export const PER_KIND_ALL = 5;
const PER_SCOPE = 60;

// The rows a kind keeps aside go behind its others, however well they match.
const asideLast = (rows: Scored[]): Scored[] => [
  ...rows.filter((row) => !row.item.aside),
  ...rows.filter((row) => row.item.aside),
];

const unscored = (item: PaletteItem): Scored => ({ item, score: item.boost ?? 0, ranges: [] });

function byBoost(items: PaletteItem[]): Scored[] {
  return items
    .map((item, index) => ({ row: unscored(item), index }))
    .sort((a, b) => b.row.score - a.row.score || a.index - b.index)
    .map((x) => x.row);
}

function grouped(rows: Scored[], cap: number, orderByBest: boolean): PaletteGroup[] {
  const byKind = new Map<PaletteKind, Scored[]>();
  for (const row of asideLast(rows)) {
    const list = byKind.get(row.item.kind) ?? [];
    list.push(row);
    byKind.set(row.item.kind, list);
  }
  const groups = [...byKind].map(([kind, list]): PaletteGroup => ({
    kind,
    title: KIND_TITLES[kind],
    rows: list.slice(0, cap),
    ...(list.length > cap && { total: list.length }),
  }));
  const best = (group: PaletteGroup) => Math.max(...group.rows.map((row) => row.score));
  const place = (kind: PaletteKind) => KIND_ORDER.indexOf(kind);
  return groups.sort((a, b) =>
    orderByBest
      ? best(b) - best(a) || place(a.kind) - place(b.kind)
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
    const shown = pool.filter((item) => (all ? item.featured : !item.needs && !item.aside));
    return grouped(byBoost(shown), all ? PER_KIND_ALL : PER_SCOPE, false);
  }
  return grouped(rankItems(pool, tokens), all ? PER_KIND_ALL : PER_SCOPE, all);
}

// What All leaves out of a kind: a last row that takes the words to the kind's own
// list, which has them all.
export function withMoreRows(groups: PaletteGroup[], toScope: (scope: PaletteScope) => void): PaletteGroup[] {
  return groups.map((group) => {
    const scope = ownScope(group.kind);
    if (!group.total || !scope) return group;
    const item: PaletteItem = {
      id: `more-${group.kind}`,
      kind: group.kind,
      icon: "list",
      title: `Show all ${group.total}`,
      detail: `in ${scope.label}`,
      stay: true,
      open: { label: "Show", run: () => toScope(scope.id) },
    };
    return { ...group, rows: [...group.rows, { item, score: 0, ranges: [] }] };
  });
}

export function flatRows(groups: readonly PaletteGroup[]): Scored[] {
  return groups.flatMap((group) => group.rows);
}

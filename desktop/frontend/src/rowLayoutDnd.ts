// A builder's drag and drop as plain data: every side of every line is a zone
// holding detail ids, and the tray holds the hidden ones. A detail id is unique
// across all of them, so it doubles as the draggable's id. A project row's
// builder places the row details; a board card's passes its own.
import type { LayoutDetail } from "./layoutDetail";
import type { LayoutLine } from "./layoutLines";
import type { RowSide } from "./sidebarRowLayout";

export const TRAY_ZONE = "tray";

export type ZoneItems<D extends LayoutDetail = LayoutDetail> = Record<string, D[]>;

export const zoneId = (line: number, side: RowSide) => `L${line}-${side}`;

export interface RowDrop {
  zone: string;
  index: number;
}

// What a builder's drawn copy of a row or card gets from the drag and drop
// around it.
export interface LayoutStageProps<D extends LayoutDetail> {
  items: ZoneItems<D>;
  active: D | null;
  drop: RowDrop | null;
  picked: D | null;
  onPick: (detail: D) => void;
  onHide: (detail: D) => void;
  onPutHere: (zone: string, index: number) => void;
}

export function itemsFromLines<D extends LayoutDetail>(
  lines: readonly LayoutLine<D>[],
  all: readonly D[],
): ZoneItems<D> {
  const items: ZoneItems<D> = {};
  const placed = new Set<D>();
  lines.forEach((line, i) => {
    items[zoneId(i, "left")] = [...line.left];
    items[zoneId(i, "right")] = [...line.right];
    [...line.left, ...line.right].forEach((d) => placed.add(d));
  });
  items[TRAY_ZONE] = all.filter((d) => !placed.has(d));
  return items;
}

export function linesFromItems<D extends LayoutDetail>(items: ZoneItems<D>, lineCount: number): LayoutLine<D>[] {
  return Array.from({ length: lineCount }, (_, i) => ({
    left: [...(items[zoneId(i, "left")] ?? [])],
    right: [...(items[zoneId(i, "right")] ?? [])],
  }));
}

// Puts `detail` at `index` among the details already on `toZone`, not counting
// itself, or back in the tray in the tray's own order.
export function placeAt<D extends LayoutDetail>(
  items: ZoneItems<D>,
  detail: D,
  toZone: string,
  index: number,
  all: readonly D[],
): ZoneItems<D> {
  if (!(toZone in items)) return items;
  const next: ZoneItems<D> = {};
  for (const [zone, list] of Object.entries(items)) next[zone] = list.filter((d) => d !== detail);
  if (toZone === TRAY_ZONE) {
    next[TRAY_ZONE] = all.filter((d) => d === detail || next[TRAY_ZONE].includes(d));
    return next;
  }
  const list = next[toZone];
  list.splice(Math.max(0, Math.min(index, list.length)), 0, detail);
  return next;
}

// Where a drop at `x` lands among a side's details, by their boxes left to
// right: before the first one whose middle is past it.
export function dropIndex(x: number, boxes: readonly { left: number; width: number }[]): number {
  const at = boxes.findIndex((b) => x < b.left + b.width / 2);
  return at < 0 ? boxes.length : at;
}

export function sameItems<D extends LayoutDetail>(a: ZoneItems<D>, b: ZoneItems<D>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k].join() === (b[k] ?? []).join());
}

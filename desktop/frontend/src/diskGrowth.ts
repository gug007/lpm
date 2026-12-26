import { dayName } from "./autoCleanup";
import { goesWith, type DiskItem } from "./diskItems";
import { keyOf } from "./diskPicks";
import { formatDisk } from "./formatDisk";

/** What an item took the last time it was checked before today. */
export interface Before {
  // Unix seconds.
  at: number;
  bytes: number;
}

export type Earlier = Readonly<Record<string, Before>>;

export const WORTH_SAYING = 1e9;

/** How much more each of `items` takes than on the earlier day it is compared with. */
export const changesIn = (items: readonly DiskItem[], earlier: Earlier) =>
  items.flatMap((item) => {
    const before = earlier[keyOf(item)];
    return before ? [{ item, at: before.at, more: item.bytes - before.bytes }] : [];
  });

/** What a check found, by item, to compare a later one with. */
export const sizesOf = (items: readonly DiskItem[]): Record<string, number> =>
  Object.fromEntries(items.map((item) => [keyOf(item), item.bytes]));

/** "12 GB more than Monday", when `items` grew that much. Only the ones that were
 *  there on that day count, so a new project isn't called growth. */
export function growthText(items: readonly DiskItem[], earlier: Earlier, nowMs: number): string {
  const isPart = goesWith(items);
  const known = changesIn(items, earlier).filter((one) => !isPart(one.item));
  const at = Math.max(0, ...known.map((one) => one.at));
  const more = known.reduce((n, one) => n + (one.at === at ? one.more : 0), 0);
  return more >= WORTH_SAYING ? `${formatDisk(more)} more than ${dayName(at, nowMs)}` : "";
}

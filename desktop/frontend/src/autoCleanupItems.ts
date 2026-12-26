import type { AutoCleanup } from "./autoCleanup";
import { comesBack, GROUPS, type DiskGroup, type DiskGroupId } from "./diskGroups";
import { DAY_S, goesWith, type DiskItem } from "./diskItems";
import { isTicked, type DiskPicks } from "./diskPicks";
import { GB } from "./formatDisk";

// What an automatic cleanup takes.

interface AutoKinds {
  // What goes by itself.
  goes: DiskGroup[];
  // What is ticked and waits for `forGood`, or has it.
  forGood: DiskGroup[];
  // What is ticked and only goes by hand.
  byHand: DiskGroup[];
}

const isByHand = ({ group, aged }: DiskItem) =>
  GROUPS.some((g) => g.id === group && (g.byHand || (g.byAge && !aged?.length)));

const isGoing = (item: DiskItem, picks: DiskPicks) => !item.busy && !item.onlyHere && isTicked(item, picks);

/** The kinds of thing an automatic cleanup takes, by what is ticked. */
export function autoKinds(items: readonly DiskItem[], picks: DiskPicks): AutoKinds {
  // One in a project that is in use isn't listed now, but goes later.
  const later = Object.values(picks.items).filter((pick) => pick.on && comesBack(pick.group));
  const isFound = (id: DiskGroupId) => items.some((i) => i.group === id);
  const ticked = GROUPS.filter(
    ({ id, safe, notEverywhere }) =>
      (picks.groups[id] ?? (safe && (!notEverywhere || isFound(id)))) ||
      later.some((pick) => pick.group === id) ||
      items.some((i) => i.group === id && isGoing(i, picks)),
  );
  const waits = (g: DiskGroup) => g.byHand || items.some((i) => i.group === g.id && isByHand(i));
  const own = ticked.filter((g) => !waits(g));
  return {
    goes: own.filter((g) => comesBack(g.id)),
    forGood: own.filter((g) => !comesBack(g.id)),
    byHand: ticked.filter(waits),
  };
}

// A cache used every day never looks unused, so it goes about once a month, or
// sooner when space is low.
const CACHES_AGAIN_DAYS = 27;
const WORTH_LISTING = 1e6;

/** What an automatic cleanup would take now, by the rule in disk/auto/wanted.rs,
 *  biggest first. `free` is null when that isn't known. */
export function wouldClean(
  items: readonly DiskItem[],
  picks: DiskPicks,
  { unusedDays, belowGb, forGood }: Pick<AutoCleanup, "unusedDays" | "belowGb" | "forGood">,
  nowMs: number,
  free: number | null,
): DiskItem[] {
  const isOlder = (at: number | null, days: number) => at !== null && at < nowMs / 1000 - days * DAY_S;
  const isLow = free !== null && free < belowGb * GB;
  // An older lpm on that computer waits until a cache is unused, too.
  const isDue = ({ group, usedAt, emptiedAt, aged, bytes }: DiskItem) => {
    if (aged?.length) return bytes >= WORTH_LISTING;
    if (group !== "caches" || emptiedAt === undefined) return isOlder(usedAt, unusedDays);
    return emptiedAt === null || isOlder(emptiedAt, CACHES_AGAIN_DAYS) || (isLow && isOlder(emptiedAt, unusedDays));
  };
  // Only what nothing used for so long, where it says how much that is.
  const oldPart = (item: DiskItem): DiskItem =>
    item.aged?.length && unusedDays > 0
      ? { ...item, bytes: item.aged.find((part) => part.days === unusedDays)?.bytes ?? 0 }
      : item;
  const going = items
    .filter((i) => !isByHand(i) && (comesBack(i.group) || forGood) && isGoing(i, picks))
    .map(oldPart)
    .filter(isDue);
  const isCovered = goesWith(going);
  return going.filter((i) => !isCovered(i)).sort((a, b) => b.bytes - a.bytes);
}

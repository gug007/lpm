import type { AutoCleanup } from "./autoCleanup";
import { comesBack, GROUPS, isByHand, type DiskGroup } from "./diskGroups";
import { DAY_S, goesWith, type DiskItem } from "./diskItems";
import { isTicked, type DiskPicks } from "./diskPicks";

// What an automatic cleanup takes, by the same rule as disk/auto.rs.

interface AutoKinds {
  // What goes by itself.
  goes: DiskGroup[];
  // What is ticked and waits for `forGood`, or has it.
  forGood: DiskGroup[];
  // What is ticked and only goes by hand.
  byHand: DiskGroup[];
}

/** The kinds of thing an automatic cleanup takes, by what is ticked. */
export function autoKinds(items: readonly DiskItem[], picks: DiskPicks): AutoKinds {
  // One in a project that is in use isn't listed now, but goes later.
  const later = Object.values(picks.items).filter((pick) => pick.on && comesBack(pick.group));
  const ticked = GROUPS.filter(
    ({ id, safe }) =>
      (picks.groups[id] ?? safe) ||
      later.some((pick) => pick.group === id) ||
      items.some((i) => i.group === id && !i.busy && isTicked(i, picks)),
  );
  const own = ticked.filter((g) => !g.byHand);
  return {
    goes: own.filter((g) => comesBack(g.id)),
    forGood: own.filter((g) => !comesBack(g.id)),
    byHand: ticked.filter((g) => g.byHand),
  };
}

/** What an automatic cleanup would take now (disk/auto.rs), biggest first. */
export function wouldClean(
  items: readonly DiskItem[],
  picks: DiskPicks,
  { unusedDays, forGood }: Pick<AutoCleanup, "unusedDays" | "forGood">,
  nowMs: number,
): DiskItem[] {
  const before = nowMs / 1000 - unusedDays * DAY_S;
  const going = items
    .filter((i) => !isByHand(i.group) && (comesBack(i.group) || forGood) && !i.busy && isTicked(i, picks))
    .filter((i) => i.usedAt !== null && i.usedAt < before);
  const isCovered = goesWith(going);
  return going.filter((i) => !isCovered(i)).sort((a, b) => b.bytes - a.bytes);
}

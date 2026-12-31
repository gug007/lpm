import { GROUPS } from "./diskGroups";
import type { DiskItem } from "./diskItems";
import type { DiskPicks } from "./diskPicks";

// Cleaning only the part of an item that nothing used for a while.

export const ALL_OF_IT = 0;
const USUAL_DAYS = 3;

/** Whether someone can choose how much of `item` goes: it says how old it is, and lpm
 *  on that computer keeps the choice. */
export const canChooseAge = ({ group, aged }: DiskItem, { ages }: DiskPicks): boolean =>
  !!ages && !!aged?.length && GROUPS.some((g) => g.id === group && g.byAge);

/** For how many days nothing used what goes of `item`. */
export const chosenDays = (item: DiskItem, picks: DiskPicks): number =>
  canChooseAge(item, picks) ? (picks.ages?.[item.id] ?? USUAL_DAYS) : ALL_OF_IT;

/** `item` with only the bytes that go. */
export function goingPart(item: DiskItem, picks: DiskPicks): DiskItem {
  const days = chosenDays(item, picks);
  const part = item.aged?.find((one) => one.days === days);
  return part && days !== ALL_OF_IT ? { ...item, days, bytes: part.bytes } : item;
}

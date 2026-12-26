import { dayName } from "./autoCleanup";
import { itemTitle, type DiskItem } from "./diskItems";
import { changesIn, WORTH_SAYING, type Earlier } from "./diskGrowth";
import { formatDisk } from "./formatDisk";
import { listNames } from "./components/ignored/syncWords";
import { plural } from "./projectArchive";

/** How the free space on a computer changes, by src-tauri/src/disk/outlook.rs. */
export interface DiskOutlook {
  // At the pace of the last days; null when they don't agree on one.
  fullInDays: number | null;
  // How much less is free than on an earlier day, up to a week ago (Unix seconds).
  less: { bytes: number; since: number } | null;
}

export function parseOutlook(raw: unknown): DiskOutlook | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { fullInDays, less } = raw as Partial<DiskOutlook>;
  return { fullInDays: fullInDays ?? null, less: less ?? null };
}

/** "in about 2 weeks", as the notice says it. */
export function fullWhen(days: number): string {
  if (days < 2) return "in about a day";
  if (days < 14) return `in about ${days} days`;
  return `in about ${plural(Math.floor((days + 3) / 7), "week")}`;
}

function onDay(at: number, nowMs: number): string {
  const day = dayName(at, nowMs);
  return day === "today" || day === "yesterday" ? day : `on ${day}`;
}

/** "38 GB less is free than on Monday. At this pace the disk is full in about 2 weeks." */
export function outlookText({ fullInDays, less }: DiskOutlook, nowMs: number): string {
  return [
    less && `${formatDisk(less.bytes)} less is free than ${onDay(less.since, nowMs)}.`,
    fullInDays !== null && `At this pace the disk is full ${fullWhen(fullInDays)}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

const MOST = 3;

/** "Grew most since Monday: web · target (12 GB) and Docker build cache (3 GB)." */
export function grewMostText(items: readonly DiskItem[], earlier: Earlier, nowMs: number): string {
  const grown = changesIn(items, earlier)
    .filter((one) => one.more >= WORTH_SAYING)
    .sort((a, b) => b.more - a.more);
  const ids = new Set(grown.map((one) => one.item.id));
  const own = grown.filter(({ item }) => !item.within || !ids.has(item.within));
  if (own.length === 0) return "";
  // The ones compared with another day would need a day each.
  const { at } = own[0]!;
  const named = own.filter((one) => one.at === at).slice(0, MOST);
  const names = named.map(({ item, more }) => `${itemTitle(item)} (${formatDisk(more)})`);
  return `Grew most since ${dayName(at, nowMs)}: ${listNames(names)}.`;
}

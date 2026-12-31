import {
  DiskAddFolder,
  DiskChecked,
  DiskClean,
  DiskCleanUnused,
  DiskForgetFolder,
  DiskHistory,
  DiskInUseSize,
  DiskKeep,
  DiskLargest,
  DiskLook as Look,
  DiskNote,
  DiskOpenWorktree,
  DiskOthers,
  DiskOtherParts,
  DiskOtherSize,
  DiskOutlook as Outlook,
  DiskPick,
  DiskPickAge,
  DiskPicks as Picks,
  DiskReset,
  DiskResetPicks,
  DiskSimulatorApps,
  DiskWait,
  DiskWaiting,
  MachineDiskSpace,
  PeerInvoke,
} from "../bridge/commands";
import { finishedCopies, isCopy, lookAtCopy, removeCopy } from "./diskCopies";
import type { Before } from "./diskGrowth";
import type { Gone, PastCleaning } from "./diskHistory";
import { idleCopies, isIdleCopy, lookAtIdleCopy, removeIdleCopy } from "./diskIdleCopies";
import type { DiskCleaned, DiskItem, DiskLook, DiskPlace } from "./diskItems";
import { parseOutlook, type DiskOutlook } from "./diskOutlook";
import { readPicks, type DiskPicks, type PickChange } from "./diskPicks";
import { isKept, ownPlaces } from "./diskPlaces";
import { parseDiskSpace, type DiskSpace } from "./diskSpace";
import { errorText } from "./errorText";
import { peerLacks } from "./peer/lacks";
import { prefixName } from "./peer/markers";

// The page's questions to one computer: "" for this one, else a paired one's slug.

export async function readPlaces(machine: string): Promise<DiskPlace[]> {
  const places = await ownPlaces(machine);
  const copies = [...finishedCopies(machine), ...idleCopies(machine)];
  return [...places, ...copies.filter((copy) => !isKept(places, copy.id.slice(copy.id.indexOf("/") + 1)))];
}

/** Never clean the place `id` again, or allow it again. */
export async function keepPlaceOn(machine: string, id: string, keep: boolean): Promise<void> {
  await (machine ? PeerInvoke(machine, "disk_keep", { place: id, keep }) : DiskKeep(id, keep));
}

export async function readPicksOn(machine: string): Promise<DiskPicks> {
  return readPicks(await (machine ? PeerInvoke(machine, "disk_picks", {}) : Picks()));
}

export async function savePickOn(machine: string, change: PickChange): Promise<void> {
  const { group, items, on } = change;
  await (machine ? PeerInvoke(machine, "disk_pick", { ...change }) : DiskPick(group, items, on));
}

export async function saveAgeOn(machine: string, item: string, days: number): Promise<void> {
  await (machine ? PeerInvoke(machine, "disk_pick_age", { item, days }) : DiskPickAge(item, days));
}

export async function resetPicksOn(machine: string): Promise<void> {
  await (machine ? PeerInvoke(machine, "disk_reset_picks", {}) : DiskResetPicks());
}

/** What would go from `place`, in use now, once nothing uses it. */
export async function sizeInUse(machine: string, place: string): Promise<number | null> {
  const bytes = await (machine ? PeerInvoke(machine, "disk_in_use_size", { place }) : DiskInUseSize(place));
  return typeof bytes === "number" ? bytes : null;
}

/** List the folder at `path` from now on. */
export async function addFolderOn(machine: string, path: string): Promise<DiskPlace> {
  return (await (machine ? PeerInvoke(machine, "disk_add_folder", { path }) : DiskAddFolder(path))) as DiskPlace;
}

/** Take a folder off the list again. What's in it stays. */
export async function forgetFolderOn(machine: string, place: string): Promise<void> {
  await (machine ? PeerInvoke(machine, "disk_forget_folder", { place }) : DiskForgetFolder(place));
}

/** The places cleaned once nothing uses them. */
export async function readWaiting(machine: string): Promise<string[]> {
  const places = await (machine ? PeerInvoke(machine, "disk_waiting", {}) : DiskWaiting());
  return Array.isArray(places) ? (places as string[]) : [];
}

export async function waitOn(machine: string, place: string, on: boolean): Promise<void> {
  await (machine ? PeerInvoke(machine, "disk_wait", { place, on }) : DiskWait(place, on));
}

/** Remember what the cleanup that started `at` (Unix seconds) took so far. */
export async function noteCleaned(machine: string, at: number, cleaned: Gone[]): Promise<void> {
  await (machine ? PeerInvoke(machine, "disk_note", { at, cleaned }) : DiskNote(at, cleaned));
}

export async function readHistory(machine: string): Promise<PastCleaning[]> {
  const past = await (machine ? PeerInvoke(machine, "disk_history", {}) : DiskHistory());
  return Array.isArray(past) ? (past as PastCleaning[]) : [];
}

/** Hands over what a check found, by item, for what each took before today. */
export async function compareSizes(machine: string, sizes: Record<string, number>): Promise<Record<string, Before>> {
  const before = await (machine ? PeerInvoke(machine, "disk_checked", { sizes }) : DiskChecked(sizes));
  return (before ?? {}) as Record<string, Before>;
}

export interface BigFolder {
  path: string;
  // As its owner writes it: "~/Movies".
  name: string;
  bytes: number;
}

/** The biggest folders that aren't in a place the page names. */
export async function readLargest(machine: string): Promise<BigFolder[]> {
  const largest = await (machine ? PeerInvoke(machine, "disk_largest", {}) : DiskLargest());
  return Array.isArray(largest) ? (largest as BigFolder[]) : [];
}

// A line of what else takes space, and whether it says what it's made of; an older
// lpm doesn't.
export interface OtherLine {
  id: string;
  name: string;
  parts?: boolean;
}

// One of the things a line counts.
export interface OtherPart {
  id: string;
  name: string;
  // Null while it has to be measured.
  bytes: number | null;
  // The project it is, by its name on its own computer.
  project: string | null;
  archived: boolean;
}

/** What else takes space there, for reading only. */
export async function readOthers(machine: string): Promise<OtherLine[]> {
  const others = await (machine ? PeerInvoke(machine, "disk_others", {}) : DiskOthers());
  return Array.isArray(others) ? (others as OtherLine[]) : [];
}

export async function readOtherParts(machine: string, id: string): Promise<OtherPart[]> {
  const parts = await (machine ? PeerInvoke(machine, "disk_other_parts", { id }) : DiskOtherParts(id));
  return Array.isArray(parts) ? (parts as OtherPart[]) : [];
}

export async function sizeOfOther(machine: string, id: string): Promise<number | null> {
  const bytes = await (machine ? PeerInvoke(machine, "disk_other_size", { id }) : DiskOtherSize(id));
  return typeof bytes === "number" ? bytes : null;
}

export async function lookIn(machine: string, place: DiskPlace): Promise<DiskLook> {
  if (isCopy(place.id) || isIdleCopy(place.id)) {
    // A copy that can't be read just isn't offered.
    const item = await (isCopy(place.id) ? lookAtCopy(place) : lookAtIdleCopy(place)).catch(() => null);
    return { items: item ? [item] : [], leftAlone: null };
  }
  const look = await (machine ? PeerInvoke(machine, "disk_look", { place: place.id }) : Look(place.id));
  return look as DiskLook;
}

export async function readDisk(machine: string): Promise<DiskSpace | null> {
  try {
    return parseDiskSpace(await (machine ? PeerInvoke(machine, "machine_disk_space", {}) : MachineDiskSpace()));
  } catch {
    return null;
  }
}

/** How the free space changes; null when an older lpm there doesn't say. */
export async function readOutlook(machine: string): Promise<DiskOutlook | null> {
  try {
    return parseOutlook(await (machine ? PeerInvoke(machine, "disk_outlook", {}) : Outlook()));
  } catch {
    return null;
  }
}

export async function cleanItem(machine: string, item: DiskItem): Promise<DiskCleaned> {
  try {
    if (isCopy(item.id)) return await removeCopy(machine, item);
    if (isIdleCopy(item.id)) return await removeIdleCopy(machine, item);
    const { id, days } = item;
    if (days) {
      const done = await (machine ? PeerInvoke(machine, "disk_clean_unused", { item: id, days }) : DiskCleanUnused(id, days));
      return { ...(done as DiskCleaned), isPart: true };
    }
    const done = await (machine ? PeerInvoke(machine, "disk_clean", { item: id }) : DiskClean(id));
    return done as DiskCleaned;
  } catch (err) {
    return { freed: 0, problem: errorText(err) };
  }
}

// An app someone installed in a simulator.
export interface SimulatorApp {
  id: string;
  // As on the Home Screen.
  name: string;
  // With its data.
  bytes: number;
  // A data address.
  icon: string | null;
  // The project there that builds it.
  project: string | null;
}

/** The apps in a simulator, biggest first. */
export async function readSimulatorApps(machine: string, item: string): Promise<SimulatorApp[]> {
  const apps = await (machine ? PeerInvoke(machine, "disk_simulator_apps", { item }) : DiskSimulatorApps(item));
  return Array.isArray(apps) ? (apps as SimulatorApp[]) : [];
}

/** Lists a leftover worktree under its project, and says what it's called there. */
export async function openWorktreeOn(machine: string, item: string): Promise<string> {
  const name = await (machine ? PeerInvoke(machine, "disk_open_worktree", { item }) : DiskOpenWorktree(item));
  return machine ? prefixName(machine, String(name)) : String(name);
}

/** Empties a simulator, which stays with its name and ID. */
export async function resetItem(machine: string, item: DiskItem): Promise<DiskCleaned> {
  try {
    const done = await (machine ? PeerInvoke(machine, "disk_reset", { item: item.id }) : DiskReset(item.id));
    return done as DiskCleaned;
  } catch (err) {
    const isOlder = peerLacks("disk_reset", err);
    return { freed: 0, problem: isOlder ? "Update lpm on that computer to reset it from here." : errorText(err) };
  }
}

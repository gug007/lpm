import {
  CopySpace,
  DiskAddFolder,
  DiskChecked,
  DiskClean,
  DiskForgetFolder,
  DiskHistory,
  DiskInUseSize,
  DiskKeep,
  DiskLargest,
  DiskLook as Look,
  DiskNote,
  DiskOthers,
  DiskOtherSize,
  DiskOutlook as Outlook,
  DiskPick,
  DiskPicks as Picks,
  DiskPlaces,
  DiskReset,
  DiskResetPicks,
  DiskWait,
  DiskWaiting,
  MachineDiskSpace,
  PeerInvoke,
} from "../bridge/commands";
import type { Before } from "./diskGrowth";
import type { Gone, PastCleaning } from "./diskHistory";
import type { DiskCleaned, DiskItem, DiskLook, DiskPlace } from "./diskItems";
import { parseOutlook, type DiskOutlook } from "./diskOutlook";
import { readPicks, type DiskPicks, type PickChange } from "./diskPicks";
import { parseDiskSpace, type CopySpaceInfo, type DiskSpace } from "./diskSpace";
import { errorText } from "./errorText";
import { offeredCopies, readMergedCopy } from "./mergedCopies";
import { peerLacks } from "./peer/lacks";
import { peerSlugOf, stripMarker } from "./peer/markers";
import { agentBusy } from "./sidebarAgents";
import { useAppStore } from "./store/app";
import { useMergedCopies } from "./store/mergedCopies";
import type { ProjectInfo } from "./types";

// The page's questions to one computer: "" for this one, else a paired one's slug.

async function ownPlaces(machine: string): Promise<DiskPlace[]> {
  const places = await (machine ? PeerInvoke(machine, "disk_places", {}) : DiskPlaces());
  return Array.isArray(places) ? (places as DiskPlace[]) : [];
}

const isKept = (places: DiskPlace[], project: string) =>
  places.some((p) => p.kept && p.id === `project/${stripMarker(project)}`);

export async function readPlaces(machine: string): Promise<DiskPlace[]> {
  const places = await ownPlaces(machine);
  return [...places, ...finishedCopies(machine).filter((copy) => !isKept(places, copy.id.slice(COPY.length)))];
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

/** What else takes space there, for reading only. */
export async function readOthers(machine: string): Promise<DiskPlace[]> {
  const others = await (machine ? PeerInvoke(machine, "disk_others", {}) : DiskOthers());
  return Array.isArray(others) ? (others as DiskPlace[]) : [];
}

export async function sizeOfOther(machine: string, id: string): Promise<number | null> {
  const bytes = await (machine ? PeerInvoke(machine, "disk_other_size", { id }) : DiskOtherSize(id));
  return typeof bytes === "number" ? bytes : null;
}

export async function lookIn(machine: string, place: DiskPlace): Promise<DiskLook> {
  if (isCopy(place.id)) {
    // A copy that can't be read just isn't offered.
    const item = await lookAtCopy(place).catch(() => null);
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

const COPY = "copy/";
const isCopy = (id: string) => id.startsWith(COPY);

// By the rule of the sidebar's own offer to remove merged copies.
function finished(projects: ProjectInfo[]): ProjectInfo[] {
  const { removingNames } = useAppStore.getState();
  const { entries } = useMergedCopies.getState();
  return offeredCopies(projects, {
    entries,
    dismissed: {},
    skip: (p) => removingNames.has(p.name) || agentBusy(p),
  });
}

/** The copies there whose pull request has merged with nothing left in them. */
function finishedCopies(machine: string): DiskPlace[] {
  const there = useAppStore.getState().projects.filter((p) => (peerSlugOf(p.name) ?? "") === machine);
  return finished(there).map((p) => ({ id: `${COPY}${p.name}`, name: p.label || stripMarker(p.name) }));
}

function finishedCopy(id: string): ProjectInfo | undefined {
  return finished(useAppStore.getState().projects.filter((p) => `${COPY}${p.name}` === id))[0];
}

const spaceOf = async (project: ProjectInfo) => (await CopySpace(project.name)) as CopySpaceInfo | null;

/** A finished copy's row; none while something uses it, which the look at its
 *  folder already says. */
async function lookAtCopy({ id, name }: DiskPlace): Promise<DiskItem | null> {
  const project = finishedCopy(id);
  const space = project && (await spaceOf(project));
  if (!space || space.running || space.inUse) return null;
  return {
    id,
    group: "copies",
    name,
    project: stripMarker(project.name),
    bytes: space.bytes,
    usedAt: null,
    tick: false,
    mergedIn: useMergedCopies.getState().entries[project.root]?.number,
  };
}

// Asked again right before it goes, whether something uses it last of all: the
// copy may have new work by now.
async function removeCopy(machine: string, item: DiskItem): Promise<DiskCleaned> {
  const stays = (problem: string): DiskCleaned => ({ freed: 0, problem });
  const project = finishedCopy(item.id);
  if (!project) return stays("An agent is at work in it, or it has new work.");
  if (!(await readMergedCopy(project.root))?.clean) return stays("It has work that isn't merged.");
  const space = await spaceOf(project);
  if (!space) return stays("Its folder couldn't be read.");
  if (space.running || space.inUse) return stays(space.inUse ?? "It's running. Stop it first.");
  if (isKept(await ownPlaces(machine), project.name)) return stays("You asked lpm never to clean this.");
  const removed = await useAppStore.getState().removeProjectsBatch([project.name]);
  return removed.includes(project.name) ? { freed: item.bytes, problem: null } : stays("It couldn't be deleted.");
}

export async function cleanItem(machine: string, item: DiskItem): Promise<DiskCleaned> {
  try {
    if (isCopy(item.id)) return await removeCopy(machine, item);
    const done = await (machine ? PeerInvoke(machine, "disk_clean", { item: item.id }) : DiskClean(item.id));
    return done as DiskCleaned;
  } catch (err) {
    return { freed: 0, problem: errorText(err) };
  }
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

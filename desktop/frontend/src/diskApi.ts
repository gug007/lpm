import {
  CopySpace,
  DiskClean,
  DiskInUseSize,
  DiskKeep,
  DiskLook as Look,
  DiskOthers,
  DiskOtherSize,
  DiskPlaces,
  MachineDiskSpace,
  PeerInvoke,
} from "../bridge/commands";
import type { DiskCleaned, DiskItem, DiskLook, DiskPlace } from "./diskItems";
import { parseDiskSpace, type CopySpaceInfo, type DiskSpace } from "./diskSpace";
import { offeredCopies, readMergedCopy } from "./mergedCopies";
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

/** What could go in the project `place` once nothing uses it. */
export async function sizeInUse(machine: string, place: string): Promise<number | null> {
  const bytes = await (machine ? PeerInvoke(machine, "disk_in_use_size", { place }) : DiskInUseSize(place));
  return typeof bytes === "number" ? bytes : null;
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
    return { freed: 0, problem: err instanceof Error ? err.message : String(err) };
  }
}

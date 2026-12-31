import { CopySpace } from "../bridge/commands";
import type { DiskCleaned, DiskItem, DiskPlace } from "./diskItems";
import { isKept, ownPlaces } from "./diskPlaces";
import type { CopySpaceInfo } from "./diskSpace";
import { offeredCopies, readMergedCopy } from "./mergedCopies";
import { machineOf, stripMarker } from "./peer/markers";
import { agentBusy } from "./sidebarAgents";
import { useAppStore } from "./store/app";
import { useMergedCopies } from "./store/mergedCopies";
import type { ProjectInfo } from "./types";

// The copies whose work is merged, which only the page can tell.

const COPY = "copy/";
export const isCopy = (id: string) => id.startsWith(COPY);

export const projectsOn = (machine: string) =>
  useAppStore.getState().projects.filter((p) => machineOf(p.name) === machine);

/** By the rule of the sidebar's own offer to remove merged copies. */
export function finished(projects: ProjectInfo[]): ProjectInfo[] {
  const { removingNames } = useAppStore.getState();
  const { entries } = useMergedCopies.getState();
  return offeredCopies(projects, {
    entries,
    dismissed: {},
    skip: (p) => removingNames.has(p.name) || agentBusy(p),
  });
}

/** The copies there whose pull request has merged with nothing left in them. */
export function finishedCopies(machine: string): DiskPlace[] {
  return finished(projectsOn(machine)).map((p) => ({ id: `${COPY}${p.name}`, name: p.label || stripMarker(p.name) }));
}

function finishedCopy(id: string): ProjectInfo | undefined {
  return finished(useAppStore.getState().projects.filter((p) => `${COPY}${p.name}` === id))[0];
}

export const spaceOf = async (project: ProjectInfo) => (await CopySpace(project.name)) as CopySpaceInfo | null;

/** A finished copy's row; none while something uses it, which the look at its
 *  folder already says. */
export async function lookAtCopy({ id, name }: DiskPlace): Promise<DiskItem | null> {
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

const stays = (problem: string): DiskCleaned => ({ freed: 0, problem });

/** Takes a copy out of lpm with its folder, unless something uses it by now. */
export async function removeFor(machine: string, item: DiskItem, project: ProjectInfo): Promise<DiskCleaned> {
  const space = await spaceOf(project);
  if (!space) return stays("Its folder couldn't be read.");
  if (space.running || space.inUse) return stays(space.inUse ?? "It's running. Stop it first.");
  if (isKept(await ownPlaces(machine), project.name)) return stays("You asked lpm never to clean this.");
  const removed = await useAppStore.getState().removeProjectsBatch([project.name]);
  return removed.includes(project.name) ? { freed: item.bytes, problem: null } : stays("It couldn't be deleted.");
}

// Asked again right before it goes, whether something uses it last of all: the
// copy may have new work by now.
export async function removeCopy(machine: string, item: DiskItem): Promise<DiskCleaned> {
  const project = finishedCopy(item.id);
  if (!project) return stays("An agent is at work in it, or it has new work.");
  if (!(await readMergedCopy(project.root))?.clean) return stays("It has work that isn't merged.");
  return removeFor(machine, item, project);
}

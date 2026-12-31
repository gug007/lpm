import { CopyUsed } from "../bridge/commands";
import { count } from "./count";
import { finished, projectsOn, removeFor, spaceOf } from "./diskCopies";
import { DAY_S, type DiskCleaned, type DiskItem, type DiskPlace } from "./diskItems";
import { machineOf, stripMarker } from "./peer/markers";
import { agentBusy } from "./sidebarAgents";
import { useAppStore } from "./store/app";
import { useSettingsStore } from "./store/settings";
import type { ProjectInfo } from "./types";
import { ignoredText, loadUnsavedWork, stashText, type UnsavedWork } from "./unsavedWork";

// The copies in which nothing happened for a while: no agent, no commit, no start.

const IDLE_DAYS = 21;
const IDLE = "idle/";
export const isIdleCopy = (id: string) => id.startsWith(IDLE);

function resting(machine: string): ProjectInfo[] {
  const there = projectsOn(machine);
  const isFinished = new Set(finished(there));
  const { removingNames, projects } = useAppStore.getState();
  const pinned = useSettingsStore.getState().pinnedProjects ?? [];
  return there.filter(
    (p) =>
      p.parentName &&
      projects.some((one) => one.name === p.parentName) &&
      !p.running &&
      !isFinished.has(p) &&
      !pinned.includes(p.name) &&
      !removingNames.has(p.name) &&
      !agentBusy(p),
  );
}

export function idleCopies(machine: string): DiskPlace[] {
  return resting(machine).map((p) => ({ id: `${IDLE}${p.name}`, name: p.label || stripMarker(p.name) }));
}

/** What is only in a copy: "3 commits not pushed · 1 stash". */
export function onlyThere(work: UnsavedWork | null): string | null {
  if (!work) return "not in Git";
  const commits = work.onlyHere?.commits ?? work.unpushed;
  const files = work.changed + work.untracked;
  const said = [
    commits > 0 && `${count(commits, "commit", "commits")} not pushed`,
    files > 0 && `${count(files, "file", "files")} not committed`,
    stashText(work),
    ignoredText(work),
  ];
  return said.filter(Boolean).join(" · ") || null;
}

async function idleSince(project: ProjectInfo): Promise<number | null> {
  const used = (await CopyUsed(project.name, IDLE_DAYS)) as number | null;
  return typeof used === "number" && used < Date.now() / 1000 - IDLE_DAYS * DAY_S ? used : null;
}

function nameOf(project: ProjectInfo): string {
  const original = useAppStore.getState().projects.find((p) => p.name === project.parentName);
  return original?.label || stripMarker(project.parentName ?? project.name);
}

export async function lookAtIdleCopy({ id, name }: DiskPlace): Promise<DiskItem | null> {
  const project = find(id);
  const usedAt = project && (await idleSince(project));
  if (!project || !usedAt) return null;
  const space = await spaceOf(project);
  if (!space || space.running || space.inUse) return null;
  const note = onlyThere(await loadUnsavedWork(project.root));
  return {
    id,
    group: "idle",
    name: nameOf(project),
    folder: name,
    project: stripMarker(project.name),
    bytes: space.bytes,
    usedAt,
    tick: false,
    note,
    onlyHere: note !== null,
  };
}

const find = (id: string) =>
  useAppStore
    .getState()
    .projects.filter((p) => id === `${IDLE}${p.name}`)
    .flatMap((p) => resting(machineOf(p.name)).filter((one) => one.name === p.name))[0];

/** Only what its row said goes: anything newer in it makes it stay. */
export async function removeIdleCopy(machine: string, item: DiskItem): Promise<DiskCleaned> {
  const project = find(item.id);
  if (!project || !(await idleSince(project))) return { freed: 0, problem: "It was used since." };
  const note = onlyThere(await loadUnsavedWork(project.root));
  if (note !== (item.note ?? null)) return { freed: 0, problem: "What is only in it changed. Check again first." };
  return removeFor(machine, item, project);
}

import { RemoveProjects } from "../../bridge/commands";
import { activeChatStorageKey } from "../components/notes/activeChat";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import { type SidebarLayout, forgetProjects, layoutsEqual } from "../components/sidebarLayout";
import { closeProjectPages } from "../keptPages";
import { toast } from "../notifications/toast";
import { onProjectsRemoved } from "../sendLater/closeout";
import { forgetProjectTerminals } from "../terminals";
import type { ProjectInfo } from "../types";
import { forgetVisits } from "../visitedPages";
import type { AppGet, AppSet } from "./app";
import { leaveDeleted } from "./leaveDeleted";

// Deleting a project can take minutes: its cleanup script runs, then its folder
// goes. `removingNames` takes it off every list as soon as that starts, while
// `projects` keeps it, its tabs and its place in the sidebar, so one that can't
// be deleted comes back as it was.

const underWay = new Map<string, Promise<unknown>>();

// The deletes that have to end first: a copy's before its original's, and a
// worktree's before that of the copy it may have been made from.
function earlierRemovals(names: string[], projects: ProjectInfo[]): Promise<unknown>[] {
  const byName = new Map(projects.map((p) => [p.name, p]));
  return [...underWay].flatMap(([name, removal]) => {
    const other = byName.get(name);
    if (!other?.parentName) return [];
    const first = names.some((n) => {
      if (n === other.parentName) return true;
      const project = byName.get(n);
      return !!other.worktree && !project?.worktree && project?.parentName === other.parentName;
    });
    return first ? [removal] : [];
  });
}

// Drop client-side state tied to projects that no longer exist: their cached
// terminal panes, persisted chat selection, and their slot in the sidebar.
// The backend already pruned groups.json/settings for each removed name, so the
// layout is only dropped from memory here — writing it back would just replay
// the same result.
function forgetRemovedProjects(set: AppSet, get: AppGet, names: string[]) {
  onProjectsRemoved(names);
  for (const name of names) {
    forgetProjectTerminals(name);
    closeProjectPages(name);
    forgetVisits(name);
    window.localStorage.removeItem(activeChatStorageKey(name));
  }
  const current: SidebarLayout = { order: get().sidebarOrder, groups: get().groups };
  const pruned = forgetProjects(current, names);
  if (!layoutsEqual(current, pruned)) {
    set({ sidebarOrder: pruned.order, groups: pruned.groups });
  }
}

// `call` answers with the names it couldn't delete, or throws when none of them
// were. Those come back, and so does the one that was open unless the user has
// moved on. A copy that was open gives way to its original.
async function removeOutOfSight(
  set: AppSet,
  get: AppGet,
  names: string[],
  call: () => Promise<string[]>,
): Promise<string[]> {
  const earlier = earlierRemovals(names, get().projects);
  set((s) => ({ removingNames: new Set([...s.removingNames, ...names]) }));
  const reopens = leaveDeleted(set, get, names);
  const removal = Promise.all(earlier).then(call);
  const over = removal.catch(() => {});
  for (const name of names) underWay.set(name, over);
  let gone = new Set<string>();
  try {
    const stayed = await removal;
    gone = new Set(names.filter((n) => !stayed.includes(n)));
    forgetRemovedProjects(set, get, [...gone]);
    return [...gone];
  } finally {
    for (const name of names) underWay.delete(name);
    await get().refreshProjects();
    const back = reopens();
    set((s) => ({
      removingNames: new Set([...s.removingNames].filter((n) => !names.includes(n))),
      // A listing read before the delete ended still has them, and would show
      // them again for a moment.
      ...(s.projects.some((p) => gone.has(p.name)) && { projects: s.projects.filter((p) => !gone.has(p.name)) }),
      ...(back !== null && !gone.has(back) && { selected: back }),
    }));
    // A project's own window has nothing left to show.
    for (const name of gone) if (get().detached.has(name)) void get().attachProject(name);
  }
}

/** Deletes a project, and with `copies` its duplicates too. */
export async function removeProject(
  set: AppSet,
  get: AppGet,
  name: string,
  call: () => Promise<unknown>,
  { copies = false } = {},
): Promise<void> {
  const { projects, removingNames } = get();
  if (removingNames.has(name)) return;
  const going = copies ? projects.filter((p) => p.parentName === name && !removingNames.has(p.name)) : [];
  try {
    await removeOutOfSight(set, get, [name, ...going.map((p) => p.name)], async () => {
      await call();
      return [];
    });
  } catch (err) {
    toast.error(`Failed to remove ${displayNameForProjectName(name, get().projects)}: ${err}`);
  }
}

/** Deletes several at once, answering with the ones that are gone. */
export async function removeProjects(set: AppSet, get: AppGet, names: string[]): Promise<string[]> {
  const going = names.filter((n) => !get().removingNames.has(n));
  if (going.length === 0) return [];
  let stayed: string[] = [];
  try {
    const removed = await removeOutOfSight(set, get, going, async () => {
      stayed = (await RemoveProjects(going)) || [];
      return stayed;
    });
    if (stayed.length > 0) {
      const projects = stayed.length === 1 ? "project" : "projects";
      toast.error(
        removed.length > 0
          ? `Removed ${removed.length}, ${stayed.length} failed`
          : `Failed to remove ${stayed.length} ${projects}`,
        { description: stayed.map((n) => displayNameForProjectName(n, get().projects)).join(", ") },
      );
    }
    return removed;
  } catch (err) {
    toast.error(`Failed to remove projects: ${err}`);
    return [];
  }
}

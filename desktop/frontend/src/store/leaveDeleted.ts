import { FocusMainWindow } from "../../bridge/commands";
import type { ProjectInfo } from "../types";
import type { AppGet, AppSet } from "./app";
import { useStartCheck } from "./startCheck";

/** What a copy was made from, or null for an original and for a copy whose
 *  original is gone or going too. */
export function originalOf(
  name: string,
  projects: ProjectInfo[],
  going: ReadonlySet<string>,
): string | null {
  const byName = new Map(projects.map((p) => [p.name, p]));
  const seen = new Set([name]);
  let parent = byName.get(name)?.parentName;
  while (parent && !seen.has(parent)) {
    if (byName.has(parent) && !going.has(parent)) return parent;
    seen.add(parent);
    parent = byName.get(parent)?.parentName;
  }
  return null;
}

// Any key or click since. The delete can take minutes, and someone at work in
// what was opened isn't pulled back out of it.
function watchForUse(): { used: () => boolean; stop: () => void } {
  const watch = new AbortController();
  let used = false;
  const note = () => {
    used = true;
    watch.abort();
  };
  for (const event of ["pointerdown", "keydown"]) {
    window.addEventListener(event, note, { capture: true, signal: watch.signal });
  }
  return { used: () => used, stop: () => watch.abort() };
}

/** Leaves the project on screen as it starts being deleted, for its original when
 *  it's a copy. Once the delete is over the answer names the project to show again
 *  if it couldn't be deleted: null when it wasn't on screen, or the user has moved
 *  on since. */
export function leaveDeleted(set: AppSet, get: AppGet, names: string[]): () => string | null {
  const { windowProject } = useStartCheck.getState();
  if (windowProject) {
    const original = originalOf(windowProject, get().projects, get().removingNames);
    if (names.includes(windowProject) && original) leaveWindow(get, original);
    return () => null;
  }
  const { selected, projects, removingNames, detached } = get();
  if (selected === null || !names.includes(selected)) return () => null;
  const original = originalOf(selected, projects, removingNames);
  if (!original || detached.has(original)) {
    set({ selected: null });
    if (original) void showWindowOf(set, get, original);
    return () => (get().selected === null ? selected : null);
  }
  show(set, original);
  // A new list each time a project is opened, even the one already open.
  const opened = get().mruProjects;
  const use = watchForUse();
  return () => {
    use.stop();
    return !use.used() && get().selected === original && get().mruProjects === opened ? selected : null;
  };
}

function show(set: AppSet, name: string): void {
  set((s) => ({ selected: name, mruProjects: [name, ...s.mruProjects.filter((n) => n !== name)] }));
}

// A project with a window of its own is shown there, and here only when that
// window can't be brought forward.
async function showWindowOf(set: AppSet, get: AppGet, original: string): Promise<void> {
  if (!(await get().focusDetachedProject(original)) && get().selected === null) show(set, original);
}

/** A project was deleted, here or anywhere else. A window still showing it leaves
 *  for its original; one that deleted it itself has already left. Another window
 *  only comes to the front when this one is there, as nobody here may have asked. */
export function leaveRemoved(set: AppSet, get: AppGet, name: string, original: string | undefined): void {
  const { selected, projects, removingNames, detached, attachProject } = get();
  if (removingNames.has(name)) return;
  if (!original || removingNames.has(original) || !projects.some((p) => p.name === original)) return;
  if (useStartCheck.getState().windowProject === name) {
    if (document.hasFocus()) leaveWindow(get, original);
    if (detached.has(name)) void attachProject(name);
  } else if (selected === name) {
    show(set, original);
  }
}

// The deleted project's own window can't show another one.
function leaveWindow(get: AppGet, original: string): void {
  const { detached, focusDetachedProject } = get();
  if (detached.has(original)) void focusDetachedProject(original);
  else void FocusMainWindow(original);
}

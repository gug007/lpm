import { useAppStore } from "./store/app";
import { useSettingsStore } from "./store/settings";

// A new duplicate (or worktree) of `project` for one task, made the way the
// Duplicate dialog makes one, so the project itself stays as it is. Resolves
// to the copy's name, "" when none was made.
export async function makeCopyForTask(project: string, mode: "copy" | "worktree", label: string): Promise<string> {
  const settings = useSettingsStore.getState();
  let copy = "";
  await useAppStore.getState().bulkDuplicate(project, 1, {
    mode,
    labels: [label],
    excludeUncommitted: settings.duplicateExcludeUncommitted ?? false,
    reinstallDeps: settings.duplicateReinstallDeps ?? false,
    pullLatest: settings.duplicatePullLatest ?? true,
    keepSelection: true,
    onCreated: (name) => {
      copy = name;
    },
  });
  return copy;
}

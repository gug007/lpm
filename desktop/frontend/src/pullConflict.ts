import { GitAbortMerge } from "../bridge/commands";
import { toast } from "./notifications/toast";
import type { ToastAction } from "./notifications/types";
import { useAppStore } from "./store/app";
import { useGitRequest } from "./store/gitRequest";

/** Opens the dialog that works through a project's conflicts, as Merge does. */
export function openConflicts(projectPath: string): void {
  const name = useAppStore.getState().projects.find((p) => p.root === projectPath)?.name ?? "";
  useGitRequest.getState().ask({ name, path: projectPath, kind: "merge" });
}

export async function undoPull(projectPath: string): Promise<void> {
  try {
    await GitAbortMerge(projectPath);
    toast.success("Pull undone");
  } catch (err) {
    toast.error(`Couldn't undo the pull: ${err}`);
  }
}

export const undoPullAction = (projectPath: string): ToastAction => ({
  label: "Undo the pull",
  onClick: () => void undoPull(projectPath),
});

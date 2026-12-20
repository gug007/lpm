import { useCallback } from "react";
import { GetProject } from "../../bridge/commands";
import { findAction } from "../actionTree";
import { toast } from "../notifications/toast";
import { useAppStore } from "../store/app";
import type { ActionInfo, ProjectInfo } from "../types";

// Runs what an action's shortcut stands for at the moment it's pressed. The list
// on screen can be seconds old, and by then a pull may have changed what a repo's
// shortcut runs, which waits to be allowed again and has no shortcut until it is.
export function useShortcutRun(
  projectName: string,
  run: (action: ActionInfo) => void,
): (action: ActionInfo) => Promise<void> {
  return useCallback(
    async (action) => {
      try {
        const project = (await GetProject(projectName)) as ProjectInfo | null;
        const now = findAction(project?.actions ?? [], action.name);
        if (now && now.shortcut === action.shortcut) run(now);
        else await useAppStore.getState().refreshProjects();
      } catch (err) {
        toast.error(`Failed to run "${action.label}": ${err}`);
      }
    },
    [projectName, run],
  );
}

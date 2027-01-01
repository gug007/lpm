import { actionName, commandName } from "./copyRunWords";
import { listPhrase } from "./cronDescribe";
import { toast } from "./notifications/toast";
import type { ActionInfo, ProjectInfo, SpawnTask } from "./types";

/** More was printed since a copy's setup output was last read (copy_setup.rs). */
export const COPY_SETUP_OUTPUT = "copy-setup-output";

function taskName(task: SpawnTask, actions: ActionInfo[]): string {
  if (task.kind === "fork") return task.label;
  return task.kind === "command" ? commandName(task.command) : actionName(task.actionName, actions);
}

/** What a copy starts once it's set up: "Codex starts when it's done". */
export function startsAfterSetup(tasks: SpawnTask[], actions: ActionInfo[]): string | undefined {
  if (tasks.length === 0) return undefined;
  const names = tasks.map((task) => taskName(task, actions));
  return `${listPhrase(names)} ${names.length === 1 ? "starts" : "start"} when it's done`;
}

/** Why its services can't start, if they can't: half a copy's packages may be
 *  missing, or its whole folder. Ones it already runs can be stopped. */
export function startWaits(project: Pick<ProjectInfo, "setup" | "running" | "folderGone">): "folder" | "setup" | null {
  if (project.running) return null;
  if (project.folderGone) return "folder";
  return project.setup ? "setup" : null;
}

/** Whether `project` can't start anything yet, saying why. */
export function startHeld(project: ProjectInfo | undefined, label: string): boolean {
  const waits = project && startWaits(project);
  if (!waits) return false;
  if (waits === "folder") {
    toast.error(`lpm can't find the folder of ${label}`, {
      id: `folder:${project.name}`,
      description: `${project.folderGone} may have been moved or deleted.`,
    });
    return true;
  }
  toast.info(`${label} is still being set up`, { id: `setup:${project.name}`, description: "Start it once that's done." });
  return true;
}

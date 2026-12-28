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

/** Its services wait: half its packages may be missing. Ones it already runs can be
 *  stopped. */
export const startWaits = (project: Pick<ProjectInfo, "setup" | "running">): boolean =>
  !!project.setup && !project.running;

/** Whether starting something in `project` has to wait for its setup, saying so. */
export function heldBySetup(project: ProjectInfo | undefined, label: string): boolean {
  if (!project || !startWaits(project)) return false;
  toast.info(`${label} is still being set up`, { id: `setup:${project.name}`, description: "Start it once that's done." });
  return true;
}

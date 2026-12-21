import { GetProject } from "../bridge/commands";
import { resolveRunnableAction } from "./actionTree";
import type { ActionInfo, ProjectInfo } from "./types";

/** The action a queued task names, read from the config itself: `lpm run` finds
 *  one there the moment it's added, before the window has listed it. */
export async function actionFromConfig(projectName: string, actionName: string): Promise<ActionInfo | null> {
  const project = (await GetProject(projectName).catch(() => null)) as ProjectInfo | null;
  return resolveRunnableAction(project?.actions ?? [], actionName);
}

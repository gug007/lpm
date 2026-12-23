import { ArmCiFixLoop, MergePullRequestWhenReady } from "../bridge/commands";
import { fixLaunch, saveFixPick } from "./ciFix";
import type { LaunchpadOption } from "./launchpadAgentActions";
import { toast } from "./notifications/toast";
import { useCiFixLoops } from "./store/ciFixLoop";
import type { ProjectInfo, PrMergeMethod, PullRequestInfo } from "./types";

export interface ShipPlan {
  /** The agent that fixes failing checks. */
  fix: LaunchpadOption | null;
  /** How it merges once they pass. */
  merge: { method: PrMergeMethod } | null;
}

/** Sets off the rest of a shipped card once its pull request is open. The agent
 *  first: a merge that sees it waiting leaves a failed check to it. */
export async function armShip(
  project: Pick<ProjectInfo, "name" | "root">,
  pr: Pick<PullRequestInfo, "number" | "title">,
  { fix, merge }: ShipPlan,
): Promise<void> {
  if (fix) {
    saveFixPick(fix);
    try {
      const loop = await ArmCiFixLoop(project.name, fix.label, fixLaunch(fix));
      useCiFixLoops.getState().apply({ ...loop, project: project.name });
    } catch (err) {
      toast.error("No agent is waiting to fix failing checks", { description: String(err) });
    }
  }
  if (!merge) return;
  try {
    await MergePullRequestWhenReady(project.root, pr.number, pr.title, merge.method, true, false, true);
  } catch (err) {
    toast.error("It won't merge by itself", { description: String(err) });
  }
}

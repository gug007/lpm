import { CancelCiFixLoop, CancelPullRequestMerge } from "../../bridge/commands";
import { toast } from "../notifications/toast";
import { shippingOf, type Shipping } from "../shipping";
import { fixLoopRunning, useCiFixLoops } from "../store/ciFixLoop";
import { usePrMergeWatch } from "../store/prMergeWatch";
import type { ProjectInfo, PullRequestInfo } from "../types";
import { useArmedMerge } from "./useArmedMerge";
import { useCiFixLoop } from "./useCiFixLoop";

export interface ShippingControls {
  shipping: Shipping | null;
  /** Ends both the fixing and the merge; the pull request stays open. */
  stop: () => void;
  /** Takes a stuck one's note off the board. */
  dismiss: () => void;
}

/** How `pr` on `branch` of `project` is being shipped, and a way out of it. */
export function useShipping(project: ProjectInfo, pr: PullRequestInfo, branch: string): ShippingControls {
  const loop = useCiFixLoop(project.name, true);
  const dismissed = useCiFixLoops((s) => s.dismissed[project.name]);
  const unfinished = useCiFixLoops((s) => s.unfinished[project.name]);
  const watch = useArmedMerge(project.root);
  const stopped = usePrMergeWatch((s) => s.stopped[project.root]);
  return {
    shipping: shippingOf(pr, branch, { loop, dismissed, unfinished, watch, stopped }),
    stop: () => {
      const calls = [
        // The merge first: alone, it would stop on a failed check and say so.
        ...(watch
          ? [CancelPullRequestMerge(project.root).then(() => usePrMergeWatch.getState().forget(project.root))]
          : []),
        ...(fixLoopRunning(loop) ? [CancelCiFixLoop(project.name)] : []),
      ];
      Promise.all(calls).catch((err: unknown) => toast.error("Couldn't stop it", { description: String(err) }));
    },
    dismiss: () => {
      usePrMergeWatch.getState().dismiss(project.root);
      if (loop) useCiFixLoops.getState().dismiss(loop);
    },
  };
}

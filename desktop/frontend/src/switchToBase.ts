import { CheckoutBranch, PullBranch } from "../bridge/commands";
import { DEFAULT_PULL_CONFIG, pullFlags } from "./gitOptions";
import { toastPullError } from "./gitPullErrors";
import { toast } from "./notifications/toast";
import type { ToastId } from "./notifications/types";
import { usePrMergeWatch } from "./store/prMergeWatch";
import { getSettings } from "./store/settings";

/** "Switch to main and pull": checks out `base` and pulls it, saying how that
 *  went, in toast `id` when there is one. False when it stayed where it was. */
export async function switchToBase(projectPath: string, base: string, id?: ToastId): Promise<boolean> {
  const where = id === undefined ? [] : [{ id }];
  try {
    await CheckoutBranch(projectPath, base, "");
  } catch (err) {
    toast.error(`Couldn't switch to ${base}: ${err}`, ...where);
    return false;
  }
  try {
    const cfg = getSettings().gitPull ?? DEFAULT_PULL_CONFIG;
    await PullBranch(projectPath, cfg.strategy, pullFlags(cfg));
    const done = `Switched to ${base} and pulled the latest changes`;
    const waiting = usePrMergeWatch.getState().watches[projectPath];
    if (waiting) {
      toast.success(done, { ...where[0], description: `lpm still merges #${waiting.number} once its checks pass.` });
    } else toast.success(done, ...where);
  } catch (err) {
    toastPullError(err, { label: `Switched to ${base}, but pull failed`, projectPath, id });
  }
  return true;
}

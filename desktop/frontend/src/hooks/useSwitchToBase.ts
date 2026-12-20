import { useState } from "react";
import { CheckoutBranch, PullBranch } from "../../bridge/commands";
import { DEFAULT_PULL_CONFIG, pullFlags } from "../gitOptions";
import { pullErrorText } from "../gitPullErrors";
import { toast } from "../notifications/toast";
import { usePrMergeWatch } from "../store/prMergeWatch";
import { getSettings } from "../store/settings";

interface SwitchToBaseOptions {
  projectPath: string;
  base: string;
  onSwitched: () => void;
  onBusyChange?: (busy: boolean) => void;
}

/** "Switch to main and pull", once a pull request is open. A wait to merge it
 *  goes on from the base branch, which the confirmation says. */
export function useSwitchToBase({ projectPath, base, onSwitched, onBusyChange }: SwitchToBaseOptions) {
  const [switching, setSwitching] = useState(false);

  const switchToBase = async () => {
    if (switching || !base) return;
    setSwitching(true);
    onBusyChange?.(true);
    try {
      await CheckoutBranch(projectPath, base, "");
    } catch (err) {
      toast.error(`Switch to ${base}: ${err}`);
      setSwitching(false);
      onBusyChange?.(false);
      return;
    }
    try {
      const cfg = getSettings().gitPull ?? DEFAULT_PULL_CONFIG;
      await PullBranch(projectPath, cfg.strategy, pullFlags(cfg));
      const done = `Switched to ${base} and pulled the latest changes`;
      const waiting = usePrMergeWatch.getState().watches[projectPath];
      if (waiting) toast.success(done, { description: `lpm still merges #${waiting.number} once its checks pass.` });
      else toast.success(done);
    } catch (err) {
      toast.error(pullErrorText(err, `Switched to ${base}, but pull failed`));
    } finally {
      setSwitching(false);
      onBusyChange?.(false);
    }
    onSwitched();
  };

  return { switching, switchToBase };
}

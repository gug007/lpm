import { useState } from "react";
import { UpdatePullRequestBranch } from "../../bridge/commands";
import { MACHINE } from "../machineWords";
import { toast } from "../notifications/toast";
import { peerLacks } from "../peer/lacks";
import { isPeerRoot } from "../peer/markers";
import { updatedText } from "../prBranchUpdate";
import { useMounted } from "./useMounted";
import type { PrMergeOffer } from "./usePrMergeOffer";

export interface PrBranchUpdate {
  busy: boolean;
  /** Why the last try didn't work. */
  error: string | null;
  run: () => void;
}

/** Bringing the base branch's new commits into the pull request on offer, as
 *  GitHub's Update branch does. It goes on, and says how it went, also after the
 *  card is gone. */
export function usePrBranchUpdate(
  projectPath: string,
  branch: string,
  { offer, refresh, branchUpdated }: PrMergeOffer,
): PrBranchUpdate {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useMounted();

  const run = () => {
    if (busy || offer.kind !== "loaded") return;
    const { info } = offer;
    setBusy(true);
    setError(null);
    UpdatePullRequestBranch(projectPath, info.number)
      .then((update) => {
        const { title, options } = updatedText(branch, info, update);
        toast.success(title, options);
        if (!mounted.current) return;
        setBusy(false);
        if (update.upToDate) refresh();
        else branchUpdated(info);
      })
      .catch((err: unknown) => {
        const tooOld = isPeerRoot(projectPath) && peerLacks("update_pull_request_branch", err);
        const message = tooOld
          ? `Update lpm on ${MACHINE.otherMachine} to update branches there.`
          : String(err).trim() || "GitHub didn't update the branch.";
        if (!mounted.current) {
          toast.error(`Couldn't update ${branch}`, { description: message });
          return;
        }
        setBusy(false);
        setError(message);
        refresh();
      });
  };

  return { busy: busy || (offer.kind === "loaded" && !!offer.updated), error, run };
}

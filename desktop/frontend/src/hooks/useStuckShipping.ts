import { shippingOf } from "../shipping";
import { useBranchPr } from "../store/branchPr";
import { useCiFixLoops } from "../store/ciFixLoop";
import { usePrMergeWatch } from "../store/prMergeWatch";
import type { ProjectInfo } from "../types";

/** Whether shipping the pull request of `project`'s branch got stuck, as this
 *  window last heard. */
export function shippingStuck({ name, root }: ProjectInfo): boolean {
  const entry = useBranchPr.getState().entries[root];
  if (!entry?.pr) return false;
  const { loops, dismissed, unfinished } = useCiFixLoops.getState();
  const { watches, stopped } = usePrMergeWatch.getState();
  const news = {
    loop: loops[name],
    dismissed: dismissed[name],
    unfinished: unfinished[name],
    watch: watches[root],
    stopped: stopped[root],
  };
  return shippingOf(entry.pr, entry.branch, news)?.kind === "stuck";
}

/** `shippingStuck`, kept current. */
export function useStuckShipping(project: ProjectInfo): boolean {
  const read = () => shippingStuck(project);
  useBranchPr(read);
  useCiFixLoops(read);
  return usePrMergeWatch(read);
}

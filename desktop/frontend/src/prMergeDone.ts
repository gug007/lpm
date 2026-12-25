import { readMergedCopy } from "./mergedCopies";
import { toast } from "./notifications/toast";
import type { ToastAction } from "./notifications/types";
import { mergedText } from "./prMerge";
import { useAppStore } from "./store/app";
import { useBranchPr } from "./store/branchPr";
import { useMergedCopies } from "./store/mergedCopies";
import { useSettingsStore } from "./store/settings";
import { switchToBase } from "./switchToBase";

// Long enough to read where the checkout stays and move it on.
const SWITCH_MS = 10_000;

// Going back to `base` and pulling, the usual next step, while the checkout is
// still on the merged branch. A worktree can't switch to a branch that is
// checked out in another one, as its base usually is.
function switchAction(projectPath: string, number: number, base: string | undefined): ToastAction | undefined {
  const { branch, pr } = useBranchPr.getState().entries[projectPath] ?? {};
  if (!base || !branch || branch === base || pr?.number !== number) return undefined;
  if (useAppStore.getState().projects.find((p) => p.root === projectPath)?.worktree) return undefined;
  return {
    label: `Switch to ${base}`,
    onClick: () => void switchToBase(projectPath, base, toast.loading(`Switching to ${base}`)),
  };
}

// After a merge from the PR card, or a wait that ended in one: say so and turn
// the footer pill to merged without waiting for the lookup the merge's
// git-changed brings. A copy the sidebar watches gets its offer to remove it
// now rather than at the next sweep. `base` is the branch it merged into, when
// known; `quiet` when what asked already says so.
export async function afterMerge(
  projectPath: string,
  number: number,
  deletedBranch: boolean,
  { base, quiet = false }: { base?: string; quiet?: boolean } = {},
): Promise<void> {
  const branch = useBranchPr.getState().entries[projectPath]?.branch ?? "";
  if (!quiet) {
    const action = switchAction(projectPath, number, base);
    toast.success(`Merged #${number}`, {
      description: mergedText(branch, deletedBranch),
      ...(action && { action, duration: SWITCH_MS }),
    });
  }
  useBranchPr.getState().markMerged(projectPath, number);
  const copy = useAppStore.getState().projects.find((p) => p.root === projectPath);
  if (!copy?.parentName || !(useSettingsStore.getState().checkOrigin ?? true)) return;
  useMergedCopies.getState().setEntry(projectPath, await readMergedCopy(projectPath));
}

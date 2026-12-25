import { baseName } from "./prMerge";
import type { ToastOptions } from "./notifications/types";
import type { PullRequestMergeInfo } from "./types";

/** What came of pulling an updated branch's new commit into its folder. */
type PulledHere = "here" | "changes" | "unpushed" | "otherBranch" | "failed";

/** A pull request's base branch brought into it (pr_branch_update.rs). */
export interface BranchUpdate {
  /** It had every commit already, so nothing changed. */
  upToDate: boolean;
  pulled: PulledHere | null;
}

const PULLED: Record<PulledHere, string | undefined> = {
  here: "The new commit is in this folder too.",
  changes: "This folder has uncommitted changes, so the new commit wasn't pulled. Pull it when you're ready.",
  unpushed: "This folder has commits you haven't pushed, so the new commit wasn't pulled. Pull it when you're ready.",
  otherBranch: undefined,
  failed: "The new commit couldn't be pulled into this folder. Pull it when you're ready.",
};

/** What a toast says once the branch was updated. */
export function updatedText(
  branch: string,
  info: PullRequestMergeInfo,
  { upToDate, pulled }: BranchUpdate,
): { title: string; options?: ToastOptions } {
  const base = baseName(info);
  if (upToDate) return { title: `Already up to date with ${base}` };
  const description = pulled ? PULLED[pulled] : undefined;
  return { title: `Updated ${branch} with ${base}`, options: description ? { description } : undefined };
}

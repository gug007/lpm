import { baseName } from "./prMerge";
import type { PullRequestMergeInfo } from "./types";

/** What a Fix with … agent opened from the PR card is handed. */
export function fixDescription(info: PullRequestMergeInfo, comments: number): string {
  const open = comments === 1 ? "the open review comment" : "the open review comments";
  if (info.fixPrompt) {
    return comments > 0 ? `Opens a new tab with the failing checks and ${open}` : "Opens a new tab with the failing checks";
  }
  if (info.resolvePrompt) {
    const resolve = `Opens a new tab to merge ${baseName(info)} in and resolve the conflicts`;
    return comments > 0 ? `${resolve}, then answer ${open}` : resolve;
  }
  return `Opens a new tab with ${open}`;
}

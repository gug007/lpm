import type { MentionItem } from "./mentions";
import { plural } from "./projectArchive";

export interface BranchPullRequest {
  number: number;
  title: string;
  isDraft: boolean;
  state: string;
}

// The working tree's changes as one diff, offered while there are any, what the
// branch's own commits changed, and its pull request with the review discussion.
export function gitMentionRows(
  changed: number,
  branch: MentionItem | null,
  pr: BranchPullRequest | null | undefined,
): MentionItem[] {
  const rows: MentionItem[] = [];
  if (changed > 0) {
    rows.push({ kind: "diff", label: "Uncommitted changes", insert: "diff", detail: plural(changed, "file") });
  }
  if (branch) rows.push(branch);
  if (pr) {
    rows.push({
      kind: "pr",
      label: `#${pr.number} ${pr.title}`,
      insert: "pr",
      detail: `${pr.isDraft ? "draft" : pr.state.toLowerCase()} · review comments`,
    });
  }
  return rows;
}

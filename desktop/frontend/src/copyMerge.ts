import { count } from "./count";

/** What merging a copy into the project it was made from would bring (copy_merge.rs). */
export interface CopyMerge {
  /** The branch its original is on; empty when none is checked out. */
  into: string;
  /** The copy's commits that branch doesn't have. */
  commits: number;
  /** Files that aren't committed, which stay in the copy. */
  uncommitted: number;
  /** Git waits on a merge or a rebase in the original. */
  open: boolean;
}

/** How it ended: "conflicts" wait in the original to be resolved. */
export type Merged = "merged" | "conflicts";

const commits = (n: number) => count(n, "commit", "commits");

/** Beside "Merge into …" in the Git menu. */
export const mergeRowNote = ({ commits: n }: CopyMerge): string => (n > 0 ? commits(n) : "Up to date");

/** What the merge moves, and where to. */
export function mergeIntoText(merge: CopyMerge, original: string, item: string): string {
  if (merge.open) return `${original} is in the middle of another merge. Finish or abort that one first.`;
  const where = merge.into ? `${merge.into}, the branch ${original} is on` : original;
  return `${commits(merge.commits)} from this ${item} ${merge.commits === 1 ? "goes" : "go"} into ${where}.`;
}

/** What it leaves behind, for the question and for the message afterwards. */
export function staysText({ uncommitted: n }: CopyMerge, item: string): string | null {
  if (n === 0) return null;
  const files = count(n, "file", "files");
  return `${files} with changes that aren't committed ${n === 1 ? "stays" : "stay"} in the ${item} only.`;
}

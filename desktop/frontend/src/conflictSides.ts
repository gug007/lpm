import { middleTruncate } from "./middleTruncate";
import type { ConflictSide, MergeState } from "./mergeConflicts";

const LABEL_MAX = 20;

export interface SideName {
  side: ConflictSide;
  // The branch in full, for a tooltip, and as short as a button takes it.
  name: string;
  short: string;
}

/** The two versions of a conflicted file by the branches they come from: the
 *  one being worked on, and the one coming in. */
export interface ConflictSides {
  keep: SideName;
  take: SideName;
}

const lastPart = (branch: string) => branch.slice(branch.lastIndexOf("/") + 1);

function shortNames(mine: string, other: string): [string, string] {
  const [a, b] = [lastPart(mine), lastPart(other)];
  if (a !== b) return [a, b];
  // A pull merges a branch into its own copy here, both of one name.
  if (other.endsWith(`/${mine}`)) return [a, `${other.slice(0, -mine.length)}${a}`];
  return mine === other ? [`local ${a}`, `remote ${a}`] : [mine, other];
}

/** A rebase puts the branch's own commits on top of the other's, so there Git
 *  calls the branch being worked on "theirs". */
export function conflictSides(
  { source, branch, rebasing }: Pick<MergeState, "source" | "branch" | "rebasing">,
  target: string,
): ConflictSides {
  const mine = branch || target || "this branch";
  const other = source || "incoming";
  const [keep, take] = shortNames(mine, other);
  const same = mine === other;
  return {
    keep: { side: rebasing ? "theirs" : "ours", name: same ? keep : mine, short: middleTruncate(keep, LABEL_MAX) },
    take: { side: rebasing ? "ours" : "theirs", name: same ? take : other, short: middleTruncate(take, LABEL_MAX) },
  };
}

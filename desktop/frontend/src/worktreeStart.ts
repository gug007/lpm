import type { main } from "../bridge/models";
import { branchKey } from "./components/branchUtils";
import { peerSlugOf } from "./peer/markers";
import { peerAlias, type PeerClient } from "./peer/usePeerState";

type Branch = main.Branch;
type Status = Pick<main.GitStatus, "branch" | "detached" | "behind">;

const isCurrent = (branch: Branch, status: Status) =>
  !status.detached && !branch.remote && branch.name === status.branch;

// The branch a new worktree starts from: null for the commit the project is on.
export const startFrom = (picked: Branch, status: Status): Branch | null =>
  isCurrent(picked, status) ? null : picked;

// The picker's branches: the one the project is on, then the default one, then
// the rest as they came. A local branch origin is ahead of is followed by
// origin's, which the list leaves out.
export function startChoices(
  branches: Branch[],
  status: Status,
  defaultBranch: string,
  behind: Record<string, number>,
): Branch[] {
  const rank = (b: Branch) => (isCurrent(b, status) ? 0 : b.name === defaultBranch ? 1 : 2);
  return [...branches]
    .sort((a, b) => rank(a) - rank(b))
    .flatMap((b) => (!b.remote && behind[b.name] > 0 ? [b, { ...b, remote: "origin" } as Branch] : [b]));
}

interface StartNote {
  status: Status;
  from: Branch | null;
  choices: Branch[];
  defaultBranch: string;
  behind: Record<string, number>;
}

// What comes along with the start picked.
export function startNote({ status, from, choices, defaultBranch, behind }: StartNote): string {
  if (choices.length === 0) return "Nothing is committed here yet, and a worktree needs a commit to start from.";
  const here = status.detached ? "the commit you're on" : status.branch;
  if (from?.remote) return `Starts from the last commit fetched from ${from.remote}, not from ${here}.`;
  if (from) {
    const missing = behind[from.name] ?? 0;
    return missing > 0
      ? `Starts from ${from.name}'s last commit here, ${missing} behind origin/${from.name}.`
      : `Starts from ${from.name}'s last commit, not from ${here}.`;
  }
  const main = choices.find((b) => b.name === defaultBranch);
  const separate = main ? ` Pick ${branchKey(main)} for separate work.` : "";
  if (status.detached) return `The commit you're on, which is on no branch.${separate}`;
  if (status.branch !== defaultBranch) return `The branch you're on, so its commits come along.${separate}`;
  return status.behind > 0 ? `The branch you're on, ${status.behind} behind origin.` : "The branch you're on.";
}

// The first computer the worktrees are made on whose lpm ignores a picked branch.
export function ignoresStart(targets: string[], peers: PeerClient[]): string | null {
  for (const target of targets) {
    const peer = peers.find((p) => p.slug === peerSlugOf(target));
    if (peer?.connected && !peer.supportsWorktreeFrom) return peerAlias(peers, peer.slug);
  }
  return null;
}

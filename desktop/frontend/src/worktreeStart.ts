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
export interface StartLine {
  text: string;
  // Goes on from `text` when origin's branch is ahead: how far, then the rest.
  behind?: string;
  rest?: string;
  // Origin's branch, for starting from its last commit fetched instead.
  latest?: Branch;
}

export function startNote({ status, from, choices, defaultBranch, behind }: StartNote): StartLine {
  if (choices.length === 0) {
    return { text: "Nothing is committed here yet, and a worktree needs a commit to start from." };
  }
  const here = status.detached ? "the commit you're on" : status.branch;
  if (from?.remote) return { text: `Starts from the last commit fetched from ${from.remote}, not from ${here}.` };
  const latestOf = (b: Branch | undefined) =>
    b && !b.remote && behind[b.name] > 0 ? ({ ...b, remote: "origin" } as Branch) : undefined;
  if (from) {
    const missing = behind[from.name] ?? 0;
    return missing > 0
      ? {
          text: `Starts from ${from.name}'s last commit here, `,
          behind: `${missing} behind origin/${from.name}`,
          rest: ".",
          latest: latestOf(from),
        }
      : { text: `Starts from ${from.name}'s last commit, not from ${here}.` };
  }
  const main = choices.find((b) => b.name === defaultBranch);
  const separate = main ? ` Pick ${branchKey(main)} for separate work.` : "";
  if (status.detached) return { text: `The commit you're on, which is on no branch.${separate}` };
  const along = status.branch === defaultBranch ? "." : `, so its commits come along.${separate}`;
  const latest = latestOf(choices.find((b) => isCurrent(b, status)));
  // A branch can also follow another one's on origin, which it may be behind.
  const missing = behind[status.branch] || (status.branch === defaultBranch ? status.behind : 0);
  return missing > 0
    ? { text: "The branch you're on, ", behind: `${missing} behind origin`, rest: along, latest }
    : { text: `The branch you're on${along}` };
}

// The first computer the worktrees are made on whose lpm ignores a picked branch.
export function ignoresStart(targets: string[], peers: PeerClient[]): string | null {
  for (const target of targets) {
    const peer = peers.find((p) => p.slug === peerSlugOf(target));
    if (peer?.connected && !peer.supportsWorktreeFrom) return peerAlias(peers, peer.slug);
  }
  return null;
}

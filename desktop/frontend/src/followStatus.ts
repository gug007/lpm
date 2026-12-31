import type { FollowState } from "./followApi";
import { lostConnection } from "./peer/lostConnection";
import { relativeAgo } from "./relativeTime";

type Updated = Pick<FollowState, "lastSyncedAt">;
type Stuck = Pick<FollowState, "lastError">;

export const updatedAgo = (follow: Updated) => relativeAgo(Math.floor(follow.lastSyncedAt / 1000));

// The other computer can't be reached right now, so updates wait for it.
export const isAway = (follow: Stuck) => lostConnection(follow.lastError ?? "") === "away";

// How fresh a copy is while nothing is wrong: "just now · 214 files".
export function freshText(follow: Updated & Pick<FollowState, "files">): string {
  return `${updatedAgo(follow)}${follow.files ? ` · ${follow.files} files` : ""}`;
}

// How old it is while updates don't come, and what keeps them.
export function stuckText(follow: Updated & Stuck): { age: string; reason: string } {
  return {
    age: `Last updated ${updatedAgo(follow)}`,
    reason: isAway(follow) ? "not connected" : (follow.lastError ?? ""),
  };
}

import { readLocalJson, writeLocalJson } from "./localJson";

// What a pull request's button can do with it: the first three here, without
// making anything, the last two in a copy of its own.
export type PullWay = "ask" | "review" | "read" | "worktree" | "duplicate";
export type PullCopyWay = Extract<PullWay, "worktree" | "duplicate">;
export type PullChatWay = Extract<PullWay, "ask" | "review">;

export const PULL_WAY_LABELS: Record<PullWay, string> = {
  ask: "Ask",
  review: "Review",
  read: "Read",
  worktree: "Worktree",
  duplicate: "Duplicate",
};

export function isCopyWay(way: PullWay): way is PullCopyWay {
  return way === "worktree" || way === "duplicate";
}

const KEY = "lpm:pulls:way:v1";

const asWay = (value: unknown) =>
  typeof value === "string" && value in PULL_WAY_LABELS ? (value as PullWay) : undefined;

/** The way last picked, which the button leads with. */
export const loadPullWay = () => readLocalJson<PullWay>(KEY, asWay, "ask");
export const savePullWay = (way: PullWay) => writeLocalJson(KEY, way);

import { useCallback, useEffect, useRef, useState } from "react";
import { PullRequestMergeOffer } from "../../bridge/commands";
import { mergeStatus } from "../prMerge";
import { useBranchPr } from "../store/branchPr";
import type { PullRequestMergeInfo } from "../types";
import { CHECKS_POLL_MS } from "./useBranchPullRequest";
import { useEventListener } from "./useEventListener";

// How soon to ask again while GitHub works out whether it merges cleanly; the
// phone waits as long.
const CHECKING_MS = 3_000;
// GitHub lists a new pull request's checks a moment after it opens. Until then
// it looks ready to merge, so one just created counts as still loading for as
// long as this without any.
export const CHECKS_LISTED_WITHIN_MS = 15_000;

type MergeOffer =
  /** `unlisted`: it answered, but shows no checks yet. */
  | { kind: "loading"; unlisted?: boolean }
  /** No open pull request any more, or `gh` (or an older paired computer) can't say. */
  | { kind: "missing" }
  /** `updated`: its branch was just updated, and `info` is from before that. */
  | { kind: "loaded"; info: PullRequestMergeInfo; updated?: true };

export interface PrMergeOffer {
  offer: MergeOffer;
  refresh: () => void;
  /** The branch got its base's new commits since `from`: keeps that on screen
   *  until GitHub answers for the new commit, its checks included. */
  branchUpdated: (from: PullRequestMergeInfo) => void;
}

function answersFor(info: PullRequestMergeInfo | null, from: PullRequestMergeInfo): boolean {
  if (!info || info.merge.head === from.merge.head) return false;
  return !from.checks?.length || !!info.checks?.length;
}

// The open pull request of `projectPath`'s branch with how GitHub stands on
// merging it, read while the card is open and asked again while that is still
// settling. The footer's poll leaves these fields out (asking makes GitHub work
// out mergeability), so each answer also stands in for its next lookup.
// `justCreated` for the dialog that opened the pull request.
export function usePrMergeOffer(projectPath: string, branch: string, justCreated = false): PrMergeOffer {
  const [offer, setOffer] = useState<MergeOffer>({ kind: "loading" });
  const openedAt = useRef(Date.now());
  const updated = useRef<{ from: PullRequestMergeInfo; at: number } | null>(null);

  const load = useCallback(async () => {
    const info = await PullRequestMergeOffer(projectPath).catch(() => null);
    if (info) useBranchPr.getState().setEntry(projectPath, { branch, pr: info, checkedAt: Date.now() });
    const update = updated.current;
    if (update && !answersFor(info, update.from) && Date.now() - update.at < CHECKS_LISTED_WITHIN_MS) {
      setOffer({ kind: "loaded", info: update.from, updated: true });
      return;
    }
    updated.current = null;
    const unlisted = justCreated && !info?.checks?.length;
    if (unlisted && Date.now() - openedAt.current < CHECKS_LISTED_WITHIN_MS) {
      setOffer({ kind: "loading", unlisted });
      return;
    }
    setOffer(info ? { kind: "loaded", info } : { kind: "missing" });
  }, [projectPath, branch, justCreated]);

  useEffect(() => {
    void load();
  }, [load]);

  const pollMs = pollEvery(offer, justCreated);

  // A hidden window stops asking and asks again once it shows.
  useEffect(() => {
    if (!pollMs || document.hidden) return;
    const timer = setTimeout(() => void load(), pollMs);
    return () => clearTimeout(timer);
  }, [offer, pollMs, load]);
  useEventListener(
    "visibilitychange",
    () => {
      if (!document.hidden) void load();
    },
    document,
    pollMs > 0,
  );

  const branchUpdated = useCallback(
    (from: PullRequestMergeInfo) => {
      updated.current = { from, at: Date.now() };
      setOffer({ kind: "loaded", info: from, updated: true });
      void load();
    },
    [load],
  );

  return { offer, refresh: load, branchUpdated };
}

function pollEvery(offer: MergeOffer, justCreated: boolean): number {
  if (offer.kind === "loading") return offer.unlisted ? CHECKING_MS : 0;
  // The dialog stays up, so one answer that didn't come isn't the last word.
  if (offer.kind === "missing") return justCreated ? CHECKS_POLL_MS : 0;
  if (offer.updated) return CHECKING_MS;
  const settling = mergeStatus(offer.info).kind;
  if (settling === "checking") return CHECKING_MS;
  const mayStillList = justCreated && !offer.info.checks?.length;
  return settling === "waiting" || mayStillList ? CHECKS_POLL_MS : 0;
}

import type { PrReview, PullRequestInfo } from "./types";

type ReviewState = PrReview["state"];

const LABEL: Record<ReviewState, string> = {
  approved: "Approved",
  changes: "Changes requested",
  waiting: "Waiting for review",
};

/** An open, ready pull request's review; a draft, merged or closed one has
 *  none to show. */
export function shownReview(pr: PullRequestInfo): PrReview | null {
  if (pr.state !== "OPEN" || pr.isDraft) return null;
  return pr.review ?? null;
}

export function reviewLabel(review: PrReview): string {
  return LABEL[review.state];
}

/** Who stands where, the verdict's own line first: "Approved by anna" over
 *  "Waiting on mark". */
export function reviewHover(review: PrReview): string {
  const lines: Record<ReviewState, string> = {
    approved: named("Approved by", review.approvedBy),
    changes: named("Changes requested by", review.changesBy),
    waiting: named("Waiting on", review.waitingOn),
  };
  const others = (Object.keys(lines) as ReviewState[]).filter((s) => s !== review.state).map((s) => lines[s]);
  return [lines[review.state] || reviewLabel(review), ...others].filter(Boolean).join("\n");
}

/** Who decided it, for a row that says only what was decided. */
export function verdictHover({ state, approvedBy, changesBy }: PrReview): string {
  if (state === "approved") return named("Approved by", approvedBy);
  return state === "changes" && changesBy?.length ? `${changesBy.join(", ")} asked for changes` : "";
}

function named(lead: string, who: readonly string[] | undefined): string {
  return who?.length ? `${lead} ${who.join(", ")}` : "";
}

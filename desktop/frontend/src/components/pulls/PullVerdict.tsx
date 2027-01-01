import { UserRoundCheck, UserRoundX } from "lucide-react";
import { reviewLabel, verdictHover } from "../../prReview";
import type { PrReview } from "../../types";

// What a pull request's review decided; one still waiting shows nothing.
export function PullVerdict({ review, className }: { review: PrReview; className: string }) {
  if (review.state === "waiting") return null;
  const approved = review.state === "approved";
  const Icon = approved ? UserRoundCheck : UserRoundX;
  return (
    <span
      title={verdictHover(review) || undefined}
      className={`${className} ${approved ? "text-[var(--accent-green-text)]" : "text-[var(--accent-red-text)]"}`}
    >
      <Icon size={12} aria-hidden="true" />
      {reviewLabel(review)}
    </span>
  );
}

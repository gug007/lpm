import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { count } from "../../count";
import { pullNotesKey } from "../../pullReview";
import type { ReviewedPull } from "../../store/pullReview";
import { useSavedCount } from "../../store/reviewComments";
import { BTN_PRIMARY_TONE } from "../ui/buttons";
import { PullReviewPopover } from "./PullReviewPopover";

interface PullReviewButtonProps {
  pull: ReviewedPull;
  // The commit on screen, which the review is left on.
  head: string;
  mine: boolean;
}

export function PullReviewButton({ pull, head, mine }: PullReviewButtonProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const notes = useSavedCount(pullNotesKey(pull.root, pull.number));
  return (
    <>
      <button
        type="button"
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
        aria-haspopup="dialog"
        aria-expanded={!!anchor}
        className={`flex h-7 shrink-0 items-center gap-1.5 rounded-md pl-2.5 pr-2 text-xs font-medium ${BTN_PRIMARY_TONE}`}
      >
        Review
        {notes > 0 && (
          <span
            title={count(notes, "line note", "line notes")}
            className="rounded-full bg-[color-mix(in_srgb,var(--bg-primary)_22%,transparent)] px-1.5 text-[11px] tabular-nums leading-4"
          >
            {notes}
          </span>
        )}
        <ChevronDown size={12} aria-hidden="true" />
      </button>
      {anchor && (
        <PullReviewPopover anchor={anchor} pull={pull} head={head} mine={mine} onClose={() => setAnchor(null)} />
      )}
    </>
  );
}

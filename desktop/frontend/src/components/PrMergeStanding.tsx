import { checksLabel, checksSummary } from "../prChecks";
import { conflictLine, reviewLine } from "../prMerge";
import type { PullRequestMergeInfo } from "../types";
import { PrMergeLine } from "./PrMergeLine";

/** How a pull request stands: its checks, review and conflicts, a line each. */
export function PrMergeStanding({ info, roomy = false }: { info: PullRequestMergeInfo; roomy?: boolean }) {
  const summary = checksSummary(info);
  const review = reviewLine(info.merge.review);
  const conflict = conflictLine(info);
  return (
    <div className="flex flex-col gap-1.5">
      {summary ? (
        <PrMergeLine state={summary.verdict} roomy={roomy}>
          {summary.verdict === "pass" ? "All checks passed" : checksLabel(summary)}
        </PrMergeLine>
      ) : (
        <PrMergeLine state="skipped" roomy={roomy}>
          No checks
        </PrMergeLine>
      )}
      {review && (
        <PrMergeLine state={review.tone} roomy={roomy}>
          {review.text}
        </PrMergeLine>
      )}
      <PrMergeLine state={conflict.tone} roomy={roomy}>
        {conflict.text}
      </PrMergeLine>
    </div>
  );
}

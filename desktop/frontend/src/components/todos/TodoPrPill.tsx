import { checksSummary, type ChecksVerdict } from "../../prChecks";
import { prLook } from "../../prLook";
import { count } from "../../count";
import type { PullRequestInfo } from "../../types";
import { PrCardButton } from "../PrCardButton";
import { TODO_SMALL } from "./todoStyles";

const DOT: Record<ChecksVerdict, string> = {
  fail: "bg-[var(--accent-red)]",
  pending: "bg-[var(--accent-amber)]",
  pass: "bg-[var(--accent-green)]",
};

interface TodoPrPillProps {
  pr: PullRequestInfo;
  branch: string;
  projectName: string;
  projectRoot: string;
}

function standing(pr: PullRequestInfo): { text: string; dot?: string } {
  const summary = checksSummary(pr);
  if (!summary) return { text: prLook(pr).label };
  const { verdict, failed, pending } = summary;
  const text =
    verdict === "fail"
      ? `${count(failed, "check", "checks")} failing`
      : verdict === "pending"
        ? `${count(pending, "check", "checks")} running`
        : "Checks passed";
  return { text, dot: DOT[verdict] };
}

// The pull request of the branch a to-do ran on: its number and how it stands,
// with the card the project's footer has, to merge it.
export function TodoPrPill({ pr, branch, projectName, projectRoot }: TodoPrPillProps) {
  const { text, dot } = standing(pr);
  return (
    <PrCardButton pr={pr} branch={branch} projectName={projectName} projectPath={projectRoot} className={TODO_SMALL}>
      <span className="inline-flex items-center gap-1.5 font-normal text-[var(--text-secondary)]">
        {dot && <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} aria-hidden />}
        {text}
      </span>
    </PrCardButton>
  );
}

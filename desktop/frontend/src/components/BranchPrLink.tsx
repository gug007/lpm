import { checksLabel, checksSummary } from "../prChecks";
import { prWords } from "../gitForge";
import { useBranchPr } from "../store/branchPr";
import type { PullRequestInfo } from "../types";
import { ChecksButton, checkStateIcon } from "./ChecksButton";
import { FOOTER_PILL_CLASS } from "./footerPill";
import { PrCardButton } from "./PrCardButton";

interface BranchPrLinkProps {
  pr: PullRequestInfo;
  branch: string;
  projectName: string;
  projectPath: string;
  ahead?: number;
  behind?: number;
  active?: boolean;
}

// The current branch's pull request as a footer pill: number, state colour,
// title on hover, its card at a click. An open PR with CI checks gets a second half
// saying how they stand.
export function BranchPrLink({
  pr,
  branch,
  projectName,
  projectPath,
  ahead,
  behind,
  active = true,
}: BranchPrLinkProps) {
  const words = prWords(pr);
  const summary = checksSummary(pr);
  const markRerun = useBranchPr((s) => s.markRerun);
  const link = (
    <PrCardButton
      pr={pr}
      branch={branch}
      projectName={projectName}
      projectPath={projectPath}
      ahead={ahead}
      behind={behind}
      className={`${FOOTER_PILL_CLASS} ${summary ? "rounded-l-md" : "rounded-md"} aria-expanded:bg-[var(--composer-hover-bg)] aria-expanded:text-[var(--composer-fg)]`}
    />
  );
  if (!summary) return link;
  const label = checksLabel(summary);
  return (
    <div className="flex">
      {link}
      <ChecksButton
        projectName={projectName}
        projectPath={projectPath}
        checks={pr.checks ?? []}
        summary={summary}
        heading={`Checks on ${words.ref(pr.number)}`}
        title={`Checks on ${words.ref(pr.number)}: ${label}`}
        githubUrl={`${pr.url}/${words.checksPath}`}
        site={words.site}
        fixPrompt={pr.fixPrompt}
        onRerun={(runIds) => markRerun(projectPath, runIds)}
        active={active}
        className={`${FOOTER_PILL_CLASS} -ml-px rounded-r-md px-2`}
      >
        {checkStateIcon(summary.verdict)}
        {summary.verdict !== "pass" && <span className="tabular-nums">{label}</span>}
      </ChecksButton>
    </div>
  );
}

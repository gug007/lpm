import { useRef, useState } from "react";
import { BrowserOpenURL } from "../../bridge/runtime";
import { checksLabel, checksSummary } from "../prChecks";
import { prLook } from "../prLook";
import { prWords } from "../gitForge";
import { useBranchPr } from "../store/branchPr";
import type { PullRequestInfo } from "../types";
import { ChecksButton, checkStateIcon } from "./ChecksButton";
import { FOOTER_PILL_CLASS } from "./footerPill";
import { PrMergeCard } from "./PrMergeCard";
import { ContextMenuShell } from "./ui/ContextMenuShell";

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
// title on hover. A click on an open one shows its card, to merge it from here;
// a merged or closed one opens on GitHub. An open PR with CI checks gets a
// second half saying how they stand.
export function BranchPrLink({
  pr,
  branch,
  projectName,
  projectPath,
  ahead,
  behind,
  active = true,
}: BranchPrLinkProps) {
  const look = prLook(pr);
  const words = prWords(pr);
  const summary = checksSummary(pr);
  const markRerun = useBranchPr((s) => s.markRerun);
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isOpen = pr.state === "OPEN";
  const link = (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => (isOpen ? setOpen((v) => !v) : BrowserOpenURL(pr.url))}
        aria-haspopup={isOpen ? "dialog" : undefined}
        aria-expanded={isOpen ? open : undefined}
        title={`${look.label} ${words.noun} ${words.ref(pr.number)}: ${pr.title}`}
        className={`${FOOTER_PILL_CLASS} ${summary ? "rounded-l-md" : "rounded-md"} ${open ? "bg-[var(--composer-hover-bg)] text-[var(--composer-fg)]" : ""}`}
      >
        <look.Icon size={12} style={{ color: look.color }} />
        <span className="tabular-nums">
          {words.short} {words.ref(pr.number)}
        </span>
      </button>
      {open && isOpen && buttonRef.current && (
        <ContextMenuShell anchor={buttonRef.current} align="end" side="top" minWidth={380} onClose={() => setOpen(false)}>
          <PrMergeCard
            pr={pr}
            branch={branch}
            projectName={projectName}
            projectPath={projectPath}
            ahead={ahead}
            behind={behind}
            onClose={() => setOpen(false)}
          />
        </ContextMenuShell>
      )}
    </>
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

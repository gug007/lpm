import { useRef, useState } from "react";
import { prWords } from "../../gitForge";
import { useArmedMerge } from "../../hooks/useArmedMerge";
import { checksLabel, checksSummary } from "../../prChecks";
import { prLook } from "../../prLook";
import { useBranchPr } from "../../store/branchPr";
import type { ProjectInfo } from "../../types";
import { PrMergeCard } from "../PrMergeCard";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { choiceClass } from "./boardChoice";

function mergeWord(armed: boolean, pending: boolean): string {
  if (armed) return "Merges when green";
  return pending ? "Merge when green" : "Merge";
}

/** An open pull request's next step: how its checks stand, and the footer's
 *  merge card, to merge it now or once its checks pass. */
export function BoardLaneMerge({ project }: { project: ProjectInfo }) {
  const entry = useBranchPr((s) => s.entries[project.root]);
  const armedNumber = useArmedMerge(project.root)?.number;
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const pr = entry?.pr;
  if (!entry || pr?.state !== "OPEN") return null;
  const look = prLook(pr);
  const words = prWords(pr);
  const summary = checksSummary(pr);
  return (
    <>
      <span className="flex min-w-0 basis-full items-center gap-1 text-[11px] text-[var(--text-muted)]">
        <look.Icon size={11} className="shrink-0" style={{ color: look.color }} aria-hidden />
        <span className="truncate tabular-nums">
          {words.short} {words.ref(pr.number)}
          {summary && ` · ${checksLabel(summary)}`}
        </span>
      </span>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        className={choiceClass(false)}
        onClick={() => setOpen((v) => !v)}
      >
        {mergeWord(armedNumber === pr.number, summary?.verdict === "pending")}
      </button>
      {open && buttonRef.current && (
        <ContextMenuShell anchor={buttonRef.current} align="start" minWidth={380} onClose={() => setOpen(false)}>
          <PrMergeCard
            pr={pr}
            branch={entry.branch}
            projectName={project.name}
            projectPath={project.root}
            onClose={() => setOpen(false)}
          />
        </ContextMenuShell>
      )}
    </>
  );
}

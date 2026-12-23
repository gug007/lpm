import { useRef, useState } from "react";
import { prWords } from "../../gitForge";
import { useShipping } from "../../hooks/useShipping";
import { checksLabel, checksSummary } from "../../prChecks";
import { prLook } from "../../prLook";
import type { ProjectInfo, PullRequestInfo } from "../../types";
import { PrMergeCard } from "../PrMergeCard";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { BoardLaneShipping } from "./BoardLaneShipping";
import { choiceClass } from "./boardChoice";

// The note above already says when lpm merges it, so the card holds the details.
function mergeWord(noted: boolean, pending: boolean): string {
  if (noted) return "Details";
  return pending ? "Merge when green" : "Merge";
}

interface BoardLanePullProps {
  project: ProjectInfo;
  pr: PullRequestInfo;
  branch: string;
}

/** An open pull request in its lane: how its checks stand, how far it has come
 *  when it's shipped to merged, and the footer's merge card. */
export function BoardLanePull({ project, pr, branch }: BoardLanePullProps) {
  const { shipping, stop, dismiss } = useShipping(project, pr, branch);
  const stuck = shipping?.kind === "stuck";
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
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
      {shipping && <BoardLaneShipping shipping={shipping} />}
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        className={choiceClass(false)}
        onClick={() => setOpen((v) => !v)}
      >
        {mergeWord(shipping !== null && !stuck, summary?.verdict === "pending")}
      </button>
      {shipping && (
        <button
          type="button"
          className={choiceClass(false)}
          title={stuck ? "Take this note off the card" : "Stop it here. What was pushed stays."}
          onClick={stuck ? dismiss : stop}
        >
          {stuck ? "Dismiss" : "Stop"}
        </button>
      )}
      {open && buttonRef.current && (
        <ContextMenuShell anchor={buttonRef.current} align="start" minWidth={380} onClose={() => setOpen(false)}>
          <PrMergeCard
            pr={pr}
            branch={branch}
            projectName={project.name}
            projectPath={project.root}
            onClose={() => setOpen(false)}
          />
        </ContextMenuShell>
      )}
    </>
  );
}

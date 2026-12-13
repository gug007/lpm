import { useState } from "react";
import { shipStep } from "../../boardLanes";
import { pullAndPush, pushBranch } from "../../gitPushErrors";
import { toast } from "../../notifications/toast";
import type { OriginStatus } from "../../originStatus";
import { useBoardDone } from "../../store/boardDone";
import { useBranchPr } from "../../store/branchPr";
import { useOriginStatus } from "../../store/originStatus";
import type { ProjectInfo } from "../../types";
import { choiceClass } from "./boardChoice";

const commits = (n: number) => `${n} commit${n === 1 ? "" : "s"}`;

function shipNote(status: OriginStatus | undefined): string | null {
  if (!status?.branch) return null;
  if (!status.hasUpstream) return status.base ? `${status.branch} isn't on origin yet` : null;
  if (status.ahead <= 0) return `Everything is pushed to ${status.branch}`;
  if (status.behind > 0) return `${commits(status.ahead)} to push, ${status.behind} new on origin first`;
  return `${commits(status.ahead)} to push`;
}

interface BoardLaneShipProps {
  cardKey: string;
  project: ProjectInfo;
  projectLabel: string;
}

/** A finished branch with no pull request to ship it: its commits pushed,
 *  after a pull when another copy pushed first, then the user's word that the
 *  task is done, since pushing alone doesn't say so. */
export function BoardLaneShip({ cardKey, project, projectLabel }: BoardLaneShipProps) {
  const status = useOriginStatus((s) => s.entries[project.root]?.status);
  const inPr = useBranchPr((s) => s.entries[project.root]?.pr?.state === "OPEN");
  const [busy, setBusy] = useState(false);
  if (inPr) return null;
  const step = shipStep(status);
  const note = shipNote(status);

  const done = () => {
    useBoardDone.getState().markDone(cardKey);
    toast.success(`${projectLabel} is done`, {
      action: { label: "Undo", onClick: () => useBoardDone.getState().unmarkDone(cardKey) },
    });
  };
  const ship = async () => {
    if (!status) return;
    setBusy(true);
    try {
      if (step === "push") await pushBranch(project.root, projectLabel, status.branch, status.ahead);
      else await pullAndPush(project.root, status.branch);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {note && <span className="min-w-0 basis-full truncate text-[11px] text-[var(--text-muted)]">{note}</span>}
      {step === "done" ? (
        <button type="button" className={choiceClass(true)} onClick={done}>
          Done
        </button>
      ) : (
        <button type="button" className={choiceClass(true)} disabled={busy} onClick={() => void ship()}>
          {step === "push" ? "Push" : "Pull and push"}
        </button>
      )}
    </>
  );
}

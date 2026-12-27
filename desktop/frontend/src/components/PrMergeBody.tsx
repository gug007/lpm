import type { ReactNode } from "react";
import type { PrBranchUpdate } from "../hooks/usePrBranchUpdate";
import { usePrMergeAction } from "../hooks/usePrMergeAction";
import { baseName } from "../prMerge";
import { afterMerge } from "../prMergeDone";
import { prWords } from "../gitForge";
import type { PrMergeWatch, PullRequestMergeInfo } from "../types";
import { PrMergeArmed } from "./PrMergeArmed";
import { PrMergeButton } from "./PrMergeButton";
import { PrMergeChoices } from "./PrMergeChoices";
import { PrMergeDeleteBranch } from "./PrMergeDeleteBranch";
import { PrMergeNotes } from "./PrMergeNotes";
import { PrMergeStanding } from "./PrMergeStanding";
import { PrOpenOnGitHub } from "./PrOpenOnGitHub";

/** The PR card once GitHub has answered: checks, review and conflicts, then
 *  the merge button; or, while lpm waits, what it will do. */
export function PrMergeBody({
  info,
  armed,
  update,
  projectPath,
  unpushed,
  comments,
  onClose,
}: {
  info: PullRequestMergeInfo;
  armed: PrMergeWatch | undefined;
  update: PrBranchUpdate;
  projectPath: string;
  /** The commits a merge would leave out, under how it stands. */
  unpushed?: ReactNode;
  /** The review comments still open, under how the pull request stands. */
  comments?: ReactNode;
  onClose: () => void;
}) {
  const words = prWords(info);
  const action = usePrMergeAction(info, projectPath, (deleted) => {
    onClose();
    void afterMerge(projectPath, info.number, deleted, { base: info.merge.base });
  });
  const open = <PrOpenOnGitHub url={info.url} onClose={onClose} site={words.site} />;

  const standing = (
    <div className="mt-2.5">
      <PrMergeStanding info={info} />
      {unpushed}
    </div>
  );

  if (armed) {
    return (
      <>
        {standing}
        {comments}
        <div className="mt-2.5">
          <PrMergeArmed watch={armed} base={baseName(info)} site={words.site} projectPath={projectPath} trailing={open} />
        </div>
      </>
    );
  }

  return (
    <>
      {standing}
      {comments}
      <PrMergeNotes action={action} update={update} className="mt-2.5" />
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <PrMergeButton action={action} />
        <span className="ml-auto">{open}</span>
      </div>
      <PrMergeChoices info={info} action={action} />
      <div className="mt-2">
        <PrMergeDeleteBranch action={action} deletesItself={info.merge.deletesBranch} site={words.site} />
      </div>
    </>
  );
}

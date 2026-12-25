import { prWords } from "../gitForge";
import { useFixLoopAt } from "../hooks/useFixLoopAt";
import type { PrBranchUpdate } from "../hooks/usePrBranchUpdate";
import { usePrMergeAction } from "../hooks/usePrMergeAction";
import { baseName } from "../prMerge";
import type { PrMergeWatch, PullRequestMergeInfo } from "../types";
import { PrCreatedFixLoop } from "./PrCreatedFixLoop";
import { PrFixButton } from "./PrFixButton";
import { PrMergeArmed } from "./PrMergeArmed";
import { PrMergeButton } from "./PrMergeButton";
import { PrMergeChoices } from "./PrMergeChoices";
import { PrMergeDeleteBranch } from "./PrMergeDeleteBranch";
import { PrMergeNotes } from "./PrMergeNotes";
import { PrMergeStanding } from "./PrMergeStanding";

/** The merge panel once GitHub has answered: how the new pull request stands,
 *  then merging it, or fixing what holds it back. */
export function PrCreatedMergeBody({
  info,
  armed,
  update,
  projectName,
  projectPath,
  onMerged,
  onClose,
}: {
  info: PullRequestMergeInfo;
  armed: PrMergeWatch | undefined;
  update: PrBranchUpdate;
  projectName: string;
  projectPath: string;
  onMerged: (deletedBranch: boolean) => void;
  onClose: () => void;
}) {
  const site = prWords(info).site;
  const action = usePrMergeAction(info, projectPath, onMerged);
  const loop = useFixLoopAt(projectPath);
  const held = !action.mode && !!(info.fixPrompt ?? info.resolvePrompt);

  if (armed) {
    return (
      <>
        <PrMergeStanding info={info} roomy />
        <PrMergeArmed watch={armed} base={baseName(info)} site={site} projectPath={projectPath} roomy />
      </>
    );
  }

  return (
    <>
      <PrMergeStanding info={info} roomy />
      {loop && <PrCreatedFixLoop loop={loop} />}
      <PrMergeNotes action={action} update={update} />
      <div className="flex flex-wrap items-center gap-2">
        <PrFixButton info={info} projectName={projectName} onClose={onClose} />
        <PrMergeButton action={action} />
        {!held && (
          <span className="ml-auto">
            <PrMergeDeleteBranch action={action} deletesItself={info.merge.deletesBranch} site={site} />
          </span>
        )}
      </div>
      <PrMergeChoices info={info} action={action} />
    </>
  );
}

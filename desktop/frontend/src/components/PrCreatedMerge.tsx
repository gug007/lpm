import { Clock } from "lucide-react";
import type { ForgeWords } from "../gitForge";
import { useArmedMerge } from "../hooks/useArmedMerge";
import { usePrBranchUpdate } from "../hooks/usePrBranchUpdate";
import { usePrMergeOffer } from "../hooks/usePrMergeOffer";
import { PrCreatedMergeBody } from "./PrCreatedMergeBody";
import { PrMergeLine } from "./PrMergeLine";
import { PrMergeSplitButton } from "./PrMergeSplitButton";

/** Merging the pull request that was just created, from the screen that says
 *  so. Its checks have usually only started, so the button waits for them. */
export function PrCreatedMerge({
  number,
  branch,
  projectName,
  projectPath,
  words,
  onMerged,
  onClose,
}: {
  number: number;
  branch: string;
  projectName: string;
  projectPath: string;
  words: ForgeWords;
  onMerged: (deletedBranch: boolean) => void;
  onClose: () => void;
}) {
  const asked = usePrMergeOffer(projectPath, branch, true);
  const update = usePrBranchUpdate(projectPath, branch, asked);
  const { offer } = asked;
  const watch = useArmedMerge(projectPath);
  // The checkout may have moved to another branch, with a pull request of its own.
  const info = offer.kind === "loaded" && offer.info.number === number ? offer.info : null;

  return (
    <section
      aria-label={`Merge the ${words.noun}`}
      className="flex w-full flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)]/60 p-3.5"
    >
      {info ? (
        <PrCreatedMergeBody
          info={info}
          armed={watch?.number === number ? watch : undefined}
          update={update}
          projectName={projectName}
          projectPath={projectPath}
          onMerged={onMerged}
          onClose={onClose}
        />
      ) : offer.kind === "loading" ? (
        <>
          <PrMergeLine state="pending" roomy>
            Asking {words.site} which checks will run
          </PrMergeLine>
          <PrMergeSplitButton disabled>
            <Clock size={12} />
            Merge when checks pass
          </PrMergeSplitButton>
        </>
      ) : (
        <p className="text-[12px] leading-snug text-[var(--text-secondary)]">
          {words.site} didn't say how this {words.noun} stands. It may have merged or closed.
        </p>
      )}
    </section>
  );
}

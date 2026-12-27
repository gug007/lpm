import { useArmedMerge } from "../hooks/useArmedMerge";
import { usePrBranchUpdate } from "../hooks/usePrBranchUpdate";
import { usePrReviewThreads } from "../hooks/usePrReviewThreads";
import { usePrMergeOffer } from "../hooks/usePrMergeOffer";
import { prLook } from "../prLook";
import { prWords } from "../gitForge";
import type { PullRequestInfo } from "../types";
import { PrMergeBody } from "./PrMergeBody";
import { PrMergeFixItems } from "./PrMergeFixItems";
import { PrMergeLine } from "./PrMergeLine";
import { PrOpenOnGitHub } from "./PrOpenOnGitHub";
import { PrReviewThreads } from "./PrReviewThreads";
import { PrUnpushedLine } from "./PrUnpushedLine";

interface PrMergeCardProps {
  pr: PullRequestInfo;
  branch: string;
  projectName: string;
  projectPath: string;
  /** The branch's commits origin doesn't have, and the ones it has besides. */
  ahead?: number;
  behind?: number;
  onClose: () => void;
}

/** The footer PR pill's card: how the pull request stands on checks, review
 *  and conflicts, and merging it once GitHub says it can go, with the
 *  repository's methods and its branch deleted on GitHub, as on the phone. */
export function PrMergeCard({ pr, branch, projectName, projectPath, ahead = 0, behind = 0, onClose }: PrMergeCardProps) {
  const asked = usePrMergeOffer(projectPath, branch);
  const update = usePrBranchUpdate(projectPath, branch, asked);
  const { offer } = asked;
  const watch = useArmedMerge(projectPath);
  const review = usePrReviewThreads(projectPath, pr.number);
  const info = offer.kind === "loaded" ? offer.info : null;
  const shown = info ?? pr;
  const look = prLook(shown);
  const words = prWords(pr);
  const base = info?.merge.base;

  return (
    <div className="w-[380px]">
      <div className="px-3 pb-2.5 pt-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <look.Icon size={13} className="shrink-0" style={{ color: look.color }} />
          <span className="truncate text-[12px] font-medium text-[var(--text-primary)]" title={shown.title}>
            <span className="tabular-nums">{words.ref(pr.number)}</span> {shown.title}
          </span>
        </div>
        <div className="mt-0.5 truncate font-mono text-[10.5px] text-[var(--text-muted)]">
          {base ? `${branch} → ${base}` : branch}
        </div>
        {offer.kind === "loading" && (
          <PrMergeLine state="pending" className="mt-2.5">
            Asking {words.site}
          </PrMergeLine>
        )}
        {offer.kind === "missing" && (
          <p className="mt-2.5 text-[11px] leading-snug text-[var(--text-secondary)]">
            {words.site} didn't say how this {words.noun} stands. It may have merged or closed.
          </p>
        )}
        {info ? (
          <PrMergeBody
            key={info.number}
            info={info}
            armed={watch?.number === info.number ? watch : undefined}
            update={update}
            projectPath={projectPath}
            unpushed={
              ahead > 0 && (
                <PrUnpushedLine
                  projectName={projectName}
                  projectPath={projectPath}
                  branch={branch}
                  ahead={ahead}
                  behind={behind}
                />
              )
            }
            comments={
              <PrReviewThreads
                review={review}
                projectPath={projectPath}
                number={info.number}
                site={words.site}
                onClose={onClose}
              />
            }
            onClose={onClose}
          />
        ) : (
          <div className="mt-3 flex justify-end">
            <PrOpenOnGitHub url={pr.url} onClose={onClose} site={words.site} />
          </div>
        )}
      </div>
      {info && (
        <PrMergeFixItems
          info={info}
          projectName={projectName}
          comments={review.open?.threads.length ?? 0}
          commentsPrompt={review.open?.prompt}
          onClose={onClose}
        />
      )}
    </div>
  );
}

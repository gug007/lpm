import { useEffect, useRef, useState } from "react";
import { ExternalLink } from "lucide-react";
import { BrowserOpenURL } from "../../bridge/runtime";
import { forgeWords, type ForgeWords } from "../gitForge";
import { useSwitchToBase } from "../hooks/useSwitchToBase";
import { mergedText } from "../prMerge";
import { afterMerge } from "../prMergeDone";
import { prFromCreatedUrl, useBranchPr } from "../store/branchPr";
import { usePrMergeWatch } from "../store/prMergeWatch";
import { CreatedPrLink } from "./CreatedPrLink";
import { BranchIcon } from "./icons";
import { PrCreatedHeading } from "./PrCreatedHeading";
import { PrCreatedMerge } from "./PrCreatedMerge";

interface PRCreatedViewProps {
  projectName: string;
  projectPath: string;
  branch: string;
  base: string;
  url: string;
  draft?: boolean;
  words?: ForgeWords;
  onSwitched: () => void;
  onBusyChange?: (busy: boolean) => void;
  onClose: () => void;
}

const FOOTER_BUTTON =
  "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40";

/** The rest of a Create pull request dialog once the pull request is open:
 *  merging it, then moving on to its base branch. */
export function PRCreatedView({
  projectName,
  projectPath,
  branch,
  base,
  url,
  draft = false,
  words = forgeWords(),
  onSwitched,
  onBusyChange,
  onClose,
}: PRCreatedViewProps) {
  const { switching, switchToBase } = useSwitchToBase({ projectPath, base, onSwitched, onBusyChange });
  const pr = prFromCreatedUrl(url, "");
  const link = url.trim();
  const number = pr?.number;

  // Merged from here, by the wait armed here, or by someone else meanwhile.
  const [mergedHere, setMergedHere] = useState<{ deletedBranch: boolean } | null>(null);
  const ended = usePrMergeWatch((s) => s.merged[projectPath]);
  const known = useBranchPr((s) => s.entries[projectPath]?.pr);
  const seenMerged = known?.number === number && known?.state === "MERGED";
  const merged =
    mergedHere ??
    (ended && ended.number === number ? ended : null) ??
    (seenMerged ? { deletedBranch: false } : null);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const onMerged = (deletedBranch: boolean) => {
    setMergedHere({ deletedBranch });
    if (number) void afterMerge(projectPath, number, deletedBranch, mounted.current);
  };

  const named = pr ? `${words.sentence} ${words.ref(pr.number)}` : words.sentence;
  const switchLabel = switching ? `Switching to ${base}…` : `Switch to ${base} and pull`;
  const switchTitle = `Check out ${base} and pull the latest changes`;

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col items-center gap-4 overflow-y-auto px-5 pb-5 pt-3">
        {merged ? (
          <>
            <PrCreatedHeading
              merged
              title={`${named} merged into ${base}`}
              detail={mergedText(branch, merged.deletedBranch, words.site)}
            />
            <button
              type="button"
              onClick={switchToBase}
              disabled={switching}
              title={switchTitle}
              className="mb-3 flex items-center gap-1.5 rounded-lg bg-[var(--text-primary)] px-4 py-1.5 text-sm font-medium text-[var(--bg-primary)] transition-all hover:opacity-90 disabled:opacity-50"
            >
              <BranchIcon size={12} />
              {switchLabel}
            </button>
          </>
        ) : (
          <>
            <PrCreatedHeading
              merged={false}
              title={
                <>
                  {named} created
                  {draft && (
                    <span className="rounded-full bg-[var(--bg-active)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                      Draft
                    </span>
                  )}
                </>
              }
              detail={
                <>
                  {branch} &rarr; {base}
                </>
              }
            />
            {link && <CreatedPrLink link={link} />}
            {number !== undefined && !draft && (
              <PrCreatedMerge
                number={number}
                branch={branch}
                projectName={projectName}
                projectPath={projectPath}
                words={words}
                onMerged={onMerged}
                onClose={onClose}
              />
            )}
          </>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-[var(--border)] px-5 py-3">
        {!merged && (
          <button
            type="button"
            onClick={switchToBase}
            disabled={switching}
            title={switchTitle}
            className={`${FOOTER_BUTTON} -ml-2.5 text-[var(--text-secondary)]`}
          >
            <BranchIcon size={12} />
            {switchLabel}
          </button>
        )}
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={() => BrowserOpenURL(url)}
            disabled={switching}
            className={`${FOOTER_BUTTON} border border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-primary)]`}
          >
            <ExternalLink size={12} />
            Open on {words.site}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={switching}
            className={`${FOOTER_BUTTON} text-[var(--text-secondary)]`}
          >
            Close
          </button>
        </div>
      </div>
    </>
  );
}

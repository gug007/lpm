import { memo, useCallback, useMemo, useState } from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { BrowserOpenURL } from "../../../bridge/runtime";
import { useContentZoom } from "../../hooks/useContentZoom";
import { usePullAbout } from "../../hooks/usePullAbout";
import { usePullChanges } from "../../hooks/usePullChanges";
import type { PullTabSeed } from "../../paneTree";
import { plural } from "../../projectArchive";
import { pullNotesKey } from "../../pullReview";
import { usePullTicks, usePullViewed, viewedFiles } from "../../store/pullViewed";
import { CHANGES_ZOOM_KEY, useDiffLayout } from "../files/useDiffLayout";
import { DiffStackControls } from "../review/DiffStackControls";
import { BTN_SECONDARY_SM, ICON_ACTION } from "../ui/buttons";
import { EmptyState } from "../ui/EmptyState";
import { ZoomControl } from "../ui/ZoomControl";
import { PullAboutBlock } from "./PullAboutBlock";
import { PullChangesView } from "./PullChangesView";
import { PullReviewButton } from "./PullReviewButton";

interface PullChangesTabProps {
  projectName: string;
  projectRoot: string;
  pull: PullTabSeed;
  visible: boolean;
  focused: boolean;
}

// Every file a pull request changes as one read-only stack of diffs, without
// its branch being checked out anywhere.
export const PullChangesTab = memo(function PullChangesTab({
  projectName,
  projectRoot,
  pull,
  visible,
  focused,
}: PullChangesTabProps) {
  const { changes, error, loading, reads, reload } = usePullChanges(projectName, projectRoot, pull.number, visible);
  const about = usePullAbout(projectRoot, pull.number, reads);
  const lead = useMemo(() => about && <PullAboutBlock about={about} />, [about]);
  const layout = useDiffLayout();
  const zoom = useContentZoom(focused, CHANGES_ZOOM_KEY);
  const [canSplit, setCanSplit] = useState(true);
  const files = changes?.files.length ?? 0;
  const { url, number } = pull;
  const ticks = usePullTicks(url);
  const seen = useMemo(() => (changes ? viewedFiles(changes, ticks) : null), [changes, ticks]);
  const toggleViewed = useCallback(
    (path: string) => {
      const file = changes?.files.find((f) => f.path === path);
      if (file && changes) usePullViewed.getState().toggle(url, file, changes.head);
    },
    [changes, url],
  );
  const reviewed = useMemo(
    () => ({ project: projectName, root: projectRoot, number, url }),
    [projectName, projectRoot, number, url],
  );

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-[var(--bg-primary)]">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--border)] bg-[var(--bg-secondary)]/20 pl-4 pr-2">
        <span className="shrink-0 text-[12px] tabular-nums text-[var(--text-muted)]">#{pull.number}</span>
        <button
          type="button"
          onClick={() => BrowserOpenURL(pull.url)}
          title={`${pull.title}\nOpen on GitHub`}
          className="min-w-0 truncate text-left text-[13px] font-medium text-[var(--text-primary)] underline-offset-[3px] hover:underline"
        >
          {pull.title}
        </button>
        {changes && (
          <span className="shrink-0 whitespace-nowrap text-[12px] text-[var(--text-muted)]">
            {seen && seen.viewed.size > 0 ? `${seen.viewed.size} of ${files} viewed` : plural(files, "file")}
          </span>
        )}
        <span className="flex-1" />
        {files > 0 && (
          <>
            <ZoomControl
              percent={zoom.percent}
              onZoomIn={zoom.zoomIn}
              onZoomOut={zoom.zoomOut}
              onReset={zoom.zoomReset}
              canZoomIn={zoom.canZoomIn}
              canZoomOut={zoom.canZoomOut}
            />
            <DiffStackControls
              sideBySide={layout.sideBySide}
              canSplit={canSplit}
              onSideBySide={layout.showSideBySide}
              wordWrap={layout.wordWrap}
              onWordWrap={layout.showWordWrap}
            />
          </>
        )}
        <button
          type="button"
          onClick={() => void reload()}
          disabled={loading}
          aria-label="Refresh the changes"
          title="Refresh"
          className={ICON_ACTION}
        >
          <RefreshCw size={13} className={loading && visible ? "animate-spin" : undefined} />
        </button>
        {changes && <PullReviewButton pull={reviewed} head={changes.head} mine={changes.mine === true} />}
      </div>
      {error && changes && (
        <p role="alert" className="shrink-0 select-text px-4 py-2 text-[12px] text-[var(--accent-red-text)]">
          Couldn't refresh. {error}
        </p>
      )}
      <div ref={zoom.surfaceRef} className="min-h-0 flex-1">
        {changes && seen && files > 0 && (
          <PullChangesView
            key={`${changes.base}..${changes.head}`}
            projectRoot={projectRoot}
            changes={changes}
            active={visible}
            zoom={zoom.zoom}
            sideBySide={layout.sideBySide}
            wordWrap={layout.wordWrap}
            commentsFor={pullNotesKey(projectRoot, number)}
            viewed={seen.viewed}
            changedSinceViewed={seen.changed}
            onToggleViewed={toggleViewed}
            onSplitFitsChange={setCanSplit}
            lead={lead}
          />
        )}
        {changes && files === 0 && <EmptyState title="No changes" body="This pull request changes no files." />}
        {!changes && error && (
          <EmptyState icon={<TriangleAlert size={18} />} title="Couldn't read the changes" body={error}>
            <button
              type="button"
              onClick={() => void reload()}
              disabled={loading}
              className={`${BTN_SECONDARY_SM} mt-3`}
            >
              Try again
            </button>
          </EmptyState>
        )}
        {!changes && !error && (
          <p role="status" className="px-4 py-6 text-center text-[12px] text-[var(--text-muted)]">
            Reading the changes…
          </p>
        )}
      </div>
    </div>
  );
});

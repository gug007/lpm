import { memo, useState } from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { BrowserOpenURL } from "../../../bridge/runtime";
import { useContentZoom } from "../../hooks/useContentZoom";
import { usePullChanges } from "../../hooks/usePullChanges";
import type { PullTabSeed } from "../../paneTree";
import { plural } from "../../projectArchive";
import { CHANGES_ZOOM_KEY, useDiffLayout } from "../files/useDiffLayout";
import { DiffStackControls } from "../review/DiffStackControls";
import { BTN_SECONDARY_SM, ICON_ACTION } from "../ui/buttons";
import { EmptyState } from "../ui/EmptyState";
import { ZoomControl } from "../ui/ZoomControl";
import { PullChangesView } from "./PullChangesView";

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
  const { changes, error, loading, reload } = usePullChanges(projectName, projectRoot, pull.number, visible);
  const layout = useDiffLayout();
  const zoom = useContentZoom(focused, CHANGES_ZOOM_KEY);
  const [canSplit, setCanSplit] = useState(true);
  const files = changes?.files.length ?? 0;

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
          <span className="shrink-0 whitespace-nowrap text-[12px] text-[var(--text-muted)]">{plural(files, "file")}</span>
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
      </div>
      {error && changes && (
        <p role="alert" className="shrink-0 select-text px-4 py-2 text-[12px] text-[var(--accent-red-text)]">
          Couldn't refresh. {error}
        </p>
      )}
      <div ref={zoom.surfaceRef} className="min-h-0 flex-1">
        {changes && files > 0 && (
          <PullChangesView
            key={`${changes.base}..${changes.head}`}
            projectRoot={projectRoot}
            changes={changes}
            active={visible}
            zoom={zoom.zoom}
            sideBySide={layout.sideBySide}
            wordWrap={layout.wordWrap}
            onSplitFitsChange={setCanSplit}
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

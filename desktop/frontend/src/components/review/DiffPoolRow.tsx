import { memo } from "react";
import { useStore } from "zustand";
import { STATUS_DISPLAY, DEFAULT_STATUS } from "../ChangedFilesTree";
import { isSourceImage } from "../fileMedia";
import { DirtyDot } from "../treeRow";
import { DiffConflictBanner } from "./DiffConflictBanner";
import { BinaryFilePlaceholder } from "./BinaryFilePlaceholder";
import { isChangedImage, type ImageReview } from "./changedImage";
import { DiffLoadFailed } from "./DiffLoadFailed";
import { DEFAULT_SLOT_HEIGHT, EMPTY_ROW, type DiffRowsStore } from "./diffPoolRows";
import { ONLY_WHITESPACE, useDiffWhitespace } from "./diffWhitespace";
import { DiffRowPath } from "./DiffRowPath";
import { ImageDiff } from "./ImageDiff";
import { useImageDiffWay } from "./imageDiffWay";
import { isPathEditable, type ReviewMode } from "./reviewSource";
import { SvgViewToggle } from "./SvgViewToggle";
import { ViewedToggle } from "./ViewedToggle";

export type ConflictResolution = "overwrite" | "theirs" | "dismiss";

interface DiffPoolRowProps {
  path: string;
  status: string;
  oldPath?: string;
  mode: ReviewMode;
  // Where a changed picture's two versions are read from.
  images: ImageReview;
  excluded: boolean;
  // Ticked off, which folds the file away.
  viewed: boolean;
  changedSinceViewed: boolean;
  store: DiffRowsStore;
  frameRef: (el: HTMLDivElement | null) => void;
  bodyRef: (el: HTMLDivElement | null) => void;
  onSave: (path: string) => void;
  onResolve: (path: string, kind: ConflictResolution) => void;
  // Reads a file again whose diff didn't load.
  onRetry: (path: string) => void;
  // Absent where files aren't ticked off.
  onToggleViewed?: (path: string) => void;
}

// One changed-file row. It reads its own height/reveal/dirty state from the
// store, so an editor settling re-renders the file that changed and no other;
// the memo keeps the pool's own renders (a new file list) from touching rows
// whose props are unchanged.
function DiffPoolRowInner({
  path,
  status,
  oldPath,
  mode,
  images,
  excluded,
  viewed,
  changedSinceViewed,
  store,
  frameRef,
  bodyRef,
  onSave,
  onResolve,
  onRetry,
  onToggleViewed,
}: DiffPoolRowProps) {
  const row = useStore(store, (s) => s.rows[path]) ?? EMPTY_ROW;
  const { dirty, binary, tooLarge, sameText, onlyWhitespace, theirs, height, failure, retrying = false } = row;
  const hideWhitespace = useDiffWhitespace((s) => s.hidden);
  const editable = isPathEditable(mode, status, binary || tooLarge);
  const { dot } = STATUS_DISPLAY[status] ?? DEFAULT_STATUS;
  const svg = isSourceImage(path) && !binary && !tooLarge;
  const svgPicture = useImageDiffWay((s) => svg && s.svgPicture);
  const picture = svgPicture || ((binary || tooLarge) && isChangedImage(path));
  const failed = failure !== undefined && !picture;
  return (
    <div
      data-path={path}
      ref={frameRef}
      className={`border-b border-[var(--border)] last:border-b-0 ${
        excluded ? "opacity-60" : ""
      }`}
    >
      <div className="sticky top-0 z-10 flex items-center gap-2.5 border-b border-[var(--border)] bg-[var(--bg-secondary)] px-4 py-2">
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`}
          title={status}
          aria-label={status}
        />
        <DiffRowPath path={path} />
        {excluded && (
          <span className="shrink-0 text-[10px] font-normal text-[var(--text-muted)]">
            (excluded)
          </span>
        )}
        {sameText && !dirty && (status === "renamed" || status === "modified") && (
          <span className="shrink-0 text-[10px] font-normal text-[var(--text-muted)]">
            No lines changed
          </span>
        )}
        {onlyWhitespace && hideWhitespace && !dirty && (
          <span className="shrink-0 text-[10px] font-normal text-[var(--text-muted)]">{ONLY_WHITESPACE}</span>
        )}
        {dirty && <DirtyDot />}
        <span className="flex-1" />
        {editable && dirty && (
          <button
            onClick={() => onSave(path)}
            className="shrink-0 rounded-md bg-[var(--text-primary)] px-2.5 py-1 text-[10px] font-medium text-[var(--bg-primary)] transition-opacity hover:opacity-90"
          >
            Save
          </button>
        )}
        {svg && !viewed && <SvgViewToggle />}
        {onToggleViewed && (
          <ViewedToggle
            path={path}
            viewed={viewed}
            changedSince={changedSinceViewed}
            onToggle={() => onToggleViewed(path)}
          />
        )}
      </div>
      {theirs !== undefined && (
        <DiffConflictBanner
          path={path}
          onOverwrite={() => onResolve(path, "overwrite")}
          onUseTheirs={() => onResolve(path, "theirs")}
          onDismiss={() => onResolve(path, "dismiss")}
        />
      )}
      {!viewed && (binary || tooLarge) && !picture && (
        <div className="py-6">
          <BinaryFilePlaceholder
            path={path}
            message={tooLarge ? "File too large to diff" : undefined}
          />
        </div>
      )}
      {/* The diff's full height: its editor is a window over it, out of flow.
          Behind a picture it stays where it is, taking no room. */}
      {!viewed && !binary && !tooLarge && (
        <div inert={svgPicture} className={svgPicture ? "h-0 overflow-hidden" : "relative"}>
          <div
            ref={bodyRef}
            className="relative w-full"
            style={{ minHeight: failed ? DEFAULT_SLOT_HEIGHT : height }}
          />
          {failed && (
            <div className="absolute inset-0">
              <DiffLoadFailed root={images.root} path={path} message={failure} retrying={retrying} onRetry={onRetry} />
            </div>
          )}
        </div>
      )}
      {!viewed && picture && <ImageDiff review={images} path={path} status={status} oldPath={oldPath} />}
    </div>
  );
}

export const DiffPoolRow = memo(DiffPoolRowInner);

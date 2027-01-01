import type { ContentZoom } from "../hooks/useContentZoom";
import { basename } from "../path";
import { DownloadIcon, PanelRightIcon, PictureInPictureIcon, XIcon } from "./icons";
import { FileReadButton, type FileReadToggle } from "./FileReadButton";
import { OpenFileWithDropdown } from "./OpenFileWithDropdown";
import { SegmentedControl } from "./ui/SegmentedControl";
import { ZoomControl } from "./ui/ZoomControl";
import type { FileViewerView } from "./useFileViewerView";

const CHIP =
  "rounded bg-[var(--bg-hover)] px-1.5 py-0.5 font-mono text-[11px] font-normal text-[var(--text-secondary)]";
const ICON_BUTTON =
  "rounded-xl p-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";
const QUIET_BUTTON =
  "rounded-lg border border-[var(--border)] px-3 py-1.5 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40";

interface FileViewerHeaderProps {
  absPath: string;
  label: string;
  // The SSH host the file is on.
  hostName?: string;
  line: number;
  col: number;
  meta: string | null;
  // Where an image sits among its folder's, e.g. "7 / 12".
  position?: string | null;
  statusLabel: string | null;
  views: {
    value: FileViewerView;
    options: readonly { value: FileViewerView; label: string }[];
    onChange: (view: FileViewerView) => void;
  } | null;
  zoom: ContentZoom | null;
  // Set when the file can be read aloud.
  read: FileReadToggle | null;
  edit: {
    editing: boolean;
    canEdit: boolean;
    dirty: boolean;
    saving: boolean;
    onEdit: () => void;
    onCancel: () => void;
    onSave: () => void;
  };
  // Set when the file is on another computer.
  onDownload?: () => void;
  // Set when the viewer can step aside into a corner or a side panel.
  onMinimize?: () => void;
  onDock?: () => void;
  onClose: () => void;
}

export function FileViewerHeader({
  absPath,
  label,
  hostName,
  line,
  col,
  meta,
  position,
  statusLabel,
  views,
  zoom,
  read,
  edit,
  onDownload,
  onMinimize,
  onDock,
  onClose,
}: FileViewerHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-4 border-b border-[var(--border)] px-6 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-[15px] font-semibold text-[var(--text-primary)]">
          <span className="truncate">{basename(absPath)}</span>
          {line > 0 && (
            <span className={CHIP}>
              :{line}
              {col > 0 ? `:${col}` : ""}
            </span>
          )}
          {meta && <span className={CHIP}>{meta}</span>}
          {position && <span className={CHIP}>{position}</span>}
          {statusLabel && (
            <span className="rounded bg-[var(--accent-cyan)]/15 px-1.5 py-0.5 text-[11px] font-medium text-[var(--accent-cyan)]">
              {statusLabel}
            </span>
          )}
          {hostName && (
            <span
              title={`This file is on ${hostName}, over SSH`}
              className="shrink-0 rounded bg-[var(--accent-cyan)]/15 px-1.5 py-0.5 text-[11px] font-medium text-[var(--accent-cyan)]"
            >
              On {hostName}
            </span>
          )}
        </div>
        <div className="truncate text-[12px] text-[var(--text-muted)]">{label}</div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {edit.editing ? (
          <>
            <button type="button" onClick={edit.onCancel} disabled={edit.saving} className={QUIET_BUTTON}>
              {edit.dirty ? "Cancel" : "Done"}
            </button>
            <button
              type="button"
              onClick={edit.onSave}
              disabled={edit.saving || !edit.dirty}
              className="rounded-lg bg-[var(--text-primary)] px-3 py-1.5 text-[13px] font-semibold text-[var(--bg-primary)] transition hover:opacity-90 disabled:opacity-40"
            >
              {edit.saving ? "Saving…" : "Save"}
            </button>
          </>
        ) : (
          <>
            {views && (
              <SegmentedControl
                value={views.value}
                options={views.options}
                onChange={views.onChange}
                variant="subtle"
                ariaLabel="View mode"
              />
            )}
            {zoom && (
              <ZoomControl
                percent={zoom.percent}
                onZoomIn={zoom.zoomIn}
                onZoomOut={zoom.zoomOut}
                onReset={zoom.zoomReset}
                canZoomIn={zoom.canZoomIn}
                canZoomOut={zoom.canZoomOut}
              />
            )}
            {read && <FileReadButton read={read} className={QUIET_BUTTON} />}
            {edit.canEdit && (
              <button type="button" onClick={edit.onEdit} className={QUIET_BUTTON}>
                Edit
              </button>
            )}
            {onDownload && (
              <button type="button" onClick={onDownload} className={`${QUIET_BUTTON} flex items-center gap-1.5`}>
                <DownloadIcon />
                Download
              </button>
            )}
            {!hostName && <OpenFileWithDropdown absPath={absPath} line={line} col={col} />}
            {onDock && (
              <button
                type="button"
                onClick={onDock}
                aria-label="Dock to the side"
                title="Dock to the side"
                className={ICON_BUTTON}
              >
                <PanelRightIcon />
              </button>
            )}
            {onMinimize && (
              <button
                type="button"
                onClick={onMinimize}
                aria-label="Minimize"
                title="Minimize"
                className={ICON_BUTTON}
              >
                <PictureInPictureIcon />
              </button>
            )}
            <button type="button" onClick={onClose} aria-label="Close" className={ICON_BUTTON}>
              <XIcon />
            </button>
          </>
        )}
      </div>
    </header>
  );
}

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { joinFolder } from "../folderPath";
import { useFolderPath } from "../hooks/useFolderPath";
import { Modal } from "./ui/Modal";
import { FolderListRow } from "./FolderListRow";
import { FolderPathField } from "./FolderPathField";
import { XIcon } from "./icons";
import { modalErrorBannerClass } from "../forms/styles";
import { isMac } from "../platform";
import { BTN_ON_NOTE } from "./ui/buttons";

export interface FolderListing {
  path: string;
  parent: string | null;
  dirs: string[];
  // How many there are, when only the first of them are listed.
  total?: number;
  // False for a folder that opens but can't be looked into.
  readable?: boolean;
}

// The folders of another machine, one level at a time, to pick one of them, or
// to type or paste its path.
export function FolderListModal({
  open,
  title,
  listing,
  loading,
  error,
  note,
  loadingText = "Loading…",
  confirmLabel = "Choose this folder",
  onOpenFolder,
  onRetry,
  onChoose,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  listing: FolderListing | null;
  loading: boolean;
  error: string;
  note?: string;
  loadingText?: string;
  confirmLabel?: string;
  onOpenFolder: (path: string) => void;
  // For a machine that couldn't be asked at all.
  onRetry?: () => void;
  onChoose: (path: string) => void;
  onClose: () => void;
  // Stands in for the list and its buttons while there is something to answer
  // first.
  children?: ReactNode;
}) {
  const current = listing?.path ?? "";
  const path = useFolderPath(listing, onOpenFolder);
  const listRef = useRef<HTMLDivElement>(null);
  // Kept while typing narrows the list, so the dialog doesn't shrink under it.
  const [fullHeight, setFullHeight] = useState(0);
  const hidden = listing?.total ? listing.total - listing.dirs.length : 0;

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [current, path.text]);

  useLayoutEffect(() => {
    if (!path.narrowed) setFullHeight(listRef.current?.offsetHeight ?? 0);
  }, [listing, path.narrowed]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      zIndexClassName="z-[70]"
      contentClassName="flex max-h-[max(70vh,min(440px,calc(100vh-2rem)))] w-[460px] flex-col rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] p-5 shadow-xl"
    >
      <div className="flex items-start justify-between">
        <h3 className="min-w-0 break-words text-base font-semibold text-[var(--text-primary)]">{title}</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-1 -mt-1 shrink-0 rounded p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <XIcon />
        </button>
      </div>

      {!children && (
        <FolderPathField
          text={path.text}
          ghost={path.ghost}
          onType={path.type}
          onPaste={path.onPaste}
          onKeyDown={path.onKeyDown}
        />
      )}

      {error && (
        <div role="alert" className={`mt-4 flex items-start gap-3 ${modalErrorBannerClass}`}>
          <span className="min-w-0 flex-1 select-text whitespace-pre-line [overflow-wrap:anywhere]">{error}</span>
          {onRetry && !listing && (
            <button type="button" onClick={onRetry} disabled={loading} className={BTN_ON_NOTE}>
              Try again
            </button>
          )}
        </div>
      )}
      {note && !error && (
        <p role="status" className="mt-3 text-[11px] leading-relaxed text-[var(--accent-amber-text)]">
          {note}
        </p>
      )}

      {children}
      {!children && (listing || loading) && (
        <div
          ref={listRef}
          aria-busy={loading}
          style={path.narrowed && !error ? { minHeight: fullHeight } : undefined}
          className="mt-4 min-h-[140px] flex-1 overflow-y-auto rounded-lg border border-[var(--border)]"
        >
          {listing?.parent != null && (
            <button
              type="button"
              onClick={() => path.open(listing.parent as string)}
              disabled={loading}
              className="flex w-full items-center gap-2 border-b border-[var(--border)] px-3 py-2 text-left text-sm text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40"
            >
              <span className="text-[var(--text-muted)]">..</span>
              <span className="text-[11px] text-[var(--text-muted)]">Parent folder</span>
            </button>
          )}
          {loading && !listing ? (
            <div role="status" className="px-3 py-6 text-center text-[12px] text-[var(--text-muted)]">
              {loadingText}
            </div>
          ) : listing && listing.dirs.length === 0 ? (
            <div className="px-3 py-6 text-center text-[12px] text-[var(--text-muted)]">
              {listing.readable === false ? "You aren't allowed to see what's in this folder." : "No subfolders here."}
            </div>
          ) : path.unmatched ? (
            <div role="status" className="px-3 py-6 text-center text-[12px] text-[var(--text-muted)] [overflow-wrap:anywhere]">
              No folder here has “{path.unmatched}” in its name. Press {isMac ? "Return" : "Enter"} to open that path.
            </div>
          ) : (
            path.shown.map((name) => (
              <FolderListRow
                key={name}
                name={name}
                disabled={loading}
                onOpen={() => path.open(joinFolder(current, name))}
              />
            ))
          )}
          {hidden > 0 && listing && (
            <p className="px-3 py-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
              Showing {listing.dirs.length.toLocaleString()} of {listing.total?.toLocaleString()} folders. For another
              one, type its path above.
            </p>
          )}
        </div>
      )}

      {!children && (
        <div className="mt-5 flex shrink-0 justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => path.chosen && onChoose(path.chosen)}
            disabled={loading || !path.chosen}
            className="rounded-lg bg-[var(--text-primary)] px-4 py-2 text-sm font-medium text-[var(--bg-primary)] transition-all hover:opacity-90 disabled:opacity-40"
          >
            {confirmLabel}
          </button>
        </div>
      )}
    </Modal>
  );
}

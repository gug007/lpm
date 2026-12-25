import { useEffect, useRef, type ReactNode } from "react";
import { Modal } from "./ui/Modal";
import { FolderListRow } from "./FolderListRow";
import { XIcon } from "./icons";
import { modalErrorBannerClass } from "../forms/styles";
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

// The folders of another machine, one level at a time, to pick one of them.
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
  const listRef = useRef<HTMLDivElement>(null);
  const hidden = listing?.total ? listing.total - listing.dirs.length : 0;

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [current]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      zIndexClassName="z-[70]"
      contentClassName="flex max-h-[max(70vh,min(440px,calc(100vh-2rem)))] w-[460px] flex-col rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] p-5 shadow-xl"
    >
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <h3 className="break-words text-base font-semibold text-[var(--text-primary)]">{title}</h3>
          {!children && (
            <p className="mt-1 truncate text-[11px] text-[var(--text-muted)]" title={current}>
              {current || "…"}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-1 -mt-1 shrink-0 rounded p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <XIcon />
        </button>
      </div>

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
          className="mt-4 min-h-[140px] flex-1 overflow-y-auto rounded-lg border border-[var(--border)]"
        >
          {listing?.parent != null && (
            <button
              type="button"
              onClick={() => onOpenFolder(listing.parent as string)}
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
          ) : (
            listing?.dirs.map((name) => (
              <FolderListRow
                key={name}
                name={name}
                disabled={loading}
                onOpen={() => onOpenFolder(`${current.replace(/\/$/, "")}/${name}`)}
              />
            ))
          )}
          {hidden > 0 && listing && (
            <p className="px-3 py-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
              Showing {listing.dirs.length.toLocaleString()} of {listing.total?.toLocaleString()} folders. For another
              one, type its path in the form.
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
            onClick={() => current && onChoose(current)}
            disabled={loading || !current}
            className="rounded-lg bg-[var(--text-primary)] px-4 py-2 text-sm font-medium text-[var(--bg-primary)] transition-all hover:opacity-90 disabled:opacity-40"
          >
            {confirmLabel}
          </button>
        </div>
      )}
    </Modal>
  );
}

import { FolderSync, X } from "lucide-react";
import { MACHINE } from "../machineWords";
import { noAnswerReason } from "../peer/noAnswer";
import type { FirstSync } from "../store/firstSyncs";
import { formatBytes, type SyncPhase } from "../syncApi";
import { SpinnerIcon } from "./project-detail/icons";
import { Modal } from "./ui/Modal";
import { ProgressBar } from "./ui/ProgressBar";
import { HELPER_TEXT } from "./ui/fields";

const PHASE_LABEL: Record<SyncPhase, (macName: string) => string> = {
  creating: () => "Making the folder",
  waiting: (macName) => `Waiting for ${macName}`,
  preparing: (macName) => `Preparing on ${macName}`,
  transferring: () => "Copying the project over",
  indexing: () => "Reading it in",
  applying: () => "Putting the files in place",
  seeding: () => "Bringing dependencies across",
};

const FOOTER_BUTTON = "rounded-lg px-4 py-2 text-[13px] font-medium transition-colors disabled:opacity-50";

interface SyncSetupModalProps {
  sync: FirstSync;
  macName: string;
  /** Leaves the sync going. */
  onClose: () => void;
  onCancel: () => void;
}

// A window on a folder being set up for the first time, which goes on without it.
// Everything after that is the follow scheduler's job.
export function SyncSetupModal({ sync, macName, onClose, onCancel }: SyncSetupModalProps) {
  const { remoteName, progress, error, cancelling } = sync;
  const phase = progress?.phase ?? "creating";
  const { received = 0, total = 0 } = progress ?? {};
  const percent = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0;
  const helper =
    total > 0
      ? `${formatBytes(received)} of ${formatBytes(total)}`
      : phase === "waiting"
        ? "It isn't connected right now. This goes on by itself once it is."
        : "The first sync carries the whole project, so this can take a while.";

  return (
    <Modal
      open
      onClose={onClose}
      backdrop={false}
      draggable
      zIndexClassName="z-[60]"
      contentClassName="flex w-[min(460px,92vw)] flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
    >
      <div data-modal-drag-handle className="flex shrink-0 items-start gap-3 px-6 pb-1 pt-6">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-cyan)]/10 text-[var(--accent-cyan)] ring-1 ring-inset ring-[var(--accent-cyan)]/20">
          <FolderSync size={18} />
        </div>
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold leading-tight text-[var(--text-primary)]">
            Sync to {MACHINE.thisMachine}
          </h3>
          <p className="mt-1 text-[12px] leading-snug text-[var(--text-muted)]">
            <span className="font-mono text-[var(--text-secondary)]">{remoteName}</span> from{" "}
            <span className="text-[var(--text-secondary)]">{macName}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={error ? "Close" : "Close and continue in background"}
          className="-mr-1 -mt-1 ml-auto shrink-0 rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <X size={16} />
        </button>
      </div>

      <div className="px-6 pb-6 pt-5">
        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-[var(--accent-red)]/30 bg-[var(--accent-red)]/8 px-3 py-2 text-[12px] leading-snug text-[var(--accent-red-text)]"
          >
            {noAnswerReason(error, macName) || "Couldn't set the folder up."}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <div role="status" className="flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)]">
              <SpinnerIcon />
              {cancelling ? "Cancelling" : PHASE_LABEL[phase](macName)}
            </div>
            {total > 0 && <ProgressBar value={percent} />}
            <p className={HELPER_TEXT}>{helper}</p>
            {!cancelling && (
              <p className={HELPER_TEXT}>The mark on {remoteName} in the sidebar shows when it&apos;s ready.</p>
            )}
          </div>
        )}
      </div>

      <div className="flex shrink-0 justify-between gap-2 border-t border-[var(--border)] px-6 pb-6 pt-4">
        {!error && (
          <button
            type="button"
            onClick={onCancel}
            disabled={cancelling}
            className={`${FOOTER_BUTTON} -ml-4 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]`}
          >
            {cancelling ? "Cancelling…" : "Cancel sync"}
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className={`${FOOTER_BUTTON} ml-auto border border-[var(--border)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]`}
        >
          {error || cancelling ? "Close" : "Continue in background"}
        </button>
      </div>
    </Modal>
  );
}

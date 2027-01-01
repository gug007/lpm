import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useFilesFocus } from "../../store/filesFocus";
import { forgetFiles } from "../files/fileDrafts";
import { FilesPane } from "../files/FilesPane";
import { ICON_ACTION } from "../ui/buttons";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Modal } from "../ui/Modal";

const PANE = "todo-review";

// Opens it on every change rather than the file tree: the Files pane takes the
// request when it mounts.
export function requestTodoReview(): void {
  useFilesFocus.getState().request(PANE, { kind: "changes" });
}

// Drafts are held per copy, so an edit made in one copy's review never opens
// in another's.
function reviewTabId(root: string): string {
  return `${PANE}:${root}`;
}

// Forgets a review's edits once it closes, given the copy under review or null.
// In an effect, since effects run after every teardown: the diffs hold their
// edits again as they unmount, which would undo a forget made on the close.
export function useForgetClosedReview(root: string | null): void {
  const lastRef = useRef(root);
  useEffect(() => {
    const was = lastRef.current;
    lastRef.current = root;
    if (was && was !== root) forgetFiles(reviewTabId(was));
  }, [root]);
}

interface TodoReviewModalProps {
  projectName: string;
  projectRoot: string;
  title: string;
  // Raises it over the dialog it's opened from.
  zIndexClassName?: string;
  // Its edits stay held until the caller forgets them (useForgetClosedReview).
  onClose: () => void;
}

// Review changes for where a to-do ran, over the To-dos page, so the card is
// still there to act on after. The diffs are editable, so closing with unsaved
// edits asks first, as the commit's review does.
export function TodoReviewModal({ projectName, projectRoot, title, zIndexClassName, onClose }: TodoReviewModalProps) {
  const tabId = reviewTabId(projectRoot);
  const [dirtyCount, setDirtyCount] = useState(0);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const requestClose = () => (dirtyCount > 0 ? setConfirmDiscard(true) : onClose());

  return (
    <Modal
      open
      onClose={requestClose}
      closeOnEscape={!confirmDiscard}
      closeOnBackdrop={!confirmDiscard}
      zIndexClassName={zIndexClassName}
      backdropClassName="bg-black/50 backdrop-blur-sm"
      contentClassName="flex h-[90vh] w-[min(1480px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
    >
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--border)] pl-4 pr-2">
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-[var(--text-primary)]">{title}</span>
        <button type="button" onClick={requestClose} aria-label="Close" className={ICON_ACTION}>
          <X size={14} />
        </button>
      </div>
      <div className="min-h-0 flex-1">
        <FilesPane
          tabId={tabId}
          paneId={PANE}
          projectRoot={projectRoot}
          projectName={projectName}
          active
          focused
          onDirtyChange={setDirtyCount}
        />
      </div>
      <ConfirmDialog
        open={confirmDiscard}
        title="Discard unsaved edits?"
        body={`You have unsaved changes in ${dirtyCount} file${dirtyCount === 1 ? "" : "s"}. Closing will discard them.`}
        cancelLabel="Keep editing"
        confirmLabel="Discard & close"
        variant="destructive"
        zIndexClassName="z-[80]"
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={onClose}
      />
    </Modal>
  );
}

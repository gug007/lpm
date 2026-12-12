import { X } from "lucide-react";
import { useFilesFocus } from "../../store/filesFocus";
import { FilesPane } from "../files/FilesPane";
import { ICON_ACTION } from "../ui/buttons";
import { Modal } from "../ui/Modal";

const PANE = "todo-review";

// Opens it on every change rather than the file tree: the Files pane takes the
// request when it mounts.
export function requestTodoReview(): void {
  useFilesFocus.getState().request(PANE, "changes");
}

interface TodoReviewModalProps {
  projectName: string;
  projectRoot: string;
  title: string;
  onClose: () => void;
}

// Review changes for where a to-do ran, over the To-dos page, so the card is
// still there to act on after.
export function TodoReviewModal({ projectName, projectRoot, title, onClose }: TodoReviewModalProps) {
  return (
    <Modal
      open
      onClose={onClose}
      backdropClassName="bg-black/50 backdrop-blur-sm"
      contentClassName="flex h-[90vh] w-[min(1480px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
    >
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--border)] pl-4 pr-2">
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-[var(--text-primary)]">{title}</span>
        <button type="button" onClick={onClose} aria-label="Close" className={ICON_ACTION}>
          <X size={14} />
        </button>
      </div>
      <div className="min-h-0 flex-1">
        <FilesPane tabId={PANE} paneId={PANE} projectRoot={projectRoot} projectName={projectName} active focused />
      </div>
    </Modal>
  );
}

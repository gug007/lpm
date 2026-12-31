import { useState } from "react";
import { X } from "lucide-react";
import { useDiskSummary } from "../../hooks/useDiskSummary";
import { ICON_ACTION } from "../ui/buttons";
import { Modal } from "../ui/Modal";
import { PageHeader } from "../ui/PageHeader";
import { DiskActions } from "./DiskActions";
import { DiskBody } from "./DiskBody";

/** The Disk space page over a dialog that ran out of room, which stays as it is. */
export function DiskSpaceModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const summary = useDiskSummary();
  const [past, setPast] = useState(false);
  return (
    <Modal
      open={open}
      onClose={onClose}
      zIndexClassName="z-[70]"
      contentClassName="flex h-[min(820px,88vh)] w-[min(800px,94vw)] flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
    >
      <PageHeader
        className="shrink-0 px-6 pb-4 pt-5"
        title="Disk space"
        description={summary}
        actions={
          <>
            <DiskActions past={past} />
            <button type="button" aria-label="Close" onClick={onClose} className={ICON_ACTION}>
              <X size={16} />
            </button>
          </>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
        <DiskBody onPast={setPast} />
      </div>
    </Modal>
  );
}

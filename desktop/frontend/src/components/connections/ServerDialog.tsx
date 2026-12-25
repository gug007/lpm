import type { ReactNode } from "react";
import { Modal } from "../ui/Modal";

interface ServerDialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** The dialog that mends the connection to one server. */
export function ServerDialog({ title, onClose, children }: ServerDialogProps) {
  return (
    <Modal
      open
      onClose={onClose}
      zIndexClassName="z-[60]"
      contentClassName="max-h-[85vh] w-[420px] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] p-5 shadow-2xl"
    >
      <h3 className="break-words text-base font-semibold text-[var(--text-primary)]">{title}</h3>
      {children}
    </Modal>
  );
}

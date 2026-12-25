import { Modal } from "../../ui/Modal";
import { MailAccountForm } from "../../settings/MailAccountForm";
import { machineCommands } from "../../settings/machineCommands";
import type { MailAccount } from "../../settings/mailCommands";
import { matchesChord } from "../../../keys";
import { ConnectModalHeader } from "./ConnectModalHeader";
import type { JobComputer } from "./useJobComputer";

// Settings' Gmail form over the automation editor, so connecting an account
// never costs the draft. It signs in on the computer the automation runs on.
export function MailConnectModal({
  open,
  computer,
  onClose,
  onAdded,
}: {
  open: boolean;
  computer: JobComputer;
  onClose: () => void;
  onAdded: (account: MailAccount) => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      backdropClassName="bg-black/60 backdrop-blur-sm"
      contentClassName="rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
      zIndexClassName="z-[60]"
    >
      <div
        // Not the editor's Save underneath, which this is a part of.
        onKeyDown={(e) => {
          if (matchesChord(e, { key: "Enter", meta: true })) e.preventDefault();
        }}
        className="flex max-h-[min(720px,90vh)] w-[min(520px,calc(100vw-32px))] flex-col"
      >
        <ConnectModalHeader
          title="Connect Gmail"
          note={
            computer.slug
              ? `It's connected on ${computer.name}, where this automation runs. New mail there can then start it.`
              : "Once it's connected, new mail there can start this automation."
          }
          onClose={onClose}
          className="pb-1"
        />
        <div className="min-h-0 overflow-y-auto px-2 pb-2">
          <MailAccountForm mail={machineCommands(computer.slug).mail} onAdded={onAdded} onCancel={onClose} />
        </div>
      </div>
    </Modal>
  );
}
